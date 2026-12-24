import { and, eq, gte, inArray, lte, ne } from 'drizzle-orm'
import { addDaysIso } from '@safar/shared'
import { db } from '../db/index.js'
import { partnerBlocks, partners, planItems, plans, rentals, type ServiceRow } from '../db/schema.js'

/**
 * Keeps the services a traveller can really book: the partner is approved and, when dates are
 * given, nothing is closed on any day of the stay, a room of that kind is left and the car is home.
 */
export async function bookable(rows: ServiceRow[], startDate?: string, nights = 0): Promise<ServiceRow[]> {
  const endDate = startDate ? addDaysIso(startDate, nights) : ''
  // Only what exists a known number of times can run out.
  const counted = rows.filter((service) => service.details?.car || service.details?.rooms).map((service) => service.id)
  const [inactive, blocks, taken, out] = await Promise.all([
    db.select({ id: partners.id }).from(partners).where(eq(partners.active, false)),
    startDate
      ? db
          .select()
          .from(partnerBlocks)
          .where(and(lte(partnerBlocks.startDate, endDate), gte(partnerBlocks.endDate, startDate)))
      : [],
    startDate && counted.length > 0
      ? db
          .select({ serviceId: planItems.serviceId, itemId: planItems.id, from: plans.startDate, nights: planItems.quantity })
          .from(planItems)
          .innerJoin(plans, eq(planItems.planId, plans.id))
          .where(and(inArray(planItems.serviceId, counted), eq(planItems.status, 'accepted'), ne(plans.status, 'cancelled'), lte(plans.startDate, endDate)))
      : [],
    startDate && counted.length > 0
      ? db
          .select({ serviceId: rentals.serviceId, itemId: rentals.planItemId, startAt: rentals.startAt, endAt: rentals.endAt })
          .from(rentals)
          .where(and(inArray(rentals.serviceId, counted), inArray(rentals.status, ['booked', 'out'])))
      : [],
  ])
  const closed = new Set(inactive.map((row) => row.id))
  const left = (service: ServiceRow) => {
    if (!startDate || !(service.details?.car || service.details?.rooms)) return true
    const last = endDate > startDate ? endDate : addDaysIso(startDate, 1)
    // A room or a car given back in the morning can go to the next traveller that day.
    const meets = (from: string, to: string) => from < last && to > startDate
    const hired = out.filter((one) => one.serviceId === service.id && meets(one.startAt.slice(0, 10), one.endAt.slice(0, 10)))
    const listed = new Set(hired.map((one) => one.itemId))
    const booked = taken.filter((one) => one.serviceId === service.id && !listed.has(one.itemId) && meets(one.from, addDaysIso(one.from, one.nights)))
    return hired.length + booked.length < (service.details.car ? 1 : service.details.rooms!)
  }
  return rows.filter(
    (service) =>
      !closed.has(service.partnerId) &&
      !blocks.some((block) => block.partnerId === service.partnerId && (!block.serviceId || block.serviceId === service.id)) &&
      left(service),
  )
}
