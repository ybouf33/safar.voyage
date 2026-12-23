import { eq } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { createPlanSchema, estimatePlanSchema, planLocaleSchema, updatePlanSchema } from '@safar/shared'
import { db } from '../../db/index.js'
import { planItems, plans, services } from '../../db/schema.js'
import { serializeEvent } from '../serialize.js'
import { authenticate } from '../../plugins/session.js'
import {
  acceptItem,
  addEvent,
  buildPlanResponse,
  cancelPlan,
  createPlan,
  declineItem,
  estimatePlan,
  getEvents,
  getPlanRow,
  recomputePlanStatus,
  sendPlan,
} from './planner.js'
import { notifyPlanConfirmed, notifyPlanCreated } from './notify.js'

export async function plansModule(app: FastifyInstance): Promise<void> {
  app.post('/plans', async (request, reply) => {
    const input = createPlanSchema.parse(request.body)
    // Optional account: a signed-in traveller gets the plan saved to their history.
    // No account is needed for this route and the plan stays reachable by its id and status link.
    const user = await authenticate(request)
    const ownerId = user?.role === 'traveller' ? user.id : null
    const plan = await createPlan(input, ownerId)
    void notifyPlanCreated(plan.id, request.ip)
    const response = await buildPlanResponse(plan.id)
    return reply.status(201).send(response)
  })

  // Reads the catalogue only; nothing is saved.
  app.post('/plans/estimate', async (request) => estimatePlan(estimatePlanSchema.parse(request.body)))

  app.get('/plans/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    const response = await buildPlanResponse(id)
    if (!response) return reply.status(404).send({ error: 'NotFound', message: 'Plan not found.' })
    return response
  })

  app.patch('/plans/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    const input = updatePlanSchema.parse(request.body)
    const plan = await getPlanRow(id)
    if (!plan) return reply.status(404).send({ error: 'NotFound', message: 'Plan not found.' })

    if (input.nights || input.people || input.budgetCents) {
      await db
        .update(plans)
        .set({
          nights: input.nights ?? plan.nights,
          people: input.people ?? plan.people,
          budgetCents: input.budgetCents ?? plan.budgetCents,
        })
        .where(eq(plans.id, id))
    }

    if (input.items) {
      const current = await db.select().from(planItems).where(eq(planItems.planId, id))
      const keepIds = new Set(input.items.map((item) => item.id))

      for (const item of current) {
        if (!keepIds.has(item.id)) {
          await db.delete(planItems).where(eq(planItems.id, item.id))
        }
      }

      for (const desired of input.items) {
        const found = await db.select().from(services).where(eq(services.id, desired.serviceId)).limit(1)
        const service = found[0]
        if (!service || service.city !== plan.city) {
          return reply
            .status(400)
            .send({ error: 'BadRequest', message: 'Service must be an active service in the plan city.' })
        }
        const existing = current.find((item) => item.id === desired.id)
        if (!existing) {
          return reply.status(400).send({ error: 'BadRequest', message: 'Unknown plan item.' })
        }
        const nights = input.nights ?? plan.nights
        const people = input.people ?? plan.people
        const quantity = service.unit === 'person' ? people : service.unit === 'night' ? nights : 1

        await db
          .update(planItems)
          .set({
            serviceId: service.id,
            partnerId: service.partnerId,
            quantity,
            unitPriceCents: service.priceCents,
            proposedTotalCents: service.priceCents === null ? null : service.priceCents * quantity,
          })
          .where(eq(planItems.id, desired.id))
      }
    }

    if (input.addItems && input.addItems.length > 0) {
      const nights = input.nights ?? plan.nights
      const people = input.people ?? plan.people
      for (const desired of input.addItems) {
        const found = await db.select().from(services).where(eq(services.id, desired.serviceId)).limit(1)
        const service = found[0]
        if (!service || !service.active || service.city !== plan.city) {
          return reply
            .status(400)
            .send({ error: 'BadRequest', message: 'Service must be an active service in the plan city.' })
        }
        const quantity = service.unit === 'person' ? people : service.unit === 'night' ? nights : 1
        await db.insert(planItems).values({
          planId: id,
          serviceId: service.id,
          partnerId: service.partnerId,
          dayIndex: desired.dayIndex,
          quantity,
          unitPriceCents: service.priceCents,
          proposedTotalCents: service.priceCents === null ? null : service.priceCents * quantity,
          status: 'proposed',
        })
      }
    }

    await addEvent(id, 'plan_updated', { changes: input })
    await recomputePlanStatus(id)
    return buildPlanResponse(id)
  })

  // The next WhatsApp messages about this trip use the language picked on the site.
  app.patch('/plans/:id/locale', async (request, reply) => {
    const { id } = request.params as { id: string }
    const { locale } = planLocaleSchema.parse(request.body)
    if (!(await getPlanRow(id))) return reply.status(404).send({ error: 'NotFound', message: 'Plan not found.' })
    await db.update(plans).set({ locale }).where(eq(plans.id, id))
    return { ok: true }
  })

  app.post('/plans/:id/send', async (request, reply) => {
    const { id } = request.params as { id: string }
    const plan = await getPlanRow(id)
    if (!plan) return reply.status(404).send({ error: 'NotFound', message: 'Plan not found.' })
    if (plan.status === 'cancelled') {
      return reply.status(409).send({ error: 'Conflict', message: 'Cancelled plans cannot be sent.' })
    }
    // Pressing the button again with nothing new to confirm must not message the traveller twice.
    const items = await db.select().from(planItems).where(eq(planItems.planId, id))
    const hasNew = items.some((item) => item.status === 'proposed')
    await sendPlan(id)
    if (hasNew) void notifyPlanConfirmed(id, request.ip)
    return buildPlanResponse(id)
  })

  app.post('/plans/:id/cancel', async (request, reply) => {
    const { id } = request.params as { id: string }
    const plan = await getPlanRow(id)
    if (!plan) return reply.status(404).send({ error: 'NotFound', message: 'Plan not found.' })

    if (plan.status !== 'cancelled') await cancelPlan(id, 'Plan cancelled by traveller')
    return buildPlanResponse(id)
  })

  app.get('/plans/:id/events', async (request, reply) => {
    const { id } = request.params as { id: string }
    const plan = await getPlanRow(id)
    if (!plan) return reply.status(404).send({ error: 'NotFound', message: 'Plan not found.' })
    const rows = await getEvents(id)
    return rows.map(serializeEvent)
  })

  app.get('/public/status/:token', async (request, reply) => {
    const { token } = request.params as { token: string }
    const found = await db.select().from(plans).where(eq(plans.publicToken, token)).limit(1)
    const plan = found[0]
    if (!plan) return reply.status(404).send({ error: 'NotFound', message: 'Status link not found.' })
    return buildPlanResponse(plan.id, true)
  })
}

export { acceptItem, declineItem }
