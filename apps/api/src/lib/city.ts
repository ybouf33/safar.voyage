import { count, eq } from 'drizzle-orm'
import { db } from '../db/index.js'
import { cities } from '../db/schema.js'
import { httpError } from './http-error.js'

/**
 * Ensures a city chosen by a partner, an admin or a public application exists in the
 * cities table. Skipped while the table is empty so a database that was never seeded
 * still accepts the legacy free-text city values.
 */
export async function assertKnownCity(city: string, currentCity?: string): Promise<void> {
  if (currentCity !== undefined && city === currentCity) return
  const [total] = await db.select({ value: count() }).from(cities)
  if (Number(total?.value ?? 0) === 0) return
  const [found] = await db.select({ id: cities.id }).from(cities).where(eq(cities.name, city)).limit(1)
  if (!found) throw httpError(400, 'BadRequest', 'Choose a city from the list.')
}
