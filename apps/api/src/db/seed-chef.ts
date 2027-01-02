/**
 * DEMO DATA, local only: a private chef of his own, and the chef of the demo riad. Safe to run again.
 * The chef has no WhatsApp number, so nothing is ever sent until an admin writes one.
 */
import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import type { ServiceDetails } from '@safar/shared'
import { db, pool } from './index.js'
import { partners, services } from './schema.js'

const NOTE = 'DEMO DATA - not a real partner. For local development only.'

async function menu(partner: typeof partners.$inferSelect, title: string, description: string, priceCents: number, unit: 'person' | 'group', level: 'comfort' | 'vip', details: ServiceDetails) {
  const [there] = await db.select({ id: services.id }).from(services).where(eq(services.title, title)).limit(1)
  if (there) return
  const { place, address } = partner.details ?? {}
  await db.insert(services).values({
    id: randomUUID(),
    partnerId: partner.id,
    type: 'activity',
    title,
    city: partner.city,
    description: `${NOTE} ${description}`,
    priceCents,
    unit,
    capacity: 10,
    interests: ['food'],
    level,
    ...(details.house ? { location: address ?? null, lat: place?.lat ?? null, lon: place?.lon ?? null } : {}),
    details: { minutes: 180, slots: ['19:30'], weekdays: [], minPeople: 2, cutoffHours: 48, private: true, languages: ['fr', 'en'], ...details },
  })
  console.log(`Added ${title}`)
}

async function main() {
  const name = 'DEMO Chef Amina'
  let [chef] = await db.select().from(partners).where(eq(partners.name, name)).limit(1)
  if (!chef) {
    await db.insert(partners).values({ id: randomUUID(), name, type: 'activity', kind: 'chef', city: 'Marrakech', phone: '', whatsapp: '', notes: NOTE, details: { specialties: ['moroccan', 'seafood'], languages: ['ar', 'fr', 'en'], years: 12, cancelHours: 48 } })
    ;[chef] = await db.select().from(partners).where(eq(partners.name, name)).limit(1)
  }
  await menu(chef!, 'DEMO Moroccan family dinner', 'Market produce, slow-cooked tagines and service at your table.', 4500, 'person', 'comfort', { outing: { kind: 'private_chef', cuisines: ['moroccan'], groceries: true, cleanup: true, vegetarian: true }, menu: 'Moroccan salads, lamb tagine with prunes, orange with cinnamon, mint tea.' })
  await menu(chef!, 'DEMO Atlantic seafood table', 'Fish of the day, cooked over charcoal.', 26000, 'group', 'vip', { outing: { kind: 'private_chef', cuisines: ['seafood', 'barbecue_grill'], groceries: true, cleanup: true }, menu: 'Oysters, grilled sea bass, lemon tart.' })

  const [riad] = await db.select().from(partners).where(eq(partners.name, 'DEMO Riad Dar Safar')).limit(1)
  if (riad) await menu(riad, 'DEMO Dinner by the riad chef', 'Served on the patio, for guests of the riad only.', 3200, 'person', 'comfort', { house: true, outing: { kind: 'private_chef', cuisines: ['moroccan'], groceries: true, cleanup: true, vegetarian: true }, menu: 'Harira, chicken tagine with lemon, seasonal fruit.' })
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => pool.end())
