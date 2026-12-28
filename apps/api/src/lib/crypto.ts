import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { env } from '../env.js'

/** 32 random bytes as hex by default: used for session, invite and reset tokens. */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('hex')
}

/** Tokens are stored as sha256 hex; the plain token only ever lives in the cookie or link. */
export function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

function hmac(value: string): string {
  return createHmac('sha256', env.SESSION_SECRET).update(value).digest('hex')
}

/** CSRF token format: "<id>.<hmac(id)>" so a forged cookie value is rejected. */
export function createCsrfToken(): string {
  const id = randomToken(16)
  return `${id}.${hmac(id)}`
}

export function verifyCsrfToken(token: string | undefined | null): boolean {
  if (!token) return false
  const index = token.indexOf('.')
  if (index <= 0) return false
  const id = token.slice(0, index)
  const signature = token.slice(index + 1)
  return safeEqual(signature, hmac(id))
}

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  if (left.length !== right.length) return false
  return timingSafeEqual(left, right)
}

/**
 * A signed value for a short-lived promise the server makes to itself, such as a previewed plan
 * carried into the create call: "<base64url json>.<hmac>". The secret is the session secret, so a
 * token cannot be minted or edited outside this server.
 */
export function signPayload(value: string): string {
  const body = Buffer.from(value, 'utf8').toString('base64url')
  return `${body}.${hmac(body)}`
}

/** The value back, or null when the token was edited, cut short or signed by another secret. */
export function openPayload(token: string | undefined | null): string | null {
  if (!token) return null
  const index = token.indexOf('.')
  if (index <= 0) return null
  const body = token.slice(0, index)
  if (!safeEqual(token.slice(index + 1), hmac(body))) return null
  try {
    return Buffer.from(body, 'base64url').toString('utf8')
  } catch {
    return null
  }
}
