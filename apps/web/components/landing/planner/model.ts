import { BedDouble, CalendarDays, ClipboardCheck, Compass, Gem, MapPin, PlaneLanding, UserRound, type LucideIcon } from 'lucide-react'
import {
  AIRPORTS,
  airportsForCity,
  INTERESTS,
  type Airport,
  type BudgetMode,
  type Interest,
  type Level,
  type Pace,
  type StayKind,
  type StayMode,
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
  interests?: Interest[]
}

export const STEP_IDS = ['arrival', 'city', 'dates', 'stay', 'interests', 'level', 'details', 'review'] as const
export type StepId = (typeof STEP_IDS)[number]

export const STEP_INFO: Record<StepId, { label: string; title: string; hint: string; Icon: LucideIcon; scene: 'map' | 'photo' }> = {
  arrival: { label: 'Arrival', title: 'Where do you land?', hint: 'Choose an airport from the list or on the map.', Icon: PlaneLanding, scene: 'map' },
  city: { label: 'City', title: 'Which city do you want to visit?', hint: 'We open each city once local partners can deliver it.', Icon: MapPin, scene: 'map' },
  dates: { label: 'Dates', title: 'When are you coming?', hint: 'Your landing time decides what fits on the first day.', Icon: CalendarDays, scene: 'photo' },
  stay: { label: 'Your stay', title: 'Where will you sleep?', hint: 'Leave it to us, pick one, or tell us what you booked.', Icon: BedDouble, scene: 'map' },
  interests: { label: 'Interests', title: 'What do you love?', hint: 'Choose one or more. We fill every day around them.', Icon: Compass, scene: 'map' },
  level: { label: 'Comfort & budget', title: 'How do you like to travel?', hint: 'Real prices for this trip, service fee included.', Icon: Gem, scene: 'photo' },
  details: { label: 'Your details', title: 'Where do we send your plan?', hint: 'One message with your trip link. No account needed.', Icon: UserRound, scene: 'photo' },
  review: { label: 'Review', title: 'Check your trip', hint: 'You can change anything before we build it.', Icon: ClipboardCheck, scene: 'photo' },
}

export type Place = { id: string; name: string; address: string; lat: number; lon: number }

export type Draft = {
  /** Code of the airport the traveller lands at. */
  airport: string | null
  /** Key of the city to visit. */
  city: string | null
  startDate: string
  clock: string
  nights: number
  people: number
  stayMode: StayMode
  stayKind: StayKind | null
  /** A stay picked from the catalogue; null leaves the choice to us. */
  stayId: string | null
  /** The place he chose, kept after the card closes so its pin keeps its colour. */
  stayChosen: string | null
  stayName: string
  stayPlace: Place | null
  interests: Interest[]
  pace: Pace
  level: Level
  budgetMode: BudgetMode
  budget: string
  name: string
  whatsapp: string
  email: string
}

export const MAX_NIGHTS = 60
export const MAX_PEOPLE = 20
export const MIN_BUDGET = 10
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
    ...(wanted && wanted.key !== draft.city ? { city: wanted.key, airport: airportFor(wanted)?.code ?? null, stayId: null, stayChosen: null, stayName: '', stayPlace: null } : {}),
    ...(prefill.start ? { startDate: prefill.start } : {}),
    ...(prefill.nights ? { nights: prefill.nights } : {}),
    ...(prefill.people ? { people: prefill.people } : {}),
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
      startDate: '',
      clock: '14:00',
      nights: 3,
      people: 2,
      stayMode: 'recommend',
      stayKind: null,
      stayId: null,
      stayChosen: null,
      stayName: '',
      stayPlace: null,
      interests: [],
      pace: 'balanced',
      level: 'comfort',
      budgetMode: 'auto',
      budget: '900',
      name: '',
      whatsapp: '',
      email: '',
    },
    destinations,
    prefill,
  )
}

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
  return {
    airport: city && AIRPORTS.some((airport) => airport.code === saved.airport) ? (saved.airport as string) : fresh.airport,
    // A city that has closed since is asked again, never swapped for another one.
    city: city ? city.key : unstarted ? fresh.city : null,
    startDate: isText(saved.startDate) && isDay(saved.startDate) ? saved.startDate : fresh.startDate,
    clock: isText(saved.clock) && isClock(saved.clock) ? saved.clock : fresh.clock,
    nights: whole(saved.nights, 1, MAX_NIGHTS) ? (saved.nights as number) : fresh.nights,
    people: whole(saved.people, 1, MAX_PEOPLE) ? (saved.people as number) : fresh.people,
    stayMode: oneOf(['recommend', 'booked'] as const, saved.stayMode) ? saved.stayMode : fresh.stayMode,
    stayKind: oneOf(['riad', 'hotel', 'villa'] as const, saved.stayKind) ? saved.stayKind : null,
    stayId: isText(saved.stayId) ? saved.stayId : null,
    stayChosen: isText(saved.stayChosen) ? saved.stayChosen : null,
    stayName: isText(saved.stayName) ? saved.stayName : '',
    stayPlace: place && isText(place.name) && typeof place.lat === 'number' && typeof place.lon === 'number' ? (place as Place) : null,
    interests: Array.isArray(saved.interests) ? INTERESTS.filter((interest) => (saved.interests as unknown[]).includes(interest)) : [],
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
/** Today on the traveller's own calendar. In UTC it can still be yesterday, or already tomorrow. */
export const localDay = (date = new Date()) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
export const isClock = (text: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(text)
export function isDay(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false
  const date = new Date(`${text}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text
}
export const clockMinutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5))
export const minutesClock = (minutes: number) => `${pad(Math.floor(minutes / 60) % 24)}:${pad(Math.round(minutes) % 60)}`

/* ---------- What is still missing ---------- */

export type Field = 'airport' | 'city' | 'date' | 'clock' | 'stay' | 'interests' | 'budget' | 'name' | 'whatsapp' | 'email'
export type Problem = { field: Field; step: StepId; message: string }

export const phoneDigits = (value: string) => value.replace(/\D/g, '').replace(/^00/, '')
export const isWhatsapp = (value: string | null | undefined) =>
  Boolean(value) && /^(\+|00)?[1-9][0-9\s().-]+$/.test(value!.trim()) && phoneDigits(value!).length >= 9 && phoneDigits(value!).length <= 17
export const toInternational = (value: string) => (value.trim() ? value.trim().replace(/^00/, '+').replace(/^(?!\+)/, '+') : '')

export function problemsIn(
  step: StepId,
  draft: Draft,
  known: { city: Destination | null; now: Date; interestsOptional: boolean; account: UserDto | null },
): Problem[] {
  const problems: Problem[] = []
  const add = (field: Field, message: string) => problems.push({ field, step, message })
  if (step === 'arrival' && !draft.airport) add('airport', 'Choose your arrival airport.')
  if (step === 'city' && !known.city) add('city', 'Choose a city to visit.')
  if (step === 'dates') {
    const today = localDay(known.now)
    if (!isDay(draft.startDate) || draft.startDate < today) add('date', 'Choose a start date for your trip.')
    else if (draft.startDate === today && clockMinutes(draft.clock) <= known.now.getHours() * 60 + known.now.getMinutes())
      add('clock', 'This time has already passed today. Choose a later time or another day.')
  }
  if (step === 'stay' && draft.stayMode === 'booked' && draft.stayName.trim().length < 2) add('stay', 'Enter the name or address of your riad or hotel.')
  if (step === 'interests' && !known.interestsOptional && draft.interests.length === 0) add('interests', 'Choose at least one interest.')
  if (step === 'level' && draft.budgetMode === 'set' && !(Number(draft.budget) >= MIN_BUDGET)) add('budget', 'Budget must be at least 10 EUR.')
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
  startDate: 'dates',
  nights: 'dates',
  people: 'dates',
  arrivalClock: 'dates',
  arrivalAirport: 'arrival',
  stayName: 'stay',
  stayKind: 'stay',
  stayServiceId: 'stay',
  interests: 'interests',
  pace: 'interests',
  level: 'level',
  budgetCents: 'level',
}
