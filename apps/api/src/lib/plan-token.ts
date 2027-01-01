import type { FastifyRequest } from 'fastify'
import { safeEqual } from './crypto.js'

/** True when the request carries the token of the plan's own link. */
export function holdsPlanToken(request: FastifyRequest, plan: { publicToken: string }): boolean {
  const header = request.headers['x-plan-token']
  const given = Array.isArray(header) ? header[0] : header
  return Boolean(given) && safeEqual(given!, plan.publicToken)
}
