import { and, desc, eq, isNull } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { whatsappWebhookSchema } from '@safar/shared'
import { env } from '../../env.js'
import { db } from '../../db/index.js'
import { partners, planItems } from '../../db/schema.js'
import { acceptIfFree, declineItem, expireStaleItems } from '../plans/planner.js'

function digits(value: string): string {
  return value.replace(/\D/g, '')
}

export async function whatsappModule(app: FastifyInstance): Promise<void> {
  app.post('/webhooks/whatsapp', async (request, reply) => {
    if (env.WHATSAPP_WEBHOOK_SECRET) {
      const provided = request.headers['x-webhook-secret']
      if (provided !== env.WHATSAPP_WEBHOOK_SECRET) {
        return reply.status(401).send({ error: 'Unauthorized', message: 'Invalid webhook secret.' })
      }
    }

    const webhook = whatsappWebhookSchema.parse(request.body)
    const from = digits(webhook.from)
    const answer = webhook.body.trim()

    if (answer !== '1' && answer !== '2') {
      return reply.status(400).send({
        error: 'BadRequest',
        message: 'Reply 1 to accept the proposed price or 2 to decline.',
      })
    }

    await expireStaleItems()

    const partnerRows = await db.select().from(partners)
    const partner = partnerRows.find(
      (row) => digits(row.whatsapp) === from || digits(row.phone) === from,
    )
    if (!partner) {
      return reply.status(404).send({ error: 'NotFound', message: 'No partner for this number.' })
    }

    const sent = await db
      .select()
      .from(planItems)
      .where(and(eq(planItems.partnerId, partner.id), eq(planItems.status, 'sent'), isNull(planItems.offeredPriceCents)))
      .orderBy(desc(planItems.sentAt))
      .limit(1)
    const item = sent[0]
    if (!item) {
      return reply.status(404).send({ error: 'NotFound', message: 'No pending item for this partner.' })
    }

    if (answer === '1') {
      const accepted = await acceptIfFree(item.id, item.proposedTotalCents, 'Accepted by WhatsApp reply')
      if (!accepted) return reply.status(409).send({ error: 'Conflict', message: 'No room is left on these dates.' })
      return reply.send({ ok: true, action: 'accepted', itemId: item.id })
    }

    await declineItem(item.id, 'Declined by WhatsApp reply')
    return reply.send({ ok: true, action: 'declined', itemId: item.id })
  })
}
