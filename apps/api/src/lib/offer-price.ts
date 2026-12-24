import { carDayCents, nightsCents, rideCents } from '@safar/shared'
import type { PartnerRow, ServiceRow } from '../db/schema.js'

/** Roads wind: about a third longer than the straight line between two places. */
export const ROAD_FACTOR = 1.3

export type TripFacts = {
  startDate: string
  nights: number
  people: number
  /** Kilometres by road from the airport to the stay. */
  km: number | null
  /** Landing time, for the night rate of a driver. */
  clock?: string | null
  tariffs: Map<string, NonNullable<NonNullable<PartnerRow['details']>['tariff']>>
}
export type PriceLine = { quantity: number; unitPriceCents: number | null; proposedTotalCents: number | null }

/**
 * What one service costs on one trip: a room by its nights, a car by its days, a driver by his
 * kilometres, an activity by the person or the group. The only place a line gets its price.
 */
export function priceLine(service: ServiceRow, trip: TripFacts, going: 'there' | 'back' = 'there'): PriceLine {
  const nights = Math.max(trip.nights, service.minNights)
  if (service.type === 'stay' || service.unit === 'night') {
    if (service.priceCents === null) return { quantity: nights, unitPriceCents: null, proposedTotalCents: null }
    const total = nightsCents(service, trip.startDate, nights)
    return { quantity: nights, unitPriceCents: Math.round(total / nights), proposedTotalCents: total }
  }
  let quantity = service.unit === 'person' ? trip.people : 1
  let unit = service.priceCents
  if (service.details?.car) {
    quantity = nights
    unit = unit === null ? null : carDayCents(service, nights)
  } else if (service.details?.ride === 'fare') {
    const tariff = trip.tariffs.get(service.partnerId)
    // Nobody knows yet when he flies home, so only the landing can fall in the night.
    if (tariff && trip.km !== null) unit = rideCents(tariff, trip.km, { at: going === 'there' ? trip.clock : null })
  }
  return { quantity, unitPriceCents: unit, proposedTotalCents: unit === null ? null : unit * quantity }
}
