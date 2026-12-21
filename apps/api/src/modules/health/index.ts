import { sql } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { db } from '../../db/index.js'

export async function healthModule(app: FastifyInstance): Promise<void> {
  app.get('/health', async () => ({ status: 'ok', service: 'safar-api' }))

  app.get('/health/db', async (_request, reply) => {
    try {
      await db.execute(sql`select 1`)
      return { status: 'ok', database: 'connected' }
    } catch {
      return reply.status(503).send({ status: 'error', database: 'unavailable' })
    }
  })
}
