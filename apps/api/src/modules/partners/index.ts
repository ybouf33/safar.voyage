import { randomUUID } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import {
  acceptItemSchema,
  declineItemSchema,
  partnerApplicationSchema,
  partnerProfileSchema,
  serviceInputSchema,
} from '@safar/shared'
import type { PartnerRow as PartnerTableRow } from '../../db/schema.js'
import { db } from '../../db/index.js'
import { partners, planItems, plans, services } from '../../db/schema.js'
import { assertKnownCity } from '../../lib/city.js'
import { guard } from '../../plugins/auth-guard.js'
import { acceptItem, declineItem, expireStaleItems } from '../plans/planner.js'
import { serializeItem, serializePlan, serializeService } from '../serialize.js'

function serializePartner(row: PartnerTableRow) {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    type: row.type,
    city: row.city,
    phone: row.phone,
    whatsapp: row.whatsapp,
    notes: row.notes,
    active: row.active,
    responseTargetHours: row.responseTargetHours,
  }
}

async function getPartner(request: FastifyRequest): Promise<PartnerTableRow | undefined> {
  const rows = await db.select().from(partners).where(eq(partners.userId, request.user!.id)).limit(1)
  return rows[0]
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
  // Public: the landing page "Become a partner" form. Stores an inactive partner row with no account.
  // Nothing is listed publicly and no login exists until an admin reviews the application.
  app.post('/partners/apply', async (request, reply) => {
    const input = partnerApplicationSchema.parse(request.body)
    await assertKnownCity(input.city)
    const noteLines = [input.notes?.trim() || null, input.email ? `Email: ${input.email}` : null].filter(Boolean)
    const partnerId = randomUUID()
    await db.insert(partners).values({
      id: partnerId,
      userId: null,
      name: input.name,
      type: input.type,
      city: input.city,
      phone: input.phone,
      whatsapp: input.whatsapp?.trim() || input.phone,
      notes: noteLines.length > 0 ? noteLines.join('\n') : null,
      active: false,
    })
    return reply.status(201).send({ ok: true, id: partnerId })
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
      await assertKnownCity(input.city)
      const partnerId = randomUUID()
      await db.insert(partners).values({ ...input, id: partnerId, userId: request.user!.id, notes: input.notes ?? null, active: false })
      const created = await db.select().from(partners).where(eq(partners.id, partnerId)).limit(1)
      return serializePartner(created[0]!)
    }
    const partner = existing ?? (await requirePartner(request, reply))
    if (!partner) return
    await assertKnownCity(input.city, partner.city)
    await db
      .update(partners)
      .set({
        name: input.name,
        type: input.type,
        city: input.city,
        phone: input.phone,
        whatsapp: input.whatsapp,
        notes: input.notes ?? null,
        responseTargetHours: input.responseTargetHours,
      })
      .where(eq(partners.id, partner.id))
    const updated = await db.select().from(partners).where(eq(partners.id, partner.id)).limit(1)
    return serializePartner(updated[0]!)
  })

  app.get('/partners/me/services', { preHandler: guard('GET /v1/partners/me/services') }, async (request, reply) => {
    const partner = await requirePartner(request, reply)
    if (!partner) return
    const rows = await db.select().from(services).where(eq(services.partnerId, partner.id))
    return rows.map(serializeService)
  })

  app.post('/partners/me/services', { preHandler: guard('POST /v1/partners/me/services') }, async (request, reply) => {
    const input = serviceInputSchema.parse(request.body)
    const partner = await requirePartner(request, reply)
    if (!partner) return
    await assertKnownCity(input.city)
    const serviceId = randomUUID()
    await db.insert(services).values({ id: serviceId, ...input, partnerId: partner.id, description: input.description ?? null })
    const inserted = await db.select().from(services).where(eq(services.id, serviceId)).limit(1)
    return reply.status(201).send(serializeService(inserted[0]!))
  })

  app.patch('/partners/me/services/:id', { preHandler: guard('PATCH /v1/partners/me/services/:id') }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const input = serviceInputSchema.partial().parse(request.body)
    const partner = await requirePartner(request, reply)
    if (!partner) return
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
      .where(eq(planItems.partnerId, partner.id))
      .orderBy(planItems.sentAt)

    return rows.map((row) => ({
      item: serializeItem(row.item, row.service),
      plan: serializePlan(row.plan),
      service: serializeService(row.service),
    }))
  })

  app.post('/partners/me/items/:id/accept', { preHandler: guard('POST /v1/partners/me/items/:id/accept') }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const input = acceptItemSchema.parse(request.body)
    const partner = await requirePartner(request, reply)
    if (!partner) return
    const item = await acceptItem(id, input.confirmedPriceCents, input.message)
    if (!item || item.partnerId !== partner.id) {
      return reply.status(404).send({ error: 'NotFound', message: 'Sent item not found.' })
    }
    return reply.send({ ok: true, itemId: id })
  })

  app.post('/partners/me/items/:id/decline', { preHandler: guard('POST /v1/partners/me/items/:id/decline') }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const input = declineItemSchema.parse(request.body)
    const partner = await requirePartner(request, reply)
    if (!partner) return
    const item = await declineItem(id, input.reason)
    if (!item || item.partnerId !== partner.id) {
      return reply.status(404).send({ error: 'NotFound', message: 'Sent item not found.' })
    }
    return reply.send({ ok: true, itemId: id })
  })
}
