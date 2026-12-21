import type { FastifyInstance, FastifyRequest } from 'fastify'
import { createCsrfToken, safeEqual, verifyCsrfToken } from '../lib/crypto.js'
import { env } from '../env.js'
import { CSRF_COOKIE, CSRF_HEADER } from './session.js'

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

// The WhatsApp webhook is called by an external service, not the web app, and uses its own shared secret.
const EXEMPT_PREFIXES = ['/v1/webhooks/']

const CSRF_TTL_SECONDS = 30 * 24 * 60 * 60

function isExempt(request: FastifyRequest): boolean {
  const path = request.url.split('?')[0] ?? ''
  return EXEMPT_PREFIXES.some((prefix) => path.startsWith(prefix))
}

/**
 * Double-submit CSRF protection for every state-changing request from the web app.
 * A signed token lives in a readable cookie; the client must echo it in the x-csrf-token header.
 */
export async function csrfPlugin(app: FastifyInstance): Promise<void> {
  app.addHook('onRequest', async (request, reply) => {
    const existing = request.cookies?.[CSRF_COOKIE]
    const valid = verifyCsrfToken(existing)
    const token = valid && existing ? existing : createCsrfToken()
    if (!valid) {
      reply.setCookie(CSRF_COOKIE, token, {
        httpOnly: false,
        sameSite: 'lax',
        secure: env.NODE_ENV === 'production',
        path: '/',
        maxAge: CSRF_TTL_SECONDS,
      })
    }
    request.csrfToken = token

    if (!MUTATING_METHODS.has(request.method)) return
    if (isExempt(request)) return

    const header = request.headers[CSRF_HEADER]
    const headerToken = Array.isArray(header) ? header[0] : header
    if (!valid || !existing || !headerToken || !safeEqual(headerToken, existing)) {
      return reply.status(403).send({
        error: 'CsrfError',
        message: 'Missing or invalid CSRF token. Reload the page and try again.',
      })
    }
  })
}
