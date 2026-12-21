import cookie from '@fastify/cookie'
import { and, eq, lt, ne } from 'drizzle-orm'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type { Role } from '@safar/shared'
import { db } from '../db/index.js'
import { partners, sessions, users } from '../db/schema.js'
import { env } from '../env.js'
import { randomToken, sha256Hex } from '../lib/crypto.js'

export const SESSION_COOKIE = 'safar_session'
export const CSRF_COOKIE = 'safar_csrf'
export const CSRF_HEADER = 'x-csrf-token'

/** Sliding expiry: every use pushes the session out to now + 30 days. */
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000
/** Hard expiry: a session never lives longer than 90 days after sign-in. */
export const SESSION_HARD_TTL_MS = 90 * 24 * 60 * 60 * 1000

// Extend the sliding expiry at most once per hour to avoid a write on every request.
const SLIDE_THRESHOLD_MS = 60 * 60 * 1000

export type SessionUser = {
  id: string
  email: string
  name: string
  role: Role
  phone: string | null
  partnerId: string | null
  sessionId: string
  tokenHash: string
}

export async function sessionPlugin(app: FastifyInstance): Promise<void> {
  await app.register(cookie)
}

function secureCookies(): boolean {
  return env.NODE_ENV === 'production'
}

export function setSessionCookie(reply: FastifyReply, token: string): void {
  reply.setCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: secureCookies(),
    path: '/',
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  })
}

export function clearSessionCookie(reply: FastifyReply): void {
  reply.clearCookie(SESSION_COOKIE, { path: '/' })
}

export async function createSession(
  userId: string,
  meta: { ip?: string | null; userAgent?: string | null } = {},
): Promise<string> {
  const token = randomToken(32)
  await db.insert(sessions).values({
    userId,
    tokenHash: sha256Hex(token),
    expiresAt: new Date(Date.now() + SESSION_TTL_MS),
    ip: meta.ip ? meta.ip.slice(0, 64) : null,
    userAgent: meta.userAgent ? meta.userAgent.slice(0, 500) : null,
  })
  return token
}

export async function revokeSessionByToken(token: string | undefined): Promise<void> {
  if (!token) return
  await db.delete(sessions).where(eq(sessions.tokenHash, sha256Hex(token)))
}

export async function revokeAllSessions(userId: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.userId, userId))
}

/** Used when the password changes: every session except the current one is deleted. */
export async function revokeOtherSessions(userId: string, keepTokenHash: string): Promise<void> {
  await db
    .delete(sessions)
    .where(and(eq(sessions.userId, userId), ne(sessions.tokenHash, keepTokenHash)))
}

export async function purgeExpiredSessions(): Promise<void> {
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()))
}

/**
 * Reads the session cookie, checks the sliding and hard expiry against the sessions table,
 * and returns the signed-in user. Expired sessions are deleted and return null.
 */
export async function resolveSession(token: string | undefined): Promise<SessionUser | null> {
  if (!token) return null
  const tokenHash = sha256Hex(token)
  const rows = await db
    .select({ session: sessions, user: users })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(eq(sessions.tokenHash, tokenHash))
    .limit(1)
  const row = rows[0]
  if (!row) return null

  // A blocked account loses access at once, even if a session row is left.
  if (!row.user.active) return null

  const now = Date.now()
  const hardExpiry = row.session.createdAt.getTime() + SESSION_HARD_TTL_MS
  if (row.session.expiresAt.getTime() <= now || hardExpiry <= now) {
    await db.delete(sessions).where(eq(sessions.id, row.session.id))
    return null
  }

  if (row.session.expiresAt.getTime() < now + SESSION_TTL_MS - SLIDE_THRESHOLD_MS) {
    await db
      .update(sessions)
      .set({ expiresAt: new Date(now + SESSION_TTL_MS) })
      .where(eq(sessions.id, row.session.id))
  }

  let partnerId: string | null = null
  if (row.user.role === 'partner') {
    const found = await db
      .select({ id: partners.id })
      .from(partners)
      .where(eq(partners.userId, row.user.id))
      .limit(1)
    partnerId = found[0]?.id ?? null
  }

  return {
    id: row.user.id,
    email: row.user.email,
    name: row.user.name,
    role: row.user.role,
    phone: row.user.phone,
    partnerId,
    sessionId: row.session.id,
    tokenHash,
  }
}

export function sessionTokenFrom(request: FastifyRequest): string | undefined {
  return request.cookies?.[SESSION_COOKIE]
}

/** Attaches the signed-in user to the request when a valid session cookie is present. */
export async function authenticate(request: FastifyRequest): Promise<SessionUser | null> {
  const user = await resolveSession(sessionTokenFrom(request))
  request.user = user
  return user
}
