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
