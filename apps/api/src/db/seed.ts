import { randomBytes, randomUUID } from 'node:crypto'
import { and, eq, inArray } from 'drizzle-orm'
import { db, pool } from './index.js'
import { events, partners, planItems, plans, services, users, type UserRow } from './schema.js'
import { ensureHeroSlides } from './hero-seed.js'
import { ensureHeroCopy } from './hero-copy-seed.js'
import { hashPassword } from '../lib/password.js'

const DEMO_PASSWORD = 'safar-demo-2026'
const DEMO_NOTE = 'DEMO DATA - not a real partner. For local development only.'
const LEGACY_DEMO_EMAILS = ['admin@safar.demo', 'riad@safar.demo', 'activity@safar.demo', 'car@safar.demo']

/** Creates the account or refreshes its demo password hash and role. */
async function ensureUser(
  email: string,
  name: string,
  role: 'traveller' | 'partner' | 'admin',
): Promise<UserRow> {
  const passwordHash = await hashPassword(DEMO_PASSWORD)
  const existing = await db.select().from(users).where(eq(users.email, email)).limit(1)
  if (existing[0]) {
    await db
      .update(users)
      .set({ name, role, passwordHash })
      .where(eq(users.id, existing[0].id))
    const updated = await db.select().from(users).where(eq(users.id, existing[0].id)).limit(1)
    return updated[0]!
  }
  const id = randomUUID()
  await db.insert(users).values({ id, email, name, role, passwordHash })
  const inserted = await db.select().from(users).where(eq(users.id, id)).limit(1)
  return inserted[0]!
}

async function ensurePartner(
  userId: string | null,
  name: string,
  type: 'stay' | 'activity' | 'transport',
  whatsapp: string,
) {
  const existing = await db.select().from(partners).where(eq(partners.name, name)).limit(1)
  if (existing[0]) {
    await db
      .update(partners)
      .set({ userId, type, city: 'Marrakech', phone: whatsapp, whatsapp, notes: DEMO_NOTE, active: true })
      .where(eq(partners.id, existing[0].id))
    const updated = await db.select().from(partners).where(eq(partners.id, existing[0].id)).limit(1)
    return updated[0]!
  }
  const id = randomUUID()
  await db.insert(partners).values({
    id,
    userId,
    name,
    type,
    city: 'Marrakech',
    phone: whatsapp,
    whatsapp,
    notes: DEMO_NOTE,
    active: true,
    responseTargetHours: 24,
  })
  const inserted = await db.select().from(partners).where(eq(partners.id, id)).limit(1)
  return inserted[0]!
}

async function ensureService(
  partnerId: string,
  title: string,
  values: {
    type: 'stay' | 'activity' | 'transport'
    priceCents: number
    unit: 'night' | 'person' | 'group' | 'day' | 'trip'
    capacity: number
    minNights: number
    season: 'low' | 'high' | 'all'
    description: string
  },
) {
  const existing = await db.select().from(services).where(eq(services.title, title)).limit(1)
  if (existing[0]) {
    await db
      .update(services)
      .set({ partnerId, active: true, ...values, description: `${DEMO_NOTE} ${values.description}` })
      .where(eq(services.id, existing[0].id))
    const updated = await db.select().from(services).where(eq(services.id, existing[0].id)).limit(1)
    return updated[0]!
  }
  const id = randomUUID()
  await db.insert(services).values({
    id,
    partnerId,
    type: values.type,
    title,
    city: 'Marrakech',
    description: `${DEMO_NOTE} ${values.description}`,
    priceCents: values.priceCents,
    currency: 'EUR',
    unit: values.unit,
    capacity: values.capacity,
    minNights: values.minNights,
    season: values.season,
    active: true,
  })
  const inserted = await db.select().from(services).where(eq(services.id, id)).limit(1)
  return inserted[0]!
}

/** Removes the old @safar.demo logins from earlier seeds without touching their partner rows or plans. */
async function removeLegacyDemoUsers(): Promise<void> {
  const legacy = await db.select().from(users).where(inArray(users.email, LEGACY_DEMO_EMAILS))
  if (legacy.length === 0) return
  const ids = legacy.map((user) => user.id)
  // Keep the partner rows (plans may reference them) and simply detach the old logins.
  await db.update(partners).set({ userId: null }).where(inArray(partners.userId, ids))
  await db.delete(users).where(inArray(users.id, ids))
}

async function ensureDemoPlan(
  traveller: UserRow,
  riadPartnerId: string,
  activityPartnerId: string,
  riadServiceId: string,
  activityServiceId: string,
) {
  const existing = await db
    .select({ id: plans.id })
    .from(plans)
    .where(and(eq(plans.userId, traveller.id), eq(plans.city, 'Marrakech')))
    .limit(1)
  if (existing[0]) return existing[0].id

  const start = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const now = Date.now()
  const sentAt = new Date(now - 90 * 60 * 1000)
  const answeredAt = new Date(now - 45 * 60 * 1000)

  return db.transaction(async (tx) => {
    const planId = randomUUID()
    await tx.insert(plans).values({
      id: planId,
      userId: traveller.id,
      publicToken: randomBytes(16).toString('hex'),
      travellerName: traveller.name,
      travellerContact: traveller.email,
      whatsapp: '+212 6 12 34 56 78',
      city: 'Marrakech',
      startDate: start,
      nights: 3,
      people: 2,
      activities: ['medina guided walk', 'atlas mountains'],
      budgetCents: 90000,
      status: 'partially_confirmed',
    })

    const itemIds = [randomUUID(), randomUUID()]
    await tx.insert(planItems).values([
      {
        // Awaiting the riad partner's answer: the partner dashboard has an actionable inbox item.
        id: itemIds[0],
        planId,
        serviceId: riadServiceId,
        partnerId: riadPartnerId,
        dayIndex: 0,
        quantity: 3,
        unitPriceCents: 7500,
        proposedTotalCents: 22500,
        status: 'sent',
        sentAt,
      },
      {
        // Already accepted by the activity partner: the traveller and admin dashboards show progress.
        id: itemIds[1],
        planId,
        serviceId: activityServiceId,
        partnerId: activityPartnerId,
        dayIndex: 1,
        quantity: 2,
        unitPriceCents: 2500,
        proposedTotalCents: 5000,
        confirmedPriceCents: 5000,
        status: 'accepted',
        sentAt,
        answeredAt,
      },
    ])

    await tx.insert(events).values([
      {
        planId,
        type: 'plan_created',
        payload: { messages: [], droppedActivities: [], catalogueOnly: true, demo: true },
      },
      {
        planId,
        type: 'plan_sent',
        payload: { itemIds, demo: true },
      },
      {
        planId,
        type: 'item_accepted',
        payload: { itemId: itemIds[1], confirmedPriceCents: 5000, message: null, demo: true },
      },
    ])

    return planId
  })
}

async function main() {
  console.log('Seeding DEMO DATA for Marrakech...')

  await removeLegacyDemoUsers()

  const traveller = await ensureUser('traveller@demo.test', 'Demo Traveller', 'traveller')
  const partnerUser = await ensureUser('partner@demo.test', 'Demo Partner', 'partner')
  const admin = await ensureUser('admin@demo.test', 'Demo Admin', 'admin')

  const riad = await ensurePartner(partnerUser.id, 'DEMO Riad Dar Safar', 'stay', '+212600000001')
  const activity = await ensurePartner(null, 'DEMO Marrakech Activities', 'activity', '+212600000002')
  const cars = await ensurePartner(null, 'DEMO Marrakech Cars', 'transport', '+212600000003')

  const riadRoom = await ensureService(riad.id, 'DEMO Riad double room', {
    type: 'stay',
    priceCents: 7500,
    unit: 'night',
    capacity: 4,
    minNights: 1,
    season: 'all',
    description: 'Demo riad room in the medina.',
  })
  const medinaWalk = await ensureService(activity.id, 'DEMO Medina guided walk', {
    type: 'activity',
    priceCents: 2500,
    unit: 'person',
    capacity: 10,
    minNights: 1,
    season: 'all',
    description: 'Demo guided walk in the city centre.',
  })
  await ensureService(activity.id, 'DEMO Atlas Mountains day trip', {
    type: 'activity',
    priceCents: 9000,
    unit: 'person',
    capacity: 8,
    minNights: 1,
    season: 'all',
    description: 'Demo trip outside the city centre.',
  })
  await ensureService(cars.id, 'DEMO Airport transfer', {
    type: 'transport',
    priceCents: 3000,
    unit: 'trip',
    capacity: 4,
    minNights: 1,
    season: 'all',
    description: 'Demo one-way airport transfer.',
  })
  await ensureService(cars.id, 'DEMO Transport day', {
    type: 'transport',
    priceCents: 12000,
    unit: 'day',
    capacity: 6,
    minNights: 1,
    season: 'all',
    description: 'Demo transport day for activities outside the city centre.',
  })

  const planId = await ensureDemoPlan(traveller, riad.id, activity.id, riadRoom.id, medinaWalk.id)

  const heroCount = await ensureHeroSlides()
  if (heroCount > 0) console.log(`Seeded ${heroCount} landing hero slides (Marrakech first).`)

  const copyCount = await ensureHeroCopy()
  if (copyCount > 0) console.log(`Seeded ${copyCount} landing hero copy rows (en/fr/ar).`)

  console.log('')
  console.log('Demo accounts (password for all three: safar-demo-2026):')
  console.log(`  traveller  ${traveller.email}`)
  console.log(`  partner    ${partnerUser.email}  -> ${riad.name}`)
  console.log(`  admin      ${admin.email}`)
  console.log(`Demo plan for the traveller: ${planId} (1 item accepted, 1 item awaiting the partner)`)
  console.log('Seed complete. All seeded records are labelled DEMO DATA.')
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(async () => {
    await pool.end()
  })
