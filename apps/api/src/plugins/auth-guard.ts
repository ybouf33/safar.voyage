import type { FastifyReply, FastifyRequest } from 'fastify'
import { ROUTE_ROLES, type ProtectedRoute } from './access.js'
import { authenticate } from './session.js'

export async function requireAuth(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply | undefined> {
  const user = await authenticate(request)
  if (!user) return reply.status(401).send({ error: 'Unauthorized', message: 'Please sign in.' })
  return undefined
}

/**
 * Route guard: allowed roles come from the single ROUTE_ROLES table in access.ts.
 * 401 when there is no valid session, 403 when the session role is not allowed.
 */
export function guard(route: ProtectedRoute) {
  const roles: readonly string[] = ROUTE_ROLES[route]
  if (!roles) throw new Error(`Route ${route} is not declared in ROUTE_ROLES`)

  return async function guardPreHandler(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<FastifyReply | undefined> {
    const user = await authenticate(request)
    if (!user) return reply.status(401).send({ error: 'Unauthorized', message: 'Please sign in.' })
    if (!roles.includes(user.role)) {
      return reply.status(403).send({
        error: 'Forbidden',
        message: 'This account does not have access to this resource.',
      })
    }
    return undefined
  }
}
