import { and, eq, inArray, isNotNull, notInArray } from 'drizzle-orm'
import { AIRPORTS, cleanServiceTitle, type OrderStopDto } from '@safar/shared'
import { db } from '../../db/index.js'
import { planItems, services, type PlanItemRow, type PlanRow, type ServiceRow } from '../../db/schema.js'
import { cityPoint } from '../../lib/places.js'

type Order = { item: PlanItemRow; plan: PlanRow; service: ServiceRow }

/**
 * Where a driver goes for each of his orders: from the airport to the bed on the first day, back on
 * the last, and round the visits of the day in between. A ride with a fixed price has its own two ends.
 * When one end is not known (no airport given, a day without visits) only the known one is there.
 * Rented cars have no road and are left out.
 */
export async function roadsOf(orders: Order[]): Promise<Map<string, OrderStopDto[]>> {
  const roads = new Map<string, OrderStopDto[]>()
  const rides = orders.filter(({ service }) => service.type === 'transport' && !service.details?.car)
  if (rides.length === 0) return roads

  const planIds = [...new Set(rides.map(({ plan }) => plan.id))]
  const cityNames = [...new Set(rides.map(({ plan }) => plan.city))]
  const [placed, points] = await Promise.all([
    db
      .select({ planId: planItems.planId, day: planItems.dayIndex, type: services.type, title: services.title, lat: services.lat, lon: services.lon })
      .from(planItems)
      .innerJoin(services, eq(planItems.serviceId, services.id))
      .where(and(inArray(planItems.planId, planIds), notInArray(planItems.status, ['declined', 'expired']), isNotNull(services.lat), isNotNull(services.lon))),
    Promise.all(cityNames.map(cityPoint)),
  ])
  const centre = new Map(cityNames.map((name, i) => [name, points[i]]))

  for (const { item, plan, service } of rides) {
    const fixed = service.details?.route
    if (fixed) {
      roads.set(item.id, [fixed.from, fixed.to].map((end) => ({ kind: 'city', ...end })))
      continue
    }
    const near = placed.filter((row) => row.planId === plan.id)
    const stop = (row: (typeof near)[number], kind: OrderStopDto['kind']): OrderStopDto => ({ kind, name: cleanServiceTitle(row.title), lat: row.lat!, lon: row.lon! })
    const bed = near.find((row) => row.type === 'stay')
    const middle = centre.get(plan.city)
    const base: OrderStopDto | null = bed ? stop(bed, 'stay') : middle ? { kind: 'city', name: plan.city, ...middle } : null
    const field = AIRPORTS.find((one) => one.code === plan.arrivalAirport)
    const airport: OrderStopDto | null = field ? { kind: 'airport', name: field.name, lat: field.lat, lon: field.lon } : null
    const visits = near.filter((row) => row.type === 'activity' && row.day === item.dayIndex).map((row) => stop(row, 'activity'))
    // The car for the whole day goes where the day goes, whatever day it is.
    const transfer = service.details?.ride !== 'day'
    const road = transfer && item.dayIndex === 0 ? [airport, base] : transfer && item.dayIndex >= plan.nights ? [base, airport] : [base, ...visits]
    const known = road.filter((one) => one !== null)
    if (known.length > 0) roads.set(item.id, known)
  }
  return roads
}
