import { and, asc, eq, ne } from 'drizzle-orm'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { cancelConfirmedSchema, requestAnswersSchema, type PartnerRequestDto } from '@safar/shared'
import { db } from '../../db/index.js'
import { partners, planItems, plans, services } from '../../db/schema.js'
import { httpError } from '../../lib/http-error.js'
import { answerRequest, changeOptions } from '../plans/changes.js'
import { ANSWER_WINDOW_MS, cancelByPartner, expireStaleItems } from '../plans/planner.js'
import { readAnswerToken } from './answer-link.js'
import { cancelUntil } from './notify.js'
import { partnerRowsOf } from './rows.js'

const gone = () => httpError(404, 'NotFound', 'This link no longer works. Open your dashboard to answer.')

function holderOf(request: FastifyRequest) {
  const holder = readAnswerToken((request.params as { token: string }).token)
  if (!holder) throw gone()
  return holder
}

async function requestOf(planId: string, partnerId: string): Promise<PartnerRequestDto> {
  const [[partner], rows] = await Promise.all([
    db.select({ name: partners.name }).from(partners).where(eq(partners.id, partnerId)).limit(1),
    db
      .select({ item: planItems, plan: plans, service: services })
      .from(planItems)
      .innerJoin(plans, eq(planItems.planId, plans.id))
      .innerJoin(services, eq(planItems.serviceId, services.id))
      // Not asked yet is none of his business yet.
      .where(and(eq(planItems.planId, planId), eq(planItems.partnerId, partnerId), ne(planItems.status, 'proposed')))
      .orderBy(asc(planItems.dayIndex)),
  ])
  if (!partner || rows.length === 0) throw gone()
  const shown = await partnerRowsOf(rows)
  return {
    partner: partner.name,
    rows: await Promise.all(
      rows.map(async ({ item, plan }, index) => {
        const since = item.status === 'sent' ? (item.offeredAt ?? item.sentAt) : null
        return {
          ...shown[index]!,
          options: item.status === 'sent' ? await changeOptions(item) : [],
          closesAt: since ? new Date(since.getTime() + ANSWER_WINDOW_MS).toISOString() : null,
          cancelUntil: plan.status === 'cancelled' ? null : (cancelUntil(item)?.toISOString() ?? null),
        }
      }),
    ),
  }
}

/** The page behind the link of a WhatsApp request. The sealed link is the key, so there is no sign-in here. */
export async function partnerAnswerModule(app: FastifyInstance): Promise<void> {
  app.get('/partner-request/:token', async (request) => {
    const { planId, partnerId } = holderOf(request)
    await expireStaleItems(planId)
    return requestOf(planId, partnerId)
  })

  app.post('/partner-request/:token', async (request) => {
    const { planId, partnerId } = holderOf(request)
    await answerRequest(planId, partnerId, requestAnswersSchema.parse(request.body).answers)
    return requestOf(planId, partnerId)
  })

  /** Takes a confirmation back, within a day of it. */
  app.post('/partner-request/:token/cancel', async (request) => {
    const { planId, partnerId } = holderOf(request)
    const done = await cancelByPartner(planId, partnerId, cancelConfirmedSchema.parse(request.body).itemId)
    if (!done) throw httpError(409, 'Conflict', 'This booking can no longer be cancelled here.')
    return requestOf(planId, partnerId)
  })
}
