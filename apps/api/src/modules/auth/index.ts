import { randomInt, randomUUID } from 'node:crypto'
import { and, count, desc, eq, gt, isNull, or } from 'drizzle-orm'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import {
  acceptInviteSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  lookInviteSchema,
  phoneCodeRequestSchema,
  registerSchema,
  resetCodeSchema,
  resetPasswordSchema,
  type InviteLookDto,
  type Role,
} from '@safar/shared'
import { db } from '../../db/index.js'
import { invites, partners, passwordResets, phoneVerifications, users, type UserRow } from '../../db/schema.js'
import { env } from '../../env.js'
import { randomToken, safeEqual, sha256Hex } from '../../lib/crypto.js'
import { publicLink } from '../../lib/public-link.js'
import { httpError } from '../../lib/http-error.js'
import { getDummyHash, hashPassword, verifyPassword } from '../../lib/password.js'
import { guard } from '../../plugins/auth-guard.js'
import { allowPerHour, clearLoginFailures, loginLockedFor, LOGIN_LOCKOUT_MINUTES, recordLoginFailure } from '../../plugins/rate-limit.js'
import {
  ALL_ROLES,
  clearLegacySessionCookie,
  clearSessionCookie,
  createSession,
  resolveSession,
  roleHint,
  purgeExpiredSessions,
  revokeAllSessions,
  revokeOtherSessions,
  revokeSessionByToken,
  sessionTokenFrom,
  setSessionCookie,
  type SessionUser,
  authenticate,
} from '../../plugins/session.js'
import { serializeUser } from '../serialize.js'
import { sendWhatsappCode, whatsappReady } from '../whatsapp/openwa.js'
import { localeOf, type WaLocale } from '../whatsapp/words.js'
import { codeMessage, tellPasswordChanged, tellWelcome } from './messages.js'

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
  setSessionCookie(reply as Parameters<typeof setSessionCookie>[0], token, user.role)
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

const codeHash = (holder: string, code: string) => sha256Hex(`${env.SESSION_SECRET}:phone:${holder}:${code}`)
/** A sign-up code belongs to a number; a password code belongs to one account, never to its number. */
const accountHolder = (userId: string) => `u:${userId.replace(/-/g, '').slice(0, 18)}`

const NOT_LINKED = 'We cannot send WhatsApp messages right now. Try again in a few minutes.'

/** No WhatsApp line is linked, so no code can be sent or checked: sign-up falls back to
 *  email + password (the number is still collected for the trip), and a password reset
 *  token is issued for email delivery. Test runs keep the code path so it stays covered. */
const whatsappDown = () => env.NODE_ENV !== 'test' && !whatsappReady()

/** A fresh code for this holder. Only the newest one works. */
async function makeCode(holder: string, ip: string): Promise<{ id: string; code: string }> {
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  await db
    .update(phoneVerifications)
    .set({ usedAt: new Date() })
    .where(and(eq(phoneVerifications.phone, holder), isNull(phoneVerifications.usedAt)))
  const id = randomUUID()
  await db.insert(phoneVerifications).values({ id, phone: holder, codeHash: codeHash(holder, code), ip, expiresAt: new Date(Date.now() + CODE_TTL_MS) })
  return { id, code }
}

async function handleSendPhoneCode(request: FastifyRequest, reply: FastifyReply) {
  const input = phoneCodeRequestSchema.parse(request.body)
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000)

  if (input.email) {
    const taken = await db.select({ id: users.id }).from(users).where(eq(users.email, input.email)).limit(1)
    if (taken[0]) return reply.status(409).send({ error: 'Conflict', message: 'Email already registered.' })
  }

  // No line linked: say so plainly and let the sign-up continue with email + password,
  // instead of failing the traveller with a gateway error he cannot act on.
  if (whatsappDown()) return reply.send({ whatsappAvailable: false, expiresInSeconds: 0, resendInSeconds: 0 })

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

  const { id: rowId, code } = await makeCode(input.phone, request.ip)
  if (env.NODE_ENV !== 'production') request.log.info({ phone: input.phone, code }, 'phone verification code (dev only)')
  try {
    await sendWhatsappCode({ toNumber: input.phone, code, message: codeMessage(code, 'signup', input.locale ?? 'en') })
  } catch (error) {
    await db.delete(phoneVerifications).where(eq(phoneVerifications.id, rowId))
    request.log.warn({ error }, 'sign-up code not sent')
    return reply.status(502).send({ error: 'BadGateway', message: whatsappReady() ? 'We could not send the WhatsApp code.' : NOT_LINKED })
  }
  return reply.send({ whatsappAvailable: true, expiresInSeconds: CODE_TTL_MS / 1000, resendInSeconds: CODE_RESEND_MS / 1000 })
}

/** Checks the code of this holder; marks it used when right, counts the try when wrong. */
async function checkCode(holder: string, code: string): Promise<string | null> {
  const row = (
    await db
      .select()
      .from(phoneVerifications)
      .where(and(eq(phoneVerifications.phone, holder), isNull(phoneVerifications.usedAt), gt(phoneVerifications.expiresAt, new Date())))
      .orderBy(desc(phoneVerifications.createdAt))
      .limit(1)
  )[0]
  if (!row) return 'This code has expired. Ask for a new one.'
  if (row.attempts >= CODE_MAX_ATTEMPTS) return 'Too many wrong codes. Ask for a new one.'
  if (!safeEqual(row.codeHash, codeHash(holder, code))) {
    await db.update(phoneVerifications).set({ attempts: row.attempts + 1 }).where(eq(phoneVerifications.id, row.id))
    return 'This code is not correct.'
  }
  await db.update(phoneVerifications).set({ usedAt: new Date() }).where(eq(phoneVerifications.id, row.id))
  return null
}

/** A traveller opens his account himself. A partner gets the link to his when he applies. */
async function handleRegister(request: FastifyRequest, reply: FastifyReply) {
  const input = registerSchema.parse(request.body)
  const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, input.email)).limit(1)
  if (existing[0]) {
    return reply.status(409).send({ error: 'Conflict', message: 'Email already registered.' })
  }

  if (input.code) {
    const codeProblem = await checkCode(input.phone, input.code)
    if (codeProblem) return reply.status(400).send({ error: 'BadRequest', message: codeProblem })
  } else if (!whatsappDown()) {
    // WhatsApp can send codes, so the number must be proven as before.
    return reply.status(400).send({ error: 'BadRequest', message: 'Enter the 6-digit code.' })
  } else if (!allowPerHour(`register-ip:${request.ip}`, CODES_PER_IP_PER_HOUR) || !allowPerHour(`register:${input.email}`, CODES_PER_PHONE_PER_HOUR)) {
    // The email-only path has no code to slow it down, so it is rate-limited instead.
    return reply.status(429).send({ error: 'TooManyRequests', message: 'Too many accounts asked. Try again in an hour.' })
  }

  const userId = randomUUID()
  await db.insert(users).values({
    id: userId,
    email: input.email,
    name: input.name,
    phone: input.phone,
    passwordHash: await hashPassword(input.password),
    role: 'traveller',
    lastLoginAt: new Date(),
  })
  const user = (await db.select().from(users).where(eq(users.id, userId)).limit(1))[0]!
  await tellWelcome(user, input.locale ?? 'en')

  const ua = typeof request.headers['user-agent'] === 'string' ? request.headers['user-agent'] : undefined
  const token = await createSession(user.id, { ip: request.ip, userAgent: ua })
  setSessionCookie(reply as Parameters<typeof setSessionCookie>[0], token, user.role)
  return reply.status(201).send(await userDto(user))
}

const BAD_LINK = 'This reset link is invalid or has expired. Request a new one.'
/** One answer for a wrong code, an old one and an unknown email. */
const BAD_RESET_CODE = 'This code is not correct or has expired. Check it or ask for a new one.'
const RESET_TRIES_PER_HOUR = 20

/** Where an account is written to: its own number, or the one of its business. */
async function numberOf(user: Pick<UserRow, 'id' | 'phone' | 'role'>): Promise<string | null> {
  if (user.phone || user.role !== 'partner') return user.phone
  const [company] = await db.select({ phone: partners.phone, whatsapp: partners.whatsapp }).from(partners).where(eq(partners.userId, user.id)).limit(1)
  return company?.whatsapp || company?.phone || null
}

async function sendResetCode(request: FastifyRequest, email: string, locale?: WaLocale): Promise<void> {
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1)
  if (!user?.active) return
  const toNumber = await numberOf(user)
  if (!toNumber) return void request.log.warn({ userId: user.id }, 'password code asked for an account without a phone number')
  const holder = accountHolder(user.id)
  const [last] = await db.select({ createdAt: phoneVerifications.createdAt }).from(phoneVerifications).where(eq(phoneVerifications.phone, holder)).orderBy(desc(phoneVerifications.createdAt)).limit(1)
  // Pressed twice: the code that was just sent still works.
  if (last && Date.now() - last.createdAt.getTime() < CODE_RESEND_MS - 5_000) return
  const { id, code } = await makeCode(holder, request.ip)
  if (env.NODE_ENV === 'development') request.log.info({ email, code }, 'password code (development only)')
  try {
    await sendWhatsappCode({ toNumber, code, message: codeMessage(code, 'reset', locale ?? localeOf(user.prefs, user.role === 'partner' ? 'fr' : 'en')) })
  } catch (error) {
    await db.delete(phoneVerifications).where(eq(phoneVerifications.id, id))
    throw error
  }
}

/** The account a code may change, once. Unknown emails count their tries too, so they answer alike. */
async function userOfResetCode(email: string, code: string): Promise<UserRow | undefined> {
  if (!allowPerHour(`reset-try:${email}`, RESET_TRIES_PER_HOUR)) throw httpError(429, 'TooManyRequests', 'Too many tries. Try again in an hour.')
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1)
  if (!user?.active) return undefined
  return (await checkCode(accountHolder(user.id), code)) === null ? user : undefined
}

async function userOfResetLink(token: string): Promise<UserRow | undefined> {
  const [found] = await db
    .select({ user: users })
    .from(passwordResets)
    .innerJoin(users, eq(passwordResets.userId, users.id))
    .where(and(eq(passwordResets.tokenHash, sha256Hex(token)), isNull(passwordResets.usedAt), gt(passwordResets.expiresAt, new Date())))
    .limit(1)
  return found?.user
}

const BAD_INVITE = { error: 'BadRequest', message: 'This invite is invalid, expired or already used. Ask an admin for a new one.' }

/** The invite of this token while it can still be used. */
async function openInvite(token: string) {
  const [invite] = await db.select().from(invites).where(eq(invites.tokenHash, sha256Hex(token))).limit(1)
  return invite && !invite.acceptedAt && invite.expiresAt.getTime() > Date.now() ? invite : undefined
}

export async function authModule(app: FastifyInstance): Promise<void> {
  // Returns the CSRF token the web app must echo in x-csrf-token on state-changing requests.
  app.get('/auth/csrf', async (request) => ({ token: request.csrfToken }))

  // Whether WhatsApp codes can be sent right now, so sign-up and password screens can
  // offer the email path instead of a code that will never arrive.
  app.get('/auth/methods', async () => ({ whatsapp: !whatsappDown() }))

  // Role-separated registration endpoints
  // Sign-up step 1: send a 6-digit code to the phone number by WhatsApp.
  app.post('/auth/phone/code', (request, reply) => handleSendPhoneCode(request, reply))
  app.post('/auth/traveller/register', (request, reply) => handleRegister(request, reply))
  // Backwards-compatible self-register (traveller only)
  app.post('/auth/register', (request, reply) => handleRegister(request, reply))

  // Role-separated login endpoints
  app.post('/auth/traveller/login', (request, reply) => handleLogin(request, reply, 'traveller'))
  app.post('/auth/partner/login', (request, reply) => handleLogin(request, reply, 'partner'))
  app.post('/auth/admin/login', (request, reply) => handleLogin(request, reply, 'admin'))
  // Backwards-compatible generic login
  app.post('/auth/login', (request, reply) => handleLogin(request, reply))

  // Signing out ends one role's session only: ?role=partner leaves a traveller
  // session in the same browser untouched, and the other way round.
  app.post('/auth/logout', async (request, reply) => {
    const role = roleHint(request)
    if (role) {
      await revokeSessionByToken(sessionTokenFrom(request, role))
      clearSessionCookie(reply, role)
      // A pre-split cookie for this same role goes too; another role's stays.
      const legacy = sessionTokenFrom(request)
      if (legacy && (await resolveSession(legacy))?.role === role) {
        await revokeSessionByToken(legacy)
        clearLegacySessionCookie(reply)
      }
    } else {
      for (const one of ALL_ROLES) await revokeSessionByToken(sessionTokenFrom(request, one))
      await revokeSessionByToken(sessionTokenFrom(request))
      clearSessionCookie(reply)
      clearLegacySessionCookie(reply)
    }
    return reply.send({ ok: true })
  })

  app.post('/auth/logout-all', { preHandler: guard('POST /v1/auth/logout-all') }, async (request, reply) => {
    await revokeAllSessions(request.user!.id)
    clearSessionCookie(reply, request.user!.role)
    return reply.send({ ok: true })
  })

  /** The same answer for a page open to everyone: nobody signed in is not an error there. */
  app.get('/auth/session', async (request, reply) => {
    const hint = roleHint(request)
    const user = await authenticate(request, reply, hint ? [hint] : undefined)
    return { user: user ? sessionUserDto(user) : null }
  })

  app.get('/auth/me', { preHandler: guard('GET /v1/auth/me') }, async (request) => {
    return sessionUserDto(request.user!)
  })

  // Sends a code to the WhatsApp number of the account. The answer, and the time it takes, are the
  // same for every email, so it cannot be used to find out which ones are registered.
  app.post('/auth/password/forgot', async (request, reply) => {
    const input = forgotPasswordSchema.parse(request.body)
    if (!allowPerHour(`forgot-ip:${request.ip}`, CODES_PER_IP_PER_HOUR) || !allowPerHour(`forgot:${input.email}`, CODES_PER_PHONE_PER_HOUR)) {
      return reply.status(429).send({ error: 'TooManyRequests', message: 'Too many codes asked. Try again in an hour.' })
    }
    if (whatsappDown()) {
      // No WhatsApp line: issue the usual hashed, expiring reset token for email delivery
      // instead of failing. There is no email provider yet, so delivery is logged for the
      // operator; the answer stays 204 either way and reveals nothing about the email.
      void (async () => {
        const [user] = await db.select().from(users).where(eq(users.email, input.email)).limit(1)
        if (!user?.active) return
        await issueResetToken(user.id)
        request.log.warn({ userId: user.id }, 'password reset token issued; no WhatsApp line and no email provider to deliver it')
      })().catch((error) => request.log.error(error, 'password reset token not issued'))
      return reply.status(204).send()
    }
    void sendResetCode(request, input.email, input.locale).catch((error) => request.log.error(error, 'password code not sent'))
    return reply.status(204).send()
  })

  app.post('/auth/password/code', async (request, reply) => {
    const { email, code } = resetCodeSchema.parse(request.body)
    const user = await userOfResetCode(email, code)
    if (!user) return reply.status(400).send({ error: 'BadRequest', message: BAD_RESET_CODE })
    return { token: await issueResetToken(user.id) }
  })

  app.post('/auth/password/reset', async (request, reply) => {
    const input = resetPasswordSchema.parse(request.body)
    const user = await userOfResetLink(input.token)
    if (!user) return reply.status(400).send({ error: 'BadRequest', message: BAD_LINK })

    const passwordHash = await hashPassword(input.password)
    await db.transaction(async (tx) => {
      await tx.update(users).set({ passwordHash }).where(eq(users.id, user.id))
      await tx
        .update(passwordResets)
        .set({ usedAt: new Date() })
        .where(and(eq(passwordResets.userId, user.id), isNull(passwordResets.usedAt)))
    })
    // Changing the password signs out every session for this account.
    await revokeAllSessions(user.id)
    clearLoginFailures(request.ip, user.email)
    clearSessionCookie(reply, user.role)
    await tellPasswordChanged({ ...user, phone: await numberOf(user) }, input.locale ?? localeOf(user.prefs, user.role === 'partner' ? 'fr' : 'en'))
    return reply.send({ ok: true, role: user.role })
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
    await tellPasswordChanged({ ...user, phone: await numberOf(user) }, localeOf(user.prefs, user.role === 'partner' ? 'fr' : 'en'))
    return reply.send({ ok: true })
  })

  // What the link is for, so he sees his business and his email before he chooses a password.
  app.post('/auth/invites/look', async (request, reply) => {
    const invite = await openInvite(lookInviteSchema.parse(request.body).token)
    if (!invite) return reply.status(400).send(BAD_INVITE)
    const [partner] = invite.partnerId
      ? await db.select({ name: partners.name, type: partners.type, kind: partners.kind, city: partners.city, active: partners.active }).from(partners).where(eq(partners.id, invite.partnerId)).limit(1)
      : []
    const look: InviteLookDto = { email: invite.email, role: invite.role, partner: partner ?? null }
    return look
  })

  app.post('/auth/invites/accept', async (request, reply) => {
    const input = acceptInviteSchema.parse(request.body)
    const invite = await openInvite(input.token)
    if (!invite) return reply.status(400).send(BAD_INVITE)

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

      const [company] = invite.partnerId ? await tx.select({ phone: partners.phone }).from(partners).where(eq(partners.id, invite.partnerId)).limit(1) : []
      const userId = randomUUID()
      await tx
        .insert(users)
        .values({ id: userId, email: invite.email, name: input.name, phone: company?.phone ?? null, passwordHash, role: invite.role, lastLoginAt: new Date() })
      const user = (await tx.select().from(users).where(eq(users.id, userId)).limit(1))[0]!

      if (invite.partnerId) {
        // Only link a partner row that has no account yet (or is already this account). Opening his
        // account is not an approval: a business an admin has not let in yet still waits.
        await tx
          .update(partners)
          .set({ userId: user.id })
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

    if (!created) return reply.status(400).send(BAD_INVITE)

    const token = await createSession(created.id, { ip: request.ip, userAgent: request.headers['user-agent'] })
    setSessionCookie(reply, token, created.role)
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
    link: publicLink(`/invite/${token}`),
  }
}
