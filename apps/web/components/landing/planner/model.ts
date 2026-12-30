import { BedDouble, Car, ClipboardCheck, Compass, Gem, MapPin, PlaneLanding, UserRound, UsersRound, type LucideIcon } from 'lucide-react'
import {
  addDaysIso,
  AIRPORTS,
  airportsForCity,
  FLIGHT_NUMBER,
  INTERESTS,
  type Airport,
  type BudgetMode,
  type Interest,
  type Level,
  type Pace,
  type StayKind,
  type StayMode,
  type TransportMode,
  type UserDto,
} from '@safar/shared'
import type { Destination } from '../destinations-data'
import { placeKey } from '../home/names'

/** Everything the planner decides without a screen: the steps, the draft and what is still missing. */

export type TripPrefill = {
  city?: string
  start?: string
  nights?: number
  people?: number
  budget?: number
  interests?: string[]
}

/** Each step only builds on the ones before it: the city before its stays and cars, the comfort and budget before what they sort. */
export const STEP_IDS = ['arrival', 'city', 'guests', 'level', 'stay', 'transport', 'interests', 'review', 'details'] as const
export type StepId = (typeof STEP_IDS)[number]

export const STEP_INFO: Record<StepId, { label: string; title: string; hint: string; Icon: LucideIcon }> = {
  arrival: { label: 'Arrival', title: 'Where and when do you land?', hint: 'Choose your airport, travel dates and landing time.', Icon: PlaneLanding },
  city: { label: 'City', title: 'Which city do you want to visit?', hint: 'Each city opens once local partners can deliver trips there.', Icon: MapPin },
  guests: { label: 'Travellers', title: 'Who is travelling?', hint: 'We only show stays and activities that fit your whole group.', Icon: UsersRound },
  stay: { label: 'Your stay', title: 'Where would you like to stay?', hint: 'Choose a place, or let us recommend one for you.', Icon: BedDouble },
  transport: { label: 'Transport', title: 'How will you get around?', hint: 'Private driver, rental car, or getting around on your own.', Icon: Car },
  interests: { label: 'Interests', title: 'What interests you?', hint: 'Choose one or more — we plan each day around them.', Icon: Compass },
  level: { label: 'Comfort & budget', title: 'How do you like to travel?', hint: 'Partner prices, with no Safar fee or markup added.', Icon: Gem },
  review: { label: 'Review', title: 'Review your proposed itinerary', hint: 'Nothing is booked yet — change anything before you send your request.', Icon: ClipboardCheck },
  details: { label: 'Your details', title: 'Who should we send updates to?', hint: 'Partner replies come to you on WhatsApp. No account needed.', Icon: UserRound },
}
/** Position of a step in the whole trip, whether or not the account hides one of them. */
export const order = (step: StepId) => STEP_IDS.indexOf(step)

export type Place = { id: string; name: string; address: string; lat: number; lon: number }

export type Draft = {
  /** Code of the airport the traveller lands at. */
  airport: string | null
  /** Key of the city to visit: the first of `cities`, and where the stay and the car are planned. */
  city: string | null
  /** Every city he chose, in the order he chose them. */
  cities: string[]
  startDate: string
  clock: string
  /** How the flight details are given: typed by hand, or fetched by flight number. */
  flightEntry: 'manual' | 'number'
  /** Optional: a driver follows the flight with it. */
  flight: string
  /** The flight home's number, when he looks it up; only its time is sent on. */
  returnFlight: string
  /** Take-off of the flight home on the last day, "HH:MM"; empty when he does not know it yet. */
  leaveClock: string
  nights: number
  adults: number
  /** 12 and under. They count as travellers in every price. */
  children: number
  /** One age for each child; null until he says it. */
  ages: (number | null)[]
  stayMode: StayMode
  stayKind: StayKind | null
  /** A stay picked from the catalogue; null leaves the choice to us. */
  stayId: string | null
  /** The place he chose, kept after the card closes so its pin keeps its colour. */
  stayName: string
  stayPlace: Place | null
  transportMode: TransportMode
  /** The rental agency he looks at, and the car he picked there; null leaves the car to us. */
  agencyId: string | null
  carId: string | null
  /** Who drives the rental car, as typed. */
  driverAge: string
  interests: string[]
  /** Outings he added himself from the map. */
  outings: { id: string; title: string }[]
  /** The activities of each day once he has changed one in the plan; null while we fill the days. */
  dayPicks: { day: number; serviceId: string }[] | null
  pace: Pace
  level: Level
  budgetMode: BudgetMode
  budget: string
  name: string
  whatsapp: string
  email: string
  /** His own words to the partners. */
  notes: string
}

/** What belongs to one city, and goes when the city changes. */
export const NO_PICKS = { stayId: null, stayName: '', stayPlace: null, agencyId: null, carId: null, outings: [], dayPicks: null } satisfies Partial<Draft>

export const MAX_NIGHTS = 60
export const MAX_PEOPLE = 20
export const MIN_BUDGET = 10
/** What a trip of this length and group cannot cost less than: a bed a night, per traveller. */
export const BUDGET_PER_NIGHT_PERSON = 15
export const budgetFloor = (draft: Pick<Draft, 'nights' | 'adults' | 'children'>) =>
  Math.max(MIN_BUDGET, draft.nights * (draft.adults + draft.children) * BUDGET_PER_NIGHT_PERSON)
export const BUDGET_RANGE = { min: 200, max: 5000, step: 50 }

export const openCities = (destinations: Destination[]) => destinations.filter((dest) => !dest.comingSoon)

/** The airport a city is reached from: its own, or the closest one. */
export const airportFor = (city: Destination | null | undefined): Airport | null =>
  city ? (airportsForCity(city.name, city.lat, city.lon).airports[0] ?? null) : null

/** What a link asked for, laid over a draft. */
export function withPrefill(draft: Draft, destinations: Destination[], prefill: TripPrefill): Draft {
  const wanted = prefill.city ? openCities(destinations).find((dest) => placeKey(dest.name) === placeKey(prefill.city!)) : undefined
  return {
    ...draft,
    ...(wanted ? { cities: [wanted.key, ...draft.cities.filter((key) => key !== wanted.key)] } : {}),
    ...(wanted && wanted.key !== draft.city ? { city: wanted.key, airport: airportFor(wanted)?.code ?? null, ...NO_PICKS } : {}),
    ...(prefill.start ? { startDate: prefill.start } : {}),
    ...(prefill.nights ? { nights: prefill.nights } : {}),
    // A link only knows how many travel, not their ages.
    ...(prefill.people ? { adults: prefill.people, children: 0, ages: [] } : {}),
    ...(prefill.budget ? { budget: String(prefill.budget), budgetMode: 'set' as const } : {}),
    ...(prefill.interests ? { interests: prefill.interests } : {}),
  }
}

export function newDraft(destinations: Destination[], prefill: TripPrefill): Draft {
  const open = openCities(destinations)
  // With a single open city there is nothing to choose, so it is already chosen.
  const only = open.length === 1 ? open[0]! : null
  // The planner opens on Marrakech: it is the city the catalogue can serve today, and a first
  // screen that lands on whichever airport the list happens to start with asks nothing of him.
  const home = open.find((dest) => placeKey(dest.name) === 'marrakech') ?? null
  const start = only ?? home
  return withPrefill(
    {
      airport: airportFor(start)?.code ?? null,
      city: start?.key ?? null,
      cities: start ? [start.key] : [],
      startDate: '',
      clock: '14:00',
      flightEntry: 'manual',
      flight: '',
      returnFlight: '',
      leaveClock: '',
      nights: 3,
      adults: 2,
      children: 0,
      ages: [],
      stayMode: 'recommend',
      stayKind: null,
      stayId: null,
      stayName: '',
      stayPlace: null,
      transportMode: 'driver',
      agencyId: null,
      carId: null,
      driverAge: '',
      interests: [],
      outings: [],
      dayPicks: null,
      pace: 'balanced',
      level: 'comfort',
      budgetMode: 'auto',
      budget: '900',
      name: '',
      whatsapp: '',
      email: '',
      notes: '',
    },
    destinations,
    prefill,
  )
}

/** One place for every child, keeping the ages already given. */
export const resizeAges = (ages: (number | null)[], children: number) => Array.from({ length: children }, (_, i) => ages[i] ?? null)

const isText = (value: unknown): value is string => typeof value === 'string'
const oneOf = <T extends string>(list: readonly T[], value: unknown): value is T => isText(value) && (list as readonly string[]).includes(value)
const whole = (value: unknown, min: number, max: number) => typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max

/** A stored draft, field by field: whatever no longer makes sense falls back to a fresh one. */
export function readDraft(raw: unknown, destinations: Destination[], fresh: Draft): Draft {
  if (typeof raw !== 'object' || raw === null) return fresh
  const saved = raw as Partial<Record<keyof Draft, unknown>>
  const place = saved.stayPlace as Partial<Place> | null | undefined
  const city = openCities(destinations).find((dest) => dest.key === saved.city)
  // A draft that never got as far as a city has no choices worth keeping: it opens on the fresh
  // default, the way a first visit does.
  const unstarted = saved.city === undefined || saved.city === null
  // The whole set, in his order. A draft saved before cities could be several holds the one city.
  const kept = Array.isArray(saved.cities) ? (saved.cities as unknown[]).filter(isText) : []
  const list = kept.map((key) => openCities(destinations).find((dest) => dest.key === key)?.key).filter((key): key is string => Boolean(key))
  const first = list[0] ?? (city ? city.key : unstarted ? fresh.city : null)
  const held = first ? [first, ...list.filter((key) => key !== first)] : []
  const group = whole(saved.adults, 1, MAX_PEOPLE) && whole(saved.children, 0, MAX_PEOPLE - 1) && (saved.adults as number) + (saved.children as number) <= MAX_PEOPLE
  return {
    airport: city && AIRPORTS.some((airport) => airport.code === saved.airport) ? (saved.airport as string) : fresh.airport,
    // A city that has closed since is asked again, never swapped for another one.
    city: first,
    cities: held,
    startDate: isText(saved.startDate) && isDay(saved.startDate) ? saved.startDate : fresh.startDate,
    clock: isText(saved.clock) && isClock(saved.clock) ? saved.clock : fresh.clock,
    flightEntry: oneOf(['manual', 'number'] as const, saved.flightEntry) ? saved.flightEntry : 'manual',
    flight: isText(saved.flight) ? saved.flight : '',
    returnFlight: isText(saved.returnFlight) ? saved.returnFlight : '',
    leaveClock: isText(saved.leaveClock) && isClock(saved.leaveClock) ? saved.leaveClock : '',
    nights: whole(saved.nights, 1, MAX_NIGHTS) ? (saved.nights as number) : fresh.nights,
    adults: group ? (saved.adults as number) : fresh.adults,
    children: group ? (saved.children as number) : fresh.children,
    ages: group ? resizeAges(Array.isArray(saved.ages) ? (saved.ages as unknown[]).map((age) => (whole(age, 0, 12) ? (age as number) : null)) : [], saved.children as number) : fresh.ages,
    stayMode: oneOf(['recommend', 'booked'] as const, saved.stayMode) ? saved.stayMode : fresh.stayMode,
    stayKind: oneOf(['riad', 'hotel', 'villa'] as const, saved.stayKind) ? saved.stayKind : null,
    stayId: isText(saved.stayId) ? saved.stayId : null,
    stayName: isText(saved.stayName) ? saved.stayName : '',
    stayPlace: place && isText(place.name) && typeof place.lat === 'number' && typeof place.lon === 'number' ? (place as Place) : null,
    transportMode: oneOf(['driver', 'rental', 'none'] as const, saved.transportMode) ? saved.transportMode : fresh.transportMode,
    agencyId: isText(saved.agencyId) ? saved.agencyId : null,
    carId: isText(saved.carId) ? saved.carId : null,
    driverAge: isText(saved.driverAge) ? saved.driverAge : '',
    outings: Array.isArray(saved.outings) ? (saved.outings as Draft['outings']).filter((one) => isText(one?.id) && isText(one?.title)).slice(0, 20).map(({ id, title }) => ({ id, title })) : [],
    dayPicks: null,
    notes: isText(saved.notes) ? saved.notes : '',
    // The list lives in the admin now, so a saved key is kept even when the code list does not know it.
    interests: Array.isArray(saved.interests) ? (saved.interests as unknown[]).filter((one): one is Interest => typeof one === 'string' && one.length > 0 && one.length <= 40) : [],
    pace: oneOf(['relaxed', 'balanced', 'full'] as const, saved.pace) ? saved.pace : fresh.pace,
    level: oneOf(['essential', 'comfort', 'vip'] as const, saved.level) ? saved.level : fresh.level,
    budgetMode: oneOf(['auto', 'set'] as const, saved.budgetMode) ? saved.budgetMode : fresh.budgetMode,
    budget: isText(saved.budget) ? saved.budget : fresh.budget,
    name: isText(saved.name) ? saved.name : '',
    whatsapp: isText(saved.whatsapp) ? saved.whatsapp : '',
    email: isText(saved.email) ? saved.email : '',
  }
}

/* ---------- Dates and times ---------- */

const pad = (value: number) => String(value).padStart(2, '0')
export const isClock = (text: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(text)
export function isDay(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false
  const date = new Date(`${text}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text
}
export const clockMinutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5))
export const minutesClock = (minutes: number) => `${pad(Math.floor(minutes / 60) % 24)}:${pad(Math.round(minutes) % 60)}`

/** The last landing time a day offers. */
export const LAST_MINUTE = 1425
/** The day and minute it is in Morocco: a landing happens on its clock, wherever the trip is planned from. */
export function moroccoNow(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Casablanca', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date)
  const of = (type: string) => parts.find((part) => part.type === type)!.value
  return { day: `${of('year')}-${of('month')}-${of('day')}`, minutes: Number(of('hour')) * 60 + Number(of('minute')) }
}
export const moroccoToday = (date = new Date()) => moroccoNow(date).day
/** The earliest landing still possible on a day: the next quarter of an hour today, midnight on any other. */
export function earliestMinute(day: string, date = new Date()): number {
  const now = moroccoNow(date)
  return day === now.day ? (Math.floor(now.minutes / 15) + 1) * 15 : 0
}
/** Today, or tomorrow when today has no landing time left. */
export const firstArrivalDay = (date = new Date()) => {
  const today = moroccoToday(date)
  return earliestMinute(today, date) > LAST_MINUTE ? addDaysIso(today, 1) : today
}

/* ---------- What is still missing ---------- */

export type Field = 'airport' | 'city' | 'date' | 'flight' | 'ages' | 'driver' | 'stay' | 'interests' | 'budget' | 'name' | 'whatsapp' | 'email'
export type Problem = { field: Field; step: StepId; message: string }

export const phoneDigits = (value: string) => value.replace(/\D/g, '').replace(/^00/, '')
export const isWhatsapp = (value: string | null | undefined) => {
  if (!value) return false
  const typed = value.trim()
  if (!/^(\+|00)?[1-9][0-9\s().-]+$/.test(typed)) return false
  const digits = phoneDigits(typed)
  // A bare 9-digit Moroccan mobile is the one local number we accept, and it is read as Moroccan.
  if (digits.length === 9) return /^[67]/.test(digits)
  // Anything else has to carry its country code.
  return digits.length >= 10 && digits.length <= 15
}
/** A number as it is dialled: the 9-digit Moroccan form gains its country code, the rest keeps theirs. */
export const toInternational = (value: string) => {
  const typed = value.trim()
  if (!typed) return ''
  const digits = phoneDigits(typed)
  if (digits.length === 9 && /^[67]/.test(digits)) return `+212${digits}`
  return typed.replace(/^00/, '+').replace(/^(?!\+)/, '+')
}

export function problemsIn(
  step: StepId,
  draft: Draft,
  known: { city: Destination | null; now: Date; interestsOptional: boolean; account: UserDto | null; driverMin?: number | null },
): Problem[] {
  const problems: Problem[] = []
  const add = (field: Field, message: string) => problems.push({ field, step, message })
  if (step === 'arrival' && !draft.airport) add('airport', 'Choose your arrival airport.')
  if (step === 'arrival' && (!isDay(draft.startDate) || draft.startDate < firstArrivalDay(known.now)))
    // By flight number the date comes from the flight itself: no calendar is asked for.
    if (draft.flightEntry === 'number') add('flight', 'Find your flight first, or enter the details manually.')
    else add('date', 'Choose the day you land.')
  if (step === 'arrival' && draft.flight.trim() && !FLIGHT_NUMBER.test(draft.flight.trim())) add('flight', 'Enter a flight number like AT 1234, or leave it empty.')
  if (step === 'arrival' && draft.returnFlight.trim() && !FLIGHT_NUMBER.test(draft.returnFlight.trim())) add('flight', 'Enter a flight number like AT 1234, or leave it empty.')
  if (step === 'guests' && draft.ages.some((age) => age === null)) add('ages', 'Choose the age of each child.')
  // A driver is only asked about when there is a car for him: without one, a chauffeur takes over.
  if (step === 'transport' && draft.transportMode === 'rental' && known.driverMin != null) {
    const age = Number(draft.driverAge)
    if (!(age >= 18 && age <= 99)) add('driver', 'Enter the age of the main driver.')
    else if (age < known.driverMin) add('driver', 'This agency asks for an older driver. Choose another car, or a private driver.')
  }
  if (step === 'city' && !known.city) add('city', 'Choose a city to visit.')
  if (step === 'stay' && draft.stayMode === 'booked' && draft.stayName.trim().length < 2) add('stay', 'Enter the name or address of your riad or hotel.')
  if (step === 'interests' && !known.interestsOptional && draft.interests.length === 0 && draft.outings.length === 0) add('interests', 'Choose at least one interest.')
  if (step === 'level' && draft.budgetMode === 'set') {
    // A budget has to buy at least a bed for every night and every traveller, or the plan cannot exist.
    const floor = budgetFloor(draft)
    if (!(Number(draft.budget) >= floor))
      add('budget', 'This budget is too low for this trip. Raise it, or let us estimate one for you.')
  }
  if (step === 'details') {
    if (draft.name.trim().length < 2) add('name', 'Enter your full name.')
    // Signed in, the account is the contact: a number is only checked when one is typed.
    if (known.account ? draft.whatsapp.trim() !== '' && !isWhatsapp(draft.whatsapp) : !isWhatsapp(draft.whatsapp))
      add('whatsapp', 'Enter your WhatsApp number with the country code, for example +212.')
    if (draft.email.trim() && !/^\S+@\S+\.\S+$/.test(draft.email.trim())) add('email', 'Enter a valid email or leave it empty.')
  }
  return problems
}

/** Where a field the API refused can be corrected. */
export const STEP_OF_INPUT: Record<string, StepId> = {
  travellerName: 'details',
  travellerContact: 'details',
  whatsapp: 'details',
  city: 'city',
  cities: 'city',
  startDate: 'arrival',
  arrivalClock: 'arrival',
  flightNumber: 'arrival',
  departureClock: 'arrival',
  childAges: 'guests',
  driverAge: 'transport',
  activities: 'interests',
  dayPicks: 'review',
  notes: 'review',
  nights: 'guests',
  people: 'guests',
  children: 'guests',
  arrivalAirport: 'arrival',
  stayName: 'stay',
  stayKind: 'stay',
  stayServiceId: 'stay',
  transportMode: 'transport',
  carServiceId: 'transport',
  interests: 'interests',
  pace: 'interests',
  level: 'level',
  budgetCents: 'level',
}
