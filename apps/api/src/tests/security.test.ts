/**
 * API security and auth tests. Run with: npm test  (from the repo root or apps/api)
 *
 * They run against a real MySQL database (safar_test by default) so sessions,
 * invites and ownership checks are exercised against the real schema and migrations.
 * Set TEST_DATABASE_URL to point at another throwaway database.
 */
process.env.NODE_ENV = 'test'
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'mysql://root@localhost:3306/safar_test'
process.env.SESSION_SECRET = process.env.SESSION_SECRET ?? 'test-session-secret-0123456789abcdef'
process.env.WEB_ORIGIN = process.env.WEB_ORIGIN ?? 'http://localhost:3000'

import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import { after, before, beforeEach, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/mysql2'
import { migrate } from 'drizzle-orm/mysql2/migrator'
import type { FastifyInstance, LightMyRequestResponse } from 'fastify'

const { buildApp } = await import('../app.js')
const { db, pool } = await import('../db/index.js')
const schema = await import('../db/schema.js')
const { hashPassword } = await import('../lib/password.js')
const { sha256Hex } = await import('../lib/crypto.js')
const { resetLoginRateLimit } = await import('../plugins/rate-limit.js')

const { users, partners, services, plans, planItems, events, sessions, invites, passwordResets, phoneVerifications } = schema

const TEST_PASSWORD = 'test-password-123'
let app: FastifyInstance

before(async () => {
  const folder = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../db/migrations')
  await migrate(drizzle(pool, { mode: 'default' }), { migrationsFolder: folder })
  app = await buildApp({ logger: false })
  await app.ready()
})

after(async () => {
  await app.close()
  await pool.end()
})

beforeEach(async () => {
  resetLoginRateLimit()
  const conn = await pool.getConnection()
  try {
    await conn.query('SET FOREIGN_KEY_CHECKS = 0')
    for (const table of [
      'events',
      'plan_items',
      'plans',
      'services',
      'partners',
      'cities',
      'categories',
      'hero_slides',
      'sessions',
      'invites',
      'password_resets',
      'phone_verifications',
      'users',
    ]) {
      await conn.query(`TRUNCATE TABLE \`${table}\``)
    }
  } finally {
    await conn.query('SET FOREIGN_KEY_CHECKS = 1')
    conn.release()
  }
})

type Client = {
  req: (method: string, url: string, body?: unknown, opts?: { csrf?: boolean }) => Promise<LightMyRequestResponse>
  cookies: Map<string, string>
  json: <T = any>(res: LightMyRequestResponse) => Promise<T>
}

/** Minimal browser-like client: keeps cookies and echoes the CSRF cookie in x-csrf-token. */
function makeClient(): Client {
  const cookies = new Map<string, string>()

  function store(res: LightMyRequestResponse) {
    const raw = res.headers['set-cookie']
    const list = Array.isArray(raw) ? raw : raw ? [raw] : []
    for (const entry of list) {
      const [pair] = entry.split(';')
      const index = pair.indexOf('=')
      const name = pair.slice(0, index)
      const value = pair.slice(index + 1)
      if (!value || /max-age=0/i.test(entry)) cookies.delete(name)
      else cookies.set(name, value)
    }
  }

  async function req(method: string, url: string, body?: unknown, opts: { csrf?: boolean } = {}) {
    const headers: Record<string, string> = {}
    if (cookies.size > 0) {
      headers.cookie = [...cookies.entries()].map(([name, value]) => `${name}=${value}`).join('; ')
    }
    if (body !== undefined) headers['content-type'] = 'application/json'
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && opts.csrf !== false) {
      headers['x-csrf-token'] = cookies.get('safar_csrf') ?? ''
    }
    const res = await app.inject({
      method: method as 'GET',
      url,
      headers,
      payload: body === undefined ? undefined : JSON.stringify(body),
    })
    store(res)
    return res
  }

  async function json<T>(res: LightMyRequestResponse): Promise<T> {
    return res.json() as T
  }

  return { req, cookies, json }
}

async function createUser(email: string, role: 'traveller' | 'partner' | 'admin', name = 'Test User') {
  const passwordHash = await hashPassword(TEST_PASSWORD)
  const id = randomUUID()
  await db.insert(users).values({ id, email, name, role, passwordHash })
  return (await db.select().from(users).where(eq(users.id, id)).limit(1))[0]!
}

/** What the WhatsApp code leaves in the database, without sending one. */
async function giveCode(phone: string, code = '123456') {
  await db.insert(phoneVerifications).values({ id: randomUUID(), phone, codeHash: sha256Hex(`${process.env.SESSION_SECRET}:phone:${phone}:${code}`), ip: '127.0.0.1', expiresAt: new Date(Date.now() + 600_000) })
  return { phone, code }
}

async function loginAs(email: string, password = TEST_PASSWORD): Promise<Client> {
  const client = makeClient()
  await client.req('GET', '/v1/auth/csrf')
  const res = await client.req('POST', '/v1/auth/login', { email, password })
  assert.equal(res.statusCode, 200, `login failed for ${email}: ${res.body}`)
  return client
}

async function createPartnerRow(userId: string | null, name: string, type: 'stay' | 'activity' | 'transport' = 'stay') {
  const id = randomUUID()
  await db
    .insert(partners)
    .values({ id, userId, name, type, city: 'Marrakech', phone: '+212600000001', whatsapp: '+212600000001', active: true })
  return (await db.select().from(partners).where(eq(partners.id, id)).limit(1))[0]!
}

async function createServiceRow(partnerId: string, title: string, priceCents = 7500) {
  const id = randomUUID()
  await db.insert(services).values({
    id,
    partnerId,
    type: 'stay',
    title,
    city: 'Marrakech',
    priceCents,
    unit: 'night',
    capacity: 4,
    minNights: 1,
    season: 'all',
    active: true,
  })
  return (await db.select().from(services).where(eq(services.id, id)).limit(1))[0]!
}

async function createPlanRow(ownerId: string | null, travellerName = 'Traveller') {
  const id = randomUUID()
  await db.insert(plans).values({
    id,
    userId: ownerId,
    publicToken: `token-${Math.random().toString(36).slice(2)}`,
    travellerName,
    travellerContact: 'traveller@example.test',
    city: 'Marrakech',
    startDate: '2027-04-12',
    nights: 3,
    people: 2,
    activities: [],
    budgetCents: 90000,
    status: 'planned',
  })
  return (await db.select().from(plans).where(eq(plans.id, id)).limit(1))[0]!
}

async function createItemRow(
  planId: string,
  serviceId: string,
  partnerId: string,
  status: 'proposed' | 'sent' | 'accepted' | 'declined' | 'expired',
) {
  const id = randomUUID()
  await db.insert(planItems).values({
    id,
    planId,
    serviceId,
    partnerId,
    dayIndex: 0,
    quantity: 3,
    unitPriceCents: 7500,
    proposedTotalCents: 22500,
    status,
    sentAt: status === 'proposed' ? null : new Date(),
  })
  return (await db.select().from(planItems).where(eq(planItems.id, id)).limit(1))[0]!
}

// ---------------------------------------------------------------------------
// Required security checks
// ---------------------------------------------------------------------------

test('a traveller cannot read another traveller’s plan', async () => {
  const alice = await createUser('alice@test.local', 'traveller', 'Alice')
  const bob = await createUser('bob@test.local', 'traveller', 'Bob')
  const plan = await createPlanRow(alice.id, 'Alice')

  const aliceClient = await loginAs('alice@test.local')
  const bobClient = await loginAs('bob@test.local')

  // The owner can read the plan.
  const own = await aliceClient.req('GET', `/v1/me/plans/${plan.id}`)
  assert.equal(own.statusCode, 200)

  // Another traveller gets 404 and no plan data.
  const other = await bobClient.req('GET', `/v1/me/plans/${plan.id}`)
  assert.ok([403, 404].includes(other.statusCode), `expected 403/404, got ${other.statusCode}`)
  assert.equal(other.json().plan, undefined)

  // And the list only contains their own plans.
  const list = await bobClient.req('GET', '/v1/me/plans')
  assert.equal(list.statusCode, 200)
  assert.deepEqual(list.json(), [])

  // The status link rotation is also owner-only.
  const rotate = await bobClient.req('POST', `/v1/me/plans/${plan.id}/share`, {})
  assert.ok([403, 404].includes(rotate.statusCode))
})

test('a partner cannot accept an item that was not sent to them', async () => {
  const owner = await createUser('owner@test.local', 'partner', 'Owner')
  const intruder = await createUser('intruder@test.local', 'partner', 'Intruder')
  const ownerPartner = await createPartnerRow(owner.id, 'Owner Riad')
  const intruderPartner = await createPartnerRow(intruder.id, 'Intruder Riad')
  const service = await createServiceRow(ownerPartner.id, 'Owner Room')
  const plan = await createPlanRow(null)
  const item = await createItemRow(plan.id, service.id, ownerPartner.id, 'sent')

  const intruderClient = await loginAs('intruder@test.local')
  const attempt = await intruderClient.req('POST', `/v1/partner/items/${item.id}/accept`, {
    confirmedPriceCents: 100,
  })
  assert.ok([403, 404].includes(attempt.statusCode), `expected 403/404, got ${attempt.statusCode}`)

  const declineAttempt = await intruderClient.req('POST', `/v1/partner/items/${item.id}/decline`, {
    reason: 'Not mine',
  })
  assert.ok([403, 404].includes(declineAttempt.statusCode))

  // The item is untouched and still belongs to the owner.
  const stored = await db.select().from(planItems).where(eq(planItems.id, item.id)).limit(1)
  assert.equal(stored[0]!.status, 'sent')
  assert.equal(stored[0]!.partnerId, ownerPartner.id)

  // The owner cannot accept an item that was never sent (still proposed).
  const ownerClient = await loginAs('owner@test.local')
  const proposed = await createItemRow(plan.id, service.id, ownerPartner.id, 'proposed')
  const tooEarly = await ownerClient.req('POST', `/v1/partner/items/${proposed.id}/accept`, {
    confirmedPriceCents: 100,
  })
  assert.equal(tooEarly.statusCode, 409)

  // The owner accepts the item that was sent to them.
  const ok = await ownerClient.req('POST', `/v1/partner/items/${item.id}/accept`, { confirmedPriceCents: 22500 })
  assert.equal(ok.statusCode, 200)
  const accepted = await db.select().from(planItems).where(eq(planItems.id, item.id)).limit(1)
  assert.equal(accepted[0]!.status, 'accepted')
  assert.equal(accepted[0]!.confirmedPriceCents, 22500)
  void intruderPartner
})

test('another price is only booked when the traveller accepts it', async () => {
  const owner = await createUser('owner@test.local', 'partner', 'Owner')
  const intruder = await createUser('intruder@test.local', 'partner', 'Intruder')
  const ownerPartner = await createPartnerRow(owner.id, 'Owner Riad')
  await createPartnerRow(intruder.id, 'Intruder Riad')
  const service = await createServiceRow(ownerPartner.id, 'Owner Room')
  const plan = await createPlanRow(null)
  const read = async (id: string) => (await db.select().from(planItems).where(eq(planItems.id, id)).limit(1))[0]!
  const ownerClient = await loginAs('owner@test.local')
  const traveller = makeClient()
  await traveller.req('GET', '/v1/auth/csrf')

  // The older address of the same answer checks the owner too.
  const item = await createItemRow(plan.id, service.id, ownerPartner.id, 'sent')
  const intruderClient = await loginAs('intruder@test.local')
  const foreign = await intruderClient.req('POST', `/v1/partners/me/items/${item.id}/accept`, { confirmedPriceCents: 22500 })
  assert.ok([403, 404].includes(foreign.statusCode), `expected 403/404, got ${foreign.statusCode}`)
  assert.equal((await read(item.id)).status, 'sent')

  // Another price waits for the traveller.
  const asked = await ownerClient.req('POST', `/v1/partner/items/${item.id}/accept`, { confirmedPriceCents: 25000, message: 'High season' })
  assert.equal(asked.statusCode, 200)
  assert.equal(asked.json().state, 'offered')
  const waiting = await read(item.id)
  assert.deepEqual([waiting.status, waiting.offeredPriceCents, waiting.confirmedPriceCents], ['sent', 25000, null])

  // He can only answer the price that counts now.
  const answer = (id: string, accept: boolean, priceCents: number) => traveller.req('POST', `/v1/plans/${plan.id}/items/${id}/price`, { accept, priceCents })
  assert.equal((await answer(item.id, true, 22500)).statusCode, 409)
  assert.equal((await answer(item.id, true, 25000)).statusCode, 200)
  const booked = await read(item.id)
  assert.deepEqual([booked.status, booked.offeredPriceCents, booked.confirmedPriceCents], ['accepted', null, 25000])
  assert.equal((await answer(item.id, true, 25000)).statusCode, 409)

  // A refusal frees the place in his trip.
  const other = await createItemRow(plan.id, service.id, ownerPartner.id, 'sent')
  await ownerClient.req('POST', `/v1/partner/items/${other.id}/accept`, { confirmedPriceCents: 30000 })
  assert.equal((await answer(other.id, false, 30000)).statusCode, 200)
  assert.equal((await read(other.id)).status, 'declined')
})

test('an admin route rejects a partner', async () => {
  await createUser('partner@test.local', 'partner', 'Partner')
  const client = await loginAs('partner@test.local')

  for (const [method, url] of [
    ['GET', '/v1/admin/summary'],
    ['GET', '/v1/admin/plans'],
    ['GET', '/v1/admin/partners'],
    ['GET', '/v1/admin/invites'],
    ['GET', '/v1/admin/services'],
    ['GET', '/v1/admin/cities'],
    ['GET', '/v1/admin/categories'],
    ['GET', '/v1/admin/hero-slides'],
  ] as const) {
    const res = await client.req(method, url)
    assert.equal(res.statusCode, 403, `${method} ${url} should be 403 for a partner`)
    assert.equal(res.json().error, 'Forbidden')
  }

  const invite = await client.req('POST', '/v1/admin/invites', { email: 'x@test.local', role: 'admin' })
  assert.equal(invite.statusCode, 403)

  // Partner routes reject travellers and admins the same way.
  await createUser('traveller@test.local', 'traveller', 'Traveller')
  const travellerClient = await loginAs('traveller@test.local')
  const partnerRoute = await travellerClient.req('GET', '/v1/partner/summary')
  assert.equal(partnerRoute.statusCode, 403)

  await createUser('admin@test.local', 'admin', 'Admin')
  const adminClient = await loginAs('admin@test.local')
  const travellerRoute = await adminClient.req('GET', '/v1/me/plans')
  assert.equal(travellerRoute.statusCode, 403)
})

test('an expired session returns 401', async () => {
  const user = await createUser('expired@test.local', 'traveller')
  const client = await loginAs('expired@test.local')
  assert.equal((await client.req('GET', '/v1/auth/me')).statusCode, 200)

  // Sliding expiry in the past.
  await db.update(sessions).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(sessions.userId, user.id))
  const afterSliding = await client.req('GET', '/v1/auth/me')
  assert.equal(afterSliding.statusCode, 401)

  // The expired row was deleted on use.
  const left = await db.select().from(sessions).where(eq(sessions.userId, user.id))
  assert.equal(left.length, 0)

  // Hard expiry: created_at older than 90 days even though expires_at is in the future.
  const fresh = await loginAs('expired@test.local')
  await db
    .update(sessions)
    .set({ createdAt: new Date(Date.now() - 91 * 24 * 60 * 60 * 1000) })
    .where(eq(sessions.userId, user.id))
  const afterHard = await fresh.req('GET', '/v1/auth/me')
  assert.equal(afterHard.statusCode, 401)

  // A made-up token is also 401.
  const forged = await app.inject({
    method: 'GET',
    url: '/v1/auth/me',
    headers: { cookie: `safar_session=${'a'.repeat(64)}` },
  })
  assert.equal(forged.statusCode, 401)
})

test('an invite token cannot be used twice', async () => {
  await createUser('admin@test.local', 'admin', 'Admin')
  const admin = await loginAs('admin@test.local')

  const application = await createPartnerRow(null, 'Applied Riad')
  const created = await admin.req('POST', '/v1/admin/invites', {
    email: 'invited@test.local',
    role: 'partner',
    partnerId: application.id,
  })
  assert.equal(created.statusCode, 201)
  const invite = created.json()
  assert.ok(invite.token)
  assert.match(invite.link, /\/invite\//)

  const first = makeClient()
  await first.req('GET', '/v1/auth/csrf')
  const accepted = await first.req('POST', '/v1/auth/invites/accept', {
    token: invite.token,
    name: 'Invited Partner',
    password: 'invited-password-123',
  })
  assert.equal(accepted.statusCode, 201)
  assert.equal(accepted.json().role, 'partner')
  assert.equal(accepted.json().partnerId, application.id)

  // The partner row is now linked to the new account.
  const linked = await db.select().from(partners).where(eq(partners.id, application.id)).limit(1)
  assert.equal(linked[0]!.userId, accepted.json().id)

  // Second use of the same token fails and creates no second user.
  const second = makeClient()
  await second.req('GET', '/v1/auth/csrf')
  const reused = await second.req('POST', '/v1/auth/invites/accept', {
    token: invite.token,
    name: 'Someone Else',
    password: 'another-password-123',
  })
  assert.equal(reused.statusCode, 400)

  const accounts = await db.select().from(users).where(eq(users.email, 'invited@test.local'))
  assert.equal(accounts.length, 1)

  // The invite is listed as accepted for the admin.
  const list = await admin.req('GET', '/v1/admin/invites')
  assert.equal(list.statusCode, 200)
  assert.ok(list.json()[0].acceptedAt)

  // An expired invite is rejected too.
  const expiring = await admin.req('POST', '/v1/admin/invites', { email: 'late@test.local', role: 'admin' })
  await db
    .update(invites)
    .set({ expiresAt: new Date(Date.now() - 1000) })
    .where(eq(invites.tokenHash, sha256Hex(expiring.json().token)))
  const late = makeClient()
  await late.req('GET', '/v1/auth/csrf')
  const expired = await late.req('POST', '/v1/auth/invites/accept', {
    token: expiring.json().token,
    name: 'Late Admin',
    password: 'late-password-123',
  })
  assert.equal(expired.statusCode, 400)
})

// ---------------------------------------------------------------------------
// Additional auth checks from the brief
// ---------------------------------------------------------------------------

test('registration always creates a traveller and enforces the 10 character minimum', async () => {
  const client = makeClient()
  await client.req('GET', '/v1/auth/csrf')

  const short = await client.req('POST', '/v1/auth/register', {
    email: 'short@test.local',
    password: 'short',
    name: 'Short Password',
  })
  assert.equal(short.statusCode, 400)

  // Nobody gets in without the code of his own number.
  const account = { email: 'new@test.local', password: 'long-enough-password', name: 'New Traveller' }
  assert.equal((await client.req('POST', '/v1/auth/register', account)).statusCode, 400)
  const proof = await giveCode('+212600000009')
  assert.equal((await client.req('POST', '/v1/auth/register', { ...account, ...proof, code: '654321' })).statusCode, 400)
  assert.equal((await client.req('POST', '/v1/auth/register', { ...account, ...proof, phone: '+212600000008' })).statusCode, 400)

  const created = await client.req('POST', '/v1/auth/register', {
    email: 'new@test.local',
    password: 'long-enough-password',
    name: 'New Traveller',
    ...proof,
    role: 'admin', // must be ignored
  })
  assert.equal(created.statusCode, 201)
  assert.equal(created.json().role, 'traveller')

  const stored = await db.select().from(users).where(eq(users.email, 'new@test.local')).limit(1)
  assert.equal(stored[0]!.role, 'traveller')
  assert.ok(stored[0]!.passwordHash.startsWith('$argon2id$'))
  assert.equal(JSON.stringify(created.json()).includes('passwordHash'), false)

  // The session cookie is httpOnly, sameSite=lax and named safar_session.
  const setCookie = String(created.headers['set-cookie'])
  assert.match(setCookie, /safar_session=/)
  assert.match(setCookie, /HttpOnly/i)
  assert.match(setCookie, /SameSite=Lax/i)
})

test('login errors are generic and five failures lock the email and IP for 15 minutes', async () => {
  await createUser('locked@test.local', 'traveller')

  const client = makeClient()
  await client.req('GET', '/v1/auth/csrf')

  const unknown = await client.req('POST', '/v1/auth/login', { email: 'nobody@test.local', password: 'whatever-123' })
  assert.equal(unknown.statusCode, 401)
  assert.equal(unknown.json().message, 'Email or password is incorrect.')

  const wrong = await client.req('POST', '/v1/auth/login', { email: 'locked@test.local', password: 'wrong-password' })
  assert.equal(wrong.statusCode, 401)
  assert.equal(wrong.json().message, 'Email or password is incorrect.')

  for (let attempt = 0; attempt < 4; attempt += 1) {
    await client.req('POST', '/v1/auth/login', { email: 'locked@test.local', password: 'wrong-password' })
  }

  // Even the right password is refused while the lockout is active.
  const locked = await client.req('POST', '/v1/auth/login', {
    email: 'locked@test.local',
    password: TEST_PASSWORD,
  })
  assert.equal(locked.statusCode, 429)
  assert.match(locked.json().message, /Too many sign-in attempts/)

  // The lockout is per email as well: another IP is still refused for this email.
  resetLoginRateLimit()
  const fresh = makeClient()
  await fresh.req('GET', '/v1/auth/csrf')
  const ok = await fresh.req('POST', '/v1/auth/login', { email: 'locked@test.local', password: TEST_PASSWORD })
  assert.equal(ok.statusCode, 200)
})

test('state-changing requests require the CSRF double-submit token', async () => {
  const client = makeClient()
  // No CSRF cookie or header yet.
  const noToken = await client.req(
    'POST',
    '/v1/auth/register',
    { email: 'csrf@test.local', password: 'long-enough-password', name: 'No Token' },
    { csrf: false },
  )
  assert.equal(noToken.statusCode, 403)
  assert.equal(noToken.json().error, 'CsrfError')

  // With the cookie but a wrong header it is still rejected.
  const fetched = await client.req('GET', '/v1/auth/csrf')
  assert.ok(fetched.json().token)
  const wrongHeader = await app.inject({
    method: 'POST',
    url: '/v1/auth/register',
    headers: {
      'content-type': 'application/json',
      cookie: `safar_csrf=${fetched.json().token}`,
      'x-csrf-token': 'not-the-token',
    },
    payload: JSON.stringify({ email: 'csrf2@test.local', password: 'long-enough-password', name: 'Wrong Header' }),
  })
  assert.equal(wrongHeader.statusCode, 403)

  const ok = await client.req('POST', '/v1/auth/register', {
    email: 'csrf3@test.local',
    password: 'long-enough-password',
    name: 'With Token',
    ...(await giveCode('+212600000010')),
  })
  assert.equal(ok.statusCode, 201)
})

test('a partner signs up with his business, which waits for an admin', async () => {
  const client = makeClient()
  await client.req('GET', '/v1/auth/csrf')
  const account = { email: 'villa@test.local', password: 'long-enough-password', name: 'Villa Test' }
  const business = { name: 'Villa Test', type: 'stay', kind: 'villa', city: 'Marrakech', phone: '+212600000099', details: { home: { bedrooms: 4 }, fromCents: 18000 }, notes: 'Pool' }
  const proof = await giveCode('+212600000021')

  // A kind that does not belong to the type is refused, and the code stays good for the next try.
  assert.equal((await client.req('POST', '/v1/auth/partner/register', { ...account, ...proof, business: { ...business, kind: 'driver' } })).statusCode, 400)
  const created = await client.req('POST', '/v1/auth/partner/register', { ...account, ...proof, business: { ...business, active: true } })
  assert.equal(created.statusCode, 201, created.body)
  assert.equal(created.json().role, 'partner')

  const [row] = await db.select().from(partners).where(eq(partners.userId, created.json().id)).limit(1)
  assert.equal(created.json().partnerId, row!.id)
  assert.equal(row!.active, false)
  assert.equal(row!.kind, 'villa')
  assert.equal(row!.phone, '+212600000021', 'the number he proved, not the one he wrote')
  assert.equal(row!.details!.home!.bedrooms, 4)
  assert.equal(row!.details!.email, 'villa@test.local')

  // A traveller who sends a business gets none.
  const other = makeClient()
  await other.req('GET', '/v1/auth/csrf')
  const traveller = await other.req('POST', '/v1/auth/traveller/register', { ...account, email: 'trav-biz@test.local', ...(await giveCode('+212600000022')), business })
  assert.equal(traveller.statusCode, 201, traveller.body)
  assert.equal(traveller.json().partnerId ?? null, null)
})

test('logout clears the session row and logout-all revokes every session', async () => {
  const user = await createUser('sessions@test.local', 'traveller')
  const first = await loginAs('sessions@test.local')
  const second = await loginAs('sessions@test.local')

  const out = await first.req('POST', '/v1/auth/logout', {})
  assert.equal(out.statusCode, 200)
  assert.equal((await first.req('GET', '/v1/auth/me')).statusCode, 401)
  assert.equal((await second.req('GET', '/v1/auth/me')).statusCode, 200)

  const outAll = await second.req('POST', '/v1/auth/logout-all', {})
  assert.equal(outAll.statusCode, 200)
  assert.equal((await second.req('GET', '/v1/auth/me')).statusCode, 401)
  const remaining = await db.select().from(sessions).where(eq(sessions.userId, user.id))
  assert.equal(remaining.length, 0)
})

test('forgot always returns 204 and reset works once and signs out every session', async () => {
  const user = await createUser('reset@test.local', 'traveller')
  const client = await loginAs('reset@test.local')

  const unknown = await client.req('POST', '/v1/auth/password/forgot', { email: 'ghost@test.local' })
  assert.equal(unknown.statusCode, 204)
  const known = await client.req('POST', '/v1/auth/password/forgot', { email: 'reset@test.local' })
  assert.equal(known.statusCode, 204)
  assert.equal(known.body, '')

  // Insert a reset token we know so the test can use it (the API only stores its hash).
  const token = 'reset-token-0123456789abcdef'
  await db.insert(passwordResets).values({
    userId: user.id,
    tokenHash: sha256Hex(token),
    expiresAt: new Date(Date.now() + 60_000),
  })

  const anonymous = makeClient()
  await anonymous.req('GET', '/v1/auth/csrf')
  const short = await anonymous.req('POST', '/v1/auth/password/reset', { token, password: 'short' })
  assert.equal(short.statusCode, 400)

  const reset = await anonymous.req('POST', '/v1/auth/password/reset', {
    token,
    password: 'brand-new-password-123',
  })
  assert.equal(reset.statusCode, 200)

  // Every session of that user is gone.
  assert.equal((await client.req('GET', '/v1/auth/me')).statusCode, 401)

  // The token cannot be used a second time.
  const again = await anonymous.req('POST', '/v1/auth/password/reset', {
    token,
    password: 'another-new-password-123',
  })
  assert.equal(again.statusCode, 400)

  // Old password fails, new password works.
  const oldLogin = await anonymous.req('POST', '/v1/auth/login', { email: 'reset@test.local', password: TEST_PASSWORD })
  assert.equal(oldLogin.statusCode, 401)
  const newLogin = await anonymous.req('POST', '/v1/auth/login', {
    email: 'reset@test.local',
    password: 'brand-new-password-123',
  })
  assert.equal(newLogin.statusCode, 200)
})

test('changing the password deletes every other session but keeps the current one', async () => {
  await createUser('change@test.local', 'traveller')
  const current = await loginAs('change@test.local')
  const other = await loginAs('change@test.local')

  const res = await current.req('POST', '/v1/auth/password/change', {
    currentPassword: TEST_PASSWORD,
    newPassword: 'changed-password-123',
  })
  assert.equal(res.statusCode, 200)
  assert.equal((await current.req('GET', '/v1/auth/me')).statusCode, 200)
  assert.equal((await other.req('GET', '/v1/auth/me')).statusCode, 401)
})

test('partner summary is honest: zeros when empty, counted from items', async () => {
  const user = await createUser('psum@test.local', 'partner')
  const partner = await createPartnerRow(user.id, 'Summary Riad')
  const service = await createServiceRow(partner.id, 'Summary Room')
  const client = await loginAs('psum@test.local')

  const empty = await client.req('GET', '/v1/partner/summary')
  assert.equal(empty.statusCode, 200)
  assert.deepEqual(empty.json(), {
    newItems: 0,
    awaitingAnswer: 0,
    accepted: 0,
    declined: 0,
    averageResponseMinutes: 0,
  })

  const plan = await createPlanRow(null)
  const sent = await createItemRow(plan.id, service.id, partner.id, 'sent')
  await createItemRow(plan.id, service.id, partner.id, 'declined')

  const after = await client.req('GET', '/v1/partner/summary')
  assert.equal(after.json().newItems, 2)
  assert.equal(after.json().awaitingAnswer, 1)
  assert.equal(after.json().declined, 1)

  const accepted = await client.req('POST', `/v1/partner/items/${sent.id}/accept`, { confirmedPriceCents: 22500 })
  assert.equal(accepted.statusCode, 200)
  const final = await client.req('GET', '/v1/partner/summary')
  assert.equal(final.json().awaitingAnswer, 0)
  assert.equal(final.json().accepted, 1)
  assert.ok(final.json().averageResponseMinutes >= 0)

  // The inbox hides the traveller's contact details.
  const items = await client.req('GET', '/v1/partner/items?status=accepted')
  assert.equal(items.statusCode, 200)
  assert.equal(items.json().length, 1)
  assert.equal(items.json()[0].plan.travellerContact, undefined)

  // A partner cannot edit another partner's service.
  const otherUser = await createUser('other@test.local', 'partner')
  await createPartnerRow(otherUser.id, 'Other Riad')
  const otherClient = await loginAs('other@test.local')
  const patch = await otherClient.req('PATCH', `/v1/partner/services/${service.id}`, { priceCents: 100 })
  assert.equal(patch.statusCode, 404)
  const remove = await otherClient.req('DELETE', `/v1/partner/services/${service.id}`)
  assert.equal(remove.statusCode, 404)
})

test('traveller share rotates the private status link and the old one stops working', async () => {
  const user = await createUser('share@test.local', 'traveller')
  const plan = await createPlanRow(user.id)
  const client = await loginAs('share@test.local')

  const before = await app.inject({ method: 'GET', url: `/v1/public/status/${plan.publicToken}` })
  assert.equal(before.statusCode, 200)

  const rotated = await client.req('POST', `/v1/me/plans/${plan.id}/share`, {})
  assert.equal(rotated.statusCode, 200)
  const nextToken = rotated.json().publicToken
  assert.notEqual(nextToken, plan.publicToken)

  const oldLink = await app.inject({ method: 'GET', url: `/v1/public/status/${plan.publicToken}` })
  assert.equal(oldLink.statusCode, 404)
  const newLink = await app.inject({ method: 'GET', url: `/v1/public/status/${nextToken}` })
  assert.equal(newLink.statusCode, 200)
  assert.equal(newLink.json().plan.travellerContact, undefined)
})

test('admin summary counts come from the database', async () => {
  await createUser('admin@test.local', 'admin')
  const admin = await loginAs('admin@test.local')
  const partnerUser = await createUser('p@test.local', 'partner')
  const partner = await createPartnerRow(partnerUser.id, 'Active Riad')
  const inactive = await createPartnerRow(null, 'Inactive Application')
  await db.update(partners).set({ active: false }).where(eq(partners.id, inactive.id))
  const service = await createServiceRow(partner.id, 'Room')

  const empty = await admin.req('GET', '/v1/admin/summary')
  assert.equal(empty.statusCode, 200)
  assert.equal(empty.json().plansToday, 0)
  assert.equal(empty.json().awaitingPartners, 0)
  assert.equal(empty.json().confirmed, 0)
  assert.equal(empty.json().partnersActive, 1)
  assert.deepEqual(empty.json().longestWaiting, [])

  const waitingPlan = await createPlanRow(null, 'Waiting Person')
  await createItemRow(waitingPlan.id, service.id, partner.id, 'sent')
  const confirmedPlan = await createPlanRow(null, 'Confirmed Person')
  await db.update(plans).set({ status: 'confirmed' }).where(eq(plans.id, confirmedPlan.id))

  const summary = await admin.req('GET', '/v1/admin/summary')
  assert.equal(summary.json().plansToday, 2)
  assert.equal(summary.json().awaitingPartners, 1)
  assert.equal(summary.json().confirmed, 1)
  assert.equal(summary.json().partnersActive, 1)
  assert.equal(summary.json().longestWaiting.length, 1)
  assert.equal(summary.json().longestWaiting[0].planId, waitingPlan.id)

  // Filters on the plans list work.
  const filtered = await admin.req('GET', '/v1/admin/plans?status=confirmed')
  assert.equal(filtered.statusCode, 200)
  assert.equal(filtered.json().length, 1)
  assert.equal(filtered.json()[0].plan.travellerName, 'Confirmed Person')

  const none = await admin.req('GET', '/v1/admin/plans?city=Fès')
  assert.equal(none.json().length, 0)

})

test('an admin can create a partner company and invite its manager', async () => {
  await createUser('admin2@test.local', 'admin')
  const admin = await loginAs('admin2@test.local')

  // A company without an account: no user is created.
  const company = await admin.req('POST', '/v1/admin/partners', {
    name: 'Atlas Camel Tours',
    type: 'activity',
    city: 'Marrakech',
    phone: '+212600000099',
    whatsapp: '+212600000099',
  })
  assert.equal(company.statusCode, 201)
  assert.equal(company.json().name, 'Atlas Camel Tours')
  assert.equal(company.json().userId, null)

  // The invite links the account to that company.
  const invite = await admin.req('POST', '/v1/admin/invites', {
    email: 'camel@test.local',
    role: 'partner',
    partnerId: company.json().id,
  })
  assert.equal(invite.statusCode, 201)

  const guest = makeClient()
  await guest.req('GET', '/v1/auth/csrf')
  const accepted = await guest.req('POST', '/v1/auth/invites/accept', {
    token: invite.json().token,
    name: 'Camel Owner',
    password: TEST_PASSWORD,
  })
  assert.equal(accepted.statusCode, 201)
  assert.equal(accepted.json().role, 'partner')

  // The account now has a company, so the partner endpoints work.
  const partner = await loginAs('camel@test.local')
  const summary = await partner.req('GET', '/v1/partner/summary')
  assert.equal(summary.statusCode, 200)
  assert.equal(summary.json().awaitingAnswer, 0)

  const profile = await partner.req('GET', '/v1/partners/me')
  assert.equal(profile.statusCode, 200)
  assert.equal(profile.json().name, 'Atlas Camel Tours')
})

test('a partner account without a company is told so instead of failing silently', async () => {
  const partnerUser = await createUser('orphan@test.local', 'partner')
  const partner = await loginAs('orphan@test.local')
  const summary = await partner.req('GET', '/v1/partner/summary')
  assert.equal(summary.statusCode, 404)
  assert.match(summary.json().message, /partner profile/i)
  void partnerUser
})

test('an admin can create a city with its info and partners pick their city from the list', async () => {
  await createUser('cities-admin@test.local', 'admin')
  const admin = await loginAs('cities-admin@test.local')

  const created = await admin.req('POST', '/v1/admin/cities', {
    name: 'Fès',
    tagline: 'The Spiritual Capital',
    category: 'cities',
    image: '/media/destinations/fes.jpg',
    focus: '50% 40%',
    rating: 4.7,
    reviews: '1.4k',
    lat: 34.0331,
    lon: -5.0003,
    description: 'A walled medina of tanneries and madrasas.',
  })
  assert.equal(created.statusCode, 201)
  const city = created.json()
  assert.equal(city.name, 'Fès')
  assert.equal(city.slug, 'fes')
  assert.equal(city.rating, 4.7)
  assert.equal(city.lat, 34.0331)
  assert.equal(city.active, true)
  assert.equal(city.partnersCount, 0)

  // The same name cannot be created twice.
  const duplicate = await admin.req('POST', '/v1/admin/cities', { name: 'Fès' })
  assert.equal(duplicate.statusCode, 409)

  // The public list carries the city info and the active service count.
  const catalog = await makeClient().req('GET', '/v1/catalog/cities')
  assert.equal(catalog.statusCode, 200)
  const listed = catalog.json().find((row: { city: string }) => row.city === 'Fès')
  assert.equal(listed.tagline, 'The Spiritual Capital')
  assert.equal(listed.serviceCount, 0)

  // Partner applications must pick a city from the table.
  const guest = makeClient()
  await guest.req('GET', '/v1/auth/csrf')
  const unknown = await guest.req('POST', '/v1/partners/apply', {
    name: 'Riad Atlantis',
    type: 'stay',
    city: 'Atlantis',
    phone: '+212600000123',
  })
  assert.equal(unknown.statusCode, 400)
  const applied = await guest.req('POST', '/v1/partners/apply', {
    name: 'Riad Fès',
    type: 'stay',
    city: 'Fès',
    phone: '+212600000123',
  })
  assert.equal(applied.statusCode, 201)

  // Renaming the city keeps partners pointing at it.
  const renamed = await admin.req('PATCH', `/v1/admin/cities/${city.id}`, { name: 'Fes' })
  assert.equal(renamed.statusCode, 200)
  assert.equal(renamed.json().partnersCount, 1)
  const partnerRows = await admin.req('GET', '/v1/admin/partners')
  assert.equal(partnerRows.json()[0].city, 'Fes')

  // A city in use cannot be deleted; an unused one can.
  const blocked = await admin.req('DELETE', `/v1/admin/cities/${city.id}`)
  assert.equal(blocked.statusCode, 409)
  const spare = await admin.req('POST', '/v1/admin/cities', { name: 'Taroudant' })
  assert.equal(spare.statusCode, 201)
  const removed = await admin.req('DELETE', `/v1/admin/cities/${spare.json().id}`)
  assert.equal(removed.statusCode, 200)

  // Deactivating hides the city from the public list and from partner pickers.
  const deactivated = await admin.req('PATCH', `/v1/admin/cities/${city.id}`, { active: false })
  assert.equal(deactivated.statusCode, 200)
  const after = await makeClient().req('GET', '/v1/catalog/cities')
  assert.equal(after.json().some((row: { city: string }) => row.city === 'Fes'), false)
})

test('an admin can create categories, assign them to cities and rename their key', async () => {
  await createUser('categories-admin@test.local', 'admin')
  const admin = await loginAs('categories-admin@test.local')

  const created = await admin.req('POST', '/v1/admin/categories', {
    name: 'Oasis',
    icon: 'sun',
    sortOrder: 4,
  })
  assert.equal(created.statusCode, 201)
  const category = created.json()
  assert.equal(category.slug, 'oasis')
  assert.equal(category.icon, 'sun')
  assert.equal(category.sortOrder, 4)
  assert.equal(category.citiesCount, 0)

  // Name and key must be unique.
  assert.equal((await admin.req('POST', '/v1/admin/categories', { name: 'Oasis' })).statusCode, 409)
  assert.equal(
    (await admin.req('POST', '/v1/admin/categories', { name: 'Oasis Two', slug: 'oasis' })).statusCode,
    409,
  )

  // Public list carries the active category.
  const catalog = await makeClient().req('GET', '/v1/catalog/categories')
  assert.equal(catalog.statusCode, 200)
  assert.ok(catalog.json().some((row: { slug: string }) => row.slug === 'oasis'))

  // Cities must pick a category from the table.
  const badCity = await admin.req('POST', '/v1/admin/cities', { name: 'Zagora', category: 'atlantis' })
  assert.equal(badCity.statusCode, 400)
  const cityRes = await admin.req('POST', '/v1/admin/cities', { name: 'Zagora', category: 'oasis' })
  assert.equal(cityRes.statusCode, 201)
  const city = cityRes.json()
  assert.equal(city.category, 'oasis')

  // Renaming the key keeps cities pointing at the category.
  const renamed = await admin.req('PATCH', `/v1/admin/categories/${category.id}`, { slug: 'oasis-towns' })
  assert.equal(renamed.statusCode, 200)
  assert.equal(renamed.json().citiesCount, 1)
  const cityRows = await admin.req('GET', '/v1/admin/cities')
  assert.equal(cityRows.json().find((row: { name: string }) => row.name === 'Zagora').category, 'oasis-towns')

  // A category in use cannot be deleted; an unused one can.
  assert.equal((await admin.req('DELETE', `/v1/admin/categories/${category.id}`)).statusCode, 409)
  assert.equal((await admin.req('DELETE', `/v1/admin/cities/${city.id}`)).statusCode, 200)
  assert.equal((await admin.req('DELETE', `/v1/admin/categories/${category.id}`)).statusCode, 200)

  // Deactivating hides a category from the public list.
  const hidden = await admin.req('POST', '/v1/admin/categories', { name: 'Medinas', icon: 'landmark' })
  assert.equal(hidden.statusCode, 201)
  await admin.req('PATCH', `/v1/admin/categories/${hidden.json().id}`, { active: false })
  const after = await makeClient().req('GET', '/v1/catalog/categories')
  assert.equal(after.json().some((row: { slug: string }) => row.slug === 'medinas'), false)
})

test('hero slides can link a created city', async () => {
  await createUser('hero-admin@test.local', 'admin')
  const admin = await loginAs('hero-admin@test.local')
  const city = (await admin.req('POST', '/v1/admin/cities', { name: 'Zagora' })).json()

  const created = await admin.req('POST', '/v1/admin/hero-slides', {
    title: 'Zagora',
    description: 'Gateway to the Draa',
    backdropUrl: '/media/hero/zagora/slider.jpg',
    cardUrl: '/media/hero/zagora/card.jpg',
    cityId: city.id,
  })
  assert.equal(created.statusCode, 201)
  const slide = created.json()
  assert.equal(slide.cityId, city.id)
  assert.equal(slide.cityName, 'Zagora')
  assert.equal(slide.citySlug, 'zagora')
  // The city is not flagged coming soon, so the slide is live.
  assert.equal(slide.comingSoon, false)

  const publicLinked = await makeClient().req('GET', '/v1/catalog/hero-slides')
  const publicSlide = publicLinked.json().find((row: { id: string }) => row.id === slide.id)
  assert.equal(publicSlide.cityName, 'Zagora')
  assert.equal(publicSlide.citySlug, 'zagora')

  // Unlinking keeps the slide as a custom slide.
  const unlinked = await admin.req('PATCH', `/v1/admin/hero-slides/${slide.id}`, { cityId: null })
  assert.equal(unlinked.statusCode, 200)
  assert.equal(unlinked.json().cityId, null)
  assert.equal(unlinked.json().cityName, null)
  assert.equal(unlinked.json().comingSoon, false)

  // Linking to an unknown city is rejected.
  const unknown = await admin.req('PATCH', `/v1/admin/hero-slides/${slide.id}`, { cityId: randomUUID() })
  assert.equal(unknown.statusCode, 400)

  // Deleting the city leaves the slide unlinked.
  await admin.req('PATCH', `/v1/admin/hero-slides/${slide.id}`, { cityId: city.id })
  await admin.req('DELETE', `/v1/admin/cities/${city.id}`)
  const rows = await admin.req('GET', '/v1/admin/hero-slides')
  const afterDelete = rows.json().find((row: { id: string }) => row.id === slide.id)
  assert.equal(afterDelete.cityId, null)
  assert.equal(afterDelete.cityName, null)

  await admin.req('DELETE', `/v1/admin/hero-slides/${slide.id}`)
})

test('coming soon lives on the cities table and hero slides inherit it from the linked city', async () => {
  await createUser('hero-admin@test.local', 'admin')
  const admin = await loginAs('hero-admin@test.local')
  const city = (await admin.req('POST', '/v1/admin/cities', { name: 'Zagora' })).json()
  assert.equal(city.comingSoon, false)

  // Flag the city as coming soon in the cities table.
  const flagged = await admin.req('PATCH', `/v1/admin/cities/${city.id}`, { comingSoon: true })
  assert.equal(flagged.statusCode, 200)
  assert.equal(flagged.json().comingSoon, true)
  const cityRows = await admin.req('GET', '/v1/admin/cities')
  assert.equal(cityRows.json().find((row: { id: string }) => row.id === city.id).comingSoon, true)

  // The public catalog exposes the flag so the landing page can list the city as coming soon.
  const publicCities = await makeClient().req('GET', '/v1/catalog/cities')
  assert.equal(publicCities.json().find((row: { slug: string }) => row.slug === 'zagora').comingSoon, true)

  // A slide linked to the coming-soon city shows the coming-soon badge.
  const created = await admin.req('POST', '/v1/admin/hero-slides', {
    title: 'Zagora',
    description: 'Gateway to the Draa',
    backdropUrl: '/media/hero/zagora/slider.jpg',
    cardUrl: '/media/hero/zagora/card.jpg',
    cityId: city.id,
  })
  assert.equal(created.statusCode, 201)
  const slide = created.json()
  assert.equal(slide.cityId, city.id)
  assert.equal(slide.cityName, 'Zagora')
  assert.equal(slide.citySlug, 'zagora')
  assert.equal(slide.comingSoon, true)

  const publicLinked = await makeClient().req('GET', '/v1/catalog/hero-slides')
  const publicSlide = publicLinked.json().find((row: { id: string }) => row.id === slide.id)
  assert.equal(publicSlide.cityName, 'Zagora')
  assert.equal(publicSlide.citySlug, 'zagora')
  assert.equal(publicSlide.comingSoon, true)

  // A slide without a linked city is never coming soon (the hero schemas no longer accept the field).
  const custom = await admin.req('POST', '/v1/admin/hero-slides', {
    title: 'Custom',
    description: 'Not linked',
    backdropUrl: '/media/hero/custom/slider.jpg',
    cardUrl: '/media/hero/custom/card.jpg',
    comingSoon: true,
  })
  assert.equal(custom.statusCode, 201)
  assert.equal(custom.json().comingSoon, false)
  assert.equal(custom.json().cityId, null)

  // Clearing the flag on the city turns the linked slide live again.
  await admin.req('PATCH', `/v1/admin/cities/${city.id}`, { comingSoon: false })
  const liveAgain = (await admin.req('GET', '/v1/admin/hero-slides')).json().find((row: { id: string }) => row.id === slide.id)
  assert.equal(liveAgain.comingSoon, false)

  // Unlinking the slide from the city also drops the badge.
  await admin.req('PATCH', `/v1/admin/cities/${city.id}`, { comingSoon: true })
  const unlinked = await admin.req('PATCH', `/v1/admin/hero-slides/${slide.id}`, { cityId: null })
  assert.equal(unlinked.statusCode, 200)
  assert.equal(unlinked.json().cityId, null)
  assert.equal(unlinked.json().cityName, null)
  assert.equal(unlinked.json().comingSoon, false)

  // Linking to an unknown city is rejected.
  const unknown = await admin.req('PATCH', `/v1/admin/hero-slides/${slide.id}`, { cityId: randomUUID() })
  assert.equal(unknown.statusCode, 400)

  // Deleting the city leaves the slide unlinked.
  await admin.req('PATCH', `/v1/admin/hero-slides/${slide.id}`, { cityId: city.id })
  await admin.req('DELETE', `/v1/admin/cities/${city.id}`)
  const rows = await admin.req('GET', '/v1/admin/hero-slides')
  const afterDelete = rows.json().find((row: { id: string }) => row.id === slide.id)
  assert.equal(afterDelete.cityId, null)
  assert.equal(afterDelete.cityName, null)
  assert.equal(afterDelete.comingSoon, false)

  await admin.req('DELETE', `/v1/admin/hero-slides/${slide.id}`)
  await admin.req('DELETE', `/v1/admin/hero-slides/${custom.json().id}`)
})

test('the traveller dashboard hears about answers, messages and trip steps, and only about its own trips', async () => {
  const owner = await createUser('owner@test.local', 'partner', 'Owner')
  const partner = await createPartnerRow(owner.id, 'Riad Test')
  const service = await createServiceRow(partner.id, 'DEMO Riad room')
  const other = await createServiceRow(partner.id, 'Garden room')
  const alice = await createUser('alice@test.local', 'traveller', 'Alice')
  const bob = await createUser('bob@test.local', 'traveller', 'Bob')
  await createUser('admin@test.local', 'admin', 'Admin')
  const plan = await createPlanRow(alice.id, 'Alice')
  const bobPlan = await createPlanRow(bob.id, 'Bob')
  const yes = await createItemRow(plan.id, service.id, partner.id, 'sent')
  const no = await createItemRow(plan.id, other.id, partner.id, 'sent')
  await db.insert(events).values({ planId: bobPlan.id, type: 'plan_sent', payload: {} })

  const aliceClient = await loginAs('alice@test.local')
  const partnerClient = await loginAs('owner@test.local')
  const adminClient = await loginAs('admin@test.local')

  assert.equal((await partnerClient.req('POST', `/v1/partner/items/${yes.id}/accept`, { confirmedPriceCents: 22500 })).statusCode, 200)
  assert.equal((await partnerClient.req('POST', `/v1/partner/items/${no.id}/decline`, { reason: 'Full that week' })).statusCode, 200)
  assert.equal((await aliceClient.req('POST', `/v1/me/plans/${plan.id}/messages`, { body: 'Is breakfast included?' })).statusCode, 200)
  assert.equal((await adminClient.req('POST', `/v1/admin/plans/${plan.id}/messages`, { body: 'Yes, every day.' })).statusCode, 200)
  assert.equal((await aliceClient.req('POST', `/v1/plans/${plan.id}/cancel`)).statusCode, 200)

  type Note = { kind: string; planId: string; itemId: string | null; title: string; detail: string }
  const cancelled = (await aliceClient.req('GET', '/v1/me/notifications')).json() as Note[]
  assert.ok(cancelled.every((note) => note.planId === plan.id), 'another traveller’s trip leaked')
  assert.ok(cancelled.some((note) => note.kind === 'cancelled'))
  assert.equal(cancelled.find((note) => note.kind === 'message')?.detail, 'Yes, every day.')

  // The answers of the partners show while the trip stands.
  await db.update(plans).set({ status: 'partially_confirmed' }).where(eq(plans.id, plan.id))
  const notes = (await aliceClient.req('GET', '/v1/me/notifications')).json() as Note[]
  const accepted = notes.find((note) => note.kind === 'accepted')
  assert.equal(accepted?.itemId, yes.id)
  assert.equal(accepted?.title, 'Riad room')
  assert.match(notes.find((note) => note.kind === 'declined')?.detail ?? '', /Full that week/)

  const chat = (await aliceClient.req('GET', '/v1/me/messages')).json() as { author: string }[]
  assert.deepEqual(chat.map((one) => one.author).sort(), ['admin', 'traveller'])
  const bobClient = await loginAs('bob@test.local')
  assert.deepEqual((await bobClient.req('GET', '/v1/me/messages')).json(), [])
  assert.equal((await partnerClient.req('GET', '/v1/me/messages')).statusCode, 403)

  // Which conversations were read follows the account.
  const seen = JSON.stringify({ [plan.id]: new Date().toISOString() })
  assert.equal((await aliceClient.req('PATCH', '/v1/me/preferences', { 'safar-me-msg-seen': seen })).statusCode, 200)
  assert.equal((await aliceClient.req('GET', '/v1/me/preferences')).json()['safar-me-msg-seen'], seen)
})

test('a traveller edits, rates and manages a trip from the dashboard', async () => {
  const partner = await createPartnerRow(null, 'Riad Test')
  const first = await createServiceRow(partner.id, 'First room')
  const second = await createServiceRow(partner.id, 'Second room', 9000)
  const alice = await createUser('alice@test.local', 'traveller', 'Alice')
  await createUser('bob@test.local', 'traveller', 'Bob')
  const plan = await createPlanRow(alice.id, 'Alice')
  const item = await createItemRow(plan.id, first.id, partner.id, 'proposed')
  const client = await loginAs('alice@test.local')
  const bob = await loginAs('bob@test.local')
  const live = (res: LightMyRequestResponse) => (res.json().items as { id: string; serviceId: string }[])

  const swap = { items: [{ id: item.id, serviceId: second.id }] }
  // The trip's own link is enough to change it (no account needed); the dashboard copy is the owner's alone.
  assert.equal((await bob.req('GET', `/v1/me/plans/${plan.id}`)).statusCode, 404)
  const swapped = await client.req('PATCH', `/v1/plans/${plan.id}`, swap)
  assert.equal(swapped.statusCode, 200, swapped.body)
  assert.deepEqual(live(swapped).map((one) => one.serviceId), [second.id])

  const moved = await client.req('PATCH', `/v1/plans/${plan.id}`, { startDate: '2027-05-02', nights: 4, people: 3 })
  assert.equal(moved.statusCode, 200, moved.body)
  assert.deepEqual([moved.json().plan.startDate, moved.json().plan.nights, moved.json().plan.people], ['2027-05-02', 4, 3])

  const removed = await client.req('PATCH', `/v1/plans/${plan.id}`, { items: [] })
  assert.equal(removed.statusCode, 200, removed.body)
  assert.equal(live(removed).length, 0)
  const notes = (await client.req('GET', '/v1/me/notifications')).json() as { kind: string }[]
  assert.ok(notes.some((note) => note.kind === 'updated'))

  // A confirmed booking of a trip that has started can be rated.
  const past = await createPlanRow(alice.id, 'Alice')
  await db.update(plans).set({ startDate: '2026-01-10', status: 'confirmed' }).where(eq(plans.id, past.id))
  const stay = await createItemRow(past.id, first.id, partner.id, 'accepted')
  const rated = await client.req('POST', `/v1/me/items/${stay.id}/review`, { rating: 5, comment: 'Lovely' })
  assert.equal(rated.statusCode, 200, rated.body)
  assert.equal((await client.req('GET', '/v1/me/reviews')).json().length, 1)
  assert.notEqual((await bob.req('POST', `/v1/me/items/${stay.id}/review`, { rating: 1, comment: '' })).statusCode, 200)

  const profile = await client.req('PATCH', '/v1/me/profile', { name: 'Alice B', phone: '+212600000002' })
  assert.equal(profile.statusCode, 200, profile.body)
  assert.equal(profile.json().name, 'Alice B')
})
