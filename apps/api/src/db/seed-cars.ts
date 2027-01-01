import { randomUUID } from 'node:crypto'
import { and, eq } from 'drizzle-orm'
import type { Car, CarGroup, Level, PartnerDetails } from '@safar/shared'
import { db, pool } from './index.js'
import { partners, services } from './schema.js'

/**
 * Test rental cars in Marrakech. Only inserts what is missing (matched by
 * name and title), so it is safe to re-run. Run with: npm run db:seed:cars
 * Give a partner's name to fill only his garage: npm run db:seed:cars -- "DEMO Marrakech Cars"
 */
const NOTE = 'DEMO DATA - not a real partner. For local development only.'
const PHONE = '+212651763116'

const car = (make: string, model: string, year: number, euros: number, seats: number, level: Level, group: CarGroup, more: Partial<Car> = {}) => ({
  title: `DEMO ${make} ${model}`,
  priceCents: euros * 100,
  capacity: seats,
  level,
  car: { make, model, year, plate: '', gearbox: 'manual', fuel: 'diesel', doors: 5, bags: 2, ac: true, kmPerDay: 250, extraKmCents: 15, depositCents: 50_000, weekPercent: 10, group, ...more } satisfies Car,
})

const rules = (address: string, lat: number, lon: number, minAge: number): PartnerDetails => ({
  address,
  place: { lat, lon },
  minAge,
  licenceYears: 2,
  openFrom: '08:00',
  openUntil: '21:00',
  pickups: ['agency', 'airport', 'stay'],
  deliveryCents: 1000,
  fuelPolicy: 'full_full',
  documents: ['passport', 'driving_licence', 'credit_card'],
  languages: ['ar', 'fr', 'en'],
  cancelHours: 48,
})

const AGENCIES = [
  {
    name: 'DEMO Marrakech Cars',
    details: rules('Mouassine, Marrakech', 31.6261, -7.9916, 21),
    cars: [
      car('Dacia', 'Sandero', 2024, 28, 5, 'essential', 'city_car', { fuel: 'petrol' }),
      car('Hyundai', 'Tucson', 2025, 65, 5, 'comfort', 'suv', { gearbox: 'automatic', bags: 3 }),
      car('Mercedes-Benz', 'V-Class', 2024, 140, 7, 'vip', 'van', { gearbox: 'automatic', bags: 5, depositCents: 100_000 }),
    ],
  },
  {
    name: 'DEMO Menara Car Rental',
    details: rules('Avenue Mohammed VI, Marrakech', 31.6206, -8.0166, 21),
    cars: [
      car('Dacia', 'Logan', 2024, 25, 5, 'essential', 'city_car'),
      car('Renault', 'Clio', 2024, 32, 5, 'essential', 'city_car', { fuel: 'petrol', bags: 1 }),
      car('Dacia', 'Duster', 2025, 48, 5, 'comfort', 'suv', { bags: 3 }),
      car('Peugeot', '208', 2025, 38, 5, 'comfort', 'city_car', { gearbox: 'automatic', fuel: 'petrol' }),
    ],
  },
  {
    name: 'DEMO Gueliz Prestige Cars',
    details: rules('Boulevard Mohamed Zerktouni, Marrakech', 31.6353, -8.0101, 25),
    cars: [
      car('Volkswagen', 'Tiguan', 2025, 85, 5, 'comfort', 'suv', { gearbox: 'automatic', bags: 3, depositCents: 100_000 }),
      car('Hyundai', 'Staria', 2024, 95, 9, 'comfort', 'van', { gearbox: 'automatic', bags: 5, depositCents: 100_000 }),
      car('Range Rover', 'Evoque', 2025, 160, 5, 'vip', 'luxury', { gearbox: 'automatic', bags: 3, kmPerDay: 0, depositCents: 200_000 }),
      car('Mercedes-Benz', 'E-Class', 2025, 180, 5, 'vip', 'luxury', { gearbox: 'automatic', doors: 4, bags: 3, kmPerDay: 0, depositCents: 200_000 }),
    ],
  },
]

async function main() {
  let added = 0
  const only = process.argv[2]
  for (const agency of AGENCIES) {
    if (only && agency.name !== only) continue
    const [found] = await db.select().from(partners).where(eq(partners.name, agency.name)).limit(1)
    const partnerId = found?.id ?? randomUUID()
    if (!found) await db.insert(partners).values({ id: partnerId, name: agency.name, type: 'transport', kind: 'rental', details: agency.details, city: 'Marrakech', phone: PHONE, whatsapp: PHONE, notes: NOTE })
    for (const { car: details, ...row } of agency.cars) {
      const [had] = await db.select({ id: services.id }).from(services).where(and(eq(services.partnerId, partnerId), eq(services.title, row.title))).limit(1)
      if (had) continue
      await db.insert(services).values({ ...row, partnerId, type: 'transport', city: 'Marrakech', unit: 'day', description: NOTE, details: { car: details } })
      added += 1
    }
  }
  console.log(`Rental cars added: ${added}`)
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => pool.end())
