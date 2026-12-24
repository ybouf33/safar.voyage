import { randomBytes } from 'node:crypto'
import { and, desc, eq } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { updateProfileSchema } from '@safar/shared'
import { offeredServices } from '../../lib/offered-services.js'
import { db } from '../../db/index.js'
import { plans, users } from '../../db/schema.js'
import { guard } from '../../plugins/auth-guard.js'
import { buildPlanResponse, expireStaleItems, getItemsWithServices, totalsFromJoined } from '../plans/planner.js'
import { serializeItem, serializeOffer, serializePlan } from '../serialize.js'

export async function meModule(app: FastifyInstance): Promise<void> {
  app.get('/me/profile', { preHandler: guard('GET /v1/me/profile') }, async (request) => {
    const user = request.user!
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone,
      role: user.role,
      partnerId: user.partnerId,
    }
  })

  app.patch('/me/profile', { preHandler: guard('PATCH /v1/me/profile') }, async (request) => {
    const input = updateProfileSchema.parse(request.body)
    await db
      .update(users)
      .set({
        name: input.name,
        phone: input.phone === undefined ? undefined : input.phone || null,
      })
      .where(eq(users.id, request.user!.id))
    const updated = await db.select().from(users).where(eq(users.id, request.user!.id)).limit(1)
    const row = updated[0]!
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      phone: row.phone,
      role: row.role,
      partnerId: request.user!.partnerId,
    }
  })

  // Traveller dashboard: only the plans that belong to the signed-in account.
  app.get('/me/plans', { preHandler: guard('GET /v1/me/plans') }, async (request) => {
    await expireStaleItems()
    const rows = await db
      .select()
      .from(plans)
      .where(eq(plans.userId, request.user!.id))
      .orderBy(desc(plans.createdAt))
    const result = []
    for (const plan of rows) {
      const items = await getItemsWithServices(plan.id)
      const offered = await offeredServices(items.map((row) => row.item))
      result.push({
        plan: serializePlan(plan),
        items: items.map((row) => ({ ...serializeItem(row.item, row.service, offered), service: serializeOffer(row.service) })),
        totals: totalsFromJoined(items, plan),
      })
    }
    return result
  })

  app.get('/me/plans/:id', { preHandler: guard('GET /v1/me/plans/:id') }, async (request, reply) => {
    const { id } = request.params as { id: string }
    // Ownership is checked in the query: another traveller's plan is indistinguishable from a missing one.
    const found = await db
      .select({ id: plans.id })
      .from(plans)
      .where(and(eq(plans.id, id), eq(plans.userId, request.user!.id)))
      .limit(1)
    if (!found[0]) return reply.status(404).send({ error: 'NotFound', message: 'Plan not found.' })

    const response = await buildPlanResponse(id)
    if (!response) return reply.status(404).send({ error: 'NotFound', message: 'Plan not found.' })
    return response
  })

  // Rotates the private status link: the old link stops working immediately.
  app.post('/me/plans/:id/share', { preHandler: guard('POST /v1/me/plans/:id/share') }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const publicToken = randomBytes(16).toString('hex')
    await db
      .update(plans)
      .set({ publicToken })
      .where(and(eq(plans.id, id), eq(plans.userId, request.user!.id)))
    const updated = await db
      .select({ publicToken: plans.publicToken })
      .from(plans)
      .where(and(eq(plans.id, id), eq(plans.userId, request.user!.id)))
      .limit(1)
    if (!updated[0] || updated[0].publicToken !== publicToken) {
      return reply.status(404).send({ error: 'NotFound', message: 'Plan not found.' })
    }
    return { ok: true, planId: id, publicToken }
  })
}
