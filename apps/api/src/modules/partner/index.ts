import { tellPartners } from './notify.js'
import { randomUUID } from 'node:crypto'
import { and, desc, eq, ne } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import {
  acceptItemSchema,
  changeItemSchema,
  declineItemSchema,
  partnerItemsQuerySchema,
  serviceInputSchema,
} from '@safar/shared'
import type { ServiceInput } from '@safar/shared'
import { db } from '../../db/index.js'
import { planItems, plans, services } from '../../db/schema.js'
import { assertKnownCity } from '../../lib/city.js'
import { httpError } from '../../lib/http-error.js'
import { guard } from '../../plugins/auth-guard.js'
import { answerWithPrice, changeOptions, proposeChange } from '../plans/changes.js'
import { declineItem, expireStaleItems } from '../plans/planner.js'
import { serializeService } from '../serialize.js'
import { partnerFor, shapeOffer } from './own.js'
import { partnerRowsOf } from './rows.js'
import { partnerModulesModule } from './rentals.js'
import { inEuros } from '../currency/quotes.js'

const NEW_ITEM_WINDOW_MS = 24 * 60 * 60 * 1000

async function ownItem(partnerId: string, itemId: string) {
  const found = await db.select().from(planItems).where(eq(planItems.id, itemId)).limit(1)
  const item = found[0]
  // An item that belongs to another partner (or does not exist) is reported as not found.
  if (!item || item.partnerId !== partnerId) throw httpError(404, 'NotFound', 'Item not found.')
  return item
}

export async function partnerModule(app: FastifyInstance): Promise<void> {
  await partnerModulesModule(app)

  app.get('/partner/summary', { preHandler: guard('GET /v1/partner/summary') }, async (request) => {
    const partner = await partnerFor(request)
    await expireStaleItems()

    const rows = await db.select().from(planItems).where(eq(planItems.partnerId, partner.id))
    const now = Date.now()

    const answered = rows.filter(
      (item) => (item.status === 'accepted' || item.status === 'declined') && item.sentAt && item.answeredAt,
    )
    const responseMinutes = answered.map(
      (item) => (item.answeredAt!.getTime() - item.sentAt!.getTime()) / 60_000,
    )
    const averageResponseMinutes =
      responseMinutes.length > 0
        ? Math.round(responseMinutes.reduce((sum, value) => sum + value, 0) / responseMinutes.length)
        : 0

    return {
      // Items that reached this partner in the last 24 hours (whatever their current status).
      newItems: rows.filter((item) => item.sentAt && now - item.sentAt.getTime() <= NEW_ITEM_WINDOW_MS).length,
      awaitingAnswer: rows.filter((item) => item.status === 'sent' && item.offeredPriceCents === null).length,
      accepted: rows.filter((item) => item.status === 'accepted').length,
      declined: rows.filter((item) => item.status === 'declined').length,
      averageResponseMinutes,
    }
  })

  app.get('/partner/items', { preHandler: guard('GET /v1/partner/items') }, async (request) => {
    const partner = await partnerFor(request)
    const query = partnerItemsQuerySchema.parse(request.query)
    await expireStaleItems()

    // A request is his once the traveller has sent it; before that it is only a plan being made.
    const conditions = [eq(planItems.partnerId, partner.id), ne(planItems.status, 'proposed')]
    if (query.status) conditions.push(eq(planItems.status, query.status))

    const rows = await db
      .select({ item: planItems, plan: plans, service: services })
      .from(planItems)
      .innerJoin(plans, eq(planItems.planId, plans.id))
      .innerJoin(services, eq(planItems.serviceId, services.id))
      .where(and(...conditions))
      .orderBy(desc(planItems.sentAt))

    return partnerRowsOf(rows)
  })

  /** What he may propose instead of this request. */
  app.get('/partner/items/:id/options', { preHandler: guard('GET /v1/partner/items/:id/options') }, async (request) => {
    const partner = await partnerFor(request)
    return changeOptions(await ownItem(partner.id, (request.params as { id: string }).id))
  })

  app.post('/partner/items/:id/change', { preHandler: guard('POST /v1/partner/items/:id/change') }, async (request) => {
    const partner = await partnerFor(request)
    const item = await ownItem(partner.id, (request.params as { id: string }).id)
    const state = item.status === 'sent' ? await proposeChange(item, changeItemSchema.parse(request.body)) : null
    if (!state) throw httpError(409, 'Conflict', 'This item is not awaiting an answer.')
    return { ok: true, itemId: item.id, state }
  })

  app.post('/partner/items/:id/accept', { preHandler: guard('POST /v1/partner/items/:id/accept') }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const input = acceptItemSchema.parse(request.body)
    const partner = await partnerFor(request)
    const item = await ownItem(partner.id, id)
    if (item.status !== 'sent') {
      return reply.status(409).send({ error: 'Conflict', message: 'This item is not awaiting an answer.' })
    }

    const state = await answerWithPrice(item, input.confirmedPriceCents, input.message)
    if (!state) {
      return reply.status(409).send({ error: 'Conflict', message: 'This item is not awaiting an answer.' })
    }
    if (state === 'accepted') void tellPartners([id], 'confirmed')
    return reply.send({ ok: true, itemId: id, state })
  })

  app.post('/partner/items/:id/decline', { preHandler: guard('POST /v1/partner/items/:id/decline') }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const input = declineItemSchema.parse(request.body)
    const partner = await partnerFor(request)
    const item = await ownItem(partner.id, id)
    if (item.status !== 'sent') {
      return reply.status(409).send({ error: 'Conflict', message: 'This item is not awaiting an answer.' })
    }

    const updated = await declineItem(id, input.reason)
    if (!updated) {
      return reply.status(409).send({ error: 'Conflict', message: 'This item is not awaiting an answer.' })
    }
    return reply.send({ ok: true, itemId: id })
  })

  app.get('/partner/services', { preHandler: guard('GET /v1/partner/services') }, async (request) => {
    const partner = await partnerFor(request)
    const rows = await db.select().from(services).where(eq(services.partnerId, partner.id)).orderBy(desc(services.priceCents))
    return rows.map(serializeService)
  })

  app.post('/partner/services', { preHandler: guard('POST /v1/partner/services') }, async (request, reply) => {
    const sent = serviceInputSchema.parse(request.body)
    const partner = await partnerFor(request)
    const input = await inEuros({ ...sent, ...shapeOffer(partner, sent) })
    await assertKnownCity(input.city)
    const serviceId = randomUUID()
    await db.insert(services).values({
      id: serviceId,
      partnerId: partner.id,
      type: input.type,
      title: input.title,
      city: input.city,
      description: input.description ?? null,
      priceCents: input.priceCents,
      currency: input.currency,
      unit: input.unit,
      capacity: input.capacity,
      minNights: input.minNights,
      season: input.season,
      active: input.active,
      location: input.location ?? null,
      lat: input.lat ?? null,
      lon: input.lon ?? null,
      interests: input.interests ?? [],
      stayKind: input.type === 'stay' ? (input.stayKind ?? null) : null,
      level: input.level ?? null,
      details: input.details ?? null,
      imageUrl: input.imageUrl ?? null,
    })
    const inserted = await db.select().from(services).where(eq(services.id, serviceId)).limit(1)
    return reply.status(201).send(serializeService(inserted[0]!))
  })

  app.patch('/partner/services/:id', { preHandler: guard('PATCH /v1/partner/services/:id') }, async (request, reply) => {
    const { id } = request.params as { id: string }
    // The schema fills defaults for missing fields; keep only what was sent so other values are not reset.
    const sent = request.body as Record<string, unknown>
    const asked = Object.fromEntries(
      Object.entries(serviceInputSchema.partial().parse(sent)).filter(([key]) => key in sent),
    ) as Partial<ServiceInput>
    const partner = await partnerFor(request)
    const [before] = await db.select().from(services).where(and(eq(services.id, id), eq(services.partnerId, partner.id))).limit(1)
    if (!before) return reply.status(404).send({ error: 'NotFound', message: 'Service not found.' })
    // The offers made from a driver's tariff change with it; here they are only paused or resumed.
    const input: Partial<ServiceInput> = before.details?.ride ? { active: asked.active ?? before.active } : await inEuros(shapeOffer(partner, asked, before), before)
    if (input.city !== undefined) await assertKnownCity(input.city)
    await db
      .update(services)
      .set({
        title: input.title,
        city: input.city,
        description: input.description === undefined ? undefined : input.description ?? null,
        priceCents: input.priceCents,
        currency: input.currency,
        unit: input.unit,
        capacity: input.capacity,
        minNights: input.minNights,
        season: input.season,
        active: input.active,
        location: input.location,
        lat: input.lat,
        lon: input.lon,
        interests: input.interests,
        stayKind: input.stayKind,
        level: input.level,
        details: input.details,
        imageUrl: input.imageUrl,
      })
      .where(and(eq(services.id, id), eq(services.partnerId, partner.id)))
    const updated = await db
      .select()
      .from(services)
      .where(and(eq(services.id, id), eq(services.partnerId, partner.id)))
      .limit(1)
    if (!updated[0]) return reply.status(404).send({ error: 'NotFound', message: 'Service not found.' })
    return serializeService(updated[0])
  })

  // Services referenced by a plan item are deactivated instead of deleted, so plan history stays intact.
  app.delete('/partner/services/:id', { preHandler: guard('DELETE /v1/partner/services/:id') }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const partner = await partnerFor(request)
    const found = await db
      .select()
      .from(services)
      .where(and(eq(services.id, id), eq(services.partnerId, partner.id)))
      .limit(1)
    if (!found[0]) return reply.status(404).send({ error: 'NotFound', message: 'Service not found.' })

    const used = await db
      .select({ id: planItems.id })
      .from(planItems)
      .where(eq(planItems.serviceId, id))
      .limit(1)

    if (used[0]) {
      await db.update(services).set({ active: false }).where(eq(services.id, id))
      return reply.send({ ok: true, deactivated: true })
    }

    await db.delete(services).where(eq(services.id, id))
    return reply.send({ ok: true, deleted: true })
  })
}
