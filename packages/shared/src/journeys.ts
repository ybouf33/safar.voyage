import { z } from 'zod'
import { distanceKm } from './airports.js'
import { addDaysIso } from './timeline.js'
import { dayTrips, legOn, tripLegs, type TripLeg } from './legs.js'

/**
 * How he gets from one city of his trip to the next. A private driver is a partner's service and is
 * priced in the plan; a rental car is his own; trains, buses and shared taxis are tickets he buys
 * himself, shown with their published fares and never part of a partner's total.
 */
export const JOURNEY_MODES = ['driver', 'rental', 'train', 'bus', 'taxi', 'own'] as const
export type JourneyMode = (typeof JOURNEY_MODES)[number]
export const PUBLIC_MODES = ['train', 'bus', 'taxi'] as const
export type PublicMode = (typeof PUBLIC_MODES)[number]
export const isPublicMode = (mode: JourneyMode): mode is PublicMode => (PUBLIC_MODES as readonly string[]).includes(mode)

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
/** One departure ONCF sells: a train, a Supratours coach, or a train and then a coach. */
export const trainDepartureSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  departs: clock,
  arrives: clock,
  minutes: z.number().int().min(1).max(4320),
  /** One seat in the ordinary class, in whole dirhams. */
  priceMad: z.number().int().min(1).max(10_000),
  changes: z.number().int().min(0).max(9),
  by: z.enum(['train', 'coach', 'both']),
  /** Part of it on Al Boraq, the high-speed line. */
  fast: z.boolean().optional(),
})
export type TrainDeparture = z.infer<typeof trainDepartureSchema>
/** What ONCF answered for one road on one day. `bookUrl` is its own page with the search filled in. */
export type TrainSearchDto = { status: 'ok' | 'none' | 'unavailable'; departures: TrainDeparture[]; bookUrl: string | null }
/** How a departure counts among the modes: a coach all the way is a bus. */
export const ticketMode = (ticket: Pick<TrainDeparture, 'by'>): 'train' | 'bus' => (ticket.by === 'coach' ? 'bus' : 'train')
/** The day it arrives, counted from the day it leaves. */
export const arrivesAfter = ({ departs, minutes }: Pick<TrainDeparture, 'departs' | 'minutes'>): number => Math.floor((Number(departs.slice(0, 2)) * 60 + Number(departs.slice(3)) + minutes) / 1440)

export const journeyChoiceSchema = z.object({
  from: z.string().trim().min(1).max(120),
  to: z.string().trim().min(1).max(120),
  mode: z.enum(JOURNEY_MODES),
  /** Only on a day trip: the same road can be taken on another day too. */
  day: z.number().int().min(0).max(60).optional(),
  /** The departure he picked at ONCF: he still buys it himself. */
  ticket: trainDepartureSchema.optional(),
})
export type JourneyChoice = z.infer<typeof journeyChoiceSchema>
/** One journey of a trip, on its day. */
export type Journey = JourneyChoice & { day: number }

export type PublicFare = {
  mode: PublicMode
  /** Who runs it. */
  operator: string
  /** One seat one way, in whole dirhams: from the lowest to the highest published fare. */
  lowMad: number
  highMad: number
  minutes: number
}

/** When the fares below were last compared with what is published. */
export const FARES_CHECKED = '2027-01-01'

/**
 * Fares published for 2026, one seat one way, second class on trains. No Moroccan operator offers
 * them through an open service, so they are kept here and have to be looked at again now and then.
 * Compared on moroccoprices.com/transport, lahbabiguide.com/morocco-bus-prices, medinart.ma,
 * moroccotravelvibe.com/morocco-train-prices, essaouiratourism.com and merzougaway.com.
 */
const FARES: [a: string, b: string, mode: PublicMode, operator: string, lowMad: number, highMad: number, minutes: number][] = [
  ['marrakech', 'casablanca', 'train', 'ONCF', 90, 150, 180],
  ['marrakech', 'rabat', 'train', 'ONCF', 110, 170, 240],
  ['marrakech', 'fes', 'train', 'ONCF', 220, 320, 420],
  ['marrakech', 'tangier', 'train', 'ONCF', 200, 340, 345],
  ['casablanca', 'rabat', 'train', 'ONCF', 40, 50, 60],
  ['casablanca', 'fes', 'train', 'ONCF', 110, 180, 250],
  ['casablanca', 'tangier', 'train', 'ONCF Al Boraq', 100, 250, 130],
  ['rabat', 'fes', 'train', 'ONCF', 60, 115, 180],
  ['rabat', 'tangier', 'train', 'ONCF Al Boraq', 90, 170, 80],
  ['fes', 'meknes', 'train', 'ONCF', 22, 33, 45],
  ['fes', 'tangier', 'train', 'ONCF', 150, 180, 270],
  ['marrakech', 'essaouira', 'bus', 'Supratours, CTM', 100, 140, 180],
  ['marrakech', 'agadir', 'bus', 'Supratours, CTM', 110, 150, 210],
  ['marrakech', 'ouarzazate', 'bus', 'Supratours, CTM', 90, 135, 270],
  ['marrakech', 'merzouga', 'bus', 'Supratours', 200, 260, 720],
  ['marrakech', 'casablanca', 'bus', 'CTM', 95, 150, 225],
  ['ouarzazate', 'merzouga', 'bus', 'Supratours', 150, 180, 450],
  ['fes', 'merzouga', 'bus', 'Supratours', 190, 270, 600],
  ['fes', 'chefchaouen', 'bus', 'CTM', 75, 150, 255],
  ['fes', 'casablanca', 'bus', 'CTM', 100, 170, 290],
  ['tangier', 'chefchaouen', 'bus', 'CTM', 45, 80, 165],
  ['agadir', 'essaouira', 'bus', 'Supratours, CTM', 80, 100, 180],
  ['agadir', 'casablanca', 'bus', 'CTM', 180, 250, 300],
  ['marrakech', 'essaouira', 'taxi', '', 70, 150, 150],
  ['marrakech', 'agadir', 'taxi', '', 80, 200, 180],
  ['marrakech', 'ouarzazate', 'taxi', '', 80, 100, 225],
  ['fes', 'casablanca', 'taxi', '', 150, 180, 240],
  ['fes', 'meknes', 'taxi', '', 25, 35, 60],
  ['tangier', 'chefchaouen', 'taxi', '', 80, 100, 150],
]
const ALIAS: Record<string, string> = { fez: 'fes', tanger: 'tangier', tangiers: 'tangier', marrakesh: 'marrakech', mogador: 'essaouira' }
/** One spelling for each city a fare is known for. */
export const fareCityKey = (name: string) => {
  const plain = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
  return ALIAS[plain] ?? plain
}

/** The trains, buses and shared taxis that link two cities without a change we know nothing about. */
export function faresBetween(from: string, to: string): PublicFare[] {
  const [a, b] = [fareCityKey(from), fareCityKey(to)]
  return FARES.flatMap(([one, other, mode, operator, lowMad, highMad, minutes]) =>
    (one === a && other === b) || (one === b && other === a) ? [{ mode, operator, lowMad, highMad, minutes }] : [],
  )
}
/** A departure he picked has one price and one length; otherwise what is published for that road. */
export const fareOf = (journey: JourneyChoice): PublicFare | null =>
  journey.ticket && ticketMode(journey.ticket) === journey.mode
    ? { mode: ticketMode(journey.ticket), operator: journey.ticket.by === 'coach' ? 'Supratours (ONCF)' : journey.ticket.by === 'both' ? 'ONCF, Supratours' : journey.ticket.fast ? 'ONCF Al Boraq' : 'ONCF', lowMad: journey.ticket.priceMad, highMad: journey.ticket.priceMad, minutes: journey.ticket.minutes }
    : faresBetween(journey.from, journey.to).find((one) => one.mode === journey.mode) ?? null
/** A ticket is for one day: when the trip moves, the departure he picked no longer counts. */
export const withTickets = <T extends Journey>(journeys: T[], startDate: string | null): T[] =>
  journeys.map((one) => {
    if (!one.ticket || (startDate && one.ticket.date === addDaysIso(startDate, one.day))) return one
    const { ticket: _old, ...rest } = one
    return rest as T
  })

/* ---------- From and to an airport of his own city ---------- */

/** A partner's driver, his rental car, or on his own. */
export const AIRPORT_MODES = ['driver', 'rental', 'own'] as const
export type AirportMode = (typeof AIRPORT_MODES)[number]
/** How he leaves the airport and how he gets back to it. What is left out follows how he gets around. */
export const airportRidesSchema = z.object({ in: z.enum(AIRPORT_MODES).optional(), out: z.enum(AIRPORT_MODES).optional() })
export type AirportRides = z.infer<typeof airportRidesSchema>

/** What he can take to or from the airport on that day of the trip. */
export function airportOptions(trip: { nights: number; transportMode: string; carDays?: CarDays | null }, day: number): AirportMode[] {
  const car = carPeriod(trip.nights, trip.carDays)
  return [...(trip.transportMode === 'rental' && day >= car.from && day <= car.to ? (['rental'] as const) : []), 'driver', 'own']
}
export function airportMode(trip: { nights: number; transportMode: string; carDays?: CarDays | null; airportRides?: AirportRides | null }, end: 'in' | 'out'): AirportMode {
  const options = airportOptions(trip, end === 'in' ? 0 : trip.nights)
  const wanted = trip.airportRides?.[end]
  if (wanted && options.includes(wanted)) return wanted
  return trip.transportMode === 'none' ? 'own' : options[0]!
}

/* ---------- The days of a rental car ---------- */

/** Pick-up and return, as days of the trip. */
export type CarDays = { from: number; to: number }
export const carDaysSchema = z.object({ from: z.number().int().min(0).max(60), to: z.number().int().min(1).max(60) }).refine((value) => value.to > value.from, 'A car is rented for at least one day.')

/** The days he has the car: all of the trip unless he said otherwise. */
export function carPeriod(nights: number, days?: CarDays | null): CarDays {
  const whole = { from: 0, to: Math.max(1, nights) }
  if (!days) return whole
  const to = Math.min(days.to, whole.to)
  return days.from < to ? { from: days.from, to } : whole
}

/** The same rental on a longer or shorter trip: one that ran to the last day still does. */
export function stretchCarDays(days: CarDays | null | undefined, before: number, nights: number): CarDays | null {
  if (!days) return null
  const next = carPeriod(nights, { from: days.from, to: days.to >= before ? nights : days.to })
  return next.from === 0 && next.to === nights ? null : next
}

/* ---------- The journeys of a trip ---------- */

type Route = { city: string; cities?: string[] | null; cityNights?: number[] | null; nights: number }
type Travel = Route & { transportMode: string; journeys?: JourneyChoice[] | null; carDays?: CarDays | null }
/** The cities of the airports he lands at and leaves from, and the ends of the trip that are too far from them for a transfer. */
export type FarEnds = { city: string; home: string; first: boolean; last: boolean } | null
type Spot = { lat: number; lon: number }
/** From here on the road from or to the airport is a journey he chooses, not a transfer. In a straight line. */
const FAR_KM = 60
export function farEnds(airport: (Spot & { city: string }) | null, home: (Spot & { city: string }) | null, first: Spot | null, last: Spot | null): FarEnds {
  if (!airport || !home) return null
  const far = (airport: Spot, spot: Spot | null) => spot !== null && distanceKm(airport.lat, airport.lon, spot.lat, spot.lon) > FAR_KM
  return { city: airport.city, home: home.city, first: far(airport, first), last: far(home, last) }
}

/** The day of a journey: when he reaches the next city, or the first or last day for the road from and to the airport. */
export function journeyDay(legs: TripLeg[], nights: number, { from, to }: Pick<JourneyChoice, 'from' | 'to'>): number {
  const next = legs.find((leg, i) => i > 0 && leg.city === to && legs[i - 1]!.city === from)
  // Not between two cities of the trip: the road home from the last one, or the road in to the first.
  return next ? next.from : from === legs[legs.length - 1]!.city ? nights : 0
}

/** What he can take on a journey: only what exists, and his own car only on the days he has it. */
export function journeyOptions(trip: Travel, journey: Pick<Journey, 'from' | 'to' | 'day'>): JourneyMode[] {
  const car = carPeriod(trip.nights, trip.carDays)
  const drives = trip.transportMode === 'rental' && journey.day >= car.from && journey.day <= car.to
  return [...(drives ? (['rental'] as const) : []), 'driver', ...faresBetween(journey.from, journey.to).map((one) => one.mode), 'own']
}

/** Every journey of the trip with how he makes it: as he chose, or what goes with how he gets around. */
export function tripJourneys(trip: Travel, far: FarEnds = null): Journey[] {
  const legs = tripLegs(trip)
  const roads = legs.slice(1).map((leg, i) => ({ day: leg.from, from: legs[i]!.city, to: leg.city }))
  if (far?.first && far.city !== legs[0]!.city) roads.unshift({ day: 0, from: far.city, to: legs[0]!.city })
  // Out in the morning and back in the evening.
  for (const { city, day, base } of dayTrips(trip)) roads.push({ day, from: base, to: city }, { day, from: city, to: base })
  const end = legs[legs.length - 1]!.city
  if (far?.last && far.home !== end) roads.push({ day: trip.nights, from: end, to: far.home })
  return roads.map((road) => {
    const options = journeyOptions(trip, road)
    const choice = trip.journeys?.find((one) => one.from === road.from && one.to === road.to)
    const wanted = choice?.mode
    if (choice?.ticket && ticketMode(choice.ticket) === wanted) return { ...road, mode: wanted, ticket: choice.ticket }
    const usual = options[0] === 'rental' ? 'rental' : trip.transportMode === 'driver' ? 'driver' : (options.find(isPublicMode) ?? (trip.transportMode === 'rental' ? 'driver' : 'own'))
    return { ...road, mode: wanted && options.includes(wanted) ? wanted : usual }
  })
}

/** Where he picks the car up: on a day he travels, the city he leaves when he drives that road, otherwise the one he reaches. */
export function carCity(trip: Travel, far: FarEnds = null): string {
  const legs = tripLegs(trip)
  const { from } = carPeriod(trip.nights, trip.carDays)
  const road = from > 0 ? tripJourneys(trip, far).find((one) => one.day === from) : undefined
  return road?.mode === 'rental' ? road.from : legOn(legs, from).city
}

/** Whether a journey leaves no time for anything else that day. `km` is the road, when nobody published how long it takes. */
export const fillsDay = (journey: JourneyChoice, km: number | null): boolean => {
  const fare = fareOf(journey)
  return fare ? fare.minutes >= 240 : (km ?? 0) > 250
}

/** What the tickets of a trip cost his whole group, in dirhams. Null without any. */
export function ticketsMad(journeys: JourneyChoice[], people: number): { low: number; high: number } | null {
  const fares = journeys.flatMap((one) => fareOf(one) ?? [])
  return fares.length === 0 ? null : { low: fares.reduce((sum, one) => sum + one.lowMad, 0) * people, high: fares.reduce((sum, one) => sum + one.highMad, 0) * people }
}
