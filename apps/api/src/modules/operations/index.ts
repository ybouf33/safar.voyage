import { and, asc, count, desc, eq, inArray, isNotNull, isNull, ne, type SQL } from 'drizzle-orm'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import {
  adminPlanUpdateSchema,
  adminUserUpdateSchema,
  cleanServiceTitle,
  messageInputSchema,
  partnerBlockSchema,
  prefsSchema,
  reviewInputSchema,
  reviewReplySchema,
  serviceInputSchema,
  tripLocaleSchema,
  type AdminTripMessageDto,
  type AdminUserDto,
  type PartnerBlockDto,
  type ReviewDto,
  type ServiceInput,
  type TravellerNoteDto,
  type TripMessageDto,
} from '@safar/shared'
import { db } from '../../db/index.js'
import { holdsPlanToken } from '../../lib/plan-token.js'
import {
  events,
  invites,
  partnerBlocks,
  partners,
  planItems,
  planMessages,
  plans,
  reviews,
  services,
  users,
  type PlanMessageRow,
} from '../../db/schema.js'
import { assertKnownCity } from '../../lib/city.js'
import { assertKnownInterests } from '../../lib/interests.js'
import { httpError } from '../../lib/http-error.js'
import { publicLink } from '../../lib/public-link.js'
import { guard } from '../../plugins/auth-guard.js'
import { allowPerHour } from '../../plugins/rate-limit.js'
import { revokeAllSessions } from '../../plugins/session.js'
import { issueResetToken } from '../auth/index.js'
import { tellReview } from '../partner/notify.js'
import { notifyTeamMessage } from '../plans/notify.js'
import { cancelPlan, getPlanRow } from '../plans/planner.js'
import { serializeService } from '../serialize.js'
import { localeOf } from '../whatsapp/words.js'
import { inEuros } from '../currency/quotes.js'

const idOf = (request: FastifyRequest) => (request.params as { id: string }).id
const NOTES_MAX = 60
/** Trip events the traveller is told about, and what each one is called in the dashboard. */
const STEP_KIND: Record<string, TravellerNoteDto['kind']> = {
  plan_created: 'created',
  plan_updated: 'updated',
  plan_sent: 'sent',
  plan_cancelled: 'cancelled',
  replacement_proposed: 'replacement',
  price_offered: 'price',
  change_offered: 'change',
}
const today = () => new Date().toISOString().slice(0, 10)

async function ownPlan(request: FastifyRequest) {
  const plan = await getPlanRow(idOf(request))
  if (!plan || plan.userId !== request.user!.id) throw httpError(404, 'NotFound', 'Plan not found.')
  return plan
}

async function anyPlan(request: FastifyRequest) {
  const plan = await getPlanRow(idOf(request))
  if (!plan) throw httpError(404, 'NotFound', 'Plan not found.')
  return plan
}

function partnerIdOf(request: FastifyRequest): string {
  const id = request.user!.partnerId
  if (!id) throw httpError(404, 'NotFound', 'No partner profile for this account.')
  return id
}

const messageDto = (row: PlanMessageRow): TripMessageDto => ({
  id: row.id,
  planId: row.planId,
  author: row.author,
  authorName: row.authorName,
  body: row.body,
  createdAt: row.createdAt.toISOString(),
})

async function messagesOf(planId: string): Promise<TripMessageDto[]> {
  const rows = await db.select().from(planMessages).where(eq(planMessages.planId, planId)).orderBy(asc(planMessages.createdAt))
  return rows.map(messageDto)
}

async function addMessage(planId: string, author: 'traveller' | 'admin', authorName: string, body: string) {
  await db.insert(planMessages).values({ planId, author, authorName, body })
  return messagesOf(planId)
}

export async function listReviews(where?: SQL): Promise<ReviewDto[]> {
  const rows = await db
    .select({ review: reviews, title: services.title, partner: partners.name, traveller: plans.travellerName, city: plans.city })
    .from(reviews)
    .innerJoin(planItems, eq(reviews.planItemId, planItems.id))
    .innerJoin(services, eq(planItems.serviceId, services.id))
    .innerJoin(partners, eq(reviews.partnerId, partners.id))
    .innerJoin(plans, eq(planItems.planId, plans.id))
    .where(where)
    .orderBy(desc(reviews.createdAt))
  return rows.map(({ review, title, partner, traveller, city }) => ({
    id: review.id,
    planItemId: review.planItemId,
    serviceTitle: title,
    partnerName: partner,
    travellerName: traveller,
    city,
    rating: review.rating,
    comment: review.comment,
    reply: review.reply,
    createdAt: review.createdAt.toISOString(),
  }))
}

export async function listBlocks(partnerId: string): Promise<PartnerBlockDto[]> {
  const rows = await db
    .select({ block: partnerBlocks, title: services.title })
    .from(partnerBlocks)
    .leftJoin(services, eq(partnerBlocks.serviceId, services.id))
    .where(eq(partnerBlocks.partnerId, partnerId))
    .orderBy(asc(partnerBlocks.startDate))
  return rows.map(({ block, title }) => ({
    id: block.id,
    serviceId: block.serviceId,
    serviceTitle: title,
    startDate: block.startDate,
    endDate: block.endDate,
    note: block.note,
  }))
}

async function listUsers(): Promise<AdminUserDto[]> {
  const [rows, trips] = await Promise.all([
    db.select().from(users).orderBy(desc(users.createdAt)),
    db.select({ userId: plans.userId, value: count() }).from(plans).groupBy(plans.userId),
  ])
  const byUser = new Map(trips.map((row) => [row.userId, Number(row.value)]))
  return rows.map((row) => ({
    id: row.id,
    email: row.email,
    name: row.name,
    phone: row.phone,
    role: row.role,
    active: row.active,
    tripsCount: byUser.get(row.id) ?? 0,
    createdAt: row.createdAt.toISOString(),
    lastLoginAt: row.lastLoginAt?.toISOString() ?? null,
  }))
}

/** Everyday operations around a trip: saved settings, messages, reviews, closed dates and account management. */
export async function operationsModule(app: FastifyInstance): Promise<void> {
  /* ---------- Settings that follow the account ---------- */
  app.get('/me/preferences', { preHandler: guard('GET /v1/me/preferences') }, async (request) => {
    const [row] = await db.select({ prefs: users.prefs }).from(users).where(eq(users.id, request.user!.id)).limit(1)
    return row?.prefs ?? {}
  })

  app.patch('/me/preferences', { preHandler: guard('PATCH /v1/me/preferences') }, async (request) => {
    const input = prefsSchema.parse(request.body)
    const locale = tripLocaleSchema.safeParse(input['safar-locale'])
    return db.transaction(async (tx) => {
      const [row] = await tx.select({ prefs: users.prefs }).from(users).where(eq(users.id, request.user!.id)).limit(1).for('update')
      await tx.update(users).set({ prefs: { ...(row?.prefs ?? {}), ...input } }).where(eq(users.id, request.user!.id))
      // WhatsApp messages about this person's trips follow the language they picked.
      if (locale.success) await tx.update(plans).set({ locale: locale.data }).where(eq(plans.userId, request.user!.id))
      return { ok: true }
    })
  })

  /* ---------- Traveller ---------- */
  // Saves a trip made without an account. A trip that already belongs to someone else stays theirs.
  app.post('/me/plans/:id/claim', { preHandler: guard('POST /v1/me/plans/:id/claim') }, async (request) => {
    const userId = request.user!.id
    const plan = await anyPlan(request)
    // A trip without an account goes to whoever holds its link, not to whoever knows its id.
    if (!plan.userId && holdsPlanToken(request, plan)) {
      await db.update(plans).set({ userId }).where(and(eq(plans.id, plan.id), isNull(plans.userId)))
    }
    await ownPlan(request)
    return { ok: true }
  })

  app.get('/me/plans/:id/messages', { preHandler: guard('GET /v1/me/plans/:id/messages') }, async (request) =>
    messagesOf((await ownPlan(request)).id),
  )
  app.post('/me/plans/:id/messages', { preHandler: guard('POST /v1/me/plans/:id/messages') }, async (request) => {
    const { body } = messageInputSchema.parse(request.body)
    return addMessage((await ownPlan(request)).id, 'traveller', request.user!.name, body)
  })

  // Every conversation of the account in one call: the dashboard groups them by trip.
  app.get('/me/messages', { preHandler: guard('GET /v1/me/messages') }, async (request): Promise<TripMessageDto[]> => {
    const rows = await db
      .select({ message: planMessages })
      .from(planMessages)
      .innerJoin(plans, eq(planMessages.planId, plans.id))
      .where(eq(plans.userId, request.user!.id))
      .orderBy(desc(planMessages.createdAt))
      .limit(300)
    return rows.map(({ message }) => messageDto(message))
  })

  // What happened to the traveller's trips, newest first: partner answers, messages and the steps of each trip.
  app.get('/me/notifications', { preHandler: guard('GET /v1/me/notifications') }, async (request): Promise<TravellerNoteDto[]> => {
    const mine = eq(plans.userId, request.user!.id)
    const [answers, messages, steps] = await Promise.all([
      db
        .select({ item: planItems, title: services.title, partner: partners.name, city: plans.city })
        .from(planItems)
        .innerJoin(plans, eq(planItems.planId, plans.id))
        .innerJoin(services, eq(planItems.serviceId, services.id))
        .innerJoin(partners, eq(planItems.partnerId, partners.id))
        .where(and(mine, ne(plans.status, 'cancelled'), inArray(planItems.status, ['accepted', 'declined', 'expired']), isNotNull(planItems.answeredAt)))
        .orderBy(desc(planItems.answeredAt))
        .limit(NOTES_MAX),
      db
        .select({ message: planMessages, city: plans.city })
        .from(planMessages)
        .innerJoin(plans, eq(planMessages.planId, plans.id))
        .where(and(mine, eq(planMessages.author, 'admin')))
        .orderBy(desc(planMessages.createdAt))
        .limit(NOTES_MAX),
      db
        .select({ event: events, city: plans.city })
        .from(events)
        .innerJoin(plans, eq(events.planId, plans.id))
        .where(and(mine, inArray(events.type, Object.keys(STEP_KIND))))
        .orderBy(desc(events.createdAt))
        .limit(NOTES_MAX),
    ])

    // A replacement names the service that was proposed instead.
    const payloadOf = (payload: unknown) => (payload ?? {}) as { serviceId?: string; replacementItemId?: string; itemId?: string; priceCents?: number }
    const serviceIds = [...new Set(steps.flatMap(({ event }) => payloadOf(event.payload).serviceId ?? []))]
    const titles = new Map(
      serviceIds.length > 0
        ? (await db.select({ id: services.id, title: services.title }).from(services).where(inArray(services.id, serviceIds))).map((row) => [row.id, row.title])
        : [],
    )

    return [
      ...answers.map(({ item, title, partner, city }) => ({
        id: `item-${item.id}`,
        planId: item.planId,
        itemId: item.id,
        city,
        kind: item.status as 'accepted' | 'declined' | 'expired',
        title: cleanServiceTitle(title),
        detail: item.status === 'declined' && item.declineReason ? `${partner}: ${item.declineReason}` : partner,
        at: item.answeredAt!.toISOString(),
      })),
      ...messages.map(({ message, city }) => ({
        id: `message-${message.id}`,
        planId: message.planId,
        itemId: null,
        city,
        kind: 'message' as const,
        title: '',
        detail: message.body,
        at: message.createdAt.toISOString(),
      })),
      ...steps.map(({ event, city }) => {
        const { serviceId, replacementItemId, itemId, priceCents } = payloadOf(event.payload)
        return {
          id: `event-${event.id}`,
          planId: event.planId,
          itemId: replacementItemId ?? itemId ?? null,
          city,
          kind: STEP_KIND[event.type]!,
          title: serviceId ? cleanServiceTitle(titles.get(serviceId)) : '',
          detail: (event.type === 'price_offered' || event.type === 'change_offered') && priceCents ? `€${(priceCents / 100).toFixed(2)}` : '',
          at: event.createdAt.toISOString(),
        }
      }),
    ]
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, NOTES_MAX)
  })

  app.get('/me/reviews', { preHandler: guard('GET /v1/me/reviews') }, async (request) =>
    listReviews(eq(reviews.userId, request.user!.id)),
  )
  app.post('/me/items/:id/review', { preHandler: guard('POST /v1/me/items/:id/review') }, async (request) => {
    const input = reviewInputSchema.parse(request.body)
    const [row] = await db
      .select({ item: planItems, plan: plans })
      .from(planItems)
      .innerJoin(plans, eq(planItems.planId, plans.id))
      .where(and(eq(planItems.id, idOf(request)), eq(plans.userId, request.user!.id)))
      .limit(1)
    if (!row) throw httpError(404, 'NotFound', 'Item not found.')
    if (row.item.status !== 'accepted' || row.plan.startDate > today() || row.plan.status === 'cancelled') {
      throw httpError(409, 'Conflict', 'You can review a confirmed service once your trip has started.')
    }
    const [before] = await db.select({ id: reviews.id }).from(reviews).where(eq(reviews.planItemId, row.item.id)).limit(1)
    await db
      .insert(reviews)
      .values({ planItemId: row.item.id, partnerId: row.item.partnerId, userId: request.user!.id, ...input })
      .onDuplicateKeyUpdate({ set: input })
    // A review he corrects later is not news again.
    if (!before) void tellReview(row.item.id, input.rating, input.comment)
    return listReviews(eq(reviews.userId, request.user!.id))
  })

  /* ---------- Partner ---------- */
  app.get('/partner/reviews', { preHandler: guard('GET /v1/partner/reviews') }, async (request) =>
    listReviews(eq(reviews.partnerId, partnerIdOf(request))),
  )
  app.post('/partner/reviews/:id/reply', { preHandler: guard('POST /v1/partner/reviews/:id/reply') }, async (request) => {
    const { reply } = reviewReplySchema.parse(request.body)
    const mine = eq(reviews.partnerId, partnerIdOf(request))
    await db.update(reviews).set({ reply }).where(and(eq(reviews.id, idOf(request)), mine))
    return listReviews(mine)
  })

  app.get('/partner/blocks', { preHandler: guard('GET /v1/partner/blocks') }, async (request) => listBlocks(partnerIdOf(request)))
  app.post('/partner/blocks', { preHandler: guard('POST /v1/partner/blocks') }, async (request) => {
    const input = partnerBlockSchema.parse(request.body)
    const partnerId = partnerIdOf(request)
    if (input.serviceId) {
      const [own] = await db
        .select({ id: services.id })
        .from(services)
        .where(and(eq(services.id, input.serviceId), eq(services.partnerId, partnerId)))
        .limit(1)
      if (!own) throw httpError(404, 'NotFound', 'Service not found.')
    }
    await db.insert(partnerBlocks).values({ ...input, serviceId: input.serviceId ?? null, partnerId })
    return listBlocks(partnerId)
  })
  app.delete('/partner/blocks/:id', { preHandler: guard('DELETE /v1/partner/blocks/:id') }, async (request) => {
    const partnerId = partnerIdOf(request)
    await db.delete(partnerBlocks).where(and(eq(partnerBlocks.id, idOf(request)), eq(partnerBlocks.partnerId, partnerId)))
    return listBlocks(partnerId)
  })

  /* ---------- Admin ---------- */
  app.get('/admin/users', { preHandler: guard('GET /v1/admin/users') }, async () => listUsers())
  app.patch('/admin/users/:id', { preHandler: guard('PATCH /v1/admin/users/:id') }, async (request) => {
    const input = adminUserUpdateSchema.parse(request.body)
    const id = idOf(request)
    if (id === request.user!.id && input.active === false) throw httpError(409, 'Conflict', 'You cannot block your own account.')
    if (input.email) {
      const [taken] = await db.select({ id: users.id }).from(users).where(and(eq(users.email, input.email), ne(users.id, id))).limit(1)
      if (taken) throw httpError(409, 'Conflict', 'Another account already uses this email.')
    }
    if (Object.keys(input).length > 0) await db.update(users).set({ ...input, ...(input.phone === '' ? { phone: null } : {}) }).where(eq(users.id, id))
    if (input.active === false) await revokeAllSessions(id)
    return listUsers()
  })
  // The link is shown once to the admin, who passes it to the person.
  app.post('/admin/users/:id/reset-link', { preHandler: guard('POST /v1/admin/users/:id/reset-link') }, async (request) => {
    const [user] = await db.select({ id: users.id, role: users.role, prefs: users.prefs }).from(users).where(eq(users.id, idOf(request))).limit(1)
    if (!user) throw httpError(404, 'NotFound', 'Account not found.')
    const locale = localeOf(user.prefs, user.role === 'partner' ? 'fr' : 'en')
    return { link: publicLink(`/${locale}/reset/${await issueResetToken(user.id)}${user.role === 'partner' ? '?for=partner' : ''}`) }
  })

  app.patch('/admin/plans/:id', { preHandler: guard('PATCH /v1/admin/plans/:id') }, async (request) => {
    const input = adminPlanUpdateSchema.parse(request.body)
    const plan = await anyPlan(request)
    const { adminNotes, travellerName, travellerContact, whatsapp } = input
    const changed = {
      ...(adminNotes !== undefined ? { adminNotes: adminNotes || null } : {}),
      ...(travellerName ? { travellerName } : {}),
      ...(travellerContact ? { travellerContact } : {}),
      ...(whatsapp !== undefined ? { whatsapp: whatsapp || null } : {}),
    }
    if (Object.keys(changed).length > 0) await db.update(plans).set(changed).where(eq(plans.id, plan.id))
    if (input.cancel) await cancelPlan(plan.id, 'Safar')
    return { ok: true }
  })
  app.get('/admin/messages', { preHandler: guard('GET /v1/admin/messages') }, async (): Promise<AdminTripMessageDto[]> => {
    const rows = await db
      .select({ message: planMessages, city: plans.city })
      .from(planMessages)
      .innerJoin(plans, eq(planMessages.planId, plans.id))
      .where(eq(planMessages.author, 'traveller'))
      .orderBy(desc(planMessages.createdAt))
      .limit(30)
    return rows.map((row) => ({ ...messageDto(row.message), city: row.city }))
  })
  app.get('/admin/plans/:id/messages', { preHandler: guard('GET /v1/admin/plans/:id/messages') }, async (request) =>
    messagesOf((await anyPlan(request)).id),
  )
  app.post('/admin/plans/:id/messages', { preHandler: guard('POST /v1/admin/plans/:id/messages') }, async (request) => {
    const { body } = messageInputSchema.parse(request.body)
    const { id } = await anyPlan(request)
    // A long conversation does not ring his phone at every line.
    if (allowPerHour(`team-message:${id}`, 6)) void notifyTeamMessage(id, body)
    return addMessage(id, 'admin', request.user!.name, body)
  })

  app.patch('/admin/services/:id', { preHandler: guard('PATCH /v1/admin/services/:id') }, async (request) => {
    const sent = request.body as Record<string, unknown>
    // The schema fills defaults for missing fields; keep only what was sent.
    const input = Object.fromEntries(
      Object.entries(serviceInputSchema.partial().parse(sent)).filter(([key]) => key in sent),
    ) as Partial<ServiceInput>
    if (input.city !== undefined) await assertKnownCity(input.city)
    await assertKnownInterests(input.interests)
    const [before] = await db.select().from(services).where(eq(services.id, idOf(request))).limit(1)
    if (!before) throw httpError(404, 'NotFound', 'Service not found.')
    if (Object.keys(input).length > 0) await db.update(services).set(await inEuros(input, before)).where(eq(services.id, before.id))
    const [row] = await db.select().from(services).where(eq(services.id, idOf(request))).limit(1)
    if (!row) throw httpError(404, 'NotFound', 'Service not found.')
    return serializeService(row)
  })

  app.get('/admin/reviews', { preHandler: guard('GET /v1/admin/reviews') }, async () => listReviews())
  app.delete('/admin/reviews/:id', { preHandler: guard('DELETE /v1/admin/reviews/:id') }, async (request) => {
    await db.delete(reviews).where(eq(reviews.id, idOf(request)))
    return listReviews()
  })

  app.delete('/admin/invites/:id', { preHandler: guard('DELETE /v1/admin/invites/:id') }, async (request) => {
    await db.delete(invites).where(and(eq(invites.id, idOf(request)), isNull(invites.acceptedAt)))
    return { ok: true, id: idOf(request) }
  })
}
