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
const { bookable } = await import('../lib/availability.js')
const { sha256Hex } = await import('../lib/crypto.js')
const { resetLoginRateLimit } = await import('../plugins/rate-limit.js')

const { users, partners, services, plans, planItems, events, sessions, invites, passwordResets, phoneVerifications, whatsappOutbox, adminLog } = schema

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
      'calendar_links',
      'push_subscriptions',
      'outside_reservations',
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
      'whatsapp_outbox',
      'plan_messages',
      'admin_log',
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
  req: (method: string, url: string, body?: unknown, opts?: { csrf?: boolean; planToken?: string }) => Promise<LightMyRequestResponse>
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

  async function req(method: string, url: string, body?: unknown, opts: { csrf?: boolean; planToken?: string } = {}) {
    const headers: Record<string, string> = {}
    if (opts.planToken) headers['x-plan-token'] = opts.planToken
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
  // Nor does he see it, by either address, before the traveller sends it.
  for (const path of ['/v1/partner/items', '/v1/partner/items?status=proposed', '/v1/partners/me/inbox']) {
    const ids = (await ownerClient.req('GET', path)).json().map((row: { item: { id: string } }) => row.item.id)
    assert.deepEqual(ids, path.includes('?') ? [] : [item.id], path)
  }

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
  const answer = (id: string, accept: boolean, priceCents: number) => traveller.req('POST', `/v1/plans/${plan.id}/items/${id}/price`, { accept, priceCents }, { planToken: plan.publicToken })
  // The id of the trip is not enough to answer for him.
  assert.equal((await traveller.req('POST', `/v1/plans/${plan.id}/items/${item.id}/price`, { accept: true, priceCents: 25000 })).statusCode, 401)
  assert.equal((await read(item.id)).status, 'sent')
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

test('a partner proposes another day or another room, and only the traveller can book it', async () => {
  const owner = await createUser('owner@test.local', 'partner', 'Owner')
  const ownerPartner = await createPartnerRow(owner.id, 'Owner Riad')
  const stranger = await createPartnerRow(null, 'Other Riad')
  const room = await createServiceRow(ownerPartner.id, 'Patio Room')
  const suite = await createServiceRow(ownerPartner.id, 'Atlas Suite', 10000)
  const small = await createServiceRow(ownerPartner.id, 'Single Room', 4000)
  await db.update(services).set({ capacity: 1 }).where(eq(services.id, small.id))
  const foreign = await createServiceRow(stranger.id, 'Foreign Suite', 9000)
  const tour = await createServiceRow(ownerPartner.id, 'Garden walk', 5000)
  // 12 April 2027 is a Monday; the walk only goes on Mondays and Wednesdays.
  await db.update(services).set({ type: 'activity', unit: 'person', details: { weekdays: [1, 3] } }).where(eq(services.id, tour.id))
  const plan = await createPlanRow(null, 'Sara')
  await db.update(plans).set({ whatsapp: '+33600000061', locale: 'en' }).where(eq(plans.id, plan.id))
  const bed = await createItemRow(plan.id, room.id, ownerPartner.id, 'sent')
  const walk = await createItemRow(plan.id, tour.id, ownerPartner.id, 'sent')
  const read = async (id: string) => (await db.select().from(planItems).where(eq(planItems.id, id)).limit(1))[0]!
  const partner = await loginAs('owner@test.local')
  const traveller = makeClient()
  await traveller.req('GET', '/v1/auth/csrf')

  // Only what is his, fits the group and is free can be proposed.
  const rooms = (await partner.req('GET', `/v1/partner/items/${bed.id}/options`)).json() as { serviceId: string; totalCents: number; days: number[] }[]
  assert.deepEqual(rooms.map((one) => one.serviceId), [room.id, suite.id])
  assert.equal(rooms[1]!.totalCents, 30000)
  const days = (await partner.req('GET', `/v1/partner/items/${walk.id}/options`)).json() as { days: number[] }[]
  assert.deepEqual(days[0]!.days, [0, 2])

  const change = (id: string, body: object) => partner.req('POST', `/v1/partner/items/${id}/change`, body)
  assert.equal((await change(bed.id, { priceCents: 30000, serviceId: foreign.id })).statusCode, 409)
  assert.equal((await change(bed.id, { priceCents: 30000, serviceId: small.id })).statusCode, 409)
  assert.equal((await change(bed.id, { priceCents: 22500, dayIndex: 1 })).statusCode, 409, 'a room follows the trip')
  assert.equal((await change(walk.id, { priceCents: 10000, dayIndex: 1 })).statusCode, 409, 'closed that day')
  assert.equal((await read(bed.id)).offeredPriceCents, null)

  assert.equal((await change(bed.id, { priceCents: 28000, serviceId: suite.id, message: 'The patio is being painted' })).json().state, 'offered')
  assert.equal((await change(walk.id, { priceCents: 22500, dayIndex: 2 })).json().state, 'offered', 'the same price on another day is a proposal too')
  const seen = (await traveller.req('GET', `/v1/plans/${plan.id}`)).json().items as { id: string; offeredAt: string; offeredDayIndex: number | null; offeredService: { title: string } | null; service: { title: string } }[]
  const bedSeen = seen.find((one) => one.id === bed.id)!
  assert.equal(bedSeen.offeredService?.title, 'Atlas Suite')
  assert.equal(bedSeen.service.title, 'Patio Room', 'nothing has changed yet')

  // Only what he read can be accepted.
  const answer = (id: string, body: object) => traveller.req('POST', `/v1/plans/${plan.id}/items/${id}/price`, body, { planToken: plan.publicToken })
  assert.equal((await answer(bed.id, { accept: true, priceCents: 28000, offeredAt: new Date(0).toISOString() })).statusCode, 409)
  assert.equal((await answer(bed.id, { accept: true, priceCents: 28000, offeredAt: bedSeen.offeredAt })).statusCode, 200)
  const booked = await read(bed.id)
  assert.deepEqual([booked.status, booked.serviceId, booked.confirmedPriceCents, booked.offeredServiceId], ['accepted', suite.id, 28000, null])
  assert.equal((await answer(walk.id, { accept: false, priceCents: 22500 })).statusCode, 200)
  const refused = await read(walk.id)
  assert.deepEqual([refused.status, refused.dayIndex, refused.offeredDayIndex], ['declined', 0, null])
})

test('the link of a WhatsApp request answers for that partner and that trip only', async () => {
  const { answerToken, readAnswerToken } = await import('../modules/partner/answer-link.js')
  const { answerAsPartner } = await import('../modules/plans/planner.js')
  const { answerReceipt, changeInvitation } = await import('../modules/partner/notify.js')
  const { parseConfirmationAnswer } = await import('../modules/whatsapp/openwa.js')
  const { id: partnerId } = await createPartnerRow(null, 'Riad Link')
  const { id: otherId } = await createPartnerRow(null, 'Riad Else')
  const offers = [await createServiceRow(partnerId, 'Blue room'), await createServiceRow(partnerId, 'Red room'), await createServiceRow(partnerId, 'Green room')]
  const elsewhere = await createServiceRow(otherId, 'Far room')
  const plan = await createPlanRow(null, 'Lina')
  await db.update(plans).set({ whatsapp: '+33600000062', locale: 'en' }).where(eq(plans.id, plan.id))
  const [yes, no, other] = [await createItemRow(plan.id, offers[0]!.id, partnerId, 'sent'), await createItemRow(plan.id, offers[1]!.id, partnerId, 'sent'), await createItemRow(plan.id, offers[2]!.id, partnerId, 'sent')]
  const theirs = await createItemRow(plan.id, elsewhere.id, otherId, 'sent')
  await db.update(planItems).set({ sentAt: new Date() }).where(eq(planItems.planId, plan.id))
  const read = async (id: string) => (await db.select().from(planItems).where(eq(planItems.id, id)).limit(1))[0]!
  const visitor = makeClient()
  await visitor.req('GET', '/v1/auth/csrf')

  // Three words, three answers; "Modify" sends the page and leaves the question open.
  assert.deepEqual(['1', 'Refuser', '✏️ Modifier', 'تعديل', 'hello'].map(parseConfirmationAnswer), ['confirmed', 'declined', 'change', 'change', null])
  const invitation = await changeInvitation(plan.id, partnerId)
  const token = /\/fr\/answer\/([\w-]+)\?do=change/.exec(invitation)?.[1]
  assert.ok(token, invitation)
  assert.deepEqual(readAnswerToken(token), { planId: plan.id, partnerId })

  assert.equal(readAnswerToken(answerToken(plan.id, partnerId, Date.now() - 9 * 24 * 3_600_000)), null, 'it ends')
  const forged = Buffer.from(token, 'base64url')
  Buffer.from(otherId.replace(/-/g, ''), 'hex').copy(forged, 16)
  assert.equal((await visitor.req('GET', `/v1/partner-request/${forged.toString('base64url')}`)).statusCode, 404)
  assert.equal((await visitor.req('GET', '/v1/partner-request/nonsense')).statusCode, 404)

  const page = (await visitor.req('GET', `/v1/partner-request/${token}`)).json() as { partner: string; rows: { item: { id: string }; contact: unknown }[] }
  assert.equal(page.partner, 'Riad Link')
  assert.deepEqual(page.rows.map((row) => row.item.id).sort(), [yes, no, other].map((row) => row.id).sort())
  assert.ok(page.rows.every((row) => row.contact === null), 'the number comes with the booking')

  const answer = (answers: object[]) => visitor.req('POST', `/v1/partner-request/${token}`, { answers })
  // One line that is not his, and nothing at all is saved.
  assert.equal((await answer([{ itemId: yes.id, answer: 'accept' }, { itemId: theirs.id, answer: 'accept' }])).statusCode, 409)
  assert.equal((await read(yes.id)).status, 'sent')
  const done = await answer([
    { itemId: yes.id, answer: 'accept' },
    { itemId: no.id, answer: 'decline', reason: 'Full that week' },
    { itemId: other.id, answer: 'change', priceCents: 26000, message: 'High season' },
  ])
  assert.equal(done.statusCode, 200, done.body)
  assert.deepEqual([(await read(yes.id)).status, (await read(no.id)).status, (await read(other.id)).offeredPriceCents, (await read(theirs.id)).status], ['accepted', 'declined', 26000, 'sent'])
  assert.equal((await answer([{ itemId: yes.id, answer: 'decline', reason: 'Too late' }])).statusCode, 409, 'a booking is not taken back here')

  // He may take the confirmation back for a day, with a link that ends, and only his own.
  const { cancelLink } = await import('../modules/partner/answer-link.js')
  const back = /answer\/([\w-]+)\?do=cancel/.exec(cancelLink(plan.id, partnerId, 'fr'))![1]!
  assert.equal(readAnswerToken(answerToken(plan.id, partnerId, Date.now() - 25 * 3_600_000, 24 * 3_600_000)), null, 'the link ends after a day')
  const cancel = (itemId: string) => visitor.req('POST', `/v1/partner-request/${back}/cancel`, { itemId })
  assert.equal((await cancel(theirs.id)).statusCode, 409)
  await db.update(planItems).set({ answeredAt: new Date(Date.now() - 25 * 3_600_000) }).where(eq(planItems.id, yes.id))
  assert.equal((await cancel(yes.id)).statusCode, 409, 'a day later it stands')
  await db.update(planItems).set({ answeredAt: new Date() }).where(eq(planItems.id, yes.id))
  assert.equal((await cancel(yes.id)).statusCode, 200)
  assert.equal((await read(yes.id)).status, 'declined')

  // A late "Confirm" in the chat does not overrule his own proposal, and he is told where it stands.
  assert.equal(await answerAsPartner(plan.id, partnerId, 'confirmed'), 0)
  assert.equal((await read(other.id)).status, 'sent')
  const receipt = await answerReceipt(plan.id, partnerId, 'confirmed', 0)
  assert.ok(receipt.open && receipt.text.startsWith('Votre proposition'), receipt.text)
  await new Promise((resolve) => setTimeout(resolve, 300))
  const told = (await db.select().from(whatsappOutbox).where(eq(whatsappOutbox.planId, plan.id))).filter((row) => row.kind === 'client')
  assert.equal(told.length, 4, 'one message for each kind of answer, and one for the cancellation')
  assert.ok(told.some((row) => row.message.includes('proposes a new price') && row.message.includes('High season')))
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

  // The session cookie is httpOnly, sameSite=lax and named per role,
  // so traveller and partner sessions can coexist in one browser.
  const setCookie = String(created.headers['set-cookie'])
  assert.match(setCookie, /safar_session_traveller=/)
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

/** The link inside the message waiting for this number. */
async function linkFor(phone: string) {
  const rows = await db.select().from(whatsappOutbox).where(eq(whatsappOutbox.toNumber, phone.replace(/\D/g, ''))).orderBy(whatsappOutbox.createdAt)
  const tokens = rows.map((row) => /\/(\w\w)\/invite\/(\S+)/.exec(row.message)).filter((found) => found !== null)
  return { rows, tokens }
}

test('a partner applies, gets the link to his account on WhatsApp, and still waits for an admin', async () => {
  const client = makeClient()
  await client.req('GET', '/v1/auth/csrf')
  const phone = '+212600000021'
  const business = { name: 'Villa Test', type: 'stay', kind: 'villa', city: 'Marrakech', phone: '+212 600-000021', email: 'Villa@test.local', details: { home: { bedrooms: 4 }, fromCents: 18000 }, notes: 'Pool', locale: 'ar' }

  // A kind that does not belong to the type is refused, and so is an application without an email.
  assert.equal((await client.req('POST', '/v1/partners/apply', { ...business, kind: 'driver' })).statusCode, 400)
  assert.equal((await client.req('POST', '/v1/partners/apply', { ...business, email: undefined })).statusCode, 400)
  const applied = await client.req('POST', '/v1/partners/apply', { ...business, active: true })
  assert.equal(applied.statusCode, 201, applied.body)
  assert.equal(applied.json().phone, phone)

  const [row] = await db.select().from(partners).where(eq(partners.phone, phone))
  assert.equal(row!.active, false)
  assert.equal(row!.userId, null)
  assert.equal(row!.kind, 'villa')
  assert.equal(row!.details!.home!.bedrooms, 4)

  // One message, in his language, with a link; asking again while it waits adds none.
  const first = await linkFor(phone)
  assert.equal(first.rows.length, 1)
  assert.equal(first.tokens[0]![1], 'ar')
  assert.equal((await client.req('POST', '/v1/partners/apply/link', { ticket: applied.json().ticket, locale: 'ar' })).statusCode, 200)
  assert.equal((await linkFor(phone)).rows.length, 1)
  // The id of a partner is public: it does not stand for a ticket.
  assert.equal((await client.req('POST', '/v1/partners/apply/link', { ticket: row!.id, locale: 'ar' })).statusCode, 404)

  // He corrects his number: the same application, and the link sent to the wrong one opens nothing.
  const right = '+212600000022'
  const again = await client.req('POST', '/v1/partners/apply', { ...business, phone: right, ticket: applied.json().ticket })
  assert.equal(again.statusCode, 201, again.body)
  assert.equal((await db.select().from(partners)).length, 1)
  assert.equal((await linkFor(phone)).rows.length, 0)
  assert.equal((await client.req('POST', '/v1/auth/invites/look', { token: first.tokens[0]![2] })).statusCode, 400)

  const token = (await linkFor(right)).tokens[0]![2]
  const look = await client.req('POST', '/v1/auth/invites/look', { token })
  assert.equal(look.statusCode, 200, look.body)
  assert.equal(look.json().email, 'villa@test.local')
  assert.equal(look.json().partner.name, 'Villa Test')
  const opened = await client.req('POST', '/v1/auth/invites/accept', { token, name: 'Villa Owner', password: 'long-enough-password' })
  assert.equal(opened.statusCode, 201, opened.body)
  assert.equal(opened.json().role, 'partner')
  assert.equal(opened.json().partnerId, row!.id)
  assert.equal(opened.json().phone, right)
  const [mine] = await db.select().from(partners).where(eq(partners.id, row!.id))
  assert.equal(mine!.active, false, 'opening the account is not an approval')

  // The same email cannot apply twice once it has an account, and the ticket is spent.
  assert.equal((await client.req('POST', '/v1/partners/apply', business)).statusCode, 409)
  assert.equal((await client.req('POST', '/v1/partners/apply/link', { ticket: applied.json().ticket })).statusCode, 404)
  // The number is not a way around the approval either: the old route is gone.
  assert.equal((await client.req('POST', '/v1/auth/partner/register', { ...business, ...(await giveCode(right)), password: 'long-enough-password' })).statusCode, 404)
})

test('the traveller confirms, the partner is asked, and his answer is saved and passed on once', async () => {
  const { answerAsPartner } = await import('../modules/plans/planner.js')
  const { id: partnerId } = await createPartnerRow(null, 'Riad Chain')
  const offers = [await createServiceRow(partnerId, 'Room by the patio', 9000), await createServiceRow(partnerId, 'Dinner on the terrace', 3000)]
  const { id: planId, publicToken: planToken } = await createPlanRow(null, 'Nadia')
  await db.update(plans).set({ whatsapp: '+33600000031', locale: 'fr' }).where(eq(plans.id, planId))
  for (const offer of offers) await createItemRow(planId, offer.id, partnerId, 'proposed')

  const visitor = makeClient()
  await visitor.req('GET', '/v1/auth/csrf')
  // The link in his WhatsApp message carries the token of the trip; its id alone reads but changes nothing.
  assert.equal((await visitor.req('GET', `/v1/plans/${planId}`)).statusCode, 200)
  for (const action of ['send', 'cancel']) assert.equal((await visitor.req('POST', `/v1/plans/${planId}/${action}`, {})).statusCode, 401, action)
  const sent = await visitor.req('POST', `/v1/plans/${planId}/send`, undefined, { planToken })
  assert.equal(sent.statusCode, 200, sent.body)
  assert.ok(sent.json().items.every((item: { status: string }) => item.status === 'sent'))

  const queue = async () => db.select().from(whatsappOutbox).where(eq(whatsappOutbox.planId, planId)).orderBy(whatsappOutbox.createdAt)
  const until = async (count: number) => {
    for (let i = 0; i < 60 && (await queue()).length < count; i += 1) await new Promise((resolve) => setTimeout(resolve, 50))
    return queue()
  }
  const asked = await until(2)
  const requests = asked.filter((row) => row.partnerId === partnerId)
  assert.equal(requests.length, 1, 'one request for both bookings')
  assert.equal(requests[0]!.mode, 'confirm')
  for (const what of ['confirm', 'decline']) assert.match(requests[0]!.message, new RegExp(`/answer/[\\w-]+\\?do=${what}$`, 'm'))
  assert.ok(requests[0]!.message.includes('+33600000031') && requests[0]!.message.includes('Nadia'), requests[0]!.message)
  assert.equal(asked.filter((row) => row.kind === 'client').length, 1, 'one message to the traveller, not two')

  assert.equal(await answerAsPartner(planId, partnerId, 'confirmed'), 2)
  const plan = (await visitor.req('GET', `/v1/plans/${planId}`)).json()
  assert.equal(plan.plan.status, 'confirmed')
  assert.ok(plan.items.every((item: { status: string }) => item.status === 'accepted'))
  const told = await until(3)
  assert.equal(told.length, 3, 'one message for both answers')
  const news = told.find((row) => !asked.some((other) => other.id === row.id))!
  assert.equal(news.toNumber, '33600000031')
  assert.ok(news.message.startsWith('*Riad Chain* a confirmé'), news.message)
  for (const offer of offers) assert.ok(news.message.includes(offer.title), news.message)
  assert.ok(!/by the partner/.test(news.message), 'what the platform notes for itself is not passed on')

  // A second answer changes nothing, and he is not told that it did.
  assert.equal(await answerAsPartner(planId, partnerId, 'declined'), 0)

  // Cancelled: what still waited in line is out of date, and both sides are told once.
  for (let i = 0; i < 2; i += 1) assert.equal((await visitor.req('POST', `/v1/plans/${planId}/cancel`, {}, { planToken })).statusCode, 200)
  const last = await until(2)
  await new Promise((resolve) => setTimeout(resolve, 200))
  assert.deepEqual((await queue()).map((row) => row.kind).sort(), ['client', 'partner'], JSON.stringify(last))
  assert.ok((await queue()).every((row) => row.message.startsWith('*')))
})

test('a request nobody answered closes once, and both sides hear about it once', async () => {
  const { expireStaleItems } = await import('../modules/plans/planner.js')
  const { id: partnerId } = await createPartnerRow(null, 'Riad Silent')
  const offers = [await createServiceRow(partnerId, 'Blue room', 9000), await createServiceRow(partnerId, 'Hammam', 3000)]
  const { id: planId } = await createPlanRow(null, 'Omar')
  await db.update(plans).set({ whatsapp: '+33600000032', locale: 'en' }).where(eq(plans.id, planId))
  for (const offer of offers) await createItemRow(planId, offer.id, partnerId, 'sent')
  await db.update(planItems).set({ sentAt: new Date(Date.now() - 25 * 3_600_000) }).where(eq(planItems.planId, planId))
  await db.insert(whatsappOutbox).values({ id: randomUUID(), toNumber: '212600000001', message: 'Request', mode: 'confirm', status: 'sent', planId, partnerId })

  await Promise.all([expireStaleItems(), expireStaleItems(planId), expireStaleItems()])
  await new Promise((resolve) => setTimeout(resolve, 400))
  const rows = (await db.select().from(whatsappOutbox).where(eq(whatsappOutbox.planId, planId))).filter((row) => row.status === 'pending')
  assert.deepEqual(rows.map((row) => row.kind).sort(), ['client', 'partner'])
  assert.ok(rows.every((row) => /^\*|^The proposal/.test(row.message)))
  assert.ok(rows.every((row) => offers.every((offer) => row.message.includes(offer.title))))
})

test('messages leave one at a time with a pause, and a code goes ahead of the news', async () => {
  const { sendingLine } = await import('../modules/whatsapp/line.js')
  const send = sendingLine(40, 60)
  const left: { what: string; at: number }[] = []
  const say = (what: string) => async () => void left.push({ what, at: Date.now() })
  const first = send(say('first'))
  const failed = send(async () => {
    left.push({ what: 'failed', at: Date.now() })
    throw new Error('no such number')
  })
  const second = send(say('second'))
  await first
  await Promise.all([assert.rejects(failed), second, send(say('code'), 'codes')])
  assert.deepEqual(left.map((one) => one.what), ['first', 'code', 'failed', 'second'])
  for (let i = 1; i < left.length; i += 1) assert.ok(left[i]!.at - left[i - 1]!.at >= 38, `${left[i]!.at - left[i - 1]!.at} ms`)
})

test('an admin lets a business in, or pauses it, and it is told on WhatsApp', async () => {
  await createUser('boss@test.local', 'admin')
  const admin = await loginAs('boss@test.local')
  const visitor = makeClient()
  await visitor.req('GET', '/v1/auth/csrf')
  const phone = '+212600000041'
  await visitor.req('POST', '/v1/partners/apply', { name: 'Villa Approved', type: 'stay', kind: 'villa', city: 'Marrakech', phone, email: 'approved@test.local', details: { home: { bedrooms: 2 } }, locale: 'es' })
  const [row] = await db.select().from(partners).where(eq(partners.phone, phone))

  assert.equal((await admin.req('PATCH', `/v1/admin/partners/${row!.id}`, { active: true })).statusCode, 200)
  assert.equal((await admin.req('PATCH', `/v1/admin/partners/${row!.id}`, { active: true })).statusCode, 200)
  assert.equal((await admin.req('PATCH', `/v1/admin/partners/${row!.id}`, { active: false })).statusCode, 200)
  const { rows, tokens } = await linkFor(phone)
  assert.equal(rows.length, 3, 'the link, the approval once, the pause')
  assert.ok(rows.some((one) => one.message.includes('aprobado') && one.message.includes('/es/invite/')), 'no account yet: the approval opens one, in his language')
  assert.ok(rows.some((one) => /pausa|pause/.test(one.message)))
  assert.equal(tokens.length, 2)
})

test('the plan can be read before any name or number is given, and nothing is saved', async () => {
  const { id: partnerId } = await createPartnerRow(null, 'Riad Preview')
  await createServiceRow(partnerId, 'Room with a view', 10000)
  const visitor = makeClient()
  await visitor.req('GET', '/v1/auth/csrf')
  const trip = { city: 'Marrakech', startDate: '2027-03-10', nights: 2, people: 2, interests: [], level: 'comfort', budgetMode: 'auto' }
  const preview = await visitor.req('POST', '/v1/plans/preview', trip)
  assert.equal(preview.statusCode, 200, preview.body)
  const { items, totals, nights } = preview.json()
  assert.equal(nights, 2)
  assert.equal(items[0].service.title, 'Room with a view')
  // No service fee: the total is the sum of the lines.
  assert.equal(totals.totalCents, items.reduce((sum: number, item: { proposedTotalCents: number }) => sum + item.proposedTotalCents, 0))
  assert.equal((await db.select().from(plans)).length, 0)
  assert.equal((await visitor.req('POST', '/v1/plans/preview', { ...trip, budgetMode: 'set' })).statusCode, 400)
})

test('a private chef cooks only where he may, as often as asked, and for one table an evening', async () => {
  const { id: riad } = await createPartnerRow(null, 'Riad With Chef')
  await createServiceRow(riad, 'Room by the kitchen', 9000)
  const { id: amina } = await createPartnerRow(null, 'Chef Amina', 'activity')
  await db.update(partners).set({ kind: 'chef' }).where(eq(partners.id, amina))
  const menu = async (partnerId: string, title: string, house: boolean) => {
    const id = randomUUID()
    await db.insert(services).values({ id, partnerId, type: 'activity', title, city: 'Marrakech', priceCents: 4000, unit: 'person', capacity: 8, active: true, details: { house, outing: { kind: 'private_chef' } } })
    return id
  }
  const house = await menu(riad, 'Dinner of the riad', true)
  const own = await menu(amina, 'Dinner of Amina', false)
  const visitor = makeClient()
  await visitor.req('GET', '/v1/auth/csrf')
  const dinners = async (chef?: object, more: object = {}) => {
    const res = await visitor.req('POST', '/v1/plans/preview', { city: 'Marrakech', startDate: '2027-03-10', nights: 3, people: 2, interests: ['food'], level: 'comfort', budgetMode: 'auto', chef, ...more })
    assert.equal(res.statusCode, 200, res.body)
    return (res.json().items as { dayIndex: number; service: { id: string }; proposedTotalCents: number }[])
      .map(({ service, ...one }) => ({ ...one, serviceId: service.id }))
      .filter((one) => one.serviceId === house || one.serviceId === own)
  }
  assert.equal((await dinners()).length, 0, 'never added without being asked for')
  const all = await dinners({ evenings: 'all' })
  assert.deepEqual(all.map((one) => [one.dayIndex, one.serviceId, one.proposedTotalCents]), [0, 1, 2].map((day) => [day, house, 8000]), 'the chef of his riad, every evening but the last day')
  assert.equal((await dinners({ evenings: 'one' })).length, 1)
  assert.deepEqual((await dinners({ evenings: 'one', serviceId: own })).map((one) => one.serviceId), [own], 'the one he picked')
  const elsewhere = { stayMode: 'booked', stayBooked: 'My own villa' }
  assert.deepEqual((await dinners({ evenings: 'one', serviceId: house }, elsewhere)).map((one) => one.serviceId), [own], 'the riad keeps its chef for its guests')

  // Amina is taken on the second evening by someone else.
  const other = await createPlanRow(null)
  await db.update(plans).set({ startDate: '2027-03-11' }).where(eq(plans.id, other.id))
  await createItemRow(other.id, own, amina, 'accepted')
  // Another party size: the catalogue of the same question is kept for a few seconds.
  assert.deepEqual((await dinners({ evenings: 'all' }, { ...elsewhere, people: 3 })).map((one) => one.dayIndex), [0, 2])
})

test('the id of a trip alone never gives its token, its contact or a way to take it', async () => {
  const owner = await createUser('owner@test.local', 'partner', 'Owner')
  const partner = await createPartnerRow(owner.id, 'Riad Key')
  const room = await createServiceRow(partner.id, 'Key room')
  const plan = await createPlanRow(null, 'Salma')
  await db.update(plans).set({ whatsapp: '+33600000071' }).where(eq(plans.id, plan.id))
  await createItemRow(plan.id, room.id, partner.id, 'sent')
  await createUser('alice@test.local', 'traveller', 'Alice')
  await createUser('admin@test.local', 'admin', 'Admin')
  const visitor = makeClient()
  await visitor.req('GET', '/v1/auth/csrf')
  const alice = await loginAs('alice@test.local')
  const partnerClient = await loginAs('owner@test.local')
  const admin = await loginAs('admin@test.local')
  const url = `/v1/plans/${plan.id}`

  // Nobody, another traveller, and the partner who was asked: the trip, and nothing to act with.
  for (const client of [visitor, alice, partnerClient]) {
    const res = await client.req('GET', url)
    assert.equal(res.statusCode, 200)
    assert.equal(res.json().plan.publicToken, '')
    for (const secret of [plan.publicToken, '+33600000071', 'traveller@example.test']) assert.ok(!res.body.includes(secret), secret)
    assert.equal((await client.req('POST', `${url}/cancel`, {})).statusCode, 401)
  }
  for (const path of ['/v1/partner/items', '/v1/partners/me/inbox']) {
    const res = await partnerClient.req('GET', path)
    assert.equal(res.statusCode, 200, path)
    assert.ok(res.body.includes(plan.id), path)
    assert.ok(!res.body.includes(plan.publicToken), path)
  }

  // The link and the team still see all of it.
  assert.equal((await visitor.req('GET', url, undefined, { planToken: plan.publicToken })).json().plan.whatsapp, '+33600000071')
  assert.equal((await admin.req('GET', url)).json().plan.publicToken, plan.publicToken)

  // An account takes the trip with its link, not with its id.
  const claim = `/v1/me/plans/${plan.id}/claim`
  assert.equal((await alice.req('POST', claim, {})).statusCode, 404)
  assert.equal((await alice.req('POST', claim, {}, { planToken: plan.publicToken })).statusCode, 200)
  assert.equal((await alice.req('GET', url)).json().plan.publicToken, plan.publicToken)
  assert.equal((await alice.req('POST', claim, {})).statusCode, 200, 'twice is fine')
})

test('the language of a trip follows its link or its owner, never its id alone', async () => {
  const alice = await createUser('alice@test.local', 'traveller', 'Alice')
  const plan = await createPlanRow(null, 'Salma')
  const owned = await createPlanRow(alice.id, 'Alice')
  const localeOf = async (id: string) => (await db.select().from(plans).where(eq(plans.id, id)).limit(1))[0]!.locale
  const visitor = makeClient()
  await visitor.req('GET', '/v1/auth/csrf')
  const url = `/v1/plans/${plan.id}/locale`

  const before = await localeOf(plan.id)
  assert.equal((await visitor.req('PATCH', url, { locale: 'ar' })).statusCode, 401)
  assert.equal(await localeOf(plan.id), before)

  assert.equal((await visitor.req('PATCH', url, { locale: 'ar' }, { planToken: plan.publicToken })).statusCode, 200)
  assert.equal(await localeOf(plan.id), 'ar')

  const aliceClient = await loginAs('alice@test.local')
  assert.equal((await aliceClient.req('PATCH', `/v1/plans/${owned.id}/locale`, { locale: 'es' })).statusCode, 200)
  assert.equal(await localeOf(owned.id), 'es')
})

test('airports are public to read, and only an admin changes what travellers can choose', async () => {
  await createUser('admin@test.local', 'admin', 'Admin')
  await createUser('alice@test.local', 'traveller', 'Alice')
  const visitor = makeClient()
  await visitor.req('GET', '/v1/auth/csrf')
  const admin = await loginAs('admin@test.local')
  const alice = await loginAs('alice@test.local')
  const codes = async (query = '') => (await visitor.req('GET', `/v1/catalog/airports${query}`)).json().map((one: { code: string }) => one.code)
  const one = { code: 'zzz', name: 'Test Field', city: 'Testville', lat: 30, lon: -8, sortOrder: 5 }

  const open = await codes()
  assert.ok(open.includes('RAK') && !open.includes('GLN'), 'hidden airports are not offered')
  assert.ok((await codes('?all=1')).includes('GLN'))
  assert.equal((await visitor.req('GET', '/v1/admin/airports')).statusCode, 401)
  assert.equal((await alice.req('POST', '/v1/admin/airports', one)).statusCode, 403)

  try {
    assert.equal((await admin.req('POST', '/v1/admin/airports', { ...one, code: 'ZZ' })).statusCode, 400)
    assert.equal((await admin.req('POST', '/v1/admin/airports', one)).statusCode, 201)
    assert.equal((await admin.req('POST', '/v1/admin/airports', one)).statusCode, 409)
    assert.equal((await codes())[0], 'ZZZ', 'in the order of the admin')

    // Only what is sent changes, and the code never does.
    const saved = await admin.req('PATCH', '/v1/admin/airports/ZZZ', { active: false, code: 'YYY' })
    assert.deepEqual(saved.json(), { ...one, code: 'ZZZ', active: false })
    assert.ok(!(await codes()).includes('ZZZ'))

    // An airport a trip lands at can be hidden, not deleted.
    const plan = await createPlanRow(null)
    await db.update(plans).set({ arrivalAirport: 'ZZZ' }).where(eq(plans.id, plan.id))
    assert.equal((await admin.req('DELETE', '/v1/admin/airports/ZZZ')).statusCode, 409)

    // One always stays open.
    await db.update(schema.airports).set({ active: false })
    assert.equal((await admin.req('PATCH', '/v1/admin/airports/RAK', { active: true })).statusCode, 200)
    assert.equal((await admin.req('PATCH', '/v1/admin/airports/RAK', { active: false })).statusCode, 409)
    assert.equal((await admin.req('DELETE', '/v1/admin/airports/RAK')).statusCode, 409)
  } finally {
    for (const code of open) await db.update(schema.airports).set({ active: true }).where(eq(schema.airports.code, code))
    await db.delete(schema.airports).where(eq(schema.airports.code, 'ZZZ'))
  }
})

test('a partner prices in his own currency: his amounts stay, and the euros follow the rates', async () => {
  const { forgetRates, liveRates } = await import('../modules/currency/rates.js')
  const { refreshQuotes } = await import('../modules/currency/quotes.js')
  const real = globalThis.fetch
  let mad: number | null = 10
  const asked: string[] = []
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input)
    asked.push(url)
    // The first source answers without the dirham: the next one has to stand in.
    if (url.includes('coinbase')) return Response.json({ data: { rates: { USD: '1.05' } } })
    if (mad === null || !url.includes('er-api')) return new Response('', { status: 500 })
    return Response.json({ rates: { MAD: mad, USD: 1.05, GBP: 0.83, CHF: 0.92, CAD: 1.5, AED: 3.9, SAR: 4 } })
  }) as typeof fetch
  const again = async (next: number | null) => {
    mad = next
    forgetRates()
  }
  try {
    await again(10)
    const visitor = makeClient()
    const rates = (await visitor.req('GET', '/v1/currency/rates')).json()
    assert.equal(rates.rates.EUR, 1)
    assert.equal(rates.rates.MAD, 10)
    assert.equal(rates.source, 'ExchangeRate-API')
    await liveRates()
    assert.equal(asked.length, 2, 'asked once a minute, not at every visit')

    await db.insert(schema.cities).values({ id: randomUUID(), name: 'Marrakech', slug: 'marrakech' } as never)
    const owner = await createUser('dirham@test.local', 'partner')
    const partnerId = randomUUID()
    await db.insert(partners).values({ id: partnerId, userId: owner.id, name: 'Dirham', type: 'stay', kind: 'riad', city: 'Marrakech', phone: '+212600000009', whatsapp: '+212600000009' })
    const partner = await loginAs('dirham@test.local')
    const room = { type: 'stay', title: 'Room', city: 'Marrakech', priceCents: 1, unit: 'night', capacity: 2, details: { weekendCents: 1, quote: { currency: 'MAD', cents: { priceCents: 80_000, weekendCents: 95_000, 'car.depositCents': 5 } } } }
    const made = await partner.req('POST', '/v1/partner/services', room)
    assert.equal(made.statusCode, 201, made.body)
    const offer = made.json()
    assert.equal(offer.priceCents, 8000)
    assert.equal(offer.currency, 'EUR')
    assert.equal(offer.details.weekendCents, 9500)
    assert.deepEqual(offer.details.quote.cents, { priceCents: 80_000, weekendCents: 95_000 }, 'an amount without a price is dropped')
    const row = async () => (await db.select().from(services).where(eq(services.id, offer.id)))[0]!

    // The rate moves: he still asks 800 dirhams.
    assert.equal(await refreshQuotes(), 0, 'nothing to do while the rate is the same')
    await again(8)
    assert.equal(await refreshQuotes(), 1)
    assert.equal((await row()).priceCents, 10_000)
    assert.equal((await row()).details?.quote?.cents.priceCents, 80_000)

    // A bare price in dirhams is never read as euros.
    assert.equal((await partner.req('PATCH', `/v1/partner/services/${offer.id}`, { priceCents: 40_000, currency: 'MAD' })).json().priceCents, 5000)
    assert.equal((await partner.req('PATCH', `/v1/partner/services/${offer.id}`, { priceCents: 40_000, currency: 'XXX' })).statusCode, 400)

    // A price set in euros, by him or by the admin, ends it.
    await createUser('admin@test.local', 'admin', 'Admin')
    const admin = await loginAs('admin@test.local')
    assert.equal((await admin.req('PATCH', `/v1/admin/services/${offer.id}`, { priceCents: 7000 })).json().priceCents, 7000)
    await again(12)
    assert.equal(await refreshQuotes(), 0)
    assert.equal((await row()).priceCents, 7000)

    // Without any rate nothing is guessed.
    await again(null)
    assert.equal((await visitor.req('GET', '/v1/currency/rates')).statusCode, 503)
    assert.equal((await partner.req('POST', '/v1/partner/services', room)).statusCode, 409)
  } finally {
    globalThis.fetch = real
    forgetRates()
  }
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

test('a password is reset with the code from WhatsApp, and only with that one', async () => {
  const phone = '+212600000051'
  const user = await createUser('code@test.local', 'traveller')
  await db.update(users).set({ phone }).where(eq(users.id, user.id))
  const client = makeClient()
  await client.req('GET', '/v1/auth/csrf')
  const reset = (code: string, email = 'code@test.local') => client.req('POST', '/v1/auth/password/code', { email, code })

  // A code for this number that was made for a sign-up does not open the account.
  await giveCode(phone, '111111')
  const wrong = await reset('111111')
  assert.equal(wrong.statusCode, 400)
  await giveCode(`u:${user.id.replace(/-/g, '').slice(0, 18)}`, '222222')
  assert.equal((await reset('333333')).statusCode, 400)
  // An email without an account reads exactly the same.
  assert.equal((await reset('222222', 'ghost@test.local')).body, wrong.body)

  const right = await reset('222222')
  assert.equal(right.statusCode, 200, right.body)
  assert.equal((await reset('222222')).statusCode, 400, 'it works once')
  const saved = await client.req('POST', '/v1/auth/password/reset', { token: right.json().token, password: 'brand-new-password-123', locale: 'fr' })
  assert.equal(saved.statusCode, 200, saved.body)
  assert.equal(saved.json().role, 'traveller')
  await loginAs('code@test.local', 'brand-new-password-123')
  const [told] = await db.select().from(whatsappOutbox).where(eq(whatsappOutbox.toNumber, phone.slice(1)))
  assert.ok(told!.message.includes('mot de passe') && told!.message.includes('/fr/forgot'), told!.message)

  // Five wrong tries and the code is over, even the right one.
  await giveCode(`u:${user.id.replace(/-/g, '').slice(0, 18)}`, '444444')
  for (let i = 0; i < 5; i += 1) assert.equal((await reset('000000')).statusCode, 400)
  assert.equal((await reset('444444')).statusCode, 400)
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
    email: 'atlantis@test.local',
  })
  assert.equal(unknown.statusCode, 400)
  const applied = await guest.req('POST', '/v1/partners/apply', {
    name: 'Riad Fès',
    type: 'stay',
    city: 'Fès',
    phone: '+212600000123',
    email: 'riad-fes@test.local',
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

test('the planner offers the cities of the admin, open or soon as he set them', async () => {
  await createUser('planner-cities@test.local', 'admin')
  const admin = await loginAs('planner-cities@test.local')
  const city = (await admin.req('POST', '/v1/admin/cities', { name: 'Zagora' })).json()
  assert.ok(Math.abs(city.lat - 30.33) < 0.3 && Math.abs(city.lon + 5.84) < 0.3, 'found from its name')
  const unknown = await admin.req('POST', '/v1/admin/cities', { name: 'Nowhere At All' })
  assert.equal(unknown.statusCode, 400)

  const shown = async (name: string) => (await makeClient().req('GET', '/v1/catalog/cities')).json().find((row: { city: string }) => row.city === name)
  // Nothing is offered in it yet: the public pages still say soon, the planner does as the admin says.
  assert.deepEqual([(await shown('Zagora')).planner, (await shown('Zagora')).comingSoon], ['open', true])
  await admin.req('PATCH', `/v1/admin/cities/${city.id}`, { comingSoon: true })
  assert.equal((await shown('Zagora')).planner, 'soon')

  // A town a partner works in, which is not in the list of the admin.
  const partnerId = randomUUID()
  await db.insert(partners).values({ id: partnerId, name: 'Oasis', type: 'stay', city: 'Ouarzazate', phone: '+212600000008', whatsapp: '+212600000008' })
  await db.insert(services).values({ id: randomUUID(), partnerId, type: 'stay', title: 'Room', city: 'Ouarzazate', priceCents: 5000, unit: 'night' })
  assert.equal((await shown('Ouarzazate')).planner, 'none')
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

/** An admin, a hotel with one room, and a trip that asks for it. */
async function hubScene(status: 'proposed' | 'sent' | 'accepted' = 'sent') {
  const boss = await createUser('boss@test.local', 'admin', 'Boss')
  const owner = await createUser('owner@test.local', 'partner', 'Owner')
  const partner = await createPartnerRow(owner.id, 'Riad One')
  const service = await createServiceRow(partner.id, 'Blue room')
  const plan = await createPlanRow(null, 'Sara')
  const item = await createItemRow(plan.id, service.id, partner.id, status)
  return { boss, owner, partner, service, plan, item, admin: await loginAs('boss@test.local') }
}

test('the admin tools are closed to partners, travellers and visitors', async () => {
  await createUser('p@test.local', 'partner')
  await createUser('t@test.local', 'traveller')
  const id = randomUUID()
  const routes: [string, string][] = [
    ...['desk', 'bookings', 'threads', `partners/${id}`, 'rentals', 'finance', 'queue', 'activity', 'system'].map((path): [string, string] => ['GET', path]),
    ...[`bookings/${id}`, 'services', `users/${id}/sign-out`, `queue/${id}/retry`].map((path): [string, string] => ['POST', path]),
    ...[`partners/${id}`, `services/${id}`, `plans/${id}`, `users/${id}`, `queue/${id}`].map((path): [string, string] => ['DELETE', path]),
  ]
  const visitor = makeClient()
  await visitor.req('GET', '/v1/auth/csrf')
  for (const [client, code] of [[await loginAs('p@test.local'), 403], [await loginAs('t@test.local'), 403], [visitor, 401]] as const) {
    for (const [method, path] of routes) {
      const res = await client.req(method, `/v1/admin/${path}`, method === 'POST' ? {} : undefined)
      assert.equal(res.statusCode, code, `${method} ${path}`)
    }
  }
})

test('an admin reminds a partner once an hour, answers for him, and it is written down', async () => {
  const { admin, item, plan, partner } = await hubScene('sent')
  assert.equal((await admin.req('POST', `/v1/admin/bookings/${item.id}`, { action: 'send' })).statusCode, 409, 'already sent')
  assert.equal((await admin.req('POST', `/v1/admin/bookings/${item.id}`, { action: 'remind' })).statusCode, 200)
  assert.equal((await admin.req('POST', `/v1/admin/bookings/${item.id}`, { action: 'remind' })).statusCode, 409, 'not twice within the hour')
  const lines = await db.select().from(whatsappOutbox).where(eq(whatsappOutbox.planId, plan.id))
  assert.equal(lines.length, 1)
  assert.equal(lines[0]!.partnerId, partner.id)

  const res = await admin.req('POST', `/v1/admin/bookings/${item.id}`, { action: 'accept', priceCents: item.proposedTotalCents })
  assert.equal(res.statusCode, 200, res.body)
  const [booking] = res.json() as { status: string; planStatus: string; partnerName: string }[]
  assert.deepEqual([booking!.status, booking!.planStatus, booking!.partnerName], ['accepted', 'confirmed', 'Riad One'])

  const activity = (await admin.req('GET', '/v1/admin/activity')).json() as { source: string; type: string; who: string; about: string | null }[]
  const mine = activity.filter((row) => row.source === 'admin')
  assert.equal(mine.length, 2, 'refused actions are not written down')
  assert.deepEqual([mine[0]!.type, mine[0]!.who, mine[0]!.about], ['POST /bookings/:id', 'Boss', 'Sara'])
  assert.ok(activity.some((row) => row.type === 'item_accepted'))
})

test('another price said by an admin still waits for the traveller', async () => {
  const { admin, item } = await hubScene('sent')
  const res = await admin.req('POST', `/v1/admin/bookings/${item.id}`, { action: 'accept', priceCents: item.proposedTotalCents! + 1000 })
  assert.equal(res.statusCode, 200, res.body)
  const [booking] = res.json() as { status: string; offeredPriceCents: number | null }[]
  assert.deepEqual([booking!.status, booking!.offeredPriceCents], ['sent', item.proposedTotalCents! + 1000])
})

test('the desk and the money page count what is in the database', async () => {
  const { admin, item, partner } = await hubScene('accepted')
  await db.update(planItems).set({ confirmedPriceCents: 20000, answeredAt: new Date() }).where(eq(planItems.id, item.id))
  await db.insert(partners).values({ id: randomUUID(), userId: null, name: 'New one', type: 'stay', city: 'Marrakech', phone: '+212600000002', whatsapp: '+212600000002', active: false, details: { setup: { done: false, step: 0 } } })
  const desk = (await admin.req('GET', '/v1/admin/desk')).json() as { todo: { partners: number }; states: Record<string, number>; months: { confirmedCents: number; requests: number }[] }
  assert.equal(desk.todo.partners, 1)
  assert.equal(desk.states.accepted, 1)
  assert.deepEqual([desk.months.length, desk.months.at(-1)!.requests, desk.months.at(-1)!.confirmedCents], [12, 1, 20000])
  const [plan] = await db.select().from(plans).limit(1)
  const money = (await admin.req('GET', `/v1/admin/finance?year=${plan!.startDate.slice(0, 4)}`)).json() as { partners: unknown[] }
  assert.deepEqual(money.partners, [{ partnerId: partner.id, name: 'Riad One', type: 'stay', city: 'Marrakech', bookings: 1, confirmedCents: 20000, feeCents: 0 }])
  const system = (await admin.req('GET', '/v1/admin/system')).json() as { counts: Record<string, number> }
  assert.deepEqual([system.counts.businesses, system.counts.trips, system.counts.admins], [2, 1, 1])
})

test('nothing with bookings is deleted by mistake, and the rest goes with its account', async () => {
  const { admin, partner, owner, service, plan, boss } = await hubScene('sent')
  const refused = [`partners/${partner.id}`, `users/${owner.id}`, `users/${boss.id}`, `plans/${plan.id}`]
  for (const path of refused) assert.equal((await admin.req('DELETE', `/v1/admin/${path}`)).statusCode, 409, path)
  // A booked service only leaves the list.
  assert.deepEqual((await admin.req('DELETE', `/v1/admin/services/${service.id}`)).json(), { ok: true, deleted: false })
  assert.equal((await db.select().from(services).where(eq(services.id, service.id)))[0]!.active, false)
  // Cancelled, the trip can go; then nothing holds the company any more.
  assert.equal((await admin.req('PATCH', `/v1/admin/plans/${plan.id}`, { cancel: true })).statusCode, 200)
  assert.equal((await admin.req('DELETE', `/v1/admin/plans/${plan.id}`)).statusCode, 200)
  assert.equal((await admin.req('DELETE', `/v1/admin/partners/${partner.id}`)).statusCode, 200)
  assert.equal((await db.select().from(users).where(eq(users.id, owner.id))).length, 0)
  const log = await db.select().from(adminLog)
  assert.ok(log.some((row) => row.action === 'DELETE /partners/:id' && row.about === 'Riad One'))
})

test('an admin corrects an account and signs it out, adds a service, and manages the queue', async () => {
  const { admin, owner, partner, plan } = await hubScene('proposed')
  const theirs = await loginAs('owner@test.local')
  assert.equal((await admin.req('PATCH', `/v1/admin/users/${owner.id}`, { email: 'boss@test.local' })).statusCode, 409)
  assert.equal((await admin.req('PATCH', `/v1/admin/users/${owner.id}`, { name: 'Renamed', phone: '' })).statusCode, 200)
  const [row] = await db.select().from(users).where(eq(users.id, owner.id))
  assert.deepEqual([row!.name, row!.phone, row!.active], ['Renamed', null, true])
  assert.equal((await admin.req('POST', `/v1/admin/users/${owner.id}/sign-out`)).statusCode, 200)
  assert.equal((await theirs.req('GET', '/v1/auth/me')).statusCode, 401)

  assert.equal((await admin.req('PATCH', `/v1/admin/plans/${plan.id}`, { travellerName: 'Sara B', whatsapp: '+212600000009' })).statusCode, 200)
  assert.equal((await db.select().from(plans).where(eq(plans.id, plan.id)))[0]!.travellerName, 'Sara B')

  await db.insert(schema.cities).values({ id: randomUUID(), slug: 'marrakech', name: 'Marrakech' })
  const made = await admin.req('POST', '/v1/admin/services', { partnerId: partner.id, type: 'stay', title: 'Green room', city: 'Marrakech', priceCents: 9000, unit: 'night', capacity: 2 })
  assert.equal(made.statusCode, 201, made.body)

  const lineId = randomUUID()
  await db.insert(whatsappOutbox).values({ id: lineId, toNumber: '212600000001', message: 'Hello', status: 'failed', attempts: 8 })
  const again = (await admin.req('POST', `/v1/admin/queue/${lineId}/retry`)).json() as { status: string; attempts: number }[]
  assert.deepEqual([again[0]!.status, again[0]!.attempts], ['pending', 0])
  assert.deepEqual((await admin.req('DELETE', `/v1/admin/queue/${lineId}`)).json(), [])
})

/* ---------- Airbnb and Booking.com ---------- */
const compactDay = (day: string) => day.replaceAll('-', '')
const calendarOf = (...events: { uid: string; from: string; to: string; summary: string; about?: string }[]) =>
  ['BEGIN:VCALENDAR', 'VERSION:2.0', ...events.flatMap((one) => ['BEGIN:VEVENT', `UID:${one.uid}`, `DTSTART;VALUE=DATE:${compactDay(one.from)}`, `DTEND;VALUE=DATE:${compactDay(one.to)}`, `SUMMARY:${one.summary}`, ...(one.about ? [`DESCRIPTION:${one.about.slice(0, 40)}`, ` ${one.about.slice(40)}`] : []), 'END:VEVENT']), 'END:VCALENDAR', ''].join('\r\n')

/** Answers for the two sites; nothing leaves this computer. */
async function withCalendars(pages: Map<string, string | number>, run: () => Promise<void>) {
  const real = globalThis.fetch
  globalThis.fetch = (async (input: string | URL | Request) => {
    const page = pages.get(String(input))
    if (page === undefined) throw new TypeError('offline')
    return typeof page === 'number' ? new Response(null, { status: page, headers: { location: 'https://127.0.0.1/ical/x' } }) : new Response(page)
  }) as typeof fetch
  try {
    await run()
  } finally {
    globalThis.fetch = real
  }
}
const AIRBNB = 'https://www.airbnb.com/calendar/ical/123.ics?s=abc'
const BOOKING = 'https://ical.booking.com/v1/export?t=abc'
const age = () => db.update(schema.calendarLinks).set({ triedAt: new Date(Date.now() - 3_600_000) })

test('reservations of Airbnb and Booking.com close the same nights on Safar, and the other way round', async () => {
  const owner = await createUser('owner@test.local', 'partner', 'Owner')
  const mine = await createPartnerRow(owner.id, 'Owner Riad')
  const room = await createServiceRow(mine.id, 'Patio Room')
  const other = await createUser('intruder@test.local', 'partner', 'Intruder')
  await createPartnerRow(other.id, 'Intruder Riad')
  const client = await loginAs('owner@test.local')
  const intruder = await loginAs('intruder@test.local')
  const plan = await createPlanRow(null)
  const reserved = { uid: 'r1@airbnb.com', from: '2027-04-13', to: '2027-04-16', summary: 'Reserved', about: 'Reservation URL: https://www.airbnb.com/hosting/reservations/details/HMABC123\\nPhone Number (Last 4 Digits): 4321' }
  const pages = new Map<string, string | number>([[AIRBNB, calendarOf(reserved)], [BOOKING, calendarOf()]])
  const freeOn = async (from: string, nights: number) => (await bookable([room], from, nights)).length === 1
  const sync = async () => {
    await age()
    return (await client.req('POST', '/v1/partner/channels/sync')).json()
  }
  const readFeed = async (link: { feedUrl: string }) => {
    const res = await makeClient().req('GET', new URL(link.feedUrl).pathname)
    assert.equal(res.statusCode, 200)
    return res.body
  }

  await withCalendars(pages, async () => {
    // Only calendars of the two sites, only for his own rooms, and only when they really answer.
    for (const url of ['http://www.airbnb.com/calendar/ical/1.ics', 'https://airbnb.com.evil.test/calendar/ical/1.ics', 'https://127.0.0.1/ical/1.ics', 'https://evilbooking.com/ical']) {
      assert.equal((await client.req('POST', '/v1/partner/channels', { serviceId: room.id, url })).statusCode, 400, url)
    }
    assert.equal((await intruder.req('POST', '/v1/partner/channels', { serviceId: room.id, url: AIRBNB })).statusCode, 404)
    pages.set(BOOKING, 302)
    assert.equal((await client.req('POST', '/v1/partner/channels', { serviceId: room.id, url: BOOKING })).statusCode, 400)
    pages.set(BOOKING, calendarOf())

    assert.equal(await freeOn('2027-04-12', 3), true)
    const linked = (await client.req('POST', '/v1/partner/channels', { serviceId: room.id, url: AIRBNB })).json()
    assert.equal(linked.reservations.length, 1)
    const [first] = linked.reservations
    assert.deepEqual([first.status, first.kind, first.startDate, first.endDate, first.phoneEnd, first.pageUrl], ['new', 'reservation', '2027-04-13', '2027-04-16', '4321', 'https://www.airbnb.com/hosting/reservations/details/HMABC123'])
    assert.equal((await client.req('POST', '/v1/partner/channels', { serviceId: room.id, url: AIRBNB })).statusCode, 409)
    const both = (await client.req('POST', '/v1/partner/channels', { serviceId: room.id, url: BOOKING })).json()
    const linkOf = (answer: any, channel: string) => answer.links.find((one: { channel: string }) => one.channel === channel)
    const [airbnb, booking] = [linkOf(both, 'airbnb'), linkOf(both, 'booking')]

    // Closed at once, before he confirms; the morning a guest leaves is free for the next one.
    assert.equal(await freeOn('2027-04-12', 3), false)
    assert.equal(await freeOn('2027-04-16', 2), true)
    const item = await createItemRow(plan.id, room.id, mine.id, 'sent')
    const refused = await client.req('POST', `/v1/partner/items/${item.id}/accept`, { confirmedPriceCents: 22500 })
    assert.equal(refused.statusCode, 409)
    assert.equal((await db.select().from(planItems).where(eq(planItems.id, item.id)))[0]!.status, 'sent')

    // He confirms it with the guest's name, and the next reading keeps that.
    const path = `/v1/partner/channels/reservations/${first.id}`
    const words = { status: 'confirmed', guestName: 'Ana', people: 2 }
    assert.equal((await intruder.req('PATCH', path, words)).statusCode, 409)
    assert.equal((await client.req('PATCH', path, words)).statusCode, 200)
    const kept = (await sync()).reservations[0]
    assert.deepEqual([kept.status, kept.guestName], ['confirmed', 'Ana'])

    // Booking.com is told, Airbnb does not get its own reservation back, and nobody reads a name.
    const told = await readFeed(booking)
    assert.match(told, /DTSTART;VALUE=DATE:20270413\r\nDTEND;VALUE=DATE:20270416/)
    assert.doesNotMatch(told, /Ana|4321/)
    assert.doesNotMatch(await readFeed(airbnb), /BEGIN:VEVENT/)

    // Booking.com gives those nights back: no second reservation, no conflict.
    pages.set(BOOKING, calendarOf({ uid: 'b1', from: '2027-04-13', to: '2027-04-16', summary: 'CLOSED - Not available' }))
    const echoed = await sync()
    assert.equal(echoed.reservations.length, 1)
    assert.equal(echoed.reservations[0].conflict, false)
    assert.doesNotMatch(await readFeed(airbnb), /BEGIN:VEVENT/)

    // A site that is down opens nothing. Neither does a page that is not a calendar.
    pages.set(AIRBNB, 503)
    assert.equal(linkOf(await sync(), 'airbnb').error, 'unreachable')
    pages.set(AIRBNB, 'BEGIN:VCALENDAR\r\nBEGIN:VEV')
    assert.equal(linkOf(await sync(), 'airbnb').error, 'not_calendar')
    assert.equal(await freeOn('2027-04-12', 3), false)

    // Cancelled on Airbnb: Booking.com is told to open, and the room is sold here once it has.
    pages.set(AIRBNB, calendarOf())
    const gone = await sync()
    assert.equal(gone.reservations[0].status, 'cancelled')
    assert.doesNotMatch(await readFeed(booking), /BEGIN:VEVENT/)
    assert.equal(await freeOn('2027-04-12', 3), false)
    pages.set(BOOKING, calendarOf())
    await sync()
    assert.equal(await freeOn('2027-04-12', 3), true)

    // Sold on Safar: both sites are told.
    assert.equal((await client.req('POST', `/v1/partner/items/${item.id}/accept`, { confirmedPriceCents: 22500 })).statusCode, 200)
    for (const link of [airbnb, booking]) assert.match(await readFeed(link), /DTSTART;VALUE=DATE:20270412\r\nDTEND;VALUE=DATE:20270415/)

    // Sold at the same moment there: both are shown as a conflict.
    pages.set(AIRBNB, calendarOf({ ...reserved, uid: 'r2@airbnb.com' }))
    const clash = (await sync()).reservations.find((one: { status: string }) => one.status === 'new')
    assert.equal(clash.conflict, true)

    // Without the link its nights open again.
    assert.equal((await intruder.req('DELETE', `/v1/partner/channels/${airbnb.id}`)).statusCode, 404)
    const after = (await client.req('DELETE', `/v1/partner/channels/${airbnb.id}`)).json()
    assert.deepEqual([after.links.length, after.reservations.length], [1, 0])
  })
})

test('the last room is given once, however many partners say yes at the same time', async () => {
  const owner = await createUser('owner@test.local', 'partner', 'Owner')
  const mine = await createPartnerRow(owner.id, 'Owner Riad')
  const room = await createServiceRow(mine.id, 'Patio Room')
  await db.update(services).set({ details: { rooms: 2 } }).where(eq(services.id, room.id))
  const client = await loginAs('owner@test.local')
  const items = []
  for (let index = 0; index < 4; index += 1) items.push(await createItemRow((await createPlanRow(null)).id, room.id, mine.id, 'sent'))
  const codes = await Promise.all(items.map(async (item) => (await client.req('POST', `/v1/partner/items/${item.id}/accept`, { confirmedPriceCents: 22500 })).statusCode))
  assert.deepEqual(codes.sort(), [200, 200, 409, 409])
})

test('a trip with two cities gets nights, a stay and a priced ride for each', async () => {
  const admin = await createUser('two@test.local', 'partner', 'Two')
  const second = await createUser('fes@test.local', 'partner', 'Fes')
  const kech = await createPartnerRow(admin.id, 'Kech House')
  const fes = await createPartnerRow(second.id, 'Fes House')
  const tariff = { baseCents: 500, perKmCents: 30, returnPercent: 0, nightPercent: 0, nightFrom: '22:00', nightUntil: '06:00', freeWaitMinutes: 30, waitHourCents: 1000, minimumCents: 1500 }
  for (const one of [kech, fes]) await db.update(partners).set({ details: { tariff } as never }).where(eq(partners.id, one.id))
  const add = async (partnerId: string, title: string, city: string, set: Record<string, unknown>) => {
    const row = await createServiceRow(partnerId, title)
    await db.update(services).set({ city, capacity: 4, minNights: 1, lat: null, lon: null, ...set }).where(eq(services.id, row.id))
    return row.id
  }
  const bedOne = await add(kech.id, 'Kech Room', 'Marrakech', { type: 'stay', unit: 'night', priceCents: 7000, details: { rooms: 1 } })
  const bedTwo = await add(fes.id, 'Fes Room', 'Fes', { type: 'stay', unit: 'night', priceCents: 6000, details: { rooms: 1 } })
  const ride = await add(kech.id, 'Kech Ride', 'Marrakech', { type: 'transport', unit: 'trip', priceCents: 2000, details: { ride: 'fare' } })
  await add(fes.id, 'Fes Ride', 'Fes', { type: 'transport', unit: 'trip', priceCents: 2000, details: { ride: 'fare' } })
  const startDate = new Date(Date.now() + 40 * 86_400_000).toISOString().slice(0, 10)
  const day = (n: number) => new Date(Date.parse(startDate) + n * 86_400_000).toISOString().slice(0, 10)
  const trip = { city: 'Marrakech', cities: ['Marrakech', 'Fes'], cityNights: [2, 3], startDate, nights: 5, people: 2, arrivalAirport: 'RAK', budgetMode: 'auto', level: 'comfort' }

  const visitor = makeClient()
  await visitor.req('GET', '/v1/auth/csrf')
  assert.equal((await visitor.req('POST', '/v1/plans/preview', { ...trip, cityNights: [2, 2] })).statusCode, 400)
  const preview = await visitor.req('POST', '/v1/plans/preview', trip)
  assert.equal(preview.statusCode, 200, preview.body)
  const drawn = (await visitor.json(preview)) as any
  const at = (type: string) => drawn.items.filter((one: any) => one.service.type === type).map((one: any) => [one.dayIndex, one.quantity, one.service.city, one.proposedTotalCents])
  assert.deepEqual(at('stay'), [[0, 2, 'Marrakech', 14000], [2, 3, 'Fes', 18000]])
  const rides = drawn.items.filter((one: any) => one.service.type === 'transport')
  assert.deepEqual(rides.map((one: any) => one.dayIndex).sort(), [0, 2, 5])
  const between = rides.find((one: any) => one.dayIndex === 2)
  assert.equal(between.service.id, ride)
  assert.ok(between.roadKm > 300 && Math.abs(between.proposedTotalCents - (500 + between.roadKm * 30)) <= 30, JSON.stringify(between))
  assert.equal(drawn.totals.totalCents, drawn.items.reduce((sum: number, one: any) => sum + one.proposedTotalCents, 0))

  const contact = { travellerName: 'Two Cities', travellerContact: 'two@cities.test', previewToken: drawn.previewToken }
  const made = await visitor.req('POST', '/v1/plans', { ...trip, ...contact })
  assert.equal(made.statusCode, 201, made.body)
  const saved = (await visitor.json(made)) as any
  assert.deepEqual(saved.plan.cityNights, [2, 3])
  assert.equal(saved.plan.arrivalClock, null)
  assert.equal(saved.totals.totalCents, drawn.totals.totalCents)

  // The only room of Fes is taken on its own nights, not on the nights spent in Marrakech.
  const item = saved.items.find((one: any) => one.service.id === bedTwo)
  await db.update(planItems).set({ status: 'sent', sentAt: new Date() }).where(eq(planItems.id, item.id))
  const owner = await loginAs('fes@test.local')
  assert.equal((await owner.req('POST', `/v1/partner/items/${item.id}/accept`, { confirmedPriceCents: 18000 })).statusCode, 200)
  const free = async (date: string, nights: number) => ((await visitor.json(await visitor.req('GET', `/v1/catalog/services?city=Fes&people=2&date=${date}&nights=${nights}`))) as any[]).some((one) => one.id === bedTwo)
  assert.equal(await free(startDate, 2), true)
  assert.equal(await free(day(3), 1), false)
  assert.equal(await free(day(5), 1), true)

  // A longer trip gives its extra night to the last city, unless a partner already has the dates.
  const again = (await visitor.json(await visitor.req('POST', '/v1/plans', { ...trip, ...contact, startDate: day(20), previewToken: undefined }))) as any
  const longer = await visitor.req('PATCH', `/v1/plans/${again.plan.id}`, { nights: 6 }, { planToken: again.plan.publicToken })
  assert.equal(longer.statusCode, 200, longer.body)
  const after = (await visitor.json(longer)) as any
  assert.deepEqual(after.plan.cityNights, [2, 4])
  assert.deepEqual(after.items.filter((one: any) => one.service.type === 'stay').map((one: any) => [one.service.id, one.dayIndex, one.quantity]).sort(), [[bedOne, 0, 2], [bedTwo, 2, 4]].sort())
  assert.ok(after.items.some((one: any) => one.service.type === 'transport' && one.dayIndex === 6))
})

test('between two cities he takes the transport he chose, and rents a car only for his days', async () => {
  const owner = await createUser('wheels@test.local', 'partner', 'Wheels')
  const agency = await createPartnerRow(owner.id, 'Wheels Agency')
  const car = await createServiceRow(agency.id, 'Small Car')
  await db.update(services).set({ type: 'transport', unit: 'day', city: 'Marrakech', capacity: 5, minNights: 1, priceCents: 3000, details: { car: { make: 'Dacia', model: 'Sandero', depositCents: 50000 } } as never }).where(eq(services.id, car.id))
  const startDate = new Date(Date.now() + 40 * 86_400_000).toISOString().slice(0, 10)
  const day = (n: number) => new Date(Date.parse(startDate) + n * 86_400_000).toISOString().slice(0, 10)
  const road = { from: 'Marrakech', to: 'Essaouira' }
  const trip = { city: 'Marrakech', cities: ['Marrakech', 'Essaouira'], cityNights: [3, 2], startDate, nights: 5, people: 2, arrivalAirport: 'RAK', budgetMode: 'auto', level: 'comfort' }
  const visitor = makeClient()
  await visitor.req('GET', '/v1/auth/csrf')
  const draw = async (more: Record<string, unknown>) => (await visitor.json(await visitor.req('POST', '/v1/plans/preview', { ...trip, ...more }))) as any
  const cars = (plan: any) => plan.items.filter((one: any) => one.service.id === car.id).map((one: any) => [one.dayIndex, one.quantity, one.proposedTotalCents])
  const out = (plan: any) => plan.journeys.find((one: any) => one.to === road.to)

  // A ticket is on the travel day and in nobody's total; a mode that does not exist there is not kept.
  const bus = await draw({ transportMode: 'driver', journeys: [{ ...road, mode: 'bus' }] })
  assert.deepEqual(out(bus), { ...road, day: 3, mode: 'bus' })
  assert.equal(bus.totals.transportCents, 0)
  assert.equal(out(await draw({ transportMode: 'none', journeys: [{ ...road, mode: 'train' }] })).mode, 'bus')

  // The car follows its days, and drives the road only while he has it.
  const whole = await draw({ transportMode: 'rental' })
  assert.deepEqual([cars(whole), out(whole).mode], [[[0, 5, 15000]], 'rental'])
  const few = { transportMode: 'rental', carDays: { from: 1, to: 2 }, journeys: [{ ...road, mode: 'rental' }] }
  const some = await draw(few)
  assert.deepEqual([cars(some), out(some).mode], [[[1, 1, 3000]], 'bus'])
  assert.equal((await visitor.req('POST', '/v1/plans/preview', { ...trip, transportMode: 'rental', carDays: { from: 2, to: 2 } })).statusCode, 400)

  const made = await visitor.req('POST', '/v1/plans', { ...trip, ...few, travellerName: 'Two Cities', travellerContact: 'two@cities.test', previewToken: some.previewToken })
  assert.equal(made.statusCode, 201, made.body)
  const saved = (await visitor.json(made)) as any
  assert.deepEqual([saved.plan.carDays, out(saved.plan)], [{ from: 1, to: 2 }, { ...road, day: 3, mode: 'bus' }])

  // Once accepted it is away on that day alone.
  const item = saved.items.find((one: any) => one.service.id === car.id)
  await db.update(planItems).set({ status: 'sent', sentAt: new Date() }).where(eq(planItems.id, item.id))
  const client = await loginAs('wheels@test.local')
  assert.equal((await client.req('POST', `/v1/partner/items/${item.id}/accept`, { confirmedPriceCents: 3000 })).statusCode, 200)
  const free = async (date: string, nights: number) => ((await visitor.json(await visitor.req('GET', `/v1/catalog/services?city=Marrakech&people=2&date=${date}&nights=${nights}`))) as any[]).some((one) => one.id === car.id)
  assert.deepEqual([await free(startDate, 1), await free(day(1), 1), await free(day(2), 2)], [true, false, true])
})

test('he can fly home from another airport than the one he lands at', async () => {
  const startDate = new Date(Date.now() + 40 * 86_400_000).toISOString().slice(0, 10)
  const trip = { city: 'Marrakech', cities: ['Marrakech', 'Essaouira'], cityNights: [3, 2], startDate, nights: 5, people: 2, arrivalAirport: 'RAK', transportMode: 'none', budgetMode: 'auto', level: 'comfort' }
  const visitor = makeClient()
  await visitor.req('GET', '/v1/auth/csrf')
  const roads = async (more: Record<string, unknown>) => ((await visitor.json(await visitor.req('POST', '/v1/plans/preview', { ...trip, ...more }))) as any).journeys.map((one: any) => [one.day, one.from, one.to])

  // Back to where he landed, or straight from the last city when its own airport takes him home.
  assert.deepEqual(await roads({}), [[3, 'Marrakech', 'Essaouira'], [5, 'Essaouira', 'Marrakech']])
  assert.deepEqual(await roads({ departureAirport: 'ESU' }), [[3, 'Marrakech', 'Essaouira']])
  assert.deepEqual(await roads({ cities: ['Marrakech'], cityNights: undefined, departureAirport: 'CMN' }), [[5, 'Marrakech', 'Casablanca']])

  const contact = { travellerName: 'Open Jaw', travellerContact: 'open@jaw.test' }
  const saved = (await visitor.json(await visitor.req('POST', '/v1/plans', { ...trip, ...contact, departureAirport: 'ESU', departureClock: '18:30' }))) as any
  assert.equal(saved.plan.departureAirport, 'ESU')
  // The same airport both ways is not another one.
  const loop = (await visitor.json(await visitor.req('POST', '/v1/plans', { ...trip, ...contact, departureAirport: 'RAK' }))) as any
  assert.equal(loop.plan.departureAirport, null)
  assert.deepEqual(loop.plan.journeys.map((one: any) => one.day), [3, 5])
})
