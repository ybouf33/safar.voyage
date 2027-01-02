import { distanceKm } from './airports.js'

/** One city of a trip: the day he gets there, counted from the first day, and how many nights he sleeps there. */
export type TripLeg = { city: string; from: number; nights: number }

type Nights = { cities?: string[] | null; cityNights?: number[] | null; nights: number }
/** Nights in each city when they add up to the trip, which starts with a night in the first one. */
const nightsOf = ({ cities, cityNights, nights }: Nights): number[] | null =>
  cities && cityNights && cities.length > 1 && cityNights.length === cities.length && cityNights[0]! >= 1 && cityNights.every((one) => one >= 0) && cityNights.reduce((sum, one) => sum + one, 0) === nights ? cityNights : null

/**
 * The cities he sleeps in with their nights, in order. A trip without nights per city was planned in its
 * first city from the first day to the last, and is read that way.
 */
export function tripLegs(trip: Nights & { city: string }): TripLeg[] {
  const shares = nightsOf(trip)
  if (!shares) return [{ city: trip.city, from: 0, nights: trip.nights }]
  let from = 0
  return trip.cities!.flatMap((city, i) => {
    const leg = { city, from, nights: shares[i]! }
    from += leg.nights
    return leg.nights > 0 ? [leg] : []
  })
}

/** Further than this by road, a place is not seen in a day and back. */
export const DAY_TRIP_KM = 230
/** A day out in another city, back in the evening to the one he sleeps in. */
export type DayTrip = { city: string; day: number; base: string }
/**
 * The cities without a night: each is seen in a day from the city before it in the list, on the days
 * between reaching that one and leaving it. One that finds no free day is not visited.
 */
export function dayTrips(trip: Nights): DayTrip[] {
  const shares = nightsOf(trip)
  if (!shares) return []
  const trips: DayTrip[] = []
  let base = { city: '', from: 0, nights: 0 }
  let out = 0
  for (const [i, city] of trip.cities!.entries()) {
    if (shares[i]! > 0) {
      base = { city, from: base.from + base.nights, nights: shares[i]! }
      out = 0
    } else if (out + 1 < base.nights) {
      out += 1
      trips.push({ city, day: base.from + out, base: base.city })
    }
  }
  return trips
}

/** The city he wakes up in tomorrow: on the day he travels, the one he arrives in. */
export const legOn = (legs: TripLeg[], day: number): TripLeg => [...legs].reverse().find((leg) => leg.from <= day) ?? legs[0]!

/** Where he is on a day: on the day he travels, both the city he leaves and the one he reaches. */
export const citiesOn = (legs: TripLeg[], day: number, trips: DayTrip[] = []): string[] => [
  ...legs.filter((leg, i) => leg.from <= day && (day <= leg.from + leg.nights || i === legs.length - 1)).map((leg) => leg.city),
  ...trips.filter((one) => one.day === day).map((one) => one.city),
]

type Spot = { lat: number; lon: number }
/**
 * The order to visit places in: the shortest way from where he lands, through all of them, to where he
 * flies home from. Of two ways as long, such as a round trip, the one that starts closer to the landing.
 */
export function routeOrder(stops: Spot[], from: Spot | null, to: Spot | null): number[] {
  const km = (a: Spot | null, b: Spot | null) => (a && b ? distanceKm(a.lat, a.lon, b.lat, b.lon) : 0)
  let best = { order: stops.map((_, i) => i), length: Infinity, first: Infinity }
  const walk = (order: number[], length: number) => {
    if (length > best.length + 1) return
    const here = order.length > 0 ? stops[order[order.length - 1]!]! : from
    if (order.length === stops.length) {
      const whole = length + km(here, to)
      const first = km(from, stops[order[0]!] ?? null)
      if (whole < best.length - 1 || (whole <= best.length + 1 && first < best.first)) best = { order, length: whole, first }
      return
    }
    const rest = stops.map((_, i) => i).filter((i) => !order.includes(i)).sort((a, b) => km(here, stops[a]!) - km(here, stops[b]!))
    // Every order of a few cities; on a long list only the closest ones are tried at each step.
    for (const i of rest.slice(0, stops.length > 7 ? 2 : rest.length)) walk([...order, i], length + km(here, stops[i]!))
  }
  walk([], 0)
  return best.order
}

/** The airport he flies home from: where he landed, unless he said otherwise. */
export const homeAirport = (trip: { arrivalAirport?: string | null; departureAirport?: string | null }) => trip.departureAirport ?? trip.arrivalAirport ?? null

/** Nights shared out evenly, the first cities taking what is left over. */
export function shareNights(nights: number, cities: number): number[] {
  const count = Math.max(1, cities)
  return Array.from({ length: count }, (_, i) => Math.floor(nights / count) + (i < nights % count ? 1 : 0))
}

/** The same cities on a longer or shorter trip: the last city he sleeps in gives or takes, and each keeps a night. Null when they no longer fit. */
export function stretchNights(shares: number[], nights: number): number[] | null {
  if (nights < shares.filter((one) => one > 0).length) return null
  const next = [...shares]
  let over = next.reduce((sum, one) => sum + one, 0) - nights
  if (over < 0) next[next.reduce((last, one, i) => (one > 0 ? i : last), 0)]! -= over
  for (let i = next.length - 1; over > 0 && i >= 0; i -= 1) {
    const cut = Math.min(over, Math.max(0, next[i]! - 1))
    next[i]! -= cut
    over -= cut
  }
  return next
}

type OwnStays = { city: string; cities?: string[] | null; cityNights?: number[] | null; nights: number; stayMode: string; stayName?: string | null; cityBooked?: (string | null)[] | null }
/** The place he booked himself in a city: null when Safar finds it, empty when it has no name here. */
export function ownStayIn(trip: OwnStays, city: string): string | null {
  const legs = tripLegs(trip)
  if (legs.length === 1 || !trip.cityBooked) return trip.stayMode === 'booked' ? (trip.stayName ?? '') : null
  return trip.cityBooked[(trip.cities ?? []).indexOf(city)] ?? null
}
