import { randomUUID } from 'node:crypto'
import { eq, inArray } from 'drizzle-orm'
import { db, pool } from './index.js'
import { partners, services, users } from './schema.js'
import { ensureCityPhotos } from './city-photos.js'
import { ensureHeroSlides } from './hero-seed.js'
import { ensureHeroCopy } from './hero-copy-seed.js'
import { ensureInterests } from './seed-interests.js'

const DEMO_NOTE = 'DEMO DATA - not a real partner. For local development only.'
// Every login an earlier seed ever created. None of them may survive: a seeded account is a
// known password, and the admin one is a known password with full access.
const LEGACY_DEMO_EMAILS = [
  'admin@safar.demo',
  'riad@safar.demo',
  'activity@safar.demo',
  'car@safar.demo',
  'traveller@demo.test',
  'partner@demo.test',
  'admin@demo.test',
]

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
    interests?: string[]
    location?: string
    lat?: number
    lon?: number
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
    interests: values.interests ?? [],
    location: values.location,
    lat: values.lat,
    lon: values.lon,
    active: true,
  })
  const inserted = await db.select().from(services).where(eq(services.id, id)).limit(1)
  return inserted[0]!
}

/**
 * Deletes every login an earlier seed created, keeping the partner rows they were attached to
 * (and any plans, which lose their owner and stay readable through their public token).
 * Returns how many accounts were removed.
 */
async function removeLegacyDemoUsers(): Promise<number> {
  const legacy = await db.select().from(users).where(inArray(users.email, LEGACY_DEMO_EMAILS))
  if (legacy.length === 0) return 0
  const ids = legacy.map((user) => user.id)
  await db.update(partners).set({ userId: null }).where(inArray(partners.userId, ids))
  await db.delete(users).where(inArray(users.id, ids))
  return ids.length
}

async function main() {
  console.log('Seeding DEMO DATA for Marrakech...')

  // Catalogue only. No account, no password, no demo login: accounts are created
  // deliberately, with `npm run create-admin` for staff and the normal sign-up for everyone else.
  const removed = await removeLegacyDemoUsers()
  if (removed > 0) console.log(`Removed ${removed} demo login(s) left by an earlier seed.`)

  const riad = await ensurePartner(null, 'DEMO Riad Dar Safar', 'stay', '+212600000001')
  const activity = await ensurePartner(null, 'DEMO Marrakech Activities', 'activity', '+212600000002')
  const cars = await ensurePartner(null, 'DEMO Marrakech Cars', 'transport', '+212600000003')

  await ensureService(riad.id, 'DEMO Riad double room', {
    type: 'stay',
    priceCents: 7500,
    unit: 'night',
    capacity: 4,
    minNights: 1,
    season: 'all',
    description: 'Double room in a traditional riad in the medina.',
    location: 'Medina',
    lat: 31.6318,
    lon: -7.9852,
  })
  await ensureService(activity.id, 'DEMO Medina guided walk', {
    type: 'activity',
    priceCents: 2500,
    unit: 'person',
    capacity: 10,
    minNights: 1,
    season: 'all',
    description: 'Guided walk through the medina, its souks and main landmarks with a local guide.',
    location: 'Jemaa el-Fna',
    lat: 31.6258,
    lon: -7.9891,
    interests: ['culture', 'food'],
  })
  await ensureService(activity.id, 'DEMO Atlas Mountains day trip', {
    type: 'activity',
    priceCents: 9000,
    unit: 'person',
    capacity: 8,
    minNights: 1,
    season: 'all',
    description: 'Full-day excursion to the High Atlas valleys, with time in the village of Imlil.',
    location: 'Imlil, High Atlas',
    lat: 31.137,
    lon: -7.9194,
    interests: ['nature', 'adventure'],
  })
  await ensureService(cars.id, 'DEMO Airport transfer', {
    type: 'transport',
    priceCents: 3000,
    unit: 'trip',
    capacity: 4,
    minNights: 1,
    season: 'all',
    description: 'Private one-way transfer between the airport and your accommodation.',
  })
  await ensureService(cars.id, 'DEMO Transport day', {
    type: 'transport',
    priceCents: 12000,
    unit: 'day',
    capacity: 6,
    minNights: 1,
    season: 'all',
    description: 'Private vehicle with driver for a full day outside the city centre.',
  })

  // The planner's interests step reads this table; without it every interest is "Coming soon".
  const interestCount = await ensureInterests()
  console.log(`Seeded ${interestCount} interests.`)

  const heroCount = await ensureHeroSlides()
  await ensureCityPhotos()
  if (heroCount > 0) console.log(`Seeded ${heroCount} landing hero slides (Marrakech first).`)

  const copyCount = await ensureHeroCopy()
  if (copyCount > 0) console.log(`Seeded ${copyCount} landing hero copy rows (en/fr/ar).`)

  console.log('')
  console.log('No accounts were created. Staff sign-in: npm run create-admin -- <email> <password>')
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
