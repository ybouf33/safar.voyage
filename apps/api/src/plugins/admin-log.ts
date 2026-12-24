import type { FastifyInstance } from 'fastify'
import { db } from '../db/index.js'
import { adminLog } from '../db/schema.js'

const ADMIN = '/v1/admin'

/** Writes down what every admin changes: who, which action, on what. Never what was typed. */
export async function adminLogPlugin(app: FastifyInstance): Promise<void> {
  app.decorateRequest('about', null)
  app.addHook('onSend', async (request, reply) => {
    const route = request.routeOptions.url
    const { user } = request
    if (!route?.startsWith(ADMIN) || ['GET', 'HEAD', 'OPTIONS'].includes(request.method) || reply.statusCode >= 300 || user?.role !== 'admin') return
    try {
      await db.insert(adminLog).values({
        userId: user.id,
        userName: user.name,
        action: `${request.method} ${route.slice(ADMIN.length)}`,
        target: (request.params as { id?: string }).id ?? null,
        about: request.about?.slice(0, 200) ?? null,
      })
    } catch (error) {
      // The change itself is done: a log line that cannot be written must not undo it.
      request.log.error(error)
    }
  })
}
