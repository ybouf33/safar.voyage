import { inArray } from 'drizzle-orm'
import { db } from '../db/index.js'
import { interests } from '../db/schema.js'
import { httpError } from './http-error.js'

/** Only keys that exist in the interests table may be stored on a service or a partner. */
export async function assertKnownInterests(keys: string[] | undefined | null): Promise<void> {
  if (!keys || keys.length === 0) return
  const unique = [...new Set(keys)]
  const rows = await db.select({ key: interests.key }).from(interests).where(inArray(interests.key, unique))
  const known = new Set(rows.map((row) => row.key))
  const unknown = unique.filter((one) => !known.has(one))
  if (unknown.length > 0) throw httpError(400, 'BadRequest', `Unknown interest: ${unknown.join(', ')}`)
}
