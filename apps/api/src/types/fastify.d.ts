import '@fastify/cookie'
import type { SessionUser } from '../plugins/session.js'

declare module 'fastify' {
  interface FastifyRequest {
    /** Set by authenticate() / guard() when a valid session cookie is present. */
    user: SessionUser | null
    /** The CSRF token for this request (existing valid cookie value or a freshly issued one). */
    csrfToken: string
  }
}
