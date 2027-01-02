import type { FastifyReply, FastifyRequest } from 'fastify'
import type { Role } from '@safar/shared'
import { ROUTE_ROLES, type ProtectedRoute } from './access.js'
import { ALL_ROLES, authenticate, roleHint } from './session.js'

export async function requireAuth(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<FastifyReply | undefined> {
  const hint = roleHint(request)
  const user = await authenticate(request, reply, hint ? [hint] : undefined)
  if (!user) return reply.status(401).send({ error: 'Unauthorized', message: 'Please sign in.' })
  return undefined
}

/**
 * Route guard: allowed roles come from the single ROUTE_ROLES table in access.ts.
 * 401 when there is no valid session, 403 when the session role is not allowed.
 */
export function guard(route: ProtectedRoute) {
  const roles: readonly Role[] = ROUTE_ROLES[route]
  if (!roles) throw new Error(`Route ${route} is not declared in ROUTE_ROLES`)

  return async function guardPreHandler(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<FastifyReply | undefined> {
    // Routes open to every role still answer for one named role when the
    // page asks with ?role=, so each dashboard sees its own session.
    const hint = roles.length === ALL_ROLES.length ? roleHint(request) : undefined
    const user = await authenticate(request, reply, hint ? [hint] : roles)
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
