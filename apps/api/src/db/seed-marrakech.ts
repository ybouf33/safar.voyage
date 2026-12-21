import { randomUUID } from 'node:crypto'
import { and, eq, isNull } from 'drizzle-orm'
import type { Interest, Level, StayKind } from '@safar/shared'
import { db, pool } from './index.js'
import { partners, services } from './schema.js'

/**
 * Test catalogue for Marrakech. Only inserts what is missing (matched by title), so it is safe
 * to re-run and never touches accounts or edited rows. Run with: npm run db:seed:marrakech
 */
const NOTE = 'DEMO DATA - not a real partner. For local development only.'

type Service = Pick<typeof services.$inferInsert, 'title' | 'type' | 'priceCents' | 'unit' | 'capacity' | 'description'>

const activity = (title: string, euros: number, unit: 'person' | 'group', capacity: number, description: string): Service => ({
  title: `DEMO ${title}`,
  type: 'activity',
  priceCents: euros * 100,
  unit,
  capacity,
  description,
})

const ACTIVITIES: Service[] = [
  activity('Majorelle Garden and YSL Museum visit', 28, 'person', 15, 'Skip-the-line visit of the blue garden and the museum next door.'),
  activity('Bahia Palace and Saadian Tombs tour', 22, 'person', 15, 'Two landmark monuments with a licensed guide.'),
  activity('Souk shopping with a local', 18, 'person', 8, 'Leather, lamps and spices in the medina, with help to bargain.'),
  activity('Moroccan cooking class', 45, 'person', 12, 'Market visit, then cook a tagine and eat it together.'),
  activity('Traditional hammam and massage', 40, 'person', 6, 'Black soap scrub and a 45 minute argan oil massage.'),
  activity('Jemaa el-Fna street food evening', 30, 'person', 10, 'Taste ten local dishes around the square with a food guide.'),
  activity('Palm grove quad ride', 45, 'person', 12, 'Two hours of quad biking through the Palmeraie with mint tea.'),
  activity('Palm grove camel ride at sunset', 28, 'person', 15, 'A gentle ride as the sun goes down over the palm trees.'),
  activity('Hot air balloon at sunrise', 165, 'person', 16, 'One hour flight facing the mountains, breakfast. Transport included.'),
  activity('Agafay dinner under the stars', 65, 'person', 30, 'Camp dinner with live music in the stone plateau. Transport included.'),
  activity('Ourika Valley day trip', 35, 'person', 16, 'Waterfalls, a village lunch stop and an argan cooperative. Transport included.'),
  activity('Ouzoud Waterfalls day trip', 40, 'person', 16, 'The highest waterfalls in the region with a boat ride. Transport included.'),
  activity('Essaouira coast day trip', 38, 'person', 16, 'The windy port town, its ramparts and grilled fish. Transport included.'),
  activity('Dar El Bacha palace and coffee house', 26, 'person', 10, 'A restored palace museum, then coffee in its famous courtyard.'),
  activity('Mellah and spice market walk', 20, 'person', 12, 'The old Jewish quarter, its synagogue and the spice stalls.'),
  activity('Menara Gardens carriage ride', 24, 'person', 8, 'Horse carriage to the olive groves and the great basin.'),
  activity('Henna and mint tea ceremony', 22, 'person', 10, 'Henna design and a tea lesson with a local family.'),
  activity('Private medina tour with a historian', 95, 'person', 6, 'Three hours with a private guide, including closed-door palaces.'),
  activity('Luxury spa and hammam ritual', 120, 'person', 4, 'Private hammam suite, massage and a light lunch.'),
  activity('Private chef cooking class', 110, 'person', 6, 'Market tour with a chef, then a private class and lunch.'),
  activity('Private Agafay luxury camp dinner', 150, 'person', 8, 'Own tent, tasting menu and stargazing guide. Transport included.'),
  activity('Private Ourika Valley day trip with driver', 140, 'person', 6, 'Own 4x4, guide and lunch with a view. Transport included.'),
  activity('Pottery workshop', 32, 'person', 8, 'Make and decorate your own bowl with a craftsman.'),
]

const STAYS: Service[] = [
  { title: 'DEMO Medina riad family suite', type: 'stay', priceCents: 14000, unit: 'night', capacity: 6, description: 'Suite for up to six people around a patio with a pool.' },
  { title: 'DEMO Gueliz city hotel room', type: 'stay', priceCents: 8500, unit: 'night', capacity: 3, description: 'Modern hotel room with breakfast, close to cafes and shops.' },
  { title: 'DEMO Hivernage hotel family room', type: 'stay', priceCents: 16500, unit: 'night', capacity: 6, description: 'Large room in a hotel with pool and garden.' },
  { title: 'DEMO Bab Doukkala budget hotel room', type: 'stay', priceCents: 4500, unit: 'night', capacity: 3, description: 'Simple clean room, ten minutes on foot from the souks.' },
  { title: 'DEMO Riad terrace room', type: 'stay', priceCents: 11000, unit: 'night', capacity: 3, description: 'Larger room in a riad with a roof terrace and breakfast.' },
  { title: 'DEMO Luxury riad pool suite', type: 'stay', priceCents: 26000, unit: 'night', capacity: 4, description: 'Suite with butler service, spa access and a heated pool.' },
  { title: 'DEMO Palace hotel suite', type: 'stay', priceCents: 38000, unit: 'night', capacity: 4, description: 'Five-star suite with garden view and breakfast.' },
  { title: 'DEMO Palmeraie villa', type: 'stay', priceCents: 32000, unit: 'night', capacity: 12, description: 'Private villa with garden and pool for a large group.' },
]

const TRANSPORT: Service[] = [
  { title: 'DEMO Private chauffeur airport transfer', type: 'transport', priceCents: 7500, unit: 'trip', capacity: 6, description: 'Premium car, meet and greet at arrivals.' },
  { title: 'DEMO Airport transfer minivan', type: 'transport', priceCents: 5500, unit: 'trip', capacity: 16, description: 'One-way airport transfer for groups.' },
]

/** Approximate places, interests and stay types, keyed by title without the DEMO prefix. */
const DETAILS: Record<string, { place: [string, number, number]; interests?: Interest[]; stayKind?: StayKind }> = {
  'Medina guided walk': { place: ['Koutoubia, Medina', 31.6237, -7.9936], interests: ['culture', 'family'] },
  'Atlas Mountains day trip': { place: ['Imlil, High Atlas', 31.137, -7.919], interests: ['nature', 'adventure'] },
  'Majorelle Garden and YSL Museum visit': { place: ['Rue Yves Saint Laurent, Gueliz', 31.6417, -8.0033], interests: ['culture', 'nature'] },
  'Bahia Palace and Saadian Tombs tour': { place: ['Bahia Palace, Medina', 31.6218, -7.9822], interests: ['culture'] },
  'Souk shopping with a local': { place: ['Souk Semmarine, Medina', 31.6305, -7.987], interests: ['shopping', 'culture'] },
  'Moroccan cooking class': { place: ['Dar El Bacha area, Medina', 31.632, -7.991], interests: ['food', 'family'] },
  'Traditional hammam and massage': { place: ['Mouassine, Medina', 31.6295, -7.9895], interests: ['wellness'] },
  'Jemaa el-Fna street food evening': { place: ['Jemaa el-Fna square', 31.6258, -7.9892], interests: ['food', 'culture'] },
  'Palm grove quad ride': { place: ['Palmeraie', 31.669, -7.953], interests: ['adventure'] },
  'Palm grove camel ride at sunset': { place: ['Palmeraie', 31.674, -7.96], interests: ['family', 'desert', 'nature'] },
  'Hot air balloon at sunrise': { place: ['Jbilet plain, north of Marrakech', 31.8, -8.05], interests: ['adventure', 'nature'] },
  'Agafay dinner under the stars': { place: ['Agafay desert', 31.45, -8.25], interests: ['desert', 'food'] },
  'Ourika Valley day trip': { place: ['Setti Fatma, Ourika Valley', 31.2256, -7.6789], interests: ['nature', 'family'] },
  'Ouzoud Waterfalls day trip': { place: ['Ouzoud', 32.015, -6.719], interests: ['nature', 'adventure'] },
  'Essaouira coast day trip': { place: ['Essaouira medina', 31.5125, -9.77], interests: ['culture', 'food'] },
  'Dar El Bacha palace and coffee house': { place: ['Dar El Bacha, Medina', 31.6318, -7.9915], interests: ['culture', 'food'] },
  'Mellah and spice market walk': { place: ['Mellah, Medina', 31.6205, -7.9815], interests: ['shopping', 'culture', 'food'] },
  'Menara Gardens carriage ride': { place: ['Menara Gardens', 31.6133, -8.0217], interests: ['family', 'nature'] },
  'Henna and mint tea ceremony': { place: ['Mouassine, Medina', 31.6299, -7.9891], interests: ['wellness', 'family', 'culture'] },
  'Pottery workshop': { place: ['Sidi Ghanem', 31.669, -8.039], interests: ['shopping', 'family'] },
  'Riad double room': { place: ['Medina, near Ben Youssef', 31.631, -7.985], stayKind: 'riad' },
  'Medina riad family suite': { place: ['Medina, Riad Zitoun', 31.6225, -7.9855], stayKind: 'riad' },
  'Gueliz city hotel room': { place: ['Avenue Mohammed V, Gueliz', 31.6347, -8.0103], stayKind: 'hotel' },
  'Hivernage hotel family room': { place: ['Hivernage', 31.6215, -8.009], stayKind: 'hotel' },
  'Private medina tour with a historian': { place: ['Ben Youssef, Medina', 31.6319, -7.9861], interests: ['culture'] },
  'Luxury spa and hammam ritual': { place: ['Hivernage', 31.6202, -8.0065], interests: ['wellness'] },
  'Private chef cooking class': { place: ['Kasbah, Medina', 31.6165, -7.9885], interests: ['food', 'family'] },
  'Private Agafay luxury camp dinner': { place: ['Agafay desert', 31.452, -8.24], interests: ['desert', 'food'] },
  'Private Ourika Valley day trip with driver': { place: ['Setti Fatma, Ourika Valley', 31.227, -7.68], interests: ['nature', 'adventure', 'family'] },
  'Bab Doukkala budget hotel room': { place: ['Bab Doukkala', 31.6335, -7.9985], stayKind: 'hotel' },
  'Riad terrace room': { place: ['Mouassine, Medina', 31.63, -7.9895], stayKind: 'riad' },
  'Luxury riad pool suite': { place: ['Kasbah, Medina', 31.617, -7.989], stayKind: 'riad' },
  'Palace hotel suite': { place: ['Hivernage gardens', 31.6205, -7.998], stayKind: 'hotel' },
  'Palmeraie villa': { place: ['Palmeraie', 31.68, -7.945], stayKind: 'villa' },
}

/** Levels of demo rows; anything not listed suits every level. */
const DEMO_LEVELS: Record<Level, string[]> = {
  essential: ['Riad double room', 'Bab Doukkala budget hotel room', 'Airport transfer'],
  comfort: ['Medina riad family suite', 'Gueliz city hotel room', 'Hivernage hotel family room', 'Riad terrace room', 'Airport transfer minivan'],
  vip: [
    'Palmeraie villa',
    'Luxury riad pool suite',
    'Palace hotel suite',
    'Private chauffeur airport transfer',
    'Private medina tour with a historian',
    'Luxury spa and hammam ritual',
    'Private chef cooking class',
    'Private Agafay luxury camp dinner',
    'Private Ourika Valley day trip with driver',
    'Hot air balloon at sunrise',
  ],
}

/** Fills the location of demo rows that have none; anything already filled in is kept. */
async function fillDetails(): Promise<void> {
  for (const [title, { place, interests, stayKind }] of Object.entries(DETAILS)) {
    await db
      .update(services)
      .set({ location: place[0], lat: place[1], lon: place[2], interests: interests ?? [], stayKind: stayKind ?? null })
      .where(and(eq(services.title, `DEMO ${title}`), isNull(services.location)))
  }
  for (const [level, titles] of Object.entries(DEMO_LEVELS)) {
    for (const title of titles) {
      await db
        .update(services)
        .set({ level: level as Level })
        .where(and(eq(services.title, `DEMO ${title}`), isNull(services.level)))
    }
  }
}

async function partnerId(name: string, type: 'stay' | 'activity' | 'transport', phone: string): Promise<string> {
  const found = await db.select({ id: partners.id }).from(partners).where(eq(partners.name, name)).limit(1)
  if (found[0]) return found[0].id
  const id = randomUUID()
  await db.insert(partners).values({ id, name, type, city: 'Marrakech', phone, whatsapp: phone, notes: NOTE })
  return id
}

async function insertMissing(list: Service[], owner: string): Promise<number> {
  let added = 0
  for (const service of list) {
    const found = await db.select({ id: services.id }).from(services).where(eq(services.title, service.title)).limit(1)
    if (found[0]) continue
    await db.insert(services).values({ ...service, partnerId: owner, city: 'Marrakech', description: `${NOTE} ${service.description}` })
    added += 1
  }
  return added
}

try {
  const added =
    (await insertMissing(ACTIVITIES, await partnerId('DEMO Marrakech Activities', 'activity', '+212600000002'))) +
    (await insertMissing(STAYS, await partnerId('DEMO Riad Dar Safar', 'stay', '+212600000001'))) +
    (await insertMissing(TRANSPORT, await partnerId('DEMO Marrakech Cars', 'transport', '+212600000003')))
  await fillDetails()
  console.log(`Marrakech test catalogue: ${added} services added.`)
} finally {
  await pool.end()
}
