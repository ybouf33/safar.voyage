import { eq } from 'drizzle-orm'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { createPlanSchema, estimatePlanSchema, planLocaleSchema, previewPlanSchema, priceAnswerSchema, updatePlanSchema } from '@safar/shared'
import { db } from '../../db/index.js'
import { plans } from '../../db/schema.js'
import type { PlanRow } from '../../db/schema.js'
import { serializeEvent } from '../serialize.js'
import { authenticate } from '../../plugins/session.js'
import { safeEqual } from '../../lib/crypto.js'
import { holdsPlanToken } from '../../lib/plan-token.js'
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
import { subscribe, subscribeSchema, unsubscribe, unsubscribeSchema } from './push.js'
import { pushKeys } from '../../lib/web-push.js'
import { notifyPlanConfirmed, notifyPlanCreated } from './notify.js'

/**
 * Who may change a plan. The plan's own link carries its token, so the traveller arriving from
 * WhatsApp can answer, cancel and edit; the team can too, through its session. An id on its own is
 * not enough any more: an id that leaks in a support export or a partner notification hands over
 * edit, cancel and price rights along with the traveller's name and number.
 */
async function mayChange(request: FastifyRequest, plan: PlanRow): Promise<boolean> {
  if (holdsPlanToken(request, plan)) return true
  const query = (request.query as { token?: string } | null)?.token
  if (query && safeEqual(query, plan.publicToken)) return true
  const user = await authenticate(request, undefined, ['admin', 'traveller'])
  if (!user) return false
  // A partner is not the team: he knows the id of every trip he is asked about.
  return user.role === 'admin' || plan.userId === user.id
}

const NO_TOKEN = { error: 'Unauthorized', message: 'This plan can only be changed from its own link.' }

export async function plansModule(app: FastifyInstance): Promise<void> {
  app.post('/plans', async (request, reply) => {
    const input = createPlanSchema.parse(request.body)
    // Optional account: a signed-in traveller gets the plan saved to their history.
    // No account is needed for this route and the plan stays reachable by its id and status link.
    const user = await authenticate(request, undefined, ['traveller'])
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
    const plan = await getPlanRow(id)
    if (!plan) return reply.status(404).send({ error: 'NotFound', message: 'Plan not found.' })
    if (await mayChange(request, plan)) return buildPlanResponse(id)
    // The id alone (an older link) shows the trip, never the key that changes it or how to reach the traveller.
    const response = await buildPlanResponse(id, true)
    return response && { ...response, plan: { ...response.plan, publicToken: '' } }
  })

  app.patch('/plans/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    const input = updatePlanSchema.parse(request.body)
    const plan = await getPlanRow(id)
    if (!plan) return reply.status(404).send({ error: 'NotFound', message: 'Plan not found.' })
    if (!(await mayChange(request, plan))) return reply.status(401).send(NO_TOKEN)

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
    const plan = await getPlanRow(id)
    if (!plan) return reply.status(404).send({ error: 'NotFound', message: 'Plan not found.' })
    if (!(await mayChange(request, plan))) return reply.status(401).send(NO_TOKEN)
    await db.update(plans).set({ locale }).where(eq(plans.id, id))
    return { ok: true }
  })

  // The key a browser needs before it can receive notifications from this server.
  app.get('/push/key', async () => ({ key: (await pushKeys()).publicKey }))

  app.post('/plans/:id/push', async (request, reply) => {
    const { id } = request.params as { id: string }
    const plan = await getPlanRow(id)
    if (!plan) return reply.status(404).send({ error: 'NotFound', message: 'Plan not found.' })
    if (!(await mayChange(request, plan))) return reply.status(401).send(NO_TOKEN)
    if (await subscribe(plan, subscribeSchema.parse(request.body))) return { ok: true }
    return reply.status(409).send({ error: 'Conflict', message: 'Too many devices already receive updates about this trip.' })
  })

  app.post('/plans/:id/push/off', async (request, reply) => {
    const { id } = request.params as { id: string }
    const plan = await getPlanRow(id)
    if (!plan) return reply.status(404).send({ error: 'NotFound', message: 'Plan not found.' })
    if (!(await mayChange(request, plan))) return reply.status(401).send(NO_TOKEN)
    await unsubscribe(id, unsubscribeSchema.parse(request.body).endpoint)
    return { ok: true }
  })

  app.post('/plans/:id/send', async (request, reply) => {
    const { id } = request.params as { id: string }
    const plan = await getPlanRow(id)
    if (!plan) return reply.status(404).send({ error: 'NotFound', message: 'Plan not found.' })
    if (!(await mayChange(request, plan))) return reply.status(401).send(NO_TOKEN)
    if (plan.status === 'cancelled') {
      return reply.status(409).send({ error: 'Conflict', message: 'Cancelled plans cannot be sent.' })
    }
    // Pressing the button again with nothing new to confirm must not message the traveller twice.
    const asked = await sendPlan(id)
    if (asked > 0) void notifyPlanConfirmed(id, request.ip, asked)
    return buildPlanResponse(id)
  })

  // The traveller's yes or no to what the partner proposes instead. The token of his link is the key.
  app.post('/plans/:id/items/:itemId/price', async (request, reply) => {
    const { id, itemId } = request.params as { id: string; itemId: string }
    const plan = await getPlanRow(id)
    if (!plan) return reply.status(404).send({ error: 'NotFound', message: 'Plan not found.' })
    if (!(await mayChange(request, plan))) return reply.status(401).send(NO_TOKEN)
    const answer = priceAnswerSchema.parse(request.body)
    await expireStaleItems(id)
    await answerOffer(id, itemId, answer)
    return buildPlanResponse(id)
  })

  app.post('/plans/:id/cancel', async (request, reply) => {
    const { id } = request.params as { id: string }
    const plan = await getPlanRow(id)
    if (!plan) return reply.status(404).send({ error: 'NotFound', message: 'Plan not found.' })
    if (!(await mayChange(request, plan))) return reply.status(401).send(NO_TOKEN)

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
