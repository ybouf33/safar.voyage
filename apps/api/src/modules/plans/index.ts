import { eq } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { createPlanSchema, estimatePlanSchema, planLocaleSchema, previewPlanSchema, priceAnswerSchema, updatePlanSchema } from '@safar/shared'
import { db } from '../../db/index.js'
import { plans } from '../../db/schema.js'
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
  expireStaleItems,
  getEvents,
  getPlanRow,
  previewPlan,
  recomputePlanStatus,
  sendPlan,
  updatePlan,
} from './planner.js'
import { answerOffer } from './changes.js'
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

  // The plan itself, day by day, before he gives a name or a number. Nothing is saved either.
  app.post('/plans/preview', async (request) => previewPlan(previewPlanSchema.parse(request.body)))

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

    const refused = await updatePlan(plan, input)
    if (refused) return reply.status(409).send({ error: 'Conflict', message: refused })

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
    const asked = await sendPlan(id)
    if (asked > 0) void notifyPlanConfirmed(id, request.ip, asked)
    return buildPlanResponse(id)
  })

  // The traveller's yes or no to what the partner proposes instead. Open like the rest of the trip: its id is the key.
  app.post('/plans/:id/items/:itemId/price', async (request) => {
    const { id, itemId } = request.params as { id: string; itemId: string }
    const answer = priceAnswerSchema.parse(request.body)
    await expireStaleItems(id)
    await answerOffer(id, itemId, answer)
    return buildPlanResponse(id)
  })

  app.post('/plans/:id/cancel', async (request, reply) => {
    const { id } = request.params as { id: string }
    const plan = await getPlanRow(id)
    if (!plan) return reply.status(404).send({ error: 'NotFound', message: 'Plan not found.' })

    await cancelPlan(id, 'traveller')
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
