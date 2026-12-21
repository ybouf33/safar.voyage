import { count, eq } from 'drizzle-orm'
import { db } from '../db/index.js'
import { categories } from '../db/schema.js'
import { httpError } from './http-error.js'

/**
 * Ensures a city's category key exists in the categories table. Skipped while the
 * table is empty so a database that was never seeded still accepts legacy keys.
 */
export async function assertKnownCategory(slug: string, currentSlug?: string): Promise<void> {
  if (currentSlug !== undefined && slug === currentSlug) return
  const [total] = await db.select({ value: count() }).from(categories)
  if (Number(total?.value ?? 0) === 0) return
  const [found] = await db.select({ id: categories.id }).from(categories).where(eq(categories.slug, slug)).limit(1)
  if (!found) throw httpError(400, 'BadRequest', 'Choose a category from the list.')
}
