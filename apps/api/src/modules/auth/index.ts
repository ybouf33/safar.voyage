import { randomInt, randomUUID } from 'node:crypto'
import { and, count, desc, eq, gt, isNull, or } from 'drizzle-orm'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import {
  acceptInviteSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  partnerRegisterSchema,
  phoneCodeRequestSchema,
  registerSchema,
  resetPasswordSchema,
  type Role,
} from '@safar/shared'
import { db } from '../../db/index.js'
import { invites, partners, passwordResets, phoneVerifications, users, type UserRow } from '../../db/schema.js'
import { env } from '../../env.js'
import { randomToken, safeEqual, sha256Hex } from '../../lib/crypto.js'
import { httpError } from '../../lib/http-error.js'
import { getDummyHash, hashPassword, verifyPassword } from '../../lib/password.js'
import { guard } from '../../plugins/auth-guard.js'
import { clearLoginFailures, loginLockedFor, LOGIN_LOCKOUT_MINUTES, recordLoginFailure } from '../../plugins/rate-limit.js'
import {
  clearSessionCookie,
  createSession,
  purgeExpiredSessions,
  revokeAllSessions,
  revokeOtherSessions,
  revokeSessionByToken,
  sessionTokenFrom,
  setSessionCookie,
  type SessionUser,
} from '../../plugins/session.js'
import { newBusiness } from '../partner/own.js'
import { serializeUser } from '../serialize.js'
import { sendWhatsappMessage } from '../whatsapp/openwa.js'

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000
const RESET_TTL_MS = 60 * 60 * 1000

// Same text for unknown email and wrong password: the response never reveals whether an email exists.
const BAD_CREDENTIALS = 'Email or password is incorrect.'

async function partnerIdFor(user: { id: string; role: Role }): Promise<string | null> {
  if (user.role !== 'partner') return null
  const found = await db
    .select({ id: partners.id })
    .from(partners)
    .where(eq(partners.userId, user.id))
    .limit(1)
  return found[0]?.id ?? null
}

async function userDto(row: UserRow) {
  return serializeUser(row, await partnerIdFor(row))
}

function sessionUserDto(user: SessionUser) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    phone: user.phone,
    partnerId: user.partnerId,
  }
}

async function handleLogin(
  request: FastifyRequest,
  reply: FastifyReply,
  expectedRole?: Role,
) {
  const input = loginSchema.parse(request.body)
  const ip = request.ip

  const lockedMs = loginLockedFor(ip, input.email)
  if (lockedMs > 0) {
    reply.header('retry-after', String(Math.ceil(lockedMs / 1000)))
    return reply.status(429).send({
      error: 'TooManyRequests',
      message: `Too many sign-in attempts. Try again in ${LOGIN_LOCKOUT_MINUTES} minutes.`,
    })
  }

  const found = await db.select().from(users).where(eq(users.email, input.email)).limit(1)
  const user = found[0]

  // Verify against a dummy hash when the email is unknown so timing stays similar.
  const ok = user
    ? await verifyPassword(user.passwordHash, input.password)
    : await verifyPassword(await getDummyHash(), input.password)

  if (!user || !ok || (expectedRole && user.role !== expectedRole)) {
    recordLoginFailure(ip, input.email)
    return reply.status(401).send({ error: 'Unauthorized', message: BAD_CREDENTIALS })
  }

  // Only said after the right password, so it does not reveal which emails are registered.
  if (!user.active) {
    return reply.status(403).send({ error: 'Forbidden', message: 'This account is blocked. Contact Safar.' })
  }

  clearLoginFailures(ip, input.email)
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id))
  void purgeExpiredSessions().catch(() => undefined)

  const ua = typeof request.headers['user-agent'] === 'string' ? request.headers['user-agent'] : undefined
  const token = await createSession(user.id, { ip, userAgent: ua })
  setSessionCookie(reply as Parameters<typeof setSessionCookie>[0], token)
  return reply.send(await userDto(user))
}

// ---------------------------------------------------------------------------
// Phone verification: a 6-digit code sent by WhatsApp, checked when the account is created.
// ---------------------------------------------------------------------------

const CODE_TTL_MS = 10 * 60 * 1000
const CODE_RESEND_MS = 60 * 1000
const CODE_MAX_ATTEMPTS = 5
const CODES_PER_PHONE_PER_HOUR = 5
const CODES_PER_IP_PER_HOUR = 10

const codeHash = (phone: string, code: string) => sha256Hex(`${env.SESSION_SECRET}:phone:${phone}:${code}`)

const CODE_TEXT: Record<string, (code: string) => string> = {
  en: (code) => `Your Safar verification code is ${code}.\nIt expires in 10 minutes. Never share it with anyone.`,
  fr: (code) => `Votre code de vérification Safar est ${code}.\nIl expire dans 10 minutes. Ne le partagez avec personne.`,
  es: (code) => `Su código de verificación de Safar es ${code}.\nCaduca en 10 minutos. No lo comparta con nadie.`,
  ar: (code) => `رمز التحقق الخاص بك في Safar هو ${code}.\nتنتهي صلاحيته بعد 10 دقائق. لا تشاركه مع أي شخص.`,
}

async function handleSendPhoneCode(request: FastifyRequest, reply: FastifyReply) {
  const input = phoneCodeRequestSchema.parse(request.body)
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000)

  if (input.email) {
    const taken = await db.select({ id: users.id }).from(users).where(eq(users.email, input.email)).limit(1)
    if (taken[0]) return reply.status(409).send({ error: 'Conflict', message: 'Email already registered.' })
  }

  const last = (
    await db
      .select({ createdAt: phoneVerifications.createdAt })
      .from(phoneVerifications)
      .where(eq(phoneVerifications.phone, input.phone))
      .orderBy(desc(phoneVerifications.createdAt))
      .limit(1)
  )[0]
  const waitMs = last ? last.createdAt.getTime() + CODE_RESEND_MS - Date.now() : 0
  if (waitMs > 0) {
    reply.header('retry-after', String(Math.ceil(waitMs / 1000)))
    return reply.status(429).send({ error: 'TooManyRequests', message: 'Please wait a minute before asking for a new code.' })
  }
  const [perPhone] = await db
    .select({ n: count() })
    .from(phoneVerifications)
    .where(and(eq(phoneVerifications.phone, input.phone), gt(phoneVerifications.createdAt, hourAgo)))
  const [perIp] = await db
    .select({ n: count() })
    .from(phoneVerifications)
    .where(and(eq(phoneVerifications.ip, request.ip), gt(phoneVerifications.createdAt, hourAgo)))
  if ((perPhone?.n ?? 0) >= CODES_PER_PHONE_PER_HOUR || (perIp?.n ?? 0) >= CODES_PER_IP_PER_HOUR) {
    return reply.status(429).send({ error: 'TooManyRequests', message: 'Too many codes asked. Try again in an hour.' })
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  // Only the newest code of a number works.
  await db
    .update(phoneVerifications)
    .set({ usedAt: new Date() })
    .where(and(eq(phoneVerifications.phone, input.phone), isNull(phoneVerifications.usedAt)))
  const rowId = randomUUID()
  await db.insert(phoneVerifications).values({
    id: rowId,
    phone: input.phone,
    codeHash: codeHash(input.phone, code),
    ip: request.ip,
    expiresAt: new Date(Date.now() + CODE_TTL_MS),
  })

  if (env.NODE_ENV !== 'production') request.log.info({ phone: input.phone, code }, 'phone verification code (dev only)')
  try {
    await sendWhatsappMessage({ toNumber: input.phone, message: (CODE_TEXT[input.locale ?? 'en'] ?? CODE_TEXT.en!)(code), kind: 'client' })
  } catch (error) {
    await db.delete(phoneVerifications).where(eq(phoneVerifications.id, rowId))
    const message = error instanceof Error && error.message ? error.message : 'We could not send the WhatsApp code.'
    return reply.status(502).send({ error: 'BadGateway', message })
  }
  return reply.send({ expiresInSeconds: CODE_TTL_MS / 1000, resendInSeconds: CODE_RESEND_MS / 1000 })
}

/** Checks the code for this number; marks it used when right, counts the try when wrong. */
async function checkPhoneCode(phone: string, code: string): Promise<string | null> {
  const row = (
    await db
      .select()
      .from(phoneVerifications)
      .where(and(eq(phoneVerifications.phone, phone), isNull(phoneVerifications.usedAt), gt(phoneVerifications.expiresAt, new Date())))
      .orderBy(desc(phoneVerifications.createdAt))
      .limit(1)
  )[0]
  if (!row) return 'This code has expired. Ask for a new one.'
  if (row.attempts >= CODE_MAX_ATTEMPTS) return 'Too many wrong codes. Ask for a new one.'
  if (!safeEqual(row.codeHash, codeHash(phone, code))) {
    await db.update(phoneVerifications).set({ attempts: row.attempts + 1 }).where(eq(phoneVerifications.id, row.id))
    return 'This code is not correct.'
  }
  await db.update(phoneVerifications).set({ usedAt: new Date() }).where(eq(phoneVerifications.id, row.id))
  return null
}

async function handleRegister(
  request: FastifyRequest,
  reply: FastifyReply,
  role: 'traveller' | 'partner',
) {
  const input = registerSchema.parse(request.body)
  // Read before the code is used up: a wrong city or kind must not cost him a new code.
  const userId = randomUUID()
  const { business } = role === 'partner' ? partnerRegisterSchema.parse(request.body) : {}
  const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, input.email)).limit(1)
  if (existing[0]) {
    return reply.status(409).send({ error: 'Conflict', message: 'Email already registered.' })
  }

  // The number he proves is the one of the business, and the account's email is how Safar writes to it.
  const company = business ? await newBusiness({ ...business, phone: input.phone, whatsapp: input.phone, email: input.email }, userId) : null

  const codeProblem = await checkPhoneCode(input.phone, input.code)
  if (codeProblem) return reply.status(400).send({ error: 'BadRequest', message: codeProblem })

  const passwordHash = await hashPassword(input.password)
  await db.transaction(async (tx) => {
    await tx
      .insert(users)
      .values({ id: userId, email: input.email, name: input.name, phone: input.phone, passwordHash, role, lastLoginAt: new Date() })
    if (company) await tx.insert(partners).values(company)
  })
  const user = (await db.select().from(users).where(eq(users.id, userId)).limit(1))[0]!

  const ua = typeof request.headers['user-agent'] === 'string' ? request.headers['user-agent'] : undefined
  const token = await createSession(user.id, { ip: request.ip, userAgent: ua })
  setSessionCookie(reply as Parameters<typeof setSessionCookie>[0], token)
  return reply.status(201).send(await userDto(user))
}

export async function authModule(app: FastifyInstance): Promise<void> {
  // Returns the CSRF token the web app must echo in x-csrf-token on state-changing requests.
  app.get('/auth/csrf', async (request) => ({ token: request.csrfToken }))

  // Role-separated registration endpoints
  // Sign-up step 1: send a 6-digit code to the phone number by WhatsApp.
  app.post('/auth/phone/code', (request, reply) => handleSendPhoneCode(request, reply))
  app.post('/auth/traveller/register', (request, reply) => handleRegister(request, reply, 'traveller'))
  app.post('/auth/partner/register', (request, reply) => handleRegister(request, reply, 'partner'))
  // Backwards-compatible self-register (traveller only)
  app.post('/auth/register', (request, reply) => handleRegister(request, reply, 'traveller'))

  // Role-separated login endpoints
  app.post('/auth/traveller/login', (request, reply) => handleLogin(request, reply, 'traveller'))
  app.post('/auth/partner/login', (request, reply) => handleLogin(request, reply, 'partner'))
  app.post('/auth/admin/login', (request, reply) => handleLogin(request, reply, 'admin'))
  // Backwards-compatible generic login
  app.post('/auth/login', (request, reply) => handleLogin(request, reply))

  app.post('/auth/logout', async (request, reply) => {
    await revokeSessionByToken(sessionTokenFrom(request))
    clearSessionCookie(reply)
    return reply.send({ ok: true })
  })

  app.post('/auth/logout-all', { preHandler: guard('POST /v1/auth/logout-all') }, async (request, reply) => {
    await revokeAllSessions(request.user!.id)
    clearSessionCookie(reply)
    return reply.send({ ok: true })
  })

  app.get('/auth/me', { preHandler: guard('GET /v1/auth/me') }, async (request) => {
    return sessionUserDto(request.user!)
  })

  // Always 204 so the endpoint cannot be used to find out whether an email is registered.
  app.post('/auth/password/forgot', async (request, reply) => {
    const input = forgotPasswordSchema.parse(request.body)
    const found = await db.select().from(users).where(eq(users.email, input.email)).limit(1)
    const user = found[0]

    if (user) {
      const token = await issueResetToken(user.id)
      if (env.NODE_ENV === 'development') {
        request.log.info(
          { resetLink: `${env.WEB_ORIGIN}/reset/${token}` },
          'Password reset link (development only, valid 60 minutes)',
        )
      }
    }

    return reply.status(204).send()
  })

  app.post('/auth/password/reset', async (request, reply) => {
    const input = resetPasswordSchema.parse(request.body)
    const tokenHash = sha256Hex(input.token)
    const found = await db
      .select()
      .from(passwordResets)
      .where(and(eq(passwordResets.tokenHash, tokenHash), isNull(passwordResets.usedAt), gt(passwordResets.expiresAt, new Date())))
      .limit(1)
    const reset = found[0]
    if (!reset) {
      return reply.status(400).send({
        error: 'BadRequest',
        message: 'This reset link is invalid or has expired. Request a new one.',
      })
    }

    const passwordHash = await hashPassword(input.password)
    const now = new Date()
    await db.transaction(async (tx) => {
      await tx.update(users).set({ passwordHash }).where(eq(users.id, reset.userId))
      await tx
        .update(passwordResets)
        .set({ usedAt: now })
        .where(and(eq(passwordResets.userId, reset.userId), isNull(passwordResets.usedAt)))
    })
    // Changing the password signs out every session for this account.
    await revokeAllSessions(reset.userId)
    clearSessionCookie(reply)
    return reply.send({ ok: true })
  })

  app.post('/auth/password/change', { preHandler: guard('POST /v1/auth/password/change') }, async (request, reply) => {
    const input = changePasswordSchema.parse(request.body)
    const session = request.user!
    const found = await db.select().from(users).where(eq(users.id, session.id)).limit(1)
    const user = found[0]
    if (!user || !(await verifyPassword(user.passwordHash, input.currentPassword))) {
      return reply.status(400).send({ error: 'BadRequest', message: 'Current password is incorrect.' })
    }

    const passwordHash = await hashPassword(input.newPassword)
    await db.update(users).set({ passwordHash }).where(eq(users.id, user.id))
    // Every other session for this user is deleted; the current one stays signed in.
    await revokeOtherSessions(user.id, session.tokenHash)
    return reply.send({ ok: true })
  })

  app.post('/auth/invites/accept', async (request, reply) => {
    const input = acceptInviteSchema.parse(request.body)
    const tokenHash = sha256Hex(input.token)
    const found = await db.select().from(invites).where(eq(invites.tokenHash, tokenHash)).limit(1)
    const invite = found[0]
    if (!invite || invite.acceptedAt || invite.expiresAt.getTime() <= Date.now()) {
      return reply.status(400).send({
        error: 'BadRequest',
        message: 'This invite is invalid, expired or already used. Ask an admin for a new one.',
      })
    }

    const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, invite.email)).limit(1)
    if (existing[0]) {
      return reply.status(409).send({ error: 'Conflict', message: 'Email already registered.' })
    }

    const passwordHash = await hashPassword(input.password)
    const created = await db.transaction(async (tx) => {
      // Claim the invite atomically: only one accept can flip accepted_at from null.
      const claimResult = await tx
        .update(invites)
        .set({ acceptedAt: new Date() })
        .where(and(eq(invites.id, invite.id), isNull(invites.acceptedAt)))
      if (claimResult[0].affectedRows === 0) return null

      const userId = randomUUID()
      await tx
        .insert(users)
        .values({ id: userId, email: invite.email, name: input.name, passwordHash, role: invite.role, lastLoginAt: new Date() })
      const user = (await tx.select().from(users).where(eq(users.id, userId)).limit(1))[0]!

      if (invite.partnerId) {
        // Only link a partner row that has no account yet (or is already this account).
        await tx
          .update(partners)
          .set({ userId: user.id, active: true })
          .where(
            and(
              eq(partners.id, invite.partnerId),
              or(isNull(partners.userId), eq(partners.userId, user.id)),
            ),
          )
        const linked = await tx.select({ userId: partners.userId }).from(partners).where(eq(partners.id, invite.partnerId)).limit(1)
        if (!linked[0] || linked[0].userId !== user.id) {
          throw httpError(409, 'Conflict', 'This partner profile is already linked to another account.')
        }
      }
      return user
    })

    if (!created) {
      return reply.status(400).send({
        error: 'BadRequest',
        message: 'This invite is invalid, expired or already used. Ask an admin for a new one.',
      })
    }

    const token = await createSession(created.id, { ip: request.ip, userAgent: request.headers['user-agent'] })
    setSessionCookie(reply, token)
    return reply.status(201).send(await userDto(created))
  })
}

/** Creates a single-use password reset token (60 minutes) and cancels the older ones. */
export async function issueResetToken(userId: string): Promise<string> {
  const token = randomToken(32)
  await db
    .update(passwordResets)
    .set({ usedAt: new Date() })
    .where(and(eq(passwordResets.userId, userId), isNull(passwordResets.usedAt)))
  await db.insert(passwordResets).values({ userId, tokenHash: sha256Hex(token), expiresAt: new Date(Date.now() + RESET_TTL_MS) })
  return token
}

/** Shared with the admin module: creates a single-use invite and returns the plain token once. */
export async function createInvite(input: { email: string; role: 'partner' | 'admin'; partnerId?: string }) {
  if (input.partnerId) {
    const partner = await db.select().from(partners).where(eq(partners.id, input.partnerId)).limit(1)
    if (!partner[0]) throw httpError(404, 'NotFound', 'Partner not found.')
  }
  const token = randomToken(32)
  const inviteId = randomUUID()
  await db.insert(invites).values({
    id: inviteId,
    email: input.email,
    role: input.role,
    partnerId: input.partnerId ?? null,
    tokenHash: sha256Hex(token),
    expiresAt: new Date(Date.now() + INVITE_TTL_MS),
  })
  const row = (await db.select().from(invites).where(eq(invites.id, inviteId)).limit(1))[0]!
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    partnerId: row.partnerId,
    expiresAt: row.expiresAt.toISOString(),
    acceptedAt: null,
    createdAt: row.createdAt.toISOString(),
    token,
    link: `${env.WEB_ORIGIN}/invite/${token}`,
  }
}
