import { randomUUID } from 'node:crypto'
import { and, eq, ne } from 'drizzle-orm'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import {
  acceptItemSchema,
  applicationLinkSchema,
  declineItemSchema,
  NEW_SETUP,
  partnerApplicationSchema,
  partnerProfileSchema,
  serviceInputSchema,
  type ApplicationDto,
} from '@safar/shared'
import type { PartnerRow as PartnerTableRow } from '../../db/schema.js'
import { db } from '../../db/index.js'
import { partners, planItems, plans, services, users } from '../../db/schema.js'
import { assertKnownCity } from '../../lib/city.js'
import { guard } from '../../plugins/auth-guard.js'
import { allowPerHour } from '../../plugins/rate-limit.js'
import { applicationOf, dropInvites, invitePartner, ticketFor } from '../partner/invite.js'
import { answerWithPrice } from '../plans/changes.js'
import { declineItem, expireStaleItems } from '../plans/planner.js'
import { assertKind, assertSameBusiness, newBusiness, serializePartner, shapeOffer, syncDriver, syncPlace } from '../partner/own.js'
import { serializeItem, serializePlan, serializeService, toPartnerPlan } from '../serialize.js'
import { detailsInEuros, inEuros } from '../currency/quotes.js'

async function getPartner(request: FastifyRequest): Promise<PartnerTableRow | undefined> {
  const rows = await db.select().from(partners).where(eq(partners.userId, request.user!.id)).limit(1)
  return rows[0]
}

/** Looked up with its owner, so nobody answers for another partner. */
async function ownItem(partnerId: string, itemId: string) {
  const [item] = await db.select().from(planItems).where(and(eq(planItems.id, itemId), eq(planItems.partnerId, partnerId))).limit(1)
  return item
}

async function requirePartner(request: FastifyRequest, reply: FastifyReply) {
  const partner = await getPartner(request)
  if (!partner) {
    await reply.status(404).send({ error: 'NotFound', message: 'No partner profile for this account.' })
    return undefined
  }
  return partner
}

export async function partnersModule(app: FastifyInstance): Promise<void> {
  // Public: "Become a partner", on the landing page and at the partner sign-up. Stores a business that
  // waits for an admin, and sends the link to its account to his WhatsApp. Nothing is offered to
  // travellers before the approval.
  app.post('/partners/apply', async (request, reply) => {
    const { ticket, locale, ...input } = partnerApplicationSchema.parse(request.body)
    const business = await newBusiness(input)
    business.details = await detailsInEuros({ ...business.details, locale })
    const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.email, input.email)).limit(1)
    if (taken) return reply.status(409).send({ error: 'Conflict', message: 'Email already registered.' })
    if (!allowPerHour(`apply-ip:${request.ip}`, 20) || !allowPerHour(`apply-to:${input.phone}`, 10)) {
      return reply.status(429).send({ error: 'TooManyRequests', message: 'Too many tries. Try again in an hour.' })
    }

    // Sent again to correct it: the same application, as long as nobody has approved it.
    const before = ticket ? await applicationOf(ticket) : undefined
    const id = before && !before.active ? before.id : business.id
    if (before && id === before.id) {
      if (before.phone !== business.phone || before.details?.email !== input.email) await dropInvites(id)
      await db.update(partners).set({ ...business, id }).where(eq(partners.id, id))
    } else {
      await db.insert(partners).values(business)
    }
    const invite = await invitePartner({ ...business, id }, locale)
    const answer: ApplicationDto = { ok: true, ticket: ticketFor(id), phone: business.phone, link: invite.link, sent: invite.sent, reason: invite.reason ?? undefined }
    return reply.status(201).send(answer)
  })

  app.post('/partners/apply/link', async (request, reply) => {
    const { ticket, locale } = applicationLinkSchema.parse(request.body)
    const application = await applicationOf(ticket)
    if (!application) return reply.status(404).send({ error: 'NotFound', message: 'This account is already open. Sign in with your email.' })
    const invite = await invitePartner(application, locale)
    // The truth about the send: the page must not say it is on its way when it is not.
    return { ok: true, link: invite.link, sent: invite.sent, reason: invite.reason ?? undefined }
  })

  app.get('/partners/me', { preHandler: guard('GET /v1/partners/me') }, async (request, reply) => {
    const partner = await requirePartner(request, reply)
    if (!partner) return
    return serializePartner(partner)
  })

  app.patch('/partners/me', { preHandler: guard('PATCH /v1/partners/me') }, async (request, reply) => {
    const input = partnerProfileSchema.parse(request.body)
    const existing = await getPartner(request)
    // First save of a self-registered partner: the company waits for an admin to activate it.
    if (!existing && request.user!.role === 'partner') {
      assertKind(input.type, input.kind)
      await assertKnownCity(input.city)
      const partnerId = randomUUID()
      await db.insert(partners).values({ ...input, id: partnerId, userId: request.user!.id, notes: input.notes ?? null, details: { setup: NEW_SETUP }, active: false })
      const created = await db.select().from(partners).where(eq(partners.id, partnerId)).limit(1)
      return serializePartner(created[0]!)
    }
    const partner = existing ?? (await requirePartner(request, reply))
    if (!partner) return
    assertSameBusiness(partner, input.type, input.kind)
    await assertKnownCity(input.city, partner.city)
    await db
      .update(partners)
      .set({
        name: input.name,
        kind: partner.kind ?? input.kind ?? null,
        city: input.city,
        phone: input.phone,
        whatsapp: input.whatsapp,
        notes: input.notes ?? null,
        responseTargetHours: input.responseTargetHours,
      })
      .where(eq(partners.id, partner.id))
    const updated = await db.select().from(partners).where(eq(partners.id, partner.id)).limit(1)
    // His rides are offered from the city he works in.
    await syncDriver(updated[0]!)
    if (partner.city !== input.city) await syncPlace(updated[0]!)
    return serializePartner(updated[0]!)
  })

  app.get('/partners/me/services', { preHandler: guard('GET /v1/partners/me/services') }, async (request, reply) => {
    const partner = await requirePartner(request, reply)
    if (!partner) return
    const rows = await db.select().from(services).where(eq(services.partnerId, partner.id))
    return rows.map(serializeService)
  })

  app.post('/partners/me/services', { preHandler: guard('POST /v1/partners/me/services') }, async (request, reply) => {
    const sent = serviceInputSchema.parse(request.body)
    const partner = await requirePartner(request, reply)
    if (!partner) return
    const input = await inEuros({ ...sent, ...shapeOffer(partner, sent) })
    await assertKnownCity(input.city)
    const serviceId = randomUUID()
    await db.insert(services).values({ id: serviceId, ...input, partnerId: partner.id, description: input.description ?? null })
    const inserted = await db.select().from(services).where(eq(services.id, serviceId)).limit(1)
    return reply.status(201).send(serializeService(inserted[0]!))
  })

  app.patch('/partners/me/services/:id', { preHandler: guard('PATCH /v1/partners/me/services/:id') }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const { type: _type, details: _details, ...sent } = serviceInputSchema.partial().parse(request.body)
    const partner = await requirePartner(request, reply)
    if (!partner) return
    const [before] = await db.select().from(services).where(and(eq(services.id, id), eq(services.partnerId, partner.id))).limit(1)
    if (!before) return reply.status(404).send({ error: 'NotFound', message: 'Service not found.' })
    const input = await inEuros(sent, before)
    if (input.city !== undefined) await assertKnownCity(input.city)
    await db
      .update(services)
      .set(input)
      .where(and(eq(services.id, id), eq(services.partnerId, partner.id)))
    const updated = await db
      .select()
      .from(services)
      .where(and(eq(services.id, id), eq(services.partnerId, partner.id)))
      .limit(1)
    if (!updated[0]) return reply.status(404).send({ error: 'NotFound', message: 'Service not found.' })
    return serializeService(updated[0])
  })

  app.get('/partners/me/inbox', { preHandler: guard('GET /v1/partners/me/inbox') }, async (request, reply) => {
    const partner = await requirePartner(request, reply)
    if (!partner) return
    await expireStaleItems()

    const rows = await db
      .select({ item: planItems, plan: plans, service: services })
      .from(planItems)
      .innerJoin(plans, eq(planItems.planId, plans.id))
      .innerJoin(services, eq(planItems.serviceId, services.id))
      .where(and(eq(planItems.partnerId, partner.id), ne(planItems.status, 'proposed')))
      .orderBy(planItems.sentAt)

    return rows.map((row) => ({
      item: serializeItem(row.item, row.service),
      plan: toPartnerPlan(serializePlan(row.plan)),
      service: serializeService(row.service),
    }))
  })

  app.post('/partners/me/items/:id/accept', { preHandler: guard('POST /v1/partners/me/items/:id/accept') }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const input = acceptItemSchema.parse(request.body)
    const partner = await requirePartner(request, reply)
    if (!partner) return
    const item = await ownItem(partner.id, id)
    const state = item ? await answerWithPrice(item, input.confirmedPriceCents, input.message) : null
    if (!state) return reply.status(404).send({ error: 'NotFound', message: 'Sent item not found.' })
    return reply.send({ ok: true, itemId: id, state })
  })

  app.post('/partners/me/items/:id/decline', { preHandler: guard('POST /v1/partners/me/items/:id/decline') }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const input = declineItemSchema.parse(request.body)
    const partner = await requirePartner(request, reply)
    if (!partner) return
    const item = (await ownItem(partner.id, id)) ? await declineItem(id, input.reason) : undefined
    if (!item) {
      return reply.status(404).send({ error: 'NotFound', message: 'Sent item not found.' })
    }
    return reply.send({ ok: true, itemId: id })
  })
}
