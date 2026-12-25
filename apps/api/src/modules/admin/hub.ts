import { randomUUID } from 'node:crypto'
import { and, asc, count, desc, eq, gt, gte, inArray, isNotNull, ne, sql, type SQL } from 'drizzle-orm'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import {
  addDaysIso,
  adminServiceSchema,
  bookingActionSchema,
  cleanServiceTitle,
  moduleOf,
  type AdminActivityDto,
  type AdminBookingDto,
  type AdminDeskDto,
  type AdminFinanceDto,
  type AdminPartnerFileDto,
  type AdminQueueDto,
  type AdminRentalDto,
  type AdminSystemDto,
  type AdminThreadDto,
  type ServiceType,
} from '@safar/shared'
import { db } from '../../db/index.js'
import {
  adminLog,
  events,
  partners,
  planItems,
  planMessages,
  plans,
  rentals,
  reviews,
  services,
  sessions,
  users,
  whatsappOutbox,
  whatsappSessions,
} from '../../db/schema.js'
import { assertKnownCity } from '../../lib/city.js'
import { getGeocoderKeyState } from '../../lib/geocoder-settings.js'
import { httpError } from '../../lib/http-error.js'
import { assertKnownInterests } from '../../lib/interests.js'
import { publicWebOrigin } from '../../lib/public-link.js'
import { guard } from '../../plugins/auth-guard.js'
import { revokeAllSessions } from '../../plugins/session.js'
import { listBlocks, listReviews } from '../operations/index.js'
import { offeredServices } from '../../lib/offered-services.js'
import { tellPartners } from '../partner/notify.js'
import { shapeOffer } from '../partner/own.js'
import { answerWithPrice } from '../plans/changes.js'
import { notifyPlanConfirmed, notifySuggestion } from '../plans/notify.js'
import {
  declineItem,
  expireStaleItems,
  getPlanRow,
  proposeReplacement,
  remindPartner,
  sendPlan,
  SERVICE_FEE_RATE,
} from '../plans/planner.js'
import { serializeService } from '../serialize.js'
import { DEFAULT_SESSION_KEY } from '../whatsapp/openwa.js'

const HOUR = 3_600_000
/** A request still unanswered after half of the partner's 24 hours. */
const LATE_MS = 12 * HOUR
const startedAt = new Date()
const idOf = (request: FastifyRequest) => (request.params as { id: string }).id
const iso = (date: Date | null) => date?.toISOString() ?? null
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(new Date())
const worth = (item: { confirmedPriceCents: number | null; proposedTotalCents: number | null }) => item.confirmedPriceCents ?? item.proposedTotalCents ?? 0
const feeOn = (cents: number) => Math.round(cents * SERVICE_FEE_RATE)

async function listBookings(where?: SQL, limit = 500): Promise<AdminBookingDto[]> {
  const rows = await db
    .select({ item: planItems, plan: plans, service: services, partner: { name: partners.name, whatsapp: partners.whatsapp, phone: partners.phone } })
    .from(planItems)
    .innerJoin(plans, eq(planItems.planId, plans.id))
    .innerJoin(services, eq(planItems.serviceId, services.id))
    .innerJoin(partners, eq(planItems.partnerId, partners.id))
    .where(where)
    .orderBy(desc(plans.createdAt), asc(planItems.dayIndex))
    .limit(limit)
  const offered = await offeredServices(rows.map((row) => row.item))
  return rows.map(({ item, plan, service, partner }) => ({
    id: item.id,
    planId: plan.id,
    status: item.status,
    planStatus: plan.status,
    serviceId: service.id,
    title: cleanServiceTitle(service.title) || service.title,
    type: service.type,
    unit: service.unit,
    quantity: item.quantity,
    day: addDaysIso(plan.startDate, item.dayIndex),
    proposedTotalCents: item.proposedTotalCents,
    confirmedPriceCents: item.confirmedPriceCents,
    offeredPriceCents: item.offeredPriceCents,
    offeredDay: item.offeredDayIndex === null ? null : addDaysIso(plan.startDate, item.offeredDayIndex),
    offeredTitle: item.offeredServiceId ? cleanServiceTitle(offered.get(item.offeredServiceId)?.title) || null : null,
    offerNote: item.offerNote,
    declineReason: item.declineReason,
    sentAt: iso(item.sentAt),
    answeredAt: iso(item.answeredAt),
    partnerId: item.partnerId,
    partnerName: partner.name,
    partnerWhatsapp: partner.whatsapp || partner.phone,
    travellerName: plan.travellerName,
    travellerWhatsapp: plan.whatsapp,
    city: plan.city,
    startDate: plan.startDate,
    nights: plan.nights,
    people: plan.people,
  }))
}

/** The latest steps of the trips and what admins did, in one line of time. */
async function listActivity(limit: number): Promise<AdminActivityDto[]> {
  const [steps, done] = await Promise.all([
    db
      .select({ event: events, traveller: plans.travellerName })
      .from(events)
      .innerJoin(plans, eq(events.planId, plans.id))
      .orderBy(desc(events.createdAt))
      .limit(limit),
    db.select().from(adminLog).orderBy(desc(adminLog.createdAt)).limit(limit),
  ])
  // Names of what still exists; a deleted one was written down with its line.
  const ids = [...new Set(done.filter((row) => !row.about && row.target).map((row) => row.target!))]
  const names = new Map<string, string>()
  if (ids.length > 0) {
    const [a, b, c, d] = await Promise.all([
      db.select({ id: partners.id, name: partners.name }).from(partners).where(inArray(partners.id, ids)),
      db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, ids)),
      db.select({ id: plans.id, name: plans.travellerName }).from(plans).where(inArray(plans.id, ids)),
      db.select({ id: services.id, name: services.title }).from(services).where(inArray(services.id, ids)),
    ])
    for (const row of [...a, ...b, ...c, ...d]) names.set(row.id, row.name)
  }
  return [
    ...steps.map(({ event, traveller }): AdminActivityDto => ({ id: event.id, source: 'trip', type: event.type, who: traveller, about: null, planId: event.planId, at: event.createdAt.toISOString() })),
    ...done.map(
      (row): AdminActivityDto => ({
        id: row.id,
        source: 'admin',
        type: row.action,
        who: row.userName,
        about: row.about ?? (row.target ? (names.get(row.target) ?? null) : null),
        planId: row.action.includes(' /plans/') && row.target && names.has(row.target) ? row.target : null,
        at: row.createdAt.toISOString(),
      }),
    ),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit)
}

/** Every conversation, the latest first. */
async function listThreads(): Promise<AdminThreadDto[]> {
  const rows = await db
    .select({ message: planMessages, traveller: plans.travellerName, city: plans.city, startDate: plans.startDate })
    .from(planMessages)
    .innerJoin(plans, eq(planMessages.planId, plans.id))
    .orderBy(desc(planMessages.createdAt))
  const threads = new Map<string, AdminThreadDto>()
  for (const { message, traveller, city, startDate } of rows) {
    const known = threads.get(message.planId)
    if (known) known.count += 1
    else threads.set(message.planId, { planId: message.planId, travellerName: traveller, city, startDate, lastBody: message.body, lastAuthor: message.author, lastAt: message.createdAt.toISOString(), count: 1 })
  }
  return [...threads.values()]
}

async function whatsappSession() {
  const [row] = await db
    .select({ status: whatsappSessions.status, phoneNumber: whatsappSessions.phoneNumber })
    .from(whatsappSessions)
    .where(eq(whatsappSessions.sessionKey, DEFAULT_SESSION_KEY))
    .limit(1)
  return row ?? { status: 'disconnected' as const, phoneNumber: null }
}

async function readDesk(): Promise<AdminDeskDto> {
  await expireStaleItems()
  const now = Date.now()
  const day = today()
  const [year, month] = day.split('-').map(Number) as [number, number]
  const keys = Array.from({ length: 12 }, (_, at) => new Date(Date.UTC(year, month - 12 + at, 1)).toISOString().slice(0, 7))
  const [planRows, itemRows, partnerRows, queue, threads, wa, activity] = await Promise.all([
    db.select().from(plans).orderBy(asc(plans.startDate)),
    db.select({ item: planItems, planStatus: plans.status, startDate: plans.startDate }).from(planItems).innerJoin(plans, eq(planItems.planId, plans.id)).where(ne(plans.status, 'cancelled')),
    db.select({ active: partners.active, details: partners.details }).from(partners),
    db.select({ status: whatsappOutbox.status, value: count() }).from(whatsappOutbox).groupBy(whatsappOutbox.status),
    listThreads(),
    whatsappSession(),
    listActivity(8),
  ])
  const states: AdminDeskDto['states'] = { proposed: 0, sent: 0, offered: 0, accepted: 0, declined: 0, expired: 0 }
  const months = new Map(keys.map((key) => [key, { month: key, requests: 0, confirmedCents: 0 }]))
  const toSend = new Set<string>()
  let late = 0
  for (const { item, planStatus, startDate } of itemRows) {
    const offered = item.status === 'sent' && item.offeredPriceCents !== null
    states[offered ? 'offered' : item.status] += 1
    if (item.status === 'sent' && !offered && item.sentAt && now - item.sentAt.getTime() > LATE_MS) late += 1
    if (item.status === 'proposed' && !['draft', 'expired'].includes(planStatus) && startDate >= day) toSend.add(item.planId)
    const at = item.status === 'accepted' && item.answeredAt ? months.get(item.answeredAt.toISOString().slice(0, 7)) : undefined
    if (at) at.confirmedCents += worth(item)
  }
  let requests7 = 0
  let requestsBefore = 0
  for (const plan of planRows) {
    const age = now - plan.createdAt.getTime()
    if (age < 7 * 24 * HOUR) requests7 += 1
    else if (age < 14 * 24 * HOUR) requestsBefore += 1
    const at = months.get(plan.createdAt.toISOString().slice(0, 7))
    if (at) at.requests += 1
  }
  const inLine = (status: string) => Number(queue.find((row) => row.status === status)?.value ?? 0)
  return {
    todo: {
      partners: partnerRows.filter((row) => !row.active && row.details?.setup?.done === false).length,
      toSend: toSend.size,
      waiting: states.sent,
      late,
      offers: states.offered,
      unanswered: threads.filter((thread) => thread.lastAuthor === 'traveller').length,
      failed: inLine('failed'),
      queued: inLine('pending') + inLine('sending'),
    },
    whatsapp: wa.status,
    requests7,
    requestsBefore,
    months: [...months.values()],
    states,
    arrivals: planRows
      .filter((plan) => plan.startDate >= day && !['cancelled', 'draft', 'expired'].includes(plan.status))
      .slice(0, 6)
      .map((plan) => ({ planId: plan.id, travellerName: plan.travellerName, city: plan.city, startDate: plan.startDate, nights: plan.nights, people: plan.people, status: plan.status })),
    activity,
  }
}

async function readFinance(asked: number | null): Promise<AdminFinanceDto> {
  const rows = await db
    .select({ item: planItems, startDate: plans.startDate, partner: { id: partners.id, name: partners.name, type: partners.type, city: partners.city } })
    .from(planItems)
    .innerJoin(plans, eq(planItems.planId, plans.id))
    .innerJoin(partners, eq(planItems.partnerId, partners.id))
    .where(and(eq(planItems.status, 'accepted'), ne(plans.status, 'cancelled')))
  const thisYear = Number(today().slice(0, 4))
  const years = [...new Set([thisYear, ...rows.map((row) => Number(row.startDate.slice(0, 4)))])].sort((a, b) => b - a)
  const year = asked && years.includes(asked) ? asked : thisYear
  const months = Array.from({ length: 12 }, (_, at) => ({ month: `${year}-${String(at + 1).padStart(2, '0')}`, bookings: 0, confirmedCents: 0, feeCents: 0 }))
  const byPartner = new Map<string, AdminFinanceDto['partners'][number]>()
  for (const { item, startDate, partner } of rows) {
    if (Number(startDate.slice(0, 4)) !== year) continue
    const line = months[Number(startDate.slice(5, 7)) - 1]!
    const his = byPartner.get(partner.id) ?? { partnerId: partner.id, name: partner.name, type: partner.type as ServiceType, city: partner.city, bookings: 0, confirmedCents: 0, feeCents: 0 }
    byPartner.set(partner.id, his)
    for (const sum of [line, his]) {
      sum.bookings += 1
      sum.confirmedCents += worth(item)
      sum.feeCents += feeOn(worth(item))
    }
  }
  return { year, years, feeRate: SERVICE_FEE_RATE, months, partners: [...byPartner.values()].sort((a, b) => b.confirmedCents - a.confirmedCents) }
}

async function listQueue(): Promise<AdminQueueDto[]> {
  const rows = await db
    .select({ line: whatsappOutbox, partner: partners.name })
    .from(whatsappOutbox)
    .leftJoin(partners, eq(whatsappOutbox.partnerId, partners.id))
    .orderBy(desc(whatsappOutbox.createdAt))
    .limit(200)
  return rows.map(({ line, partner }) => ({
    id: line.id,
    toNumber: line.toNumber,
    message: line.message,
    kind: line.kind,
    status: line.status,
    attempts: line.attempts,
    notBefore: line.notBefore.toISOString(),
    error: line.error,
    planId: line.planId,
    partnerName: partner,
    createdAt: line.createdAt.toISOString(),
    sentAt: iso(line.sentAt),
  }))
}

/** The admin's own tools, beside the lists of admin/index.ts and operations/index.ts. */
export async function adminHubModule(app: FastifyInstance): Promise<void> {
  app.get('/admin/desk', { preHandler: guard('GET /v1/admin/desk') }, readDesk)

  /* ---------- Bookings ---------- */
  app.get('/admin/bookings', { preHandler: guard('GET /v1/admin/bookings') }, async (request) => {
    const { plan } = z.object({ plan: z.string().uuid().optional() }).parse(request.query)
    await expireStaleItems()
    return listBookings(plan ? eq(planItems.planId, plan) : undefined)
  })

  app.post('/admin/bookings/:id', { preHandler: guard('POST /v1/admin/bookings/:id') }, async (request) => {
    const input = bookingActionSchema.parse(request.body)
    const [item] = await db.select().from(planItems).where(eq(planItems.id, idOf(request))).limit(1)
    if (!item) throw httpError(404, 'NotFound', 'Booking not found.')
    const plan = await getPlanRow(item.planId)
    request.about = plan?.travellerName ?? null
    if (!plan || plan.status === 'cancelled') throw httpError(409, 'Conflict', 'This trip is cancelled.')
    const needs = (...states: (typeof item.status)[]) => {
      if (!states.includes(item.status)) throw httpError(409, 'Conflict', 'This booking has changed in the meantime. Refresh the page.')
    }
    if (input.action === 'send') {
      needs('proposed')
      const asked = await sendPlan(plan.id, [item.partnerId])
      void notifyPlanConfirmed(plan.id, request.ip, asked)
    } else if (input.action === 'remind') {
      needs('sent')
      await remindPartner(item)
    } else if (input.action === 'replace') {
      needs('declined', 'expired')
      const other = await proposeReplacement(item)
      if (!other) throw httpError(409, 'Conflict', 'No other service of this kind is free in this city.')
      void notifySuggestion(plan.id, other.id)
    } else {
      needs('sent')
      const done = input.action === 'accept' ? await answerWithPrice(item, input.priceCents) : await declineItem(item.id, input.reason)
      if (!done) throw httpError(409, 'Conflict', 'This booking has changed in the meantime. Refresh the page.')
      // Answered in his name, so he has to know. Another price is only an offer: he hears when it is accepted.
      if (done !== 'offered') void tellPartners([item.id], done === 'accepted' ? 'acceptedForYou' : 'declinedForYou')
    }
    return listBookings(eq(planItems.planId, plan.id))
  })

  app.get('/admin/threads', { preHandler: guard('GET /v1/admin/threads') }, listThreads)

  /** Gone for good, so only a trip that nobody counts on: cancelled first when partners have said yes. */
  app.delete('/admin/plans/:id', { preHandler: guard('DELETE /v1/admin/plans/:id') }, async (request) => {
    const plan = await getPlanRow(idOf(request))
    if (!plan) throw httpError(404, 'NotFound', 'Plan not found.')
    const [held] = await db.select({ value: count() }).from(planItems).where(and(eq(planItems.planId, plan.id), inArray(planItems.status, ['sent', 'accepted'])))
    if (plan.status !== 'cancelled' && Number(held?.value ?? 0) > 0) throw httpError(409, 'Conflict', 'Cancel this trip first: partners are waiting for it.')
    request.about = plan.travellerName
    // After a cancellation only the news of it is left in line, and that still has to arrive.
    if (plan.status !== 'cancelled') await db.delete(whatsappOutbox).where(and(eq(whatsappOutbox.planId, plan.id), eq(whatsappOutbox.status, 'pending')))
    await db.delete(plans).where(eq(plans.id, plan.id))
    return { ok: true }
  })

  /* ---------- Partners and what they offer ---------- */
  app.get('/admin/partners/:id', { preHandler: guard('GET /v1/admin/partners/:id') }, async (request): Promise<AdminPartnerFileDto> => {
    const [row] = await db.select({ partner: partners, user: users }).from(partners).leftJoin(users, eq(partners.userId, users.id)).where(eq(partners.id, idOf(request))).limit(1)
    if (!row) throw httpError(404, 'NotFound', 'Partner not found.')
    const { partner, user } = row
    const [bookings, blocks, his] = await Promise.all([listBookings(eq(planItems.partnerId, partner.id)), listBlocks(partner.id), listReviews(eq(reviews.partnerId, partner.id))])
    const times = bookings.filter((one) => one.sentAt && one.answeredAt && ['accepted', 'declined'].includes(one.status)).map((one) => Date.parse(one.answeredAt!) - Date.parse(one.sentAt!))
    return {
      account: user ? { id: user.id, email: user.email, active: user.active, lastLoginAt: iso(user.lastLoginAt) } : null,
      bookings,
      blocks,
      reviews: his,
      answerHours: times.length > 0 ? Math.round((times.reduce((sum, time) => sum + time, 0) / times.length / HOUR) * 10) / 10 : null,
    }
  })

  /** Refuses a registration, or removes a company that never had a booking, with its services and its account. */
  app.delete('/admin/partners/:id', { preHandler: guard('DELETE /v1/admin/partners/:id') }, async (request) => {
    const [partner] = await db.select().from(partners).where(eq(partners.id, idOf(request))).limit(1)
    if (!partner) throw httpError(404, 'NotFound', 'Partner not found.')
    const [used] = await db.select({ id: planItems.id }).from(planItems).where(eq(planItems.partnerId, partner.id)).limit(1)
    if (used) throw httpError(409, 'Conflict', 'This partner has bookings. Deactivate it instead, so the trips keep their history.')
    request.about = partner.name
    await db.transaction(async (tx) => {
      await tx.delete(partners).where(eq(partners.id, partner.id))
      if (partner.userId) await tx.delete(users).where(and(eq(users.id, partner.userId), eq(users.role, 'partner')))
    })
    return { ok: true }
  })

  app.post('/admin/services', { preHandler: guard('POST /v1/admin/services') }, async (request, reply) => {
    const { partnerId, ...sent } = adminServiceSchema.parse(request.body)
    const [partner] = await db.select().from(partners).where(eq(partners.id, partnerId)).limit(1)
    if (!partner) throw httpError(404, 'NotFound', 'Partner not found.')
    if (moduleOf(partner) === 'driver') throw httpError(409, 'Conflict', 'The rides of a driver come from his tariff.')
    await assertKnownInterests(sent.interests)
    const input = { ...sent, ...shapeOffer(partner, { ...sent, type: partner.type }) }
    await assertKnownCity(input.city)
    const id = randomUUID()
    // A new service starts from the partner's default interests; the service's own value wins once set.
    await db.insert(services).values({ ...input, id, partnerId, interests: input.interests ?? partner.defaultInterests ?? [] })
    request.about = input.title
    const [row] = await db.select().from(services).where(eq(services.id, id)).limit(1)
    return reply.status(201).send(serializeService(row!))
  })

  // As for the partner himself: a service that is part of a trip is only taken off the list.
  app.delete('/admin/services/:id', { preHandler: guard('DELETE /v1/admin/services/:id') }, async (request) => {
    const [service] = await db.select().from(services).where(eq(services.id, idOf(request))).limit(1)
    if (!service) throw httpError(404, 'NotFound', 'Service not found.')
    request.about = service.title
    const [used] = await db.select({ id: planItems.id }).from(planItems).where(eq(planItems.serviceId, service.id)).limit(1)
    if (used) await db.update(services).set({ active: false }).where(eq(services.id, service.id))
    else await db.delete(services).where(eq(services.id, service.id))
    return { ok: true, deleted: !used }
  })

  app.get('/admin/rentals', { preHandler: guard('GET /v1/admin/rentals') }, async (): Promise<AdminRentalDto[]> => {
    const rows = await db
      .select({ rental: rentals, car: services.title, partner: partners.name, city: partners.city })
      .from(rentals)
      .innerJoin(services, eq(rentals.serviceId, services.id))
      .innerJoin(partners, eq(rentals.partnerId, partners.id))
      .orderBy(desc(rentals.startAt))
      .limit(500)
    return rows.map(({ rental, car, partner, city }) => ({
      id: rental.id,
      partnerId: rental.partnerId,
      partnerName: partner,
      city,
      car,
      clientName: rental.clientName,
      clientPhone: rental.clientPhone,
      startAt: rental.startAt,
      endAt: rental.endAt,
      status: rental.status,
      totalCents: rental.totalCents,
      depositCents: rental.depositCents,
      depositBack: rental.depositBack,
    }))
  })

  /* ---------- Accounts ---------- */
  app.post('/admin/users/:id/sign-out', { preHandler: guard('POST /v1/admin/users/:id/sign-out') }, async (request) => {
    if (idOf(request) === request.user!.id) throw httpError(409, 'Conflict', 'Use the account page to sign out your own devices.')
    await revokeAllSessions(idOf(request))
    return { ok: true }
  })

  app.delete('/admin/users/:id', { preHandler: guard('DELETE /v1/admin/users/:id') }, async (request) => {
    const id = idOf(request)
    if (id === request.user!.id) throw httpError(409, 'Conflict', 'You cannot delete your own account.')
    const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1)
    if (!user) throw httpError(404, 'NotFound', 'Account not found.')
    // Deleting the account deletes his company with it.
    const [used] = await db.select({ id: planItems.id }).from(planItems).innerJoin(partners, eq(planItems.partnerId, partners.id)).where(eq(partners.userId, id)).limit(1)
    if (used) throw httpError(409, 'Conflict', 'This partner has bookings. Block the account instead, so the trips keep their history.')
    request.about = user.name
    await db.delete(users).where(eq(users.id, id))
    return { ok: true }
  })

  /* ---------- Money, WhatsApp queue, log, system ---------- */
  app.get('/admin/finance', { preHandler: guard('GET /v1/admin/finance') }, async (request) => readFinance(Number((request.query as { year?: string }).year) || null))

  app.get('/admin/queue', { preHandler: guard('GET /v1/admin/queue') }, listQueue)
  app.post('/admin/queue/:id/retry', { preHandler: guard('POST /v1/admin/queue/:id/retry') }, async (request) => {
    const [result] = await db
      .update(whatsappOutbox)
      .set({ status: 'pending', attempts: 0, notBefore: new Date(), error: null })
      .where(and(eq(whatsappOutbox.id, idOf(request)), inArray(whatsappOutbox.status, ['failed', 'pending'])))
    if (!result.affectedRows) throw httpError(409, 'Conflict', 'This message has already left.')
    return listQueue()
  })
  app.delete('/admin/queue/:id', { preHandler: guard('DELETE /v1/admin/queue/:id') }, async (request) => {
    const [result] = await db.delete(whatsappOutbox).where(and(eq(whatsappOutbox.id, idOf(request)), inArray(whatsappOutbox.status, ['failed', 'pending'])))
    if (!result.affectedRows) throw httpError(409, 'Conflict', 'This message has already left.')
    return listQueue()
  })

  app.get('/admin/activity', { preHandler: guard('GET /v1/admin/activity') }, async () => listActivity(200))

  app.get('/admin/system', { preHandler: guard('GET /v1/admin/system') }, async (): Promise<AdminSystemDto> => {
    const before = performance.now()
    await db.execute(sql`select 1`)
    const databaseMs = Math.max(1, Math.round(performance.now() - before))
    const midnight = new Date(`${today()}T00:00:00Z`)
    const total = async (query: Promise<{ value: number }[]>) => Number((await query)[0]?.value ?? 0)
    const [roles, wa, key, pending, failed, sentToday, businesses, offers, trips, bookings, reviewCount, live] = await Promise.all([
      db.select({ role: users.role, value: count() }).from(users).groupBy(users.role),
      whatsappSession(),
      getGeocoderKeyState(),
      total(db.select({ value: count() }).from(whatsappOutbox).where(inArray(whatsappOutbox.status, ['pending', 'sending']))),
      total(db.select({ value: count() }).from(whatsappOutbox).where(eq(whatsappOutbox.status, 'failed'))),
      total(db.select({ value: count() }).from(whatsappOutbox).where(and(isNotNull(whatsappOutbox.sentAt), gte(whatsappOutbox.sentAt, midnight)))),
      total(db.select({ value: count() }).from(partners)),
      total(db.select({ value: count() }).from(services)),
      total(db.select({ value: count() }).from(plans)),
      total(db.select({ value: count() }).from(planItems)),
      total(db.select({ value: count() }).from(reviews)),
      total(db.select({ value: count() }).from(sessions).where(gt(sessions.expiresAt, new Date()))),
    ])
    const having = (role: string) => Number(roles.find((row) => row.role === role)?.value ?? 0)
    const websiteUrl = publicWebOrigin()
    return {
      startedAt: startedAt.toISOString(),
      node: process.version,
      databaseMs,
      websiteUrl,
      websitePublic: !/^https?:\/\/(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(websiteUrl),
      whatsapp: wa.status,
      whatsappNumber: wa.phoneNumber,
      queue: { pending, failed, sentToday },
      placesKey: key.configured,
      counts: { travellers: having('traveller'), partners: having('partner'), admins: having('admin'), businesses, services: offers, trips, bookings, reviews: reviewCount, sessions: live },
    }
  })
}
