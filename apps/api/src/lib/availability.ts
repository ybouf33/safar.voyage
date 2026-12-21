import { and, eq, gte, lte } from 'drizzle-orm'
import { addDaysIso } from '@safar/shared'
import { db } from '../db/index.js'
import { partnerBlocks, partners, type ServiceRow } from '../db/schema.js'

/**
 * Keeps the services a traveller can really book: the partner is approved and, when dates are
 * given, neither the partner nor the service is closed on any day of the stay.
 */
export async function bookable(rows: ServiceRow[], startDate?: string, nights = 0): Promise<ServiceRow[]> {
  const [inactive, blocks] = await Promise.all([
    db.select({ id: partners.id }).from(partners).where(eq(partners.active, false)),
    startDate
      ? db
          .select()
          .from(partnerBlocks)
          .where(and(lte(partnerBlocks.startDate, addDaysIso(startDate, nights)), gte(partnerBlocks.endDate, startDate)))
      : [],
  ])
  const closed = new Set(inactive.map((row) => row.id))
  return rows.filter(
    (service) =>
      !closed.has(service.partnerId) &&
      !blocks.some((block) => block.partnerId === service.partnerId && (!block.serviceId || block.serviceId === service.id)),
  )
}
