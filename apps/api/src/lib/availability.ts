import { and, eq, gte, inArray, lte, ne } from 'drizzle-orm'
import { addDaysIso, type StayKind } from '@safar/shared'
import { db } from '../db/index.js'
import { partnerBlocks, partners, planItems, plans, rentals, type ServiceRow } from '../db/schema.js'
import { hasRoom, stayLoads } from './stay-nights.js'

const HOUSES: readonly string[] = ['riad', 'hotel', 'villa']

/**
 * Keeps the services a traveller can really book: the partner is approved and, when dates are
 * given, nothing is closed on any day of the stay, a room of that kind is left and the car is home.
 * A room saved without its kind takes the one of its house, so a riad is found as a riad.
 */
export async function bookable(rows: ServiceRow[], startDate?: string, nights = 0): Promise<ServiceRow[]> {
  const endDate = startDate ? addDaysIso(startDate, nights) : ''
  // A car exists once. Rooms are counted night by night, with what other sites sold.
  const counted = rows.filter((service) => service.details?.car).map((service) => service.id)
  const stayEnd = startDate ? addDaysIso(startDate, Math.max(1, nights)) : ''
  const [owners, blocks, taken, out, stays] = await Promise.all([
    rows.length > 0 ? db.select({ id: partners.id, active: partners.active, kind: partners.kind }).from(partners).where(inArray(partners.id, [...new Set(rows.map((row) => row.partnerId))])) : [],
    startDate
      ? db
          .select()
          .from(partnerBlocks)
          .where(and(lte(partnerBlocks.startDate, endDate), gte(partnerBlocks.endDate, startDate)))
      : [],
    startDate && counted.length > 0
      ? db
          .select({ serviceId: planItems.serviceId, itemId: planItems.id, start: plans.startDate, day: planItems.dayIndex, nights: planItems.quantity })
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
    startDate ? stayLoads(rows, startDate, stayEnd) : null,
  ])
  const closed = new Set(owners.filter((row) => !row.active).map((row) => row.id))
  const houses = new Map(owners.flatMap((row) => (row.kind && HOUSES.includes(row.kind) ? [[row.id, row.kind as StayKind] as const] : [])))
  const left = (service: ServiceRow) => {
    if (!startDate) return true
    if (service.type === 'stay') return hasRoom(stays?.get(service.id), startDate, stayEnd)
    if (!service.details?.car) return true
    const last = endDate > startDate ? endDate : addDaysIso(startDate, 1)
    // A car given back in the morning can go to the next traveller that day.
    const meets = (from: string, to: string) => from < last && to > startDate
    const hired = out.filter((one) => one.serviceId === service.id && meets(one.startAt.slice(0, 10), one.endAt.slice(0, 10)))
    const listed = new Set(hired.map((one) => one.itemId))
    const booked = taken.filter((one) => one.serviceId === service.id && !listed.has(one.itemId) && meets(addDaysIso(one.start, one.day), addDaysIso(one.start, one.day + one.nights)))
    return hired.length + booked.length < 1
  }
  const open = rows.filter(
    (service) =>
      !closed.has(service.partnerId) &&
      !blocks.some((block) => block.partnerId === service.partnerId && (!block.serviceId || block.serviceId === service.id)) &&
      left(service),
  )
  return open.map((service) => (service.type === 'stay' && !service.stayKind && houses.has(service.partnerId) ? { ...service, stayKind: houses.get(service.partnerId)! } : service))
}
