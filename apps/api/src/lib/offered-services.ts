import { inArray } from 'drizzle-orm'
import { db } from '../db/index.js'
import { services, type PlanItemRow, type ServiceRow } from '../db/schema.js'

/** The other offers partners propose on these bookings, by id. */
export async function offeredServices(items: PlanItemRow[]): Promise<Map<string, ServiceRow>> {
  const ids = [...new Set(items.flatMap((item) => item.offeredServiceId ?? []))]
  const rows = ids.length > 0 ? await db.select().from(services).where(inArray(services.id, ids)) : []
  return new Map(rows.map((row) => [row.id, row]))
}
