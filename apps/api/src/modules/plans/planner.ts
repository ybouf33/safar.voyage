import { randomBytes, randomUUID } from 'node:crypto'
import { and, asc, eq, gt, gte, inArray, isNull, lt, lte, ne, notInArray, or } from 'drizzle-orm'
import type { Interest, PlanDto, PlanPreviewDto, PlanResponse, PreviewPlanInput, ServiceType, TotalsDto } from '@safar/shared'
import { withTickets, dayTrips, ANSWER_TARGET_DISCLAIMER, addDaysIso, airportServes, distanceKm, chefServes, isChef, isEvening, isHouseChef, isFullDayTitle, carCity, carPeriod, citiesOn, farEnds, fillsDay, homeAirport, legOn, LEVELS, stretchCarDays, tripJourneys, type CarDays, type FarEnds, type Journey,  stretchNights, tripLegs, type TripLeg, type CreatePlanInput, type EstimatePlanInput, type Level, type PlanEstimateDto, type UpdatePlanInput, weekdayOf } from '@safar/shared'
import { db } from '../../db/index.js'
import { airportNamed, openAirports } from '../../lib/airports.js'
import { bookable } from '../../lib/availability.js'
import { hasRoom, stayLoads } from '../../lib/stay-nights.js'
import { freshen } from '../channels/sync.js'
import { priceLine, rideKm, ROAD_FACTOR, type PriceLine, type TripFacts } from '../../lib/offer-price.js'
import { events, partners, planItems, plans, rentals, services, whatsappOutbox } from '../../db/schema.js'
import type { PlanItemRow, PlanRow, ServiceRow } from '../../db/schema.js'
import { httpError } from '../../lib/http-error.js'
import { openPayload, signPayload } from '../../lib/crypto.js'
import { offeredServices } from '../../lib/offered-services.js'
import { cityPoint } from '../../lib/places.js'
import { isHighSeason } from '../catalog/index.js'
import { notifyPartnerAnswer, notifyPlanCancelled } from './notify.js'
import { askedPartners, askPartners, CANCEL_WINDOW_MS, tellPartners, type Proposal } from '../partner/notify.js'
import { serializeEvent, serializeItem, serializeOffer, serializePlan, toPublicPlan } from '../serialize.js'

// The service fee is gone from the product. The rate stays at 0 so every total keeps its shape
// (base + fee = total) and still adds up, and nothing downstream divides by it.
export const SERVICE_FEE_RATE = 0
/** A stay above this share of the budget is only taken when nothing cheaper exists. */
const STAY_BUDGET_SHARE = 0.6
export const ANSWER_WINDOW_MS = 24 * 60 * 60 * 1000

type DraftItem = {
  serviceId: string
  partnerId: string
  dayIndex: number
  quantity: number
  unitPriceCents: number
  proposedTotalCents: number
  kind: ServiceType
  title: string
  /** The road behind a fare, when it sets the price. */
  roadKm?: number | null
  /** His rental car. */
  car?: boolean
  /** An evening with a private chef. */
  chef?: boolean
}

/** A service with a real price. A null price means "price on request" and never enters a budget. */
export type PricedService = ServiceRow & { priceCents: number }

const priced = (rows: ServiceRow[]): PricedService[] =>
  rows.filter((row): row is PricedService => row.priceCents !== null)

export function isOutsideCentre(service: ServiceRow): boolean {
  if (/transport included/i.test(service.description ?? '')) return false
  return /outside|atlas|desert|sahara/i.test(`${service.title} ${service.description ?? ''}`)
}

export function computeTotals(
  lines: { kind: ServiceType; amount: number | null }[],
  budgetCents: number,
  droppedActivities: string[] = [],
  messages: string[] = [],
): TotalsDto {
  // A line whose price is on request adds nothing to the total rather than counting as free.
  const known = lines.filter((line): line is { kind: ServiceType; amount: number } => line.amount !== null)
  const stayCents = known.filter((line) => line.kind === 'stay').reduce((sum, line) => sum + line.amount, 0)
  const activitiesCents = known
    .filter((line) => line.kind === 'activity')
    .reduce((sum, line) => sum + line.amount, 0)
  const transportCents = known
    .filter((line) => line.kind === 'transport')
    .reduce((sum, line) => sum + line.amount, 0)
  const baseCents = stayCents + activitiesCents + transportCents
  const totalCents = baseCents

  return {
    stayCents,
    activitiesCents,
    transportCents,
    baseCents,
    totalCents,
    budgetCents,
    remainingCents: budgetCents - totalCents,
    droppedActivities,
    messages,
  }
}

function serviceMatchesRequest(service: ServiceRow, requested: string[]): boolean {
  const haystack = `${service.title} ${service.description ?? ''}`.toLowerCase()
  return requested.some((name) => {
    const needle = name.toLowerCase()
    return haystack.includes(needle) || needle.includes(service.title.toLowerCase())
  })
}

/** Kilometres between two services, or null when one has no map position. */
function kmBetween(a: ServiceRow | undefined, b: ServiceRow | undefined): number | null {
  if (a?.lat == null || a.lon == null || b?.lat == null || b.lon == null) return null
  return distanceKm(a.lat, a.lon, b.lat, b.lon)
}

/** How far a service is from the wanted level; services without a level suit everyone. */
const levelGap = (service: ServiceRow, wanted: Level) =>
  service.level ? Math.abs(LEVELS.indexOf(service.level) - LEVELS.indexOf(wanted)) : 0

/** Longer words of a title, to notice two versions of the same experience (two hammams, two cooking classes). */
const keyWords = (title: string) =>
  (title.toLowerCase().match(/\p{L}{6,}/gu) ?? []).filter((word) => !['private', 'luxury', 'traditional'].includes(word))

/** The tariffs of the drivers behind these services, which price a road by its kilometres. */
async function tariffsOf(rows: ServiceRow[]): Promise<TripFacts['tariffs']> {
  const ids = [...new Set(rows.filter((row) => row.details?.ride === 'fare').map((row) => row.partnerId))]
  if (ids.length === 0) return new Map()
  const found = await db.select({ id: partners.id, details: partners.details }).from(partners).where(inArray(partners.id, ids))
  return new Map(found.flatMap((row) => (row.details?.tariff ? [[row.id, row.details.tariff] as const] : [])))
}

/** Kilometres by road, roughly, from the airport to a place or else to the city itself. */
async function roadFromAirport(airport: string | null | undefined, city: string, place?: ServiceRow | null): Promise<number | null> {
  const from = await airportNamed(airport)
  if (!from) return null
  if (place?.lat != null && place.lon != null) return distanceKm(from.lat, from.lon, place.lat, place.lon) * ROAD_FACTOR
  const row = await cityPoint(city)
  return row ? distanceKm(from.lat, from.lon, row.lat, row.lon) * ROAD_FACTOR : null
}

/** What every price of a saved trip depends on. */
export async function factsOf(plan: Pick<PlanRow, 'startDate' | 'nights' | 'people' | 'city' | 'arrivalAirport' | 'departureAirport' | 'arrivalClock'>, rows: ServiceRow[], bed?: ServiceRow | null): Promise<TripFacts> {
  const other = plan.departureAirport && plan.departureAirport !== plan.arrivalAirport
  const [tariffs, km, kmBack] = await Promise.all([tariffsOf(rows), roadFromAirport(plan.arrivalAirport, plan.city, bed), other ? roadFromAirport(plan.departureAirport, plan.city, bed) : undefined])
  return { startDate: plan.startDate, nights: plan.nights, people: plan.people, clock: plan.arrivalClock, km, kmBack, tariffs }
}

/** The road between two cities, roughly. A long one fills the day he travels. */
async function roadBetween(from: string, to: string): Promise<number | null> {
  const [a, b] = await Promise.all([cityPoint(from), cityPoint(to)])
  return a && b ? distanceKm(a.lat, a.lon, b.lat, b.lon) * ROAD_FACTOR : null
}

/** The ends of the trip whose road from or to the airport is a journey too. */
async function endsOf(trip: { city: string; cities?: string[]; cityNights?: number[]; nights: number; arrivalAirport?: string; departureAirport?: string }): Promise<FarEnds> {
  const legs = tripLegs(trip)
  const [airport, home, first, last] = await Promise.all([airportNamed(trip.arrivalAirport), airportNamed(homeAirport(trip)), cityPoint(legs[0]!.city), cityPoint(legs[legs.length - 1]!.city)])
  return farEnds(airport, home, first, last)
}

type Trip = Pick<PlanRow, 'journeys' | 'city' | 'cities' | 'cityNights' | 'startDate' | 'nights' | 'people' | 'arrivalAirport' | 'departureAirport' | 'arrivalClock' | 'carDays'>

/** The same facts for one line of a trip with several cities: its own nights, its own road. */
export async function factsAt(trip: Trip, facts: TripFacts, service: ServiceRow, dayIndex: number, rows: ServiceRow[] = []): Promise<TripFacts> {
  const legs = tripLegs(trip)
  if (service.details?.car) {
    const days = carPeriod(trip.nights, trip.carDays)
    return { ...facts, startDate: addDaysIso(trip.startDate, days.from), nights: days.to - days.from }
  }
  const away = service.details?.ride === 'fare' ? dayTrips(trip).find((one) => one.day === dayIndex) : undefined
  if (away) {
    const km = await roadBetween(away.base, away.city)
    return { ...facts, clock: null, kmBack: undefined, km: km === null ? null : km * Math.max(1, (trip.journeys ?? []).filter((one) => one.day === dayIndex && one.mode === 'driver').length) }
  }
  if (legs.length === 1) return facts
  const leg = legOn(legs, dayIndex)
  if (service.type === 'stay') return { ...facts, startDate: addDaysIso(trip.startDate, leg.from), nights: leg.nights }
  if (service.details?.ride !== 'fare') return facts
  const bedIn = (city: string) => rows.find((row) => row.type === 'stay' && row.city === city)
  if (dayIndex === 0 || dayIndex >= trip.nights) return { ...facts, kmBack: undefined, km: await roadFromAirport(dayIndex === 0 ? trip.arrivalAirport : homeAirport(trip), leg.city, bedIn(leg.city)) }
  const before = legOn(legs, leg.from - 1)
  return { ...facts, clock: null, kmBack: undefined, km: await roadBetween(before.city, leg.city) }
}

/** The evenings each travelling chef is already taken: he cooks for one table at a time. */
type Busy = Map<string, Set<string>>
async function busyChefs(rows: ServiceRow[], startDate: string, nights: number): Promise<Busy> {
  const busy: Busy = new Map()
  const ids = [...new Set(rows.filter((row) => isChef(row) && !isHouseChef(row)).map((row) => row.partnerId))]
  if (ids.length === 0) return busy
  const taken = await db
    .select({ partnerId: planItems.partnerId, start: plans.startDate, day: planItems.dayIndex, service: services })
    .from(planItems)
    .innerJoin(plans, eq(planItems.planId, plans.id))
    .innerJoin(services, eq(planItems.serviceId, services.id))
    .where(and(inArray(planItems.partnerId, ids), eq(planItems.status, 'accepted'), ne(plans.status, 'cancelled'), lte(plans.startDate, addDaysIso(startDate, nights))))
  for (const one of taken) if (isChef(one.service)) busy.set(one.partnerId, (busy.get(one.partnerId) ?? new Set()).add(addDaysIso(one.start, one.day)))
  return busy
}

type PlannerInput = EstimatePlanInput & Pick<CreatePlanInput, 'level' | 'budgetMode' | 'budgetCents'> & { previewToken?: string; children?: number }

type DayPlan = { index: number; daytime: number; evening: number; picks: PricedService[]; fullDay: boolean }

/** False when the traveller lands at an airport that does not serve the city, where its transfer cannot collect them. */
async function landsNearby(airport: string | undefined, city: string): Promise<boolean> {
  if (!airport) return true
  const [row, open] = await Promise.all([cityPoint(city), openAirports()])
  return !row || airportServes(airport, city, row.lat, row.lon, open)
}

/**
 * One read of the catalogue per trip, not one per level: the estimate asks for three levels and the
 * plan page asks again for the fourth, and each of those used to re-read the services, their
 * availability and the road from the airport. The rows are shared for a few seconds, which is what
 * the traveller's own typing takes; nothing is shared between two different trips.
 */
type Catalogue = { rows: PricedService[]; facts: TripFacts; busy: Busy }

const CATALOGUE_TTL_MS = 20_000
const CATALOGUE_MAX = 64
const catalogues = new Map<string, { at: number; rows: PricedService[]; facts: TripFacts; busy: Busy }>()

/** What the rows and the prices of a plan depend on: the trip, never the level or the budget. */
function catalogueKey(input: PlannerInput): string {
  return JSON.stringify({
    city: input.city,
    startDate: input.startDate,
    nights: input.nights,
    people: input.people,
    arrivalAirport: input.arrivalAirport ?? null,
    departureAirport: input.departureAirport ?? null,
    arrivalClock: input.arrivalClock ?? null,
  })
}

async function loadCatalogue(input: PlannerInput): Promise<Catalogue> {
  const key = catalogueKey(input)
  const hit = catalogues.get(key)
  if (hit && Date.now() - hit.at < CATALOGUE_TTL_MS) return { rows: hit.rows, facts: structuredClone(hit.facts), busy: hit.busy }

  const conditions = [eq(services.city, input.city), eq(services.active, true), or(isNull(services.capacity), gte(services.capacity, input.people))!]
  if (!isHighSeason(input.startDate)) conditions.push(ne(services.season, 'high'))
  const found = await db.select().from(services).where(and(...conditions)).orderBy(asc(services.priceCents))
  const rows = priced(await bookable(found, input.startDate, input.nights))
  const facts = await factsOf({ ...input, arrivalAirport: input.arrivalAirport ?? null, departureAirport: input.departureAirport ?? null, arrivalClock: input.arrivalClock ?? null }, rows)

  const busy = await busyChefs(rows, input.startDate, input.nights)

  if (catalogues.size >= CATALOGUE_MAX) {
    const oldest = [...catalogues.entries()].sort((a, b) => a[1].at - b[1].at)[0]
    if (oldest) catalogues.delete(oldest[0])
  }
  catalogues.set(key, { at: Date.now(), rows, facts: structuredClone(facts), busy })
  return { rows, facts, busy }
}

/**
 * The choices a previewed plan was built from. A preview only pins the plan created with the same
 * choices: a different date, group, level or budget is a different trip, and gets its own allocation.
 */
function allocationKey(input: PlannerInput): string {
  return JSON.stringify({
    ...JSON.parse(catalogueKey(input)),
    route: tripLegs(input),
    trips: dayTrips(input),
    cityStays: input.cityStays ?? null,
    // Only which ones: the names are not known to the preview.
    cityBooked: input.cityBooked?.map((one) => one !== null) ?? null,
    children: input.children ?? 0,
    activities: [...input.activities].sort(),
    interests: [...input.interests].sort(),
    dayPicks: input.dayPicks?.map((one) => `${one.day}:${one.serviceId}`).sort() ?? null,
    pace: input.pace,
    arrivalTime: input.arrivalTime,
    departureClock: input.departureClock ?? null,
    stayMode: input.stayMode,
    stayKind: input.stayKind ?? null,
    stayServiceId: input.stayServiceId ?? null,
    transportMode: input.transportMode,
    carServiceId: input.carServiceId ?? null,
    carDays: input.carDays ?? null,
    journeys: input.journeys ?? null,
    airportRides: input.airportRides ?? null,
    chef: input.chef ?? null,
    level: input.level,
    budgetMode: input.budgetMode,
    budgetCents: input.budgetMode === 'set' ? (input.budgetCents ?? 0) : null,
  })
}

/** How long a previewed plan may be carried into the create call. */
const PINNED_TTL_MS = 6 * 60 * 60 * 1000

type Pinned = { nights: number; messages: string[]; drafts: DraftItem[]; journeys: Journey[] }

/**
 * The plan the traveller approved on step 8, signed by this server. Nothing is trusted from the
 * token itself: the allocation key has to match the plan being created, and every pinned service is
 * checked for availability again, so a slot that closed in between falls back to a fresh allocation.
 */
async function pinnedPlan(input: PlannerInput): Promise<Pinned | null> {
  if (!input.previewToken) return null
  const raw = openPayload(input.previewToken)
  if (!raw) return null
  let held: { v?: number; at?: number; key?: string; nights?: number; messages?: string[]; drafts?: unknown[]; journeys?: Journey[] }
  try {
    held = JSON.parse(raw) as typeof held
  } catch {
    return null
  }
  if (held.v !== 1 || typeof held.at !== 'number' || Date.now() - held.at > PINNED_TTL_MS) return null
  if (held.key !== allocationKey(input) || !Array.isArray(held.drafts)) return null

  const pins = held.drafts
    .map((one) => (Array.isArray(one) ? one : null))
    .filter((one): one is [string, string, number, number, number, number] => one !== null && one.length === 6)
  if (pins.length !== held.drafts.length) return null

  const ids = [...new Set(pins.map((pin) => pin[0]))]
  const rows = ids.length > 0 ? await db.select().from(services).where(inArray(services.id, ids)) : []
  // Each stay has to be free on its own nights, everything else on the whole trip.
  const stays = rows.filter((row) => row.type === 'stay')
  const rented = carPeriod(input.nights, input.carDays)
  const legs = tripLegs(input)
  const open = await Promise.all([
    bookable(rows.filter((row) => row.type !== 'stay' && !row.details?.car), input.startDate, held.nights ?? input.nights),
    bookable(rows.filter((row) => row.details?.car), addDaysIso(input.startDate, rented.from), rented.to - rented.from),
    ...legs.map((leg) => bookable(stays.filter((row) => legs.length === 1 || row.city === leg.city), addDaysIso(input.startDate, leg.from), leg.nights)),
  ])
  const free = new Map(priced(open.flat()).map((row) => [row.id, row]))
  // A service that is gone, paused or now booked is not pinned any more: the whole plan is rebuilt.
  if (pins.some((pin) => !free.has(pin[0]))) return null
  const busy = await busyChefs(rows, input.startDate, input.nights)
  if (pins.some(([id, partnerId, day]) => isChef(free.get(id)) && busy.get(partnerId)?.has(addDaysIso(input.startDate, day)))) return null

  const drafts: DraftItem[] = pins.map(([serviceId, partnerId, dayIndex, quantity, unitPriceCents, proposedTotalCents]) => ({
    serviceId,
    partnerId,
    dayIndex,
    quantity,
    unitPriceCents,
    proposedTotalCents,
    kind: free.get(serviceId)!.type,
    title: free.get(serviceId)!.title,
  }))
  return { nights: held.nights ?? input.nights, messages: Array.isArray(held.messages) ? held.messages : [], drafts, journeys: Array.isArray(held.journeys) ? held.journeys : [] }
}

/** A car of his own: the one he picked, or the closest to his level that is free. */
function chooseCar({ rows, facts }: Catalogue, input: PlannerInput, left: number) {
  const costOf = (service: PricedService) => priceLine(service, facts).proposedTotalCents ?? service.priceCents
  const cars = input.transportMode === 'rental' ? rows.filter((s) => s.type === 'transport' && s.details?.car && costOf(s) <= left) : []
  const picked = cars.find((s) => s.id === input.carServiceId)
  const car = picked ?? cars.sort((a, b) => levelGap(a, input.level) - levelGap(b, input.level) || costOf(a) - costOf(b))[0]
  const messages: string[] = []
  if (car && input.carServiceId && !picked) messages.push('The car you chose is not free for your dates, group or budget, so we suggest another one.')
  if (!car && input.transportMode === 'rental') messages.push('No rental car is free for your dates, group and budget, so a driver takes you instead.')
  return { car, picked, messages }
}

const NO_CHEF = 'No private chef is free for your stay, dates and group, so none is in your plan yet.'
const FEW_CHEFS = 'A private chef is not available every evening within your plan, so some evenings are without one.'

const NO_ROAD = 'No driver is available between two of your cities, so that journey is not priced in your plan yet.'

/**
 * The whole trip. One city is planned as it is; several are planned one after the other, each with its
 * own stay, days and share of the budget, and a priced ride from one to the next.
 */
export async function generatePlan(asked: PlannerInput) {
  const legs = tripLegs(asked)
  const far = await endsOf(asked)
  const planned = withTickets(tripJourneys(asked, far), asked.startDate)
  const input: PlannerInput = { ...asked, journeys: planned }
  /** The city of the chef he picked: for a single dinner, nobody else is looked for elsewhere. */
  const [pickedChef] = asked.chef?.evenings === 'one' && asked.chef.serviceId && legs.length > 1 ? await db.select({ city: services.city }).from(services).where(eq(services.id, asked.chef.serviceId)).limit(1) : []
  const ends = { first: planned.find((one) => one.day === 0), last: far?.last ? planned.find((one) => one.day === asked.nights) : undefined }
  const rented = carPeriod(input.nights, input.carDays)
  /** Without a car after all, a driver takes the roads he meant to drive. */
  const settled = (car: boolean): Journey[] => planned.map((one) => (one.mode === 'rental' && !car ? { ...one, mode: 'driver' } : one))
  const trips = dayTrips(asked)
  if (legs.length === 1 && trips.length === 0) {
    const city = legs[0]!.city
    const whole = await planLeg({ ...input, city, arrivalTime: await landingAt(ends.first, input.arrivalTime) }, { first: true, last: true, ends, rented })
    return { ...whole, journeys: settled(whole.drafts.some((item) => item.car)) }
  }
  const auto = input.budgetMode === 'auto'
  let left = auto ? Number.MAX_SAFE_INTEGER : (input.budgetCents ?? 0)
  const messages: string[] = []
  const drafts: DraftItem[] = []
  const inputOf = (leg: TripLeg): PlannerInput => ({ ...input, city: leg.city, startDate: addDaysIso(input.startDate, leg.from), nights: leg.nights })
  const draft = (service: PricedService, facts: TripFacts, dayIndex: number) => {
    const { quantity, unitPriceCents, proposedTotalCents } = priceLine(service, facts)
    const amount = proposedTotalCents ?? service.priceCents
    left -= amount
    drafts.push({ serviceId: service.id, partnerId: service.partnerId, dayIndex, quantity, unitPriceCents: unitPriceCents ?? service.priceCents, proposedTotalCents: amount, kind: service.type, title: service.title, roadKm: roadKmOf(service, facts) })
  }

  // One car, from the city he is in on the day he picks it up.
  let car: PricedService | null = null
  if (input.transportMode === 'rental') {
    const garage = await loadCatalogue({ ...input, city: carCity(input, far), startDate: addDaysIso(input.startDate, rented.from), nights: rented.to - rented.from })
    const choice = chooseCar(garage, input, left)
    messages.push(...choice.messages)
    car = choice.car ?? null
    if (car) draft(car, garage.facts, rented.from)
  }
  const journeys = settled(car !== null)
  const roadTo = (leg: TripLeg) => journeys.find((one) => one.day === leg.from && one.to === leg.city)

  /** The driver closest to his level who goes this far. */
  const drive = ({ rows, facts }: Catalogue, km: number | null, day: number) => {
    const there: TripFacts = { ...facts, km, kmBack: undefined, clock: null }
    const costOf = (service: PricedService) => priceLine(service, there).proposedTotalCents ?? service.priceCents
    const driver = rows
      .filter((s) => s.details?.ride === 'fare' && facts.tariffs.has(s.partnerId) && costOf(s) <= left)
      .sort((a, b) => levelGap(a, input.level) - levelGap(b, input.level) || costOf(a) - costOf(b))[0]
    if (driver && km !== null) draft(driver, there, day)
    else messages.push(NO_ROAD)
  }
  // The rides between the cities come first: no stay or activity may spend their money.
  const roads = await Promise.all(legs.map((leg, i) => (i === 0 ? null : roadBetween(legs[i - 1]!.city, leg.city))))
  for (const [i, leg] of legs.entries()) {
    const km = roads[i]
    if (i === 0 || roadTo(leg)?.mode !== 'driver') continue
    drive(await loadCatalogue(inputOf(legs[i - 1]!)), km ?? null, leg.from)
  }
  // A day trip with a driver is one booking there and back.
  for (const { city, day, base } of trips) {
    const ways = journeys.filter((one) => one.day === day && one.mode === 'driver').length
    if (ways === 0) continue
    const km = await roadBetween(base, city)
    drive(await loadCatalogue(inputOf(legOn(legs, day))), km === null ? null : km * ways, day)
  }
  const visits = await Promise.all(trips.map(async (trip) => ({ ...trip, input: { ...inputOf(legOn(legs, trip.day)), city: trip.city, startDate: addDaysIso(input.startDate, trip.day), nights: 1 } as PlannerInput })))
  const offeredThere = await Promise.all(visits.map(async (one) => new Set((await loadCatalogue(one.input)).rows.map((row) => row.id))))
  /** What he picked himself for a day trip, and is in that city. */
  const isAway = ({ day, serviceId }: { day: number; serviceId: string }) => visits.some((one, i) => one.day === day && offeredThere[i]!.has(serviceId))

  let nightsLeft = input.nights
  for (const [i, leg] of legs.entries()) {
    /** His choices come in the order of `cities`, day trips included. */
    const at = Math.max(0, input.cities.indexOf(leg.city))
    const last = i === legs.length - 1
    // The days out keep a part of the money for what he does there.
    const share = auto ? undefined : Math.max(0, Math.floor(((left * leg.nights) / nightsLeft) * (1 - Math.min(0.4, trips.length * 0.12))))
    const part = await planLeg(
      {
        ...inputOf(leg),
        budgetCents: share,
        // A single dinner is had once, in the first city where it can be.
        chef: input.chef?.evenings === 'one' && (drafts.some((item) => item.chef) || (pickedChef && legs.some((one) => one.city === pickedChef.city) && pickedChef.city !== leg.city)) ? undefined : input.chef,
        stayMode: input.cityBooked ? ((input.cityBooked[at] ?? null) === null ? 'recommend' : 'booked') : input.stayMode,
        stayServiceId: input.cityStays?.[at] ?? (i === 0 ? input.stayServiceId : undefined),
        arrivalTime: i === 0 ? await landingAt(ends.first, input.arrivalTime) : fillsDay(roadTo(leg)!, roads[i] ?? null) ? 'evening' : 'afternoon',
        dayPicks: input.dayPicks?.filter((one) => one.day >= leg.from && (one.day < leg.from + leg.nights || last) && !isAway(one)).map((one) => ({ ...one, day: one.day - leg.from })),
      },
      { first: i === 0, last, car, ends, rented: { from: rented.from - leg.from, to: rented.to - leg.from }, away: new Set(trips.map((one) => one.day - leg.from)) },
    )
    drafts.push(...part.drafts.map((item) => ({ ...item, dayIndex: item.dayIndex + leg.from })))
    messages.push(...part.messages)
    left -= part.totals.totalCents
    nightsLeft -= leg.nights
  }
  for (const [i, { day, input: there }] of visits.entries()) {
    const part = await planLeg(
      {
        ...there,
        chef: undefined,
        budgetCents: auto ? undefined : Math.max(0, Math.floor(left / (visits.length - i))),
        stayMode: 'booked',
        stayServiceId: undefined,
        arrivalTime: 'morning',
        dayPicks: input.dayPicks?.filter((one) => one.day === day && isAway(one)).map((one) => ({ ...one, day: 0 })),
      },
      { first: false, last: false, car, ends: {}, rented: { from: rented.from - day, to: rented.to - day }, trip: true },
    )
    drafts.push(...part.drafts.map((item) => ({ ...item, dayIndex: day })))
    messages.push(...part.messages)
    left -= part.totals.totalCents
  }

  const cooked = drafts.some((item) => item.chef)
  const said = [...new Set(messages.filter((one) => one !== NO_CHEF))]
  if (messages.includes(NO_CHEF) && !(cooked && input.chef?.evenings === 'one')) said.push(cooked ? FEW_CHEFS : NO_CHEF)
  const lines = drafts.map((item) => ({ kind: item.kind, amount: item.proposedTotalCents }))
  const budgetCents = auto ? computeTotals(lines, 0).totalCents : (input.budgetCents ?? 0)
  return { drafts, nights: input.nights, journeys, totals: computeTotals(lines, budgetCents, [], said), messages: said, publicToken: randomBytes(16).toString('hex') }
}

const roadKmOf = (service: ServiceRow, facts: TripFacts, going?: 'there' | 'back') => {
  const km = rideKm(facts, going)
  return service.details?.ride === 'fare' && km !== null && facts.tariffs.has(service.partnerId) ? Math.round(km) : null
}

/** The part of a trip spent in one city. `car` is what he drives when that was settled for the whole trip. */
type LegRole = {
  first: boolean
  last: boolean
  car?: PricedService | null
  /** The roads from and to an airport too far for a transfer. */
  ends: { first?: Journey; last?: Journey }
  /** The days he has the car, counted from the first day of this part. */
  rented: CarDays
  /** Days he spends in another city, and comes back from in the evening. */
  away?: Set<number>
  /** One of those days: no bed, no evening, only what there is to do. */
  trip?: boolean
}

/** What is left of the arrival day when the road from the airport is a journey of its own. */
async function landingAt<T extends PlannerInput['arrivalTime']>(road: Journey | undefined, landing: T): Promise<T | 'evening'> {
  return road && fillsDay(road, await roadBetween(road.from, road.to)) ? 'evening' : landing
}

/**
 * Builds a day-by-day plan from the catalogue: stay, airport transfers both ways, then activities.
 * Every day gets one activity before any day gets a second one, so a trip is never front-loaded.
 */
async function planLeg(input: PlannerInput, role: LegRole) {
  const messages: string[] = []
  const { rows, facts, busy } = await loadCatalogue(input)
  const ofType = (type: ServiceType) => rows.filter((service) => service.type === type)

  // The 15% fee is part of the traveller's budget, so everything is chosen against the amount before the fee.
  // In automatic mode nothing is capped: the level and the pace decide, and the total becomes the budget.
  const auto = input.budgetMode === 'auto'
  let left = auto ? Number.MAX_SAFE_INTEGER : Math.floor((input.budgetCents ?? 0) / (1 + SERVICE_FEE_RATE))
  const chosen: PricedService[] = []
  const drafts: DraftItem[] = []
  const lineOf = (service: PricedService, going?: 'there' | 'back') => priceLine(service, facts, going)
  const costOf = (service: PricedService, going?: 'there' | 'back') => lineOf(service, going).proposedTotalCents ?? service.priceCents
  const add = (service: PricedService, dayIndex: number, going?: 'there' | 'back', on = facts) => {
    const { quantity, unitPriceCents, proposedTotalCents } = priceLine(service, on, going)
    const amount = proposedTotalCents ?? service.priceCents
    drafts.push({
      serviceId: service.id,
      partnerId: service.partnerId,
      dayIndex,
      quantity,
      unitPriceCents: unitPriceCents ?? service.priceCents,
      proposedTotalCents: amount,
      kind: service.type,
      title: service.title,
      roadKm: roadKmOf(service, facts, going),
      car: Boolean(service.details?.car),
      chef: isChef(service),
    })
    left -= amount
    chosen.push(service)
  }

  // Stay: skipped when the traveller already booked one.
  let nights = input.nights
  let stay: PricedService | undefined
  let picked: PricedService | undefined
  if (input.stayMode === 'recommend') {
    const stayCost = (s: PricedService) => costOf(s)
    // Only stays that accept the trip exactly as asked: a minimum stay never lengthens the trip.
    const affordable = ofType('stay').filter((s) => stayCost(s) <= left && s.minNights <= input.nights)
    // Right kind first, then stays that leave money for activities, then the wanted level, then the price.
    const comfortable = left * STAY_BUDGET_SHARE
    // Keep the stay inside its share of the budget, so the days still have something to spend.
    const insideShare = affordable.filter((s) => stayCost(s) <= Math.max(comfortable, left * 0.25))
    const kindGap = (s: PricedService) => Number(input.stayKind !== undefined && s.stayKind !== input.stayKind)
    // A stay without a level comes after the ones at the level he asked for, as in the suggestions he reads.
    const stayGap = (s: PricedService) => (s.level === null ? 0.5 : levelGap(s, input.level))
    picked = affordable.find((s) => s.id === input.stayServiceId)
    stay = picked ?? [...(insideShare.length > 0 ? insideShare : affordable)].sort((a, b) => {
      const overA = Number(stayCost(a) > comfortable)
      const overB = Number(stayCost(b) > comfortable)
      return (
        kindGap(a) - kindGap(b) ||
        overA - overB ||
        (overA ? 0 : stayGap(a) - stayGap(b)) ||
        a.priceCents - b.priceCents
      )
    })[0]
    if (stay) {
      nights = input.nights
      facts.nights = nights
      add(stay, 0)
      // The road is known better once the place is.
      facts.km = (await roadFromAirport(input.arrivalAirport, input.city, stay)) ?? facts.km
      if (facts.kmBack !== undefined) facts.kmBack = (await roadFromAirport(homeAirport(input), input.city, stay)) ?? facts.kmBack
      if (input.stayServiceId && !picked) {
        messages.push('The stay you chose does not fit your dates, group or budget, so we suggest another one.')
      } else if (!picked && kindGap(stay) > 0) {
        messages.push('No stay of the type you chose fits your group and budget, so we suggest another one.')
      }
    } else if (ofType('stay').length === 0) {
      // Nothing published here yet: this is not about the traveller's budget.
      messages.push('No stay is published here yet, so the plan has no accommodation yet.')
    } else {
      messages.push('No stay in our catalogue fits this budget and group, so the plan has no accommodation yet.')
    }
  }

  // Airport to stay on day one, and back on the last day, when that airport is the city's own.
  const [nearby, nearHome] = await Promise.all([landsNearby(input.arrivalAirport, input.city), landsNearby(homeAirport(input) ?? undefined, input.city)])
  const transport = ofType('transport').filter((s) => !s.details?.car)
  const { rented } = role
  const garage = role.car === undefined && input.transportMode === 'rental' ? await loadCatalogue({ ...input, startDate: addDaysIso(input.startDate, rented.from), nights: rented.to - rented.from }) : { rows, facts, busy }
  const choice = role.car === undefined ? chooseCar(garage, input, left) : { car: role.car ?? undefined, picked: undefined, messages: [] }
  const { car, picked: pickedCar } = choice
  if (car && role.car === undefined) add(car, rented.from, 'there', garage.facts)
  messages.push(...choice.messages)
  const driven = input.transportMode === 'driver' || (input.transportMode === 'rental' && !car)
  /** Whether his own car stands at the door that day. */
  const hasCar = (day: number) => car !== undefined && day >= rented.from && day <= rented.to
  /** A driver takes him from or to the airport: always with a driver, and on days without his car. */
  const wantsRide = (end: 'first' | 'last') => {
    if (!role[end]) return false
    const mode = role.ends[end]?.mode
    if (mode) return mode === 'driver' || (mode === 'rental' && !car)
    // What he chose for the airport itself; a car he did not get after all leaves it to a driver.
    const own = input.airportRides?.[end === 'first' ? 'in' : 'out']
    if (own === 'driver' || own === 'own') return own === 'driver'
    return driven || (input.transportMode === 'rental' && !hasCar(end === 'first' ? 0 : nights))
  }
  const there = wantsRide('first')
  const back = wantsRide('last')
  const transfersFor = (near: boolean) => transport
    // A driver who is paid by the kilometre also goes to the airport of another city.
    .filter((s) => s.details?.ride === 'fare' || (near && !s.details?.ride && /transfer|airport/i.test(`${s.title} ${s.description ?? ''}`)))
    .sort((a, b) => levelGap(a, input.level) - levelGap(b, input.level) || costOf(a) - costOf(b))
  // Best level that fits both ways within a quarter of what is left, otherwise the cheapest.
  const best = (list: PricedService[], going: 'there' | 'back') => list.find((s) => costOf(s, going) * 2 <= left * 0.25) ?? [...list].sort((a, b) => costOf(a, going) - costOf(b, going))[0]
  const outward = transfersFor(nearby)
  const homeward = transfersFor(nearHome)
  const transfers = [...new Set([...outward, ...homeward])]
  const transfer = there ? best(outward, 'there') : undefined
  const canArrive = transfer !== undefined && costOf(transfer) <= left
  if (transfer && canArrive) add(transfer, 0)
  // The same driver brings him back, when he goes to that airport.
  const rideHome = back ? (transfer && homeward.includes(transfer) ? transfer : best(homeward, 'back')) : undefined
  const canLeave = rideHome !== undefined && costOf(rideHome, 'back') <= left
  if (rideHome && canLeave) add(rideHome, nights, 'back')
  if (!there && !back) {
    // He drives himself, or told us he manages: nothing is missing.
  } else if (there && !nearby && !transfer) messages.push('You land at an airport of another city, so the journey between the two is not in this plan.')
  else if (back && !nearHome && !rideHome) messages.push('You fly home from an airport of another city, so the journey to it is not in this plan.')
  else if ((there && !canArrive) || (back && !canLeave)) messages.push('An airport transfer is missing because none fits your group and budget.')

  // Activities.
  const vehicle = driven ? transport.find((s) => s.unit === 'day' && !transfers.includes(s)) : undefined
  /** Out of town he needs wheels: his own, or a car with a driver. */
  const reach = (day: number) => hasCar(day) || vehicle !== undefined
  const ridesTo = (service: ServiceRow, day: number) => isOutsideCentre(service) && !hasCar(day)
  const interests = new Set<string>(input.interests)
  const requested = input.activities
  const daytimeSlots = input.pace === 'relaxed' ? 1 : 2
  const dayTotal = input.pace === 'full' ? 3 : daytimeSlots
  const days: Array<DayPlan & { daytimeSlots: number; total: number }> = []
  const addDay = (index: number, slots: number, total: number) =>
    days.push({ index, daytime: 0, evening: 0, picks: [], fullDay: false, daytimeSlots: slots, total })
  // The arrival day only has room after landing; the last day is for the way home.
  if (nights > 1 && input.arrivalTime !== 'evening') addDay(0, input.arrivalTime === 'morning' ? 1 : 0, 1)
  // A one-night trip only has its departure day, so keep it light.
  // An early flight home leaves no morning for it.
  if (nights === 1 && role.first && role.last && !(input.departureClock && input.departureClock < '15:00')) addDay(1, 1, 1)
  if (role.trip) addDay(0, daytimeSlots, daytimeSlots)
  for (let index = 1; index < nights; index += 1) if (!role.away?.has(index)) addDay(index, daytimeSlots, dayTotal)

  const used = new Set<string>()
  const usedWords = new Set<string>()
  const interestUses = new Map<string, number>()
  const matches = (service: ServiceRow) => (service.interests ?? []).filter((interest) => interests.has(interest))
  /** Whether the partner takes this group on that day at all. */
  const runsOn = (service: ServiceRow, index: number) => {
    const open = service.details?.weekdays
    if (open?.length && !open.includes(weekdayOf(addDaysIso(input.startDate, index)))) return false
    if ((service.details?.minPeople ?? 0) > input.people) return false
    // Too late to join: every activity says how long before it closes its list.
    return !(service.details?.cutoffHours && Date.parse(`${addDaysIso(input.startDate, index)}T09:00:00Z`) - Date.now() < service.details.cutoffHours * 3_600_000)
  }
  const fits = (service: ServiceRow, day: (typeof days)[number]) => {
    if (day.picks.length >= day.total) return false
    if (!runsOn(service, day.index)) return false
    // After a full-day trip the evening stays free, unless the traveller asked for full days.
    if (isEvening(service)) return !role.trip && day.evening === 0 && (!day.fullDay || input.pace === 'full')
    if (isFullDayTitle(service.title)) return (day.index > 0 || role.trip === true) && day.daytime === 0 && day.daytimeSlots > 0
    return !day.fullDay && day.daytime < day.daytimeSlots
  }

  function bestFor(day: (typeof days)[number], ceiling: number, onlyMatching: boolean): PricedService | undefined {
    const previousWasFull = days.find((other) => other.index === day.index - 1)?.fullDay ?? false
    let best: { service: PricedService; score: number } | undefined
    for (const service of ofType('activity')) {
      // Never a surprise: a chef comes when he asks for one.
      if (isChef(service) || used.has(service.id) || !fits(service, day)) continue
      if (isOutsideCentre(service) && !reach(day.index)) continue
      const cost = costOf(service) + (ridesTo(service, day.index) ? (vehicle?.priceCents ?? 0) : 0)
      if (cost > ceiling) continue
      const matched = matches(service)
      const asked = requested.length > 0 && serviceMatchesRequest(service, requested)
      if (onlyMatching && matched.length === 0 && !asked) continue

      // Interests that have not been served yet weigh most, so the trip covers all of them.
      let score = asked ? 20 : 0
      for (const interest of matched) score += 4 / (1 + (interestUses.get(interest) ?? 0))
      score -= levelGap(service, input.level) * 2
      if (keyWords(service.title).some((word) => usedWords.has(word))) score -= 4
      if (input.level === 'vip' && service.level === 'vip') score += 3
      // At the same level, careful spenders get the cheaper option.
      const perPerson = cost / input.people / 100
      if (input.level === 'essential') score -= perPerson / 25
      else if (input.level === 'comfort') score -= perPerson / 100
      if (isFullDayTitle(service.title) && previousWasFull) score -= 3
      // On the same day prefer places close to each other, otherwise close to the stay.
      const km = kmBetween(service, day.picks[0] ?? stay)
      if (day.index === 0 && !role.trip && km !== null && km > 15) continue
      if (km !== null && !isFullDayTitle(service.title)) score -= Math.min(km, 40) * 0.05
      if (!best || score > best.score) best = { service, score }
    }
    return best?.service
  }

  function place(service: PricedService, day: (typeof days)[number]) {
    add(service, day.index)
    if (ridesTo(service, day.index) && vehicle) add(vehicle, day.index)
    used.add(service.id)
    keyWords(service.title).forEach((word) => usedWords.add(word))
    day.picks.push(service)
    if (isEvening(service)) day.evening += 1
    else day.daytime += 1
    if (isFullDayTitle(service.title)) day.fullDay = true
    for (const interest of matches(service)) interestUses.set(interest, (interestUses.get(interest) ?? 0) + 1)
  }

  /** The chefs who can cook where he sleeps in this city. */
  const chefs = role.trip ? [] : ofType('activity').filter((service) => isChef(service) && (stay ? chefServes(service, stay) : input.stayMode === 'booked' && chefServes(service, null)))
  const cooksOn = (chef: ServiceRow, day: number) => runsOn(chef, day) && !busy.get(chef.partnerId)?.has(addDaysIso(input.startDate, day))
  if (input.chef && !input.dayPicks) {
    const { evenings, serviceId } = input.chef
    const nightsIn = Array.from({ length: nights }, (_, index) => index).filter((index) => index > 0 || input.arrivalTime !== 'evening')
    // A single dinner is better after a first night's rest.
    const wanted = evenings === 'all' ? nightsIn : [...nightsIn.filter((index) => index > 0), ...nightsIn.filter((index) => index === 0)]
    // The one he picked, then the chef of his own house, then his level and the price.
    const ranked = [...chefs].sort(
      (a, b) => Number(b.id === serviceId) - Number(a.id === serviceId) || Number(isHouseChef(b)) - Number(isHouseChef(a)) || levelGap(a, input.level) - levelGap(b, input.level) || costOf(a) - costOf(b),
    )
    let dinners = 0
    const cook = (chef: PricedService, index: number) => {
      add(chef, index)
      dinners += 1
      const day = days.find((one) => one.index === index)
      if (day) day.evening += 1
    }
    if (evenings === 'one') {
      for (const chef of ranked) {
        const index = costOf(chef) <= left ? wanted.find((one) => cooksOn(chef, one)) : undefined
        if (index === undefined) continue
        cook(chef, index)
        break
      }
    } else
      for (const index of wanted) {
        const chef = ranked.find((one) => costOf(one) <= left && cooksOn(one, index))
        if (chef) cook(chef, index)
      }
    if (dinners === 0) messages.push(NO_CHEF)
    else if (evenings === 'all' && dinners < wanted.length) messages.push(FEW_CHEFS)
  }

  if (input.dayPicks) {
    // He arranged the days himself: exactly these, on these days, even above his budget.
    const offered = new Map(ofType('activity').filter((service) => !isChef(service) || chefs.includes(service)).map((service) => [service.id, service]))
    const driving = new Set<number>()
    let lost = false
    for (const { day, serviceId } of [...input.dayPicks].sort((a, b) => a.day - b.day)) {
      const service = offered.get(serviceId)
      const reachable = day <= nights && !(day === 0 && input.arrivalTime === 'evening')
      // The same chef can come on several evenings.
      const key = service && isChef(service) ? `${day}:${serviceId}` : serviceId
      if (!service || !reachable || used.has(key) || !(isChef(service) ? day < nights && cooksOn(service, day) : runsOn(service, day))) {
        lost = true
        continue
      }
      add(service, day)
      used.add(key)
      // One car with a driver covers the whole day.
      if (!isChef(service) && ridesTo(service, day) && vehicle && !driving.has(day)) {
        add(vehicle, day)
        driving.add(day)
      }
    }
    if (lost) messages.push('An activity you chose is not available on that day any more, so it is not in your plan.')
  } else {
    const anyInterest = interests.size === 0 && requested.length === 0
    let outsideInterests = false
    // First round: one activity per day, each day limited to 1.5 times its share of what is left.
    const fullDaysFirst = [...days].sort((a, b) => Number(a.index === 0) - Number(b.index === 0))
    fullDaysFirst.forEach((day, position) => {
      const waiting = fullDaysFirst.length - position
      const share = waiting > 1 ? Math.floor((left / waiting) * 1.5) : left
      let service = bestFor(day, share, !anyInterest)
      if (!service && !anyInterest && (day.index > 0 || role.trip)) {
        service = bestFor(day, share, false)
        if (service) outsideInterests = true
      }
      if (service) place(service, day)
    })
    // Next rounds: fill the remaining slots with matching activities only.
    for (let round = 2; round <= dayTotal; round += 1) {
      for (const day of days) {
        if (day.picks.length !== round - 1) continue
        const service = bestFor(day, left, !anyInterest)
        if (service) place(service, day)
      }
    }

    if (outsideInterests) messages.push('Some activities are outside your interests. We added them so no day stays empty.')
    if (days.some((day) => (day.index > 0 || role.trip) && day.picks.length === 0)) {
      messages.push('Some days are free: nothing else in the catalogue fits your group and budget.')
    }
  }

  if (chosen.some((service) => service !== picked && service !== pickedCar && !(input.dayPicks && service.type === 'activity') && levelGap(service, input.level) > 0)) {
    messages.push('Some services are from another level: the one you chose has no option there for your group or budget.')
  }

  const lines = drafts.map((item) => ({ kind: item.kind, amount: item.proposedTotalCents }))
  const budgetCents = auto ? computeTotals(lines, 0).totalCents : (input.budgetCents ?? 0)
  const totals = computeTotals(lines, budgetCents, [], messages)
  return { drafts, nights, totals, messages, publicToken: randomBytes(16).toString('hex') }
}

/** The whole plan as it would be built, without saving anything: he reads it before he says who he is. */
export async function previewPlan(input: PreviewPlanInput): Promise<PlanPreviewDto> {
  const { drafts, nights, totals, messages, journeys } = await generatePlan(input)
  const ids = [...new Set(drafts.map((item) => item.serviceId))]
  const rows = ids.length > 0 ? await db.select({ service: services, partner: partners }).from(services).innerJoin(partners, eq(services.partnerId, partners.id)).where(inArray(services.id, ids)) : []
  const byId = new Map(rows.map(({ service, partner }) => [service.id, serializeOffer(service, partner)]))
  // The plan he approves here is the plan the create call saves: this token carries that allocation,
  // signed, so the traveller does not get a different plan from the one he read on step 8.
  const previewToken = signPayload(
    JSON.stringify({
      v: 1,
      at: Date.now(),
      key: allocationKey(input),
      nights,
      messages,
      journeys,
      drafts: drafts.map((item) => [item.serviceId, item.partnerId, item.dayIndex, item.quantity, item.unitPriceCents, item.proposedTotalCents]),
    }),
  )
  return {
    nights,
    previewToken,
    journeys,
    totals,
    items: drafts.map((item, index) => ({
      id: `${index}`,
      dayIndex: item.dayIndex,
      quantity: item.quantity,
      unitPriceCents: item.unitPriceCents,
      proposedTotalCents: item.proposedTotalCents,
      roadKm: item.roadKm ?? null,
      service: byId.get(item.serviceId) ?? null,
    })),
  }
}

/**
 * Price of the same trip at each level, without saving anything. The three levels are three
 * allocations, but they read the catalogue once: the rows, their availability and the road from the
 * airport are the same for all three.
 */
export async function estimatePlan(input: EstimatePlanInput): Promise<PlanEstimateDto> {
  const totals = await Promise.all(
    LEVELS.map(async (level) => (await generatePlan({ ...input, level, budgetMode: 'auto' })).totals.totalCents),
  )
  return { essential: totals[0]!, comfort: totals[1]!, vip: totals[2]! }
}

export async function createPlan(input: CreatePlanInput, ownerId: string | null = null) {
  // The plan he read on step 8 when the preview came with it and still holds, otherwise a fresh one.
  const pinned = await pinnedPlan(input)
  const generated = pinned
    ? {
        drafts: pinned.drafts,
        nights: pinned.nights,
        journeys: pinned.journeys,
        messages: pinned.messages,
        publicToken: randomBytes(16).toString('hex'),
        totals: computeTotals(
          pinned.drafts.map((item) => ({ kind: item.kind, amount: item.proposedTotalCents })),
          input.budgetMode === 'auto' ? computeTotals(pinned.drafts.map((item) => ({ kind: item.kind, amount: item.proposedTotalCents })), 0).totalCents : (input.budgetCents ?? 0),
          [],
          pinned.messages,
        ),
      }
    : await generatePlan(input)

  return db.transaction(async (tx) => {
    const planId = randomUUID()
    await tx.insert(plans).values({
      id: planId,
      userId: ownerId,
      publicToken: generated.publicToken,
      travellerName: input.travellerName,
      travellerContact: input.travellerContact,
      whatsapp: input.whatsapp?.trim() ? input.whatsapp.trim() : null,
      city: input.city,
      // The list as sent, or just the one city when an older client sends no list.
      cities: input.cities.length > 0 ? input.cities : [input.city],
      cityNights: tripLegs(input).length > 1 || dayTrips(input).length > 0 ? (input.cityNights ?? null) : null,
      cityBooked: tripLegs(input).length > 1 ? (input.cityBooked ?? null) : null,
      startDate: input.startDate,
      nights: generated.nights,
      people: input.people,
      children: input.children,
      activities: input.activities,
      budgetCents: generated.totals.budgetCents,
      budgetMode: input.budgetMode,
      level: input.level,
      arrivalAirport: input.arrivalAirport ?? null,
      departureAirport: input.departureAirport && input.departureAirport !== input.arrivalAirport ? input.departureAirport : null,
      arrivalClock: input.arrivalClock ?? null,
      flightNumber: input.flightNumber ? input.flightNumber.toUpperCase() : null,
      returnFlightNumber: input.returnFlightNumber ? input.returnFlightNumber.toUpperCase() : null,
      departureClock: input.departureClock ?? null,
      childAges: input.childAges.slice(0, input.children),
      driverAge: input.transportMode === 'rental' ? (input.driverAge ?? null) : null,
      notes: input.notes || null,
      interests: input.interests,
      stayMode: input.stayMode,
      transportMode: input.transportMode,
      carDays: input.transportMode === 'rental' ? (input.carDays ?? null) : null,
      journeys: generated.journeys.length > 0 ? generated.journeys.map(({ from, to, mode, day, ticket }) => ({ from, to, mode, ...(ticket ? { ticket } : {}), ...(dayTrips(input).some((one) => one.day === day) ? { day } : {}) })) : null,
      stayName: input.stayMode === 'booked' ? input.stayName || null : null,
      locale: input.locale,
      status: 'planned',
    })

    if (generated.drafts.length > 0) {
      await tx.insert(planItems).values(
        generated.drafts.map((item) => ({
          planId,
          serviceId: item.serviceId,
          partnerId: item.partnerId,
          dayIndex: item.dayIndex,
          quantity: item.quantity,
          unitPriceCents: item.unitPriceCents,
          proposedTotalCents: item.proposedTotalCents,
          status: 'proposed' as const,
        })),
      )
    }

    await tx.insert(events).values({
      planId,
      type: 'plan_created',
      payload: {
        messages: generated.messages,
        catalogueOnly: true,
        // true when the plan saved is the allocation the traveller approved on step 8.
        pinned: pinned !== null,
      },
    })

    const inserted = await tx.select().from(plans).where(eq(plans.id, planId)).limit(1)
    return inserted[0]!
  })
}

export async function getPlanRow(id: string): Promise<PlanRow | undefined> {
  const rows = await db.select().from(plans).where(eq(plans.id, id)).limit(1)
  return rows[0]
}

export async function getItemsWithServices(planId: string) {
  return db
    .select({ item: planItems, service: services })
    .from(planItems)
    .innerJoin(services, eq(planItems.serviceId, services.id))
    .where(eq(planItems.planId, planId))
    .orderBy(planItems.dayIndex, services.priceCents)
}

export async function getEvents(planId: string) {
  return db.select().from(events).where(eq(events.planId, planId)).orderBy(events.createdAt)
}

export async function addEvent(planId: string, type: string, payload: Record<string, unknown>) {
  await db.insert(events).values({ planId, type, payload })
}

export async function recomputePlanStatus(planId: string): Promise<void> {
  const plan = await getPlanRow(planId)
  if (!plan || ['cancelled', 'expired', 'draft'].includes(plan.status)) return

  const items = await db.select().from(planItems).where(eq(planItems.planId, planId))
  if (items.length === 0) {
    await db.update(plans).set({ status: 'planned' }).where(eq(plans.id, planId))
    return
  }

  const accepted = items.filter((item) => item.status === 'accepted').length
  const nextStatus =
    accepted === items.length
      ? 'confirmed'
      : accepted > 0
        ? 'partially_confirmed'
        : items.some((item) => item.status === 'sent')
          ? 'sent'
          : 'planned'
  await db.update(plans).set({ status: nextStatus }).where(eq(plans.id, planId))
}

/** Today on Morocco's calendar, where the trip happens. */
export const moroccoToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(new Date())

/**
 * Applies the traveller's edits: swap, move, remove, add, and new dates or group size.
 * All or nothing. Returns why it was refused, or null when it is saved.
 * What a partner is answering or has accepted is never changed behind their back.
 */
export async function updatePlan(plan: PlanRow, input: UpdatePlanInput): Promise<string | null> {
  if (plan.status === 'cancelled') return 'This trip is cancelled.'
  const nights = input.nights ?? plan.nights
  const people = input.people ?? plan.people
  // Fewer people than before: the children among them can never be everyone.
  const children = Math.min(input.children ?? plan.children, people - 1)
  const startDate = input.startDate ?? plan.startDate
  const reshaped = nights !== plan.nights || people !== plan.people || children !== plan.children || startDate !== plan.startDate
  if (startDate !== plan.startDate && startDate < moroccoToday()) return 'Choose a start date for your trip.'

  const current = await db.select().from(planItems).where(eq(planItems.planId, plan.id))
  const locked = (item: PlanItemRow) => item.status === 'sent' || item.status === 'accepted'
  if (reshaped && current.some(locked)) return 'Partners already have these dates, so they cannot change here.'

  const wanted = input.items ? new Map(input.items.map((item) => [item.id, item])) : null
  if (input.items?.some((item) => !current.some((row) => row.id === item.id))) return 'This trip has changed. Reload the page and try again.'

  const ids = [...new Set([...current.map((row) => row.serviceId), ...(input.items ?? []).map((row) => row.serviceId), ...(input.addItems ?? []).map((row) => row.serviceId)])]
  const rows = ids.length > 0 ? await db.select().from(services).where(inArray(services.id, ids)) : []
  const byId = new Map(rows.map((row) => [row.id, row]))
  const bed = rows.find((row) => row.type === 'stay')
  const before = tripLegs(plan)
  const outBefore = dayTrips(plan)
  const split = before.length > 1 || outBefore.length > 0
  const cityNights = split && nights !== plan.nights ? stretchNights(plan.cityNights!, nights) : (plan.cityNights ?? null)
  if (split && !cityNights) return 'Each city needs at least one night. Choose a longer trip.'
  const carDays = stretchCarDays(plan.carDays, plan.nights, nights)
  const trip = { ...plan, startDate, nights, people, cityNights, carDays }
  const legs = tripLegs(trip)
  const out = dayTrips(trip)
  const facts = await factsOf(trip, rows, bed)
  const line = async (service: ServiceRow, dayIndex: number): Promise<PriceLine & { serviceId: string; partnerId: string }> => ({
    serviceId: service.id,
    partnerId: service.partnerId,
    ...priceLine(service, await factsAt(trip, facts, service, dayIndex, rows), dayIndex === nights ? 'back' : 'there'),
  })
  const tooSmall = (service: ServiceRow) => service.capacity !== null && service.capacity < people
  const isThere = (service: ServiceRow, dayIndex: number) => citiesOn(legs, dayIndex, out).includes(service.city)
  const bookableHere = (service: ServiceRow | undefined, dayIndex: number): service is ServiceRow => Boolean(service?.active && isThere(service, dayIndex))
  const GONE = 'This is no longer available. Choose something else.'
  const FULL = 'Something in this trip is too small for your group. Swap it first.'

  const drop: string[] = []
  const change: { id: string; set: Partial<typeof planItems.$inferInsert> }[] = []
  for (const item of current) {
    const ask = wanted?.get(item.id)
    const was = byId.get(item.serviceId)
    if (wanted && !ask) {
      if (locked(item)) return 'A partner already has this booking, so it cannot change here.'
      drop.push(item.id)
      continue
    }
    const service = ask ? byId.get(ask.serviceId) : was
    if (!service) return GONE
    const swapped = service.id !== item.serviceId
    let dayIndex = ask?.dayIndex ?? item.dayIndex
    if (ask?.dayIndex === undefined && nights !== plan.nights) {
      // The ride home follows the last day; activities on days that no longer exist come off.
      const leg = before.findIndex((one) => one.from > 0 && one.from === item.dayIndex)
      if (service.details?.car) dayIndex = carPeriod(nights, carDays).from
      else if (service.type === 'transport' && item.dayIndex === plan.nights) dayIndex = nights
      // A stay and the ride to it follow the day he reaches that city.
      else if (leg > 0 && service.type !== 'activity') dayIndex = legs[leg]!.from
      else if (service.type !== 'stay' && nights < plan.nights && item.dayIndex >= nights) {
        drop.push(item.id)
        continue
      } else if (service.type === 'transport' && outBefore.some((one) => one.day === item.dayIndex) && !out.some((one) => one.day === item.dayIndex && outBefore.some((was) => was.day === one.day && was.city === one.city))) {
        // The ride of a day trip that is not made any more.
        drop.push(item.id)
        continue
      } else if (split && service.type === 'activity' && !isThere(service, dayIndex)) {
        drop.push(item.id)
        continue
      }
    }
    if (dayIndex > nights) return 'This trip has changed. Reload the page and try again.'
    const moved = dayIndex !== item.dayIndex
    if (locked(item)) {
      if (swapped || moved) return 'A partner already has this booking, so it cannot change here.'
      continue
    }
    if (swapped && !bookableHere(service, dayIndex)) return GONE
    if (moved && split && !isThere(service, dayIndex)) return 'You are in another city that day. Choose another one.'
    if ((swapped || people !== plan.people) && tooSmall(service)) return FULL
    if (!swapped && !moved && !reshaped) continue
    const fresh = await line(service, dayIndex)
    // Other nights can have other prices, even when their number stays the same.
    const resized = fresh.quantity !== item.quantity || (service.type === 'stay' && (moved || startDate !== plan.startDate))
    change.push({
      id: item.id,
      set: {
        dayIndex,
        ...(swapped || resized ? fresh : {}),
        // A new choice is a new question for its partner.
        ...(swapped ? { status: 'proposed' as const, confirmedPriceCents: null, declineReason: null, sentAt: null, answeredAt: null } : {}),
      },
    })
  }

  const extra: (typeof planItems.$inferInsert)[] = []
  for (const ask of input.addItems ?? []) {
    const service = byId.get(ask.serviceId)
    if (!bookableHere(service, ask.dayIndex)) return GONE
    if (tooSmall(service)) return FULL
    if (ask.dayIndex > nights) return 'This trip has changed. Reload the page and try again.'
    extra.push({ planId: plan.id, dayIndex: ask.dayIndex, status: 'proposed', ...(await line(service, ask.dayIndex)) })
  }

  // A chef cooks where he sleeps: the one of a house leaves with it.
  const kept = current.filter((item) => !drop.includes(item.id)).map((item) => {
    const next = change.find((one) => one.id === item.id)?.set
    return { id: item.id as string | null, open: !['declined', 'expired'].includes(next?.status ?? item.status), held: locked(item), asked: Boolean(next?.serviceId && next.serviceId !== item.serviceId), service: byId.get(next?.serviceId ?? item.serviceId) }
  })
  const after = [...kept, ...extra.map((one) => ({ id: null, open: true, held: false, asked: true, service: byId.get(one.serviceId) }))]
  for (const one of after) {
    if (!one.open || !one.service || !isChef(one.service)) continue
    const place = after.find((other) => other.open && other.service?.type === 'stay' && other.service.city === one.service!.city)?.service
    if (chefServes(one.service, place)) continue
    if (one.asked) return 'This chef does not cook at your stay. Choose another one.'
    if (!one.held && one.id) drop.push(one.id)
  }

  await db.transaction(async (tx) => {
    if (reshaped || input.budgetCents) {
      await tx.update(plans).set({ startDate, nights, cityNights, carDays, people, children, ...(children !== plan.children ? { childAges: null } : {}), budgetCents: input.budgetCents ?? plan.budgetCents }).where(eq(plans.id, plan.id))
    }
    if (drop.length > 0) await tx.delete(planItems).where(inArray(planItems.id, drop))
    for (const one of change) await tx.update(planItems).set(one.set).where(eq(planItems.id, one.id))
    if (extra.length > 0) await tx.insert(planItems).values(extra)
  })
  return null
}

/** Cancels a plan, closes every item that is not answered yet, and tells everyone who counted on it. */
export async function cancelPlan(id: string, by: 'traveller' | 'Safar'): Promise<void> {
  const [cancelled] = await db.update(plans).set({ status: 'cancelled' }).where(and(eq(plans.id, id), ne(plans.status, 'cancelled')))
  if (!cancelled.affectedRows) return
  const asked = await askedPartners(id)
  const open = await db.select().from(planItems).where(and(eq(planItems.planId, id), inArray(planItems.status, ['sent', 'accepted'])))
  // What still waits in line about this trip is out of date: a request that never left is not made.
  await db.delete(whatsappOutbox).where(and(eq(whatsappOutbox.planId, id), eq(whatsappOutbox.status, 'pending')))
  await db
    .update(planItems)
    .set({ status: 'declined', declineReason: `Plan cancelled by ${by}`, answeredAt: new Date() })
    .where(and(eq(planItems.planId, id), inArray(planItems.status, ['proposed', 'sent'])))
  await addEvent(id, 'plan_cancelled', {})
  const counted = open.filter((item) => item.status === 'accepted' || asked.has(item.partnerId)).map((item) => item.id)
  void tellPartners(counted, 'cancelled')
  void notifyPlanCancelled(id, by === 'Safar', counted.length > 0)
}

export async function proposeReplacement(item: PlanItemRow): Promise<PlanItemRow | null> {
  const plan = await getPlanRow(item.planId)
  if (!plan || plan.status === 'cancelled') return null

  const current = await db.select().from(services).where(eq(services.id, item.serviceId)).limit(1)
  const currentService = current[0]
  if (!currentService) return null

  const candidates = await db
    .select()
    .from(services)
    .where(
      and(
        eq(services.active, true),
        eq(services.city, currentService.city),
        eq(services.type, currentService.type),
        ne(services.id, currentService.id),
        or(isNull(services.capacity), gte(services.capacity, plan.people))!,
      ),
    )
    .orderBy(asc(services.priceCents))

  // Same kind of service, not already in the plan, closest to the traveller's interests, then cheapest.
  const inPlan = await db.select({ serviceId: planItems.serviceId }).from(planItems).where(eq(planItems.planId, plan.id))
  const taken = new Set(inPlan.map((row) => row.serviceId))
  const wanted = new Set(plan.interests ?? [])
  const interestCount = (service: ServiceRow) => (service.interests ?? []).filter((interest) => wanted.has(interest)).length
  const beds = isChef(currentService) ? await db.select({ service: services }).from(planItems).innerJoin(services, eq(planItems.serviceId, services.id)).where(and(eq(planItems.planId, plan.id), eq(services.type, 'stay'), eq(services.city, currentService.city), notInArray(planItems.status, ['declined', 'expired']))) : []
  const rented = carPeriod(plan.nights, plan.carDays)
  const leg = currentService.type === 'stay' ? legOn(tripLegs(plan), item.dayIndex) : currentService.details?.car ? { from: rented.from, nights: rented.to - rented.from } : { from: 0, nights: plan.nights }
  const candidate = priced(await bookable(candidates, addDaysIso(plan.startDate, leg.from), leg.nights))
    .filter((service) => !taken.has(service.id) && (service.type === 'activity' || service.unit === currentService.unit) && Boolean(service.details?.car) === Boolean(currentService.details?.car) && isChef(service) === isChef(currentService) && (!isChef(service) || chefServes(service, beds[0]?.service)))
    .sort((a, b) => interestCount(b) - interestCount(a) || levelGap(a, plan.level) - levelGap(b, plan.level) || a.priceCents - b.priceCents)[0]
  if (!candidate) {
    await addEvent(plan.id, 'replacement_unavailable', {
      itemId: item.id,
      type: currentService.type,
      city: currentService.city,
      message: 'No active catalogue replacement is available. No item was invented.',
    })
    return null
  }

  const itemId = randomUUID()
  const price = priceLine(candidate, await factsAt(plan, await factsOf(plan, [candidate]), candidate, item.dayIndex, [candidate]), item.dayIndex === plan.nights ? 'back' : 'there')
  await db.insert(planItems).values({
    id: itemId,
    planId: plan.id,
    serviceId: candidate.id,
    partnerId: candidate.partnerId,
    dayIndex: item.dayIndex,
    ...price,
    status: 'proposed',
  })
  const inserted = await db.select().from(planItems).where(eq(planItems.id, itemId)).limit(1)

  await addEvent(plan.id, 'replacement_proposed', {
    originalItemId: item.id,
    replacementItemId: itemId,
    serviceId: candidate.id,
    note: `Proposed from the catalogue after ${item.status} status.`,
  })
  await recomputePlanStatus(plan.id)
  return inserted[0]!
}

/** What a booking no longer has once a proposal is answered. */
export const NO_OFFER = { offeredPriceCents: null, offeredDayIndex: null, offeredServiceId: null, offerNote: null, offeredAt: null }

let sweep: Promise<unknown> = Promise.resolve()

/**
 * Closes what nobody answered in time. It runs on every read as well as on a timer, one after the
 * other: two at once would each close half of a partner's bookings, and write to him twice.
 */
export function expireStaleItems(planId?: string): Promise<void> {
  const mine = sweep.then(() => closeStaleItems(planId))
  sweep = mine.catch(() => undefined)
  return mine
}

async function closeStaleItems(planId?: string): Promise<void> {
  const cutoff = new Date(Date.now() - ANSWER_WINDOW_MS)
  // A proposal gives the traveller his own 24 hours to answer.
  const conditions = [eq(planItems.status, 'sent'), or(and(isNull(planItems.offeredAt), lt(planItems.sentAt, cutoff)), lt(planItems.offeredAt, cutoff))!]
  const stale = await db
    .select()
    .from(planItems)
    .where(planId ? and(...conditions, eq(planItems.planId, planId)) : and(...conditions))

  /** One message for all the bookings of a partner on a trip; a proposal of his is news of its own. */
  const news = new Map<string, { planId: string; partnerId: string; ids: string[]; proposal: Proposal | null; replaced: boolean }>()
  for (const item of stale) {
    const proposal = item.offeredPriceCents === null ? null : { priceCents: item.offeredPriceCents, dayIndex: item.offeredDayIndex, serviceId: item.offeredServiceId }
    const more = item.offeredDayIndex !== null || item.offeredServiceId !== null
    // A partner may answer at this very moment: only what is really closed here goes on.
    const [closed] = await db
      .update(planItems)
      .set({
        status: 'expired',
        answeredAt: new Date(),
        declineReason: !proposal ? 'No answer within the 24 hour target.' : more ? 'The change was not answered in time.' : 'The new price was not answered in time.',
        ...NO_OFFER,
      })
      .where(and(eq(planItems.id, item.id), ...conditions))
    if (!closed.affectedRows) continue
    await addEvent(item.planId, 'item_expired', {
      itemId: item.id,
      note: ANSWER_TARGET_DISCLAIMER,
    })
    const replacement = await proposeReplacement(item)
    await recomputePlanStatus(item.planId)
    const key = proposal ? item.id : `${item.planId}:${item.partnerId}`
    const one = news.get(key) ?? { planId: item.planId, partnerId: item.partnerId, ids: [], proposal, replaced: false }
    one.ids.push(item.id)
    one.replaced ||= replacement !== null
    news.set(key, one)
  }
  for (const { planId: trip, partnerId, ids, proposal, replaced } of news.values()) {
    const answer = proposal ? 'offerExpired' : 'expired'
    void notifyPartnerAnswer(trip, ids, answer, null, replaced)
    if (proposal || (await askedPartners(trip)).has(partnerId)) void tellPartners(ids, answer, proposal ?? undefined)
  }
}

/** Asks the partners of everything that is new on the trip. Returns how many bookings that were. */
export async function sendPlan(planId: string, onlyPartnerIds?: string[]): Promise<number> {
  const items = await db.select().from(planItems).where(eq(planItems.planId, planId))
  const targets = items.filter(
    (item) => item.status === 'proposed' && (!onlyPartnerIds || onlyPartnerIds.includes(item.partnerId)),
  )
  if (targets.length === 0) return 0

  for (const item of targets) {
    await db
      .update(planItems)
      .set({ status: 'sent', sentAt: new Date() })
      .where(eq(planItems.id, item.id))
  }

  await addEvent(planId, 'plan_sent', {
    itemIds: targets.map((item) => item.id),
    note: 'Partners are asked to answer within 24 hours. ' + ANSWER_TARGET_DISCLAIMER,
  })
  await recomputePlanStatus(planId)
  await askPartners(targets)
  return targets.length
}

/**
 * The same request once more, to a partner who has not answered. Not while the first is still in
 * line and not twice within the hour: a number that writes too often gets banned by WhatsApp.
 */
export async function remindPartner(item: PlanItemRow): Promise<void> {
  const mine = and(eq(whatsappOutbox.planId, item.planId), eq(whatsappOutbox.partnerId, item.partnerId))
  const [recent] = await db
    .select({ id: whatsappOutbox.id })
    .from(whatsappOutbox)
    .where(and(mine, or(inArray(whatsappOutbox.status, ['pending', 'sending']), gte(whatsappOutbox.createdAt, new Date(Date.now() - 3_600_000)))))
    .limit(1)
  if (recent) throw httpError(409, 'Conflict', 'This partner was written to less than an hour ago.')
  const lines = await db
    .select()
    .from(planItems)
    .where(and(eq(planItems.planId, item.planId), eq(planItems.partnerId, item.partnerId), eq(planItems.status, 'sent')))
  await addEvent(item.planId, 'partner_reminded', { partnerId: item.partnerId })
  await askPartners(lines, true)
}

/**
 * `tell: false` when the caller writes to the traveller himself, once for several lines. `change` is
 * what a proposal of the partner makes different, saved together with the yes.
 */
/** Throws when the last room of this kind is taken on one of the nights, here or on another site. */
export async function assertRoom(item: PlanItemRow, { serviceId = item.serviceId, nights = item.quantity }: { serviceId?: string; nights?: number } = {}, reader: Pick<typeof db, 'select'> = db): Promise<void> {
  const [service] = await reader.select().from(services).where(eq(services.id, serviceId)).limit(1)
  const [plan] = await reader.select({ from: plans.startDate }).from(plans).where(eq(plans.id, item.planId)).limit(1)
  if (!service || !plan || service.type !== 'stay') return
  const from = addDaysIso(plan.from, item.dayIndex)
  const to = addDaysIso(from, Math.max(1, nights))
  const loads = await stayLoads([service], from, to, { item: item.id }, reader)
  if (!hasRoom(loads.get(service.id), from, to)) throw httpError(409, 'Conflict', 'No room is left on these dates. They are already booked on Safar, Airbnb or Booking.com.')
}

/** The same yes from WhatsApp, where no page shows why it was not possible: the request stays open. */
export async function acceptIfFree(...args: Parameters<typeof acceptItem>): ReturnType<typeof acceptItem> {
  try {
    return await acceptItem(...args)
  } catch (error) {
    if ((error as { statusCode?: number }).statusCode === 409) return undefined
    throw error
  }
}

export async function acceptItem(itemId: string, confirmedPriceCents: number | null, message?: string | null, tell = true, change: Partial<Pick<PlanItemRow, 'dayIndex' | 'serviceId' | 'quantity' | 'unitPriceCents'>> = {}) {
  const found = await db.select().from(planItems).where(eq(planItems.id, itemId)).limit(1)
  const item = found[0]
  if (!item) return undefined

  const serviceId = change.serviceId ?? item.serviceId
  await freshen(serviceId)
  const accepted = await db.transaction(async (tx) => {
    // One yes at a time for a room: two of them at once would both see the last one free.
    await tx.select({ id: services.id }).from(services).where(eq(services.id, serviceId)).for('update')
    await assertRoom(item, { serviceId, nights: change.quantity }, tx)
    const [done] = await tx
    .update(planItems)
    .set({ ...change, status: 'accepted', confirmedPriceCents, answeredAt: new Date(), declineReason: null, ...NO_OFFER })
    .where(and(eq(planItems.id, itemId), eq(planItems.status, 'sent')))
    return done
  })
  if (!accepted.affectedRows) return undefined
  await addEvent(item.planId, 'item_accepted', {
    itemId,
    confirmedPriceCents,
    message: message ?? null,
    ...change,
  })
  await recomputePlanStatus(item.planId)
  if (tell) void notifyPartnerAnswer(item.planId, [itemId], 'accepted', message)
  return item
}

export async function declineItem(itemId: string, reason: string, tell = true) {
  const found = await db.select().from(planItems).where(eq(planItems.id, itemId)).limit(1)
  const item = found[0]
  if (!item) return undefined

  const [declined] = await db
    .update(planItems)
    .set({ status: 'declined', answeredAt: new Date(), declineReason: reason, ...NO_OFFER })
    .where(and(eq(planItems.id, itemId), eq(planItems.status, 'sent')))
  if (!declined.affectedRows) return undefined
  await addEvent(item.planId, 'item_declined', { itemId, reason })
  const replacement = await proposeReplacement(item)
  await recomputePlanStatus(item.planId)
  if (tell) void notifyPartnerAnswer(item.planId, [itemId], 'declined', reason, replacement !== null)
  return { ...item, replaced: replacement !== null }
}

/** A partner takes back a booking he confirmed less than a day ago. The traveller is told, and offered something else. */
export async function cancelByPartner(planId: string, partnerId: string, itemId: string): Promise<boolean> {
  const [item] = await db.select().from(planItems).where(and(eq(planItems.id, itemId), eq(planItems.planId, planId), eq(planItems.partnerId, partnerId))).limit(1)
  const plan = item && (await getPlanRow(planId))
  if (!item || !plan || plan.status === 'cancelled') return false
  const [rental] = await db.select().from(rentals).where(eq(rentals.planItemId, itemId)).limit(1)
  // The car has already left with him.
  if (rental && ['out', 'back'].includes(rental.status)) return false
  const reason = 'Cancelled by the partner'
  const [cancelled] = await db
    .update(planItems)
    .set({ status: 'declined', answeredAt: new Date(), declineReason: reason })
    .where(and(eq(planItems.id, itemId), eq(planItems.status, 'accepted'), gt(planItems.answeredAt, new Date(Date.now() - CANCEL_WINDOW_MS))))
  if (!cancelled.affectedRows) return false
  if (rental) await db.update(rentals).set({ status: 'cancelled' }).where(eq(rentals.id, rental.id))
  await addEvent(planId, 'item_declined', { itemId, reason })
  const replacement = await proposeReplacement(item)
  await recomputePlanStatus(planId)
  void notifyPartnerAnswer(planId, [itemId], 'withdrawn', null, replacement !== null)
  return true
}

/**
 * The partner's yes or no to everything he was asked about one trip, from WhatsApp: at the prices
 * the traveller read. Returns how many bookings it really changed; the traveller gets one message.
 */
export async function answerAsPartner(planId: string, partnerId: string, answer: 'confirmed' | 'declined'): Promise<number> {
  await expireStaleItems(planId)
  const open = await db
    .select()
    .from(planItems)
    .where(and(eq(planItems.planId, planId), eq(planItems.partnerId, partnerId), eq(planItems.status, 'sent')))
  const done: string[] = []
  let replaced = false
  for (const item of open) {
    if (answer === 'confirmed') {
      // His proposal is with the traveller: a yes to the first request no longer decides.
      if (item.offeredPriceCents !== null) continue
      if (await acceptIfFree(item.id, item.proposedTotalCents, 'Confirmed by the partner on WhatsApp', false)) done.push(item.id)
    } else {
      const declined = await declineItem(item.id, 'Declined by the partner on WhatsApp', false)
      if (!declined) continue
      done.push(item.id)
      replaced ||= declined.replaced
    }
  }
  if (done.length > 0) void notifyPartnerAnswer(planId, done, answer === 'confirmed' ? 'accepted' : 'declined', null, replaced)
  return done.length
}

export function totalsFromJoined(
  rows: { item: PlanItemRow; service: ServiceRow }[],
  plan: PlanRow,
): TotalsDto {
  const dropped: string[] = []
  const messages: string[] = []
  for (const row of rows) {
    if (row.item.status === 'declined' || row.item.status === 'expired') {
      dropped.push(row.service.title)
    }
  }
  if (dropped.length > 0) {
    messages.push(`Declined or unanswered catalogue items: ${dropped.join(', ')}. Replacement proposals are shown where available.`)
  }
  const lines = rows
    .filter((row) => row.item.status !== 'declined' && row.item.status !== 'expired')
    .map((row) => ({ kind: row.service.type, amount: row.item.confirmedPriceCents ?? row.item.proposedTotalCents }))
  // An automatic budget follows the plan when items are added or removed.
  const budgetCents = plan.budgetMode === 'auto' ? computeTotals(lines, 0).totalCents : plan.budgetCents
  return computeTotals(lines, budgetCents, dropped, messages)
}

/** Full plan response shared by the public plan page, the traveller dashboard and the admin. */
export async function buildPlanResponse(planId: string, isPublic = false): Promise<PlanResponse | null> {
  await expireStaleItems(planId)
  const plan = await getPlanRow(planId)
  if (!plan) return null

  const rows = await getItemsWithServices(planId)
  const eventRows = await getEvents(planId)
  const serializedPlan = serializePlan(plan)
  const partnerIds = [...new Set(rows.map((row) => row.item.partnerId))]
  const hosts = new Map((partnerIds.length > 0 ? await db.select().from(partners).where(inArray(partners.id, partnerIds)) : []).map((row) => [row.id, row]))
  const totals = totalsFromJoined(rows, plan)
  const offered = await offeredServices(rows.map((row) => row.item))

  const creation = eventRows.find((event) => event.type === 'plan_created')
  const creationMessages = (creation?.payload as { messages?: string[] } | null)?.messages ?? []
  totals.messages = [...creationMessages, ...totals.messages]

  return {
    plan: isPublic ? (toPublicPlan(serializedPlan) as PlanDto) : serializedPlan,
    items: rows.map((row) => ({ ...serializeItem(row.item, row.service, offered), service: serializeOffer(row.service, hosts.get(row.item.partnerId)) })),
    totals,
    events: eventRows.map(serializeEvent),
  }
}
