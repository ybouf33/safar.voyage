import type { FastifyInstance } from 'fastify'
import { liveRates } from './rates.js'

export async function currencyModule(app: FastifyInstance): Promise<void> {
  app.get('/currency/rates', async (_request, reply) => {
    const found = await liveRates()
    if (!found) return reply.status(503).send({ error: 'Unavailable', message: 'Exchange rates are not available right now.' })
    return reply.header('cache-control', 'public, max-age=30').send(found)
  })
}
