'use client'

import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { chefServes, isChef,
  type Airport,
  airportMode,
  type AirportMode,
  airportServes,
  arrivalTimeOf,
  addDaysIso,
  carCity as carCityOf,
  carDayCents,
  carPeriod,
  stretchCarDays,
  stretchNights,
  createPlanSchema,
  tripJourneys,
  ticketMode,
  withTickets,
  type TrainDeparture,
  farEnds,
  type Journey,
  type JourneyMode,
  DAY_TRIP_KM,
  distanceKm,
  LEVELS,
  nightsCents,
  type GeoPlaceDto,
  type InterestDto,
  type GeoRouteDto,
  type PlanEstimateDto,
  type PlanPreviewDto,
  type ServiceDto,
  type Level,
  type StayKind,
  type UserDto,
} from '@safar/shared'
import { ApiError, apiFetch, apiPath } from '@/lib/api'
import { moduleSay } from '@/lib/module-words'
import { rememberTrip } from '@/lib/prefs'
import type { Destination } from '../destinations-data'
import { INTL_TAG } from '../format'
import { placeKey, placeName } from '../home/names'
import { useLanguage } from '../language'
import { translateSt, useSt } from '../start-i18n'
import {
  orderCities,
  withAutoCities,
  withCities,
  baseOf,
  setNightsAt,
  sleepsIn,
  unnamedStays,
  STEP_IDS,
  STEP_OF_INPUT,
  LAST_MINUTE,
  clockMinutes,
  DEFAULT_CLOCK,
  earliestMinute,
  isDay,
  isWhatsapp,
  minutesClock,
  newDraft,
  nightsPerCity,
  order,
  problemsIn,
  toInternational,
  type Draft,
  type Field,
  type Problem,
  type StepId,
  type TripPrefill,
} from './model'
import { rankStaySuggestions } from './stay-suggestions'
import type { LonLat } from './road'
import { useCurrency, writePrice } from '@/lib/currency'

/** Something open over the step. It has its own history entry, so the phone's Back key closes it. */
export type FlightLeg = 'arrival' | 'return'
export type Layer = 'search' | 'calendar' | 'clock' | 'leave' | 'countries' | 'place' | 'cars' | 'swap' | 'stay' | 'spot' | 'ride'
type Entry = { trip: string; step: StepId; depth: number; prev: StepId | null; layer?: Layer }
export type Rate = { provider: string; amount: number; currency: string }

const entry = () => ((window.history.state as { safarPlanner?: Entry } | null)?.safarPlanner ?? null)
// The router keeps its own keys in the same state, so they are always carried along.
const write = (how: 'pushState' | 'replaceState', next: Entry) => window.history[how]({ ...window.history.state, safarPlanner: next }, '')
const newTrip = () => Math.random().toString(36).slice(2, 10)

/** One way he makes: from the airport, between two cities, or back to the airport. */
export type Way = { id: string; kind: 'in' | 'road' | 'out'; day: number; mode: JourneyMode; journey?: Journey; fromCity: string; toCity: string; from: LonLat; to: LonLat }

export function usePlanner({ destinations, prefill, interests: interestRows = [], airports, embedded }: { destinations: Destination[]; prefill: TripPrefill; interests?: InterestDto[]; /** Where he can land, in the admin's order: the cards and the map show exactly these. */ airports: Airport[]; embedded: boolean }) {
  const st = useSt()
  const router = useRouter()
  const { locale } = useLanguage()
  const [held, setDraft] = useState<Draft>(() => newDraft(destinations, prefill, airports))
  /** The city whose stay he is choosing; null is the first one. */
  const [stayAt, setStayAt] = useState<string | null>(null)
  const baseKey = baseOf(held)
  const beds = sleepsIn(held)
  /** The first city he sleeps in: the one he lands in can have no night. */
  const firstKey = beds[0] ?? held.city
  const stayKey = stayAt && beds.includes(stayAt) ? stayAt : firstKey
  const draft = useMemo<Draft>(() => {
    const own = stayKey ? held.cityBooked[stayKey] : undefined
    return { ...held, stayId: (stayKey && held.cityStays[stayKey]) || null, stayMode: own?.on ? 'booked' : 'recommend', stayName: own?.name ?? '', stayPlace: own?.place ?? null }
  }, [held, stayKey])
  const [step, setStep] = useState<StepId>('arrival')
  const [way, setWay] = useState<1 | -1>(1)
  const [layer, setLayer] = useState<Layer | null>(null)
  // Which half of step 1 is open (Arrival / Return sheet), so a map pin tap
  // chooses the airport for that half.
  const [legOpen, setLegOpen] = useState<FlightLeg | null>(null)
  /** The transport step has two sides: his journeys, and the car he rents. */
  const [rideTab, setRideTab] = useState<'ways' | 'car'>('ways')
  /** The journey whose sheet was opened last. */
  const [rideId, setRideId] = useState<string | null>(null)
  /** The flights he chose a city for himself; a time counts on its own. */
  const [legPicked, setLegPicked] = useState<Record<FlightLeg, boolean>>({ arrival: Boolean(held.airport), return: Boolean(held.home || held.leaveClock) })
  /** The flights he confirmed or skipped: Continue does not ask for them again. */
  const legSettled = useRef(new Set<FlightLeg>())
  /** Whether Continue opened the sheet, so its answer goes on to the next step. */
  const legAsked = useRef(false)
  /** The landing time starts on 14:00 by default: that is not a time he chose. */
  const [clockChosen, setClockChosen] = useState(Boolean(prefill.arrive))
  const [ready, setReady] = useState(false)
  const [tried, setTried] = useState<Field[]>([])
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  /** The plan exists and the status page is on its way: the button says so instead of "building". */
  const [opening, setOpening] = useState(false)
  // Opened from the review: Continue goes straight back there instead of through every step.
  const [editing, setEditing] = useState(false)
  const [low, setLow] = useState(false)
  const [query, setQuery] = useState('')
  /** The place whose card is open on the map. Looking at a card is not choosing it. */
  const [focus, setFocus] = useState<string | null>(null)
  /** The card he has swiped to: the map turns to it, nothing is chosen. */
  const [peek, setPeek] = useState<string | null>(null)
  const [stayDetailId, setStayDetailId] = useState<string | null>(null)
  const [stayPrompt, setStayPrompt] = useState(false)
  const trip = useRef('')
  const asked = useMemo(() => JSON.stringify(prefill), [prefill])
  const set = (given: Partial<Draft>) => {
    const { stayId, stayMode, stayName, stayPlace, ...patch } = given
    // His own booking belongs to the city he looks at, like the stay he picks there.
    if (stayKey && (stayMode !== undefined || stayName !== undefined || stayPlace !== undefined))
      patch.cityBooked = { ...held.cityBooked, [stayKey]: { on: (stayMode ?? draft.stayMode) === 'booked', name: stayName ?? draft.stayName, place: stayPlace !== undefined ? stayPlace : draft.stayPlace } }
    if (stayId !== undefined && stayKey) {
      patch.cityStays = { ...held.cityStays }
      if (stayId) patch.cityStays[stayKey] = stayId
      else delete patch.cityStays[stayKey]
    }
    // New wishes fill the days again: a list he arranged for the old ones no longer answers them.
    const refill = 'interests' in patch || 'pace' in patch || 'outings' in patch || 'chef' in patch
    if (refill && draft.dayPicks) setNotice(st('We fill your days again around your new choices.'))
    setDraft((current) => ({ ...current, ...(refill ? { dayPicks: null } : {}), ...patch }))
  }

  /* ---------- Account ---------- */

  const [account, setAccount] = useState<UserDto | null | undefined>(undefined)
  const [editContact, setEditContact] = useState(false)
  useEffect(() => {
    let gone = false
    apiFetch<{ user: UserDto | null }>(apiPath('/auth/session?role=traveller'))
      .then(({ user: me }) => {
        if (gone) return
        if (me?.role !== 'traveller') return setAccount(null)
        setAccount(me)
        setDraft((now) => ({ ...now, name: now.name || me.name, email: now.email || me.email, whatsapp: now.whatsapp || (me.phone ?? '') }))
      })
      .catch(() => !gone && setAccount(null)) // Not signed in: the traveller fills the fields in.
    return () => {
      gone = true
    }
  }, [])
  // The dashboard only opens signed in, so its step list does not wait for the answer.
  const skipDetails = !editContact && (account === undefined ? embedded : account !== null)
  const steps = useMemo(() => STEP_IDS.filter((id) => id !== 'details' || !skipDetails), [skipDetails])
  const index = Math.max(0, steps.indexOf(step))

  /** Flight numbers are only offered when they can really be looked up. */
  const [flightLookup, setFlightLookup] = useState(false)
  useEffect(() => {
    let gone = false
    apiFetch<{ lookup: boolean }>(apiPath('/flights/status'))
      .then(({ lookup }) => !gone && setFlightLookup(lookup))
      .catch(() => undefined)
    return () => {
      gone = true
    }
  }, [])

  /* ---------- Catalogue ---------- */

  const city = destinations.find((dest) => dest.key === firstKey && !dest.comingSoon) ?? null
  const cityName = city ? placeName(city.name, locale) : ''
  /** Every city he chose, in his order. The first is where he lands: stays, the car and the days are there. */
  const chosenCities = draft.cities
    .map((key) => destinations.find((dest) => dest.key === key))
    .filter((dest): dest is Destination => Boolean(dest && !dest.comingSoon))
  /** His nights in a city of the trip, 0 included. */
  const nightsIn = (key: string) => nightsPerCity(held)[held.cities.indexOf(key)] ?? 0
  /** Each city with its nights and the day he gets there, in the order of the trip. */
  const legs = useMemo(() => {
    const nights = nightsPerCity(held)
    let from = 0
    return held.cities.flatMap((key, i) => {
      const dest = destinations.find((one) => one.key === key)
      if (!dest || dest.comingSoon || !nights[i]) return []
      const leg = { key, city: dest.name, dest, from, nights: nights[i]!, startDate: isDay(held.startDate) ? addDaysIso(held.startDate, from) : '' }
      from += leg.nights
      return [leg]
    })
  }, [held, destinations])
  /**
   * The cities without a night. The one of his flight he only passes through; the others are seen in a day
   * from the closest city he sleeps in, when the road is short and a day is free there.
   */
  const { trips, leftOut, passing } = useMemo(() => {
    const trips: { key: string; city: string; dest: Destination; day: number; base: string; baseKey: string }[] = []
    const leftOut: Destination[] = []
    const passing: Destination[] = []
    for (const key of held.cities) {
      const dest = destinations.find((one) => one.key === key)
      if (!dest || dest.comingSoon || legs.some((leg) => leg.key === key)) continue
      if (held.autoCities.includes(key)) {
        passing.push(dest)
        continue
      }
      const taken = (leg: (typeof legs)[number]) => trips.filter((one) => one.baseKey === leg.key).length
      const km = (leg: (typeof legs)[number]) => distanceKm(leg.dest.lat, leg.dest.lon, dest.lat, dest.lon) * 1.3
      const base = legs.filter((leg) => km(leg) <= DAY_TRIP_KM && taken(leg) + 1 < leg.nights).sort((a, b) => km(a) - km(b))[0]
      if (base) trips.push({ key, city: dest.name, dest, day: base.from + taken(base) + 1, base: base.city, baseKey: base.key })
      else leftOut.push(dest)
    }
    return { trips, leftOut, passing }
  }, [held, legs, destinations])
  /** Every city of the plan as the shared rules read it: each day trip right after the city it starts from. */
  const planned = legs.flatMap((leg) => [{ key: leg.key, city: leg.city, nights: leg.nights }, ...trips.filter((one) => one.baseKey === leg.key).map((one) => ({ key: one.key, city: one.city, nights: 0 }))])
  const citiesName = planned.map((one) => placeName(one.city, locale)).join(' · ')
  const stayIndex = Math.max(0, legs.findIndex((leg) => leg.key === stayKey))
  const stayLeg = legs[stayIndex] ?? null
  const stayCity = stayLeg?.dest ?? city
  const stayCityName = stayCity ? placeName(stayCity.name, locale) : ''
  const stayNights = stayLeg?.nights ?? draft.nights
  /** The price of a night in this city counts from the day he gets there. */
  const legOfCity = (name: string) => legs.find((leg) => leg.city === name) ?? legs[0]
  /** The interests the admin keeps, in their order; empty means the code list is still the source. */
  const interestList = useMemo(() => {
    const row = (one: InterestDto) =>
      locale === 'ar' ? one.labelAr || one.labelEn : locale === 'fr' ? one.labelFr || one.labelEn : locale === 'es' ? one.labelEs || one.labelEn : one.labelEn
    const hint = (one: InterestDto) =>
      locale === 'ar' ? one.hintAr || one.hintEn : locale === 'fr' ? one.hintFr || one.hintEn : locale === 'es' ? one.hintEs || one.hintEn : one.hintEn
    return interestRows
      .filter((one) => one.active !== false)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.key.localeCompare(b.key))
      .map((one) => ({ key: one.key, label: row(one) || one.key, hint: hint(one), icon: one.icon }))
  }, [interestRows, locale])
  const airport = airports.find((one) => one.code === draft.airport) ?? null
  /** Landing at an airport of another city: nothing in the plan covers the way between the two. */
  /** The card of the city he lands in, when it is one he can visit. */
  const arrivalKey = airport ? (destinations.find((dest) => placeKey(dest.name) === placeKey(airport.city))?.key ?? null) : null
  /** Where he flies home from. */
  const leavesFrom = airports.find((one) => one.code === draft.home) ?? airport
  const homeKey = leavesFrom ? (destinations.find((dest) => placeKey(dest.name) === placeKey(leavesFrom.city))?.key ?? null) : null
  const far = Boolean(airport && city && !airportServes(airport.code, city.name, city.lat, city.lon, airports))
  /** The trip as the shared rules read it: its cities, its roads and the days of the car. */
  const route = {
    city: city?.name ?? '',
    cities: planned.map((one) => one.city),
    cityNights: planned.map((one) => one.nights),
    nights: draft.nights,
    transportMode: draft.transportMode,
    carDays: draft.carDays,
    journeys: Object.entries(draft.journeys).map(([key, mode]) => ({ from: key.split('>')[0]!, to: key.split('>')[1] ?? '', mode, ...(draft.tickets[key] ? { ticket: draft.tickets[key] } : {}) })),
  }
  const end = legs[legs.length - 1]?.dest
  const ends = farEnds(airport, leavesFrom, city, end ?? null)
  /** Every road between two cities, and from or to an airport that is not near, with how he makes it. */
  const journeys: Journey[] = city && legs.length > 0 ? withTickets(tripJourneys(route, ends), isDay(draft.startDate) ? draft.startDate : null) : []
  const carCity = city && legs.length > 0 ? carCityOf(route, ends) : ''
  const carRent = carPeriod(draft.nights, draft.carDays)
  const carLength = carRent.to - carRent.from
  const pickJourney = ({ from, to }: Pick<Journey, 'from' | 'to'>, mode: JourneyMode) => {
    const { [`${from}>${to}`]: _old, ...tickets } = draft.tickets
    set({ journeys: { ...draft.journeys, [`${from}>${to}`]: mode }, tickets })
  }
  /** A departure of ONCF: a train, or a coach, which counts as a bus. */
  const pickTicket = ({ from, to }: Pick<Journey, 'from' | 'to'>, ticket: TrainDeparture) =>
    set({ journeys: { ...draft.journeys, [`${from}>${to}`]: ticketMode(ticket) }, tickets: { ...draft.tickets, [`${from}>${to}`]: ticket } })
  const airportTrip = { nights: draft.nights, transportMode: draft.transportMode, carDays: draft.carDays, airportRides: draft.airportRides }
  const pickAirportRide = (end: 'in' | 'out', mode: AirportMode) => set({ airportRides: { ...draft.airportRides, [end]: mode } })
  /** One choice for all of them: it sets every journey again, and he can still change each one. */
  const pickTransport = (transportMode: Draft['transportMode']) => set({ transportMode, journeys: {}, tickets: {}, airportRides: {} })
  /** Nothing was chosen for one journey alone. */
  const sameForAll = Object.keys(draft.journeys).length === 0 && Object.keys(draft.airportRides ?? {}).length === 0
  const farKm = airport && city ? Math.round(distanceKm(airport.lat, airport.lon, city.lat, city.lon) / 10) * 10 : 0

  const [services, setServices] = useState<ServiceDto[] | null>(null)
  const cityKey = city?.name ?? null
  const citiesKey = JSON.stringify(planned.map((one) => one.city))
  useEffect(() => {
    setServices(null)
    const names = JSON.parse(citiesKey) as string[]
    if (names.length === 0) return
    let gone = false
    let timer = 0
    // A failed load is retried: an empty list would wrongly say the city has nothing.
    const load = (attempt: number) => {
      Promise.all(names.map((name) => apiFetch<ServiceDto[]>(apiPath(`/catalog/services?city=${encodeURIComponent(name)}`))))
        .then((rows) => !gone && setServices(rows.flat()))
        .catch(() => {
          if (!gone && attempt < 6) timer = window.setTimeout(() => load(attempt + 1), 2000 * attempt)
        })
    }
    load(1)
    return () => {
      gone = true
      window.clearTimeout(timer)
    }
  }, [citiesKey])

  const people = draft.adults + draft.children
  const fitting = useMemo(() => (services ?? []).filter((one) => { const fit = capOf(one.capacity); return fit === null || fit >= people }), [services, people])
  const activities = useMemo(() => fitting.filter((one) => one.type === 'activity' && !isChef(one)), [fitting])
  const matching = useMemo(
    () => (draft.interests.length === 0 ? activities : activities.filter((one) => one.interests.some((interest) => draft.interests.includes(interest)))),
    [activities, draft.interests],
  )
  /** The outings he added himself that still fit his group. */
  const outings = useMemo(() => (services === null ? draft.outings : draft.outings.filter((one) => activities.some((other) => other.id === one.id))), [services, activities, draft.outings])
  const covered = useMemo(() => new Set(activities.flatMap((one) => one.interests)), [activities])
  const interestsOptional = services !== null && covered.size === 0
  const allStays = useMemo(() => fitting.filter((one) => one.type === 'stay' && one.city === stayCity?.name), [fitting, stayCity])

  /** What the partners really have free on his dates, for his group: rooms, cars and drivers. */
  const askFor = (name: string | undefined, date: string, nights: number) => (name && isDay(date) ? new URLSearchParams({ city: name, people: String(people), date, nights: String(nights) }).toString() : '')
  /** Drivers start in the first city; a car is looked up where and for as long as he wants it. */
  const wheelsKey = askFor(cityKey ?? undefined, draft.startDate, draft.nights)
  const carsKey = draft.transportMode === 'rental' && isDay(draft.startDate) ? askFor(carCity || undefined, addDaysIso(draft.startDate, carRent.from), carLength) : ''
  /** Rooms are looked up in the city he is choosing one in, for its own nights. */
  const offersKey = askFor(stayLeg?.city, stayLeg?.startDate ?? '', stayNights)
  const [found, setFound] = useState<Record<string, ServiceDto[]>>({})
  const [offersFailed, setOffersFailed] = useState(false)
  const [offersRound, setOffersRound] = useState(0)
  const wantedKeys = [...new Set([offersKey, wheelsKey, carsKey])].filter(Boolean).join('|')
  useEffect(() => {
    if (!wantedKeys) return
    const keys = wantedKeys.split('|')
    let gone = false
    let timer = 0
    const load = (attempt: number) => {
      Promise.all(keys.map(async (key) => [key, await apiFetch<ServiceDto[]>(apiPath(`/catalog/services?${key}`))] as const))
        .then((rows) => {
          if (gone) return
          setFound(Object.fromEntries(rows))
          setOffersFailed(false)
        })
        // Retried for the same reason: a failed load must not say that everything is taken.
        .catch(() => {
          if (gone) return
          setOffersFailed(true)
          if (attempt < 6) timer = window.setTimeout(() => load(attempt + 1), 2000 * attempt)
        })
    }
    timer = window.setTimeout(() => load(1), 200)
    return () => {
      gone = true
      window.clearTimeout(timer)
    }
  }, [wantedKeys, offersRound])
  /** Null while they are being looked up. */
  const offers = found[offersKey] ?? null
  const wheels = found[wheelsKey] ?? null
  const garage = found[carsKey] ?? null
  /** The stays with a room left on his nights; every stay of the city until he has dates. */
  const openStays = useMemo(() => (offersKey ? (offers ?? []).filter((one) => one.type === 'stay') : allStays), [offersKey, offers, allStays])
  const staysReady = services !== null && (!offersKey || offers !== null)
  const budgetCents = Math.round(Number(draft.budget) * 100) || 0
  /**
   * With a budget of his own there is no level to choose, so the budget says it: the best level that
   * similar trips reach for nine tenths of it. A level that costs no more than the one below has nothing of its own here.
   * Read before he picks a stay, which would move the prices.
   */
  const [levelPrices, setLevelPrices] = useState<PlanEstimateDto | null>(null)
  const level: Level = draft.budgetMode !== 'set' ? draft.level : !levelPrices ? 'comfort' : ([...LEVELS].reverse().find((one, i, down) => levelPrices[one] > (levelPrices[down[i + 1]!] ?? 0) && levelPrices[one] <= budgetCents * 0.9) ?? 'essential')
  const staySuggestions = useMemo(
    () =>
      rankStaySuggestions(openStays, {
        city: stayCity?.name ?? null,
        kind: draft.stayKind,
        level,
        budgetMode: draft.budgetMode,
        budgetCents,
        people,
        nights: stayNights,
        startDate: stayLeg?.startDate ?? draft.startDate,
        airport: stayIndex === 0 ? airport : null,
        interests: draft.interests,
        keepId: draft.stayId,
      }),
    [openStays, stayCity, draft.stayKind, level, draft.budgetMode, budgetCents, people, stayNights, stayLeg?.startDate, draft.startDate, stayIndex, airport, draft.interests, draft.stayId],
  )
  const stays = useMemo(() => staySuggestions.map((one) => one.service), [staySuggestions])
  const stay = draft.stayId ? ((staysReady ? openStays : allStays).find((one) => one.id === draft.stayId) ?? null) : null
  const stayDetail = stayDetailId ? (staySuggestions.find((one) => one.service.id === stayDetailId) ?? null) : null

  // Taken on the new dates, or too small for the group: say so instead of quietly dropping it.
  const lostStay = staysReady && draft.stayId !== null && stay === null
  useEffect(() => {
    if (!lostStay) return
    set({ stayId: null })
    setNotice(st('The stay you picked is not available for your dates and group any more. Choose another, or leave it to us.'))
  }, [lostStay, st])

  /* ---------- A car to drive himself ---------- */

  /** Null while they are being looked up. */
  const cars = useMemo(() => (draft.transportMode === 'rental' && garage ? garage.filter((one) => one.type === 'transport' && one.details?.car) : null), [garage, draft.transportMode])
  const carsFailed = draft.transportMode === 'rental' && garage === null && offersFailed
  /** What the drivers of the city have free on these days. Null while they are being looked up. */
  const rides = useMemo(() => wheels && wheels.filter((one) => one.type === 'transport' && !one.details?.car), [wheels])
  const car = draft.transportMode === 'rental' && draft.carId ? (cars?.find((one) => one.id === draft.carId) ?? null) : null
  const lostCar = cars !== null && draft.carId !== null && car === null
  useEffect(() => {
    if (!lostCar) return
    set({ carId: null })
    setNotice(moduleSay(locale)('The car you picked is not free for these dates. Choose another, or leave it to us.'))
  }, [lostCar, locale])
  /** The agencies with a free car, and where they are. */
  const agencies = useMemo(
    () =>
      [...new Set((cars ?? []).map((one) => one.partnerId))].map((id) => {
        const fleet = cars!.filter((one) => one.partnerId === id)
        const { terms } = fleet[0]!
        const days = Math.max(carLength, 1)
        return { id, fleet, terms, place: terms?.place ?? null, from: Math.min(...fleet.map((one) => carDayCents(one, Math.max(days, one.minNights)))) }
      }),
    [cars, carLength],
  )
  /** The youngest driver accepted: by the agency of his car, or by the easiest one while we choose. Null without cars. */
  const driverMin = agencies.length === 0 ? null : car ? (car.terms?.minAge ?? 18) : Math.min(...agencies.map((one) => one.terms?.minAge ?? 18))
  /** What a car costs for this trip: its days, with the reduction of a long rental. */
  const carPrice = (one: ServiceDto) => {
    const days = Math.max(carLength, one.minNights)
    const day = carDayCents(one, days)
    return { days, day, total: day * days }
  }
  /** The price of a night on his own dates: weekends, season and single nights counted in. */
  const nightly = (one: ServiceDto) => {
    const leg = legOfCity(one.city)
    return priceOf(one.priceCents) !== null && one.type === 'stay' && leg?.startDate ? Math.round(nightsCents(one, leg.startDate, leg.nights) / leg.nights) : one.priceCents
  }

  /* ---------- Prices ---------- */

  const bookedIn = (key: string) => held.cityBooked[key]?.on === true
  const allBooked = legs.length > 0 && legs.every((leg) => bookedIn(leg.key))
  /** Chefs of his cities who take his group, and among them those who can cook where he sleeps. */
  const around = fitting.filter((one) => isChef(one) && priceOf(one.priceCents) !== null && (one.details?.minPeople ?? 0) <= people && legs.some((leg) => leg.city === one.city))
  const chefs = around.filter((one) => {
    const key = legs.find((leg) => leg.city === one.city)!.key
    const bed = bookedIn(key) ? undefined : fitting.find((other) => other.id === held.cityStays[key])
    return chefServes(one, bed)
  })
  /** Before he picks a stay, its chef is only promised when one of the stays has one. */
  const chefsAround = around.length > 0
  const chefId = chefs.find((one) => one.id === draft.chef?.id)?.id ?? null
  const tripInput =
    city && isDay(draft.startDate)
      ? {
          city: city.name,
          cities: route.cities,
          ...(planned.length > 1 ? { cityNights: route.cityNights } : {}),
          ...(legs.length > 1 ? { cityStays: planned.map((one) => (bookedIn(one.key) || !one.nights ? null : (held.cityStays[one.key] ?? null))), cityBooked: planned.map((one) => (bookedIn(one.key) && one.nights ? '' : null)) } : {}),
          startDate: draft.startDate,
          nights: draft.nights,
          people,
          activities: outings.map((one) => one.title.slice(0, 120)),
          interests: draft.interests,
          dayPicks: draft.dayPicks ?? undefined,
          pace: draft.pace,
          arrivalTime: arrivalTimeOf(draft.clock),
          arrivalAirport: draft.airport ?? undefined,
          departureAirport: leavesFrom && leavesFrom.code !== draft.airport ? leavesFrom.code : undefined,
          departureClock: draft.leaveClock || undefined,
          stayMode: allBooked ? ('booked' as const) : ('recommend' as const),
          stayKind: allBooked ? undefined : (draft.stayKind ?? undefined),
          stayServiceId: bookedIn(city.key) ? undefined : (held.cityStays[city.key] ?? undefined),
          arrivalClock: clockChosen ? draft.clock : undefined,
          transportMode: draft.transportMode,
          carServiceId: draft.transportMode === 'rental' ? (draft.carId ?? undefined) : undefined,
          carDays: draft.transportMode === 'rental' && draft.carDays ? carRent : undefined,
          journeys: journeys.length > 0 ? journeys.map(({ from, to, mode, ticket }) => ({ from, to, mode, ...(ticket ? { ticket } : {}) })) : undefined,
          chef: draft.chef && chefsAround ? { evenings: draft.chef.evenings, serviceId: chefId ?? undefined } : undefined,
          airportRides: Object.keys(draft.airportRides).length > 0 ? { in: airportMode(airportTrip, 'in'), out: airportMode(airportTrip, 'out') } : undefined,
        }
      : null
  const tripKey = tripInput ? JSON.stringify(tripInput) : ''
  const [estimates, setEstimates] = useState<PlanEstimateDto | null>(null)
  const [pricing, setPricing] = useState(false)
  useEffect(() => {
    if (!tripKey) {
      setEstimates(null)
      return
    }
    let gone = false
    setPricing(true)
    const timer = window.setTimeout(() => {
      apiFetch<PlanEstimateDto>(apiPath('/plans/estimate'), { method: 'POST', body: tripKey })
        .then((next) => !gone && setEstimates(next))
        .catch(() => !gone && setEstimates(null))
        .finally(() => !gone && setPricing(false))
    }, 350)
    return () => {
      gone = true
      window.clearTimeout(timer)
    }
  }, [tripKey])
  const estimate = estimates?.[level] ?? 0
  const picky = Object.keys(held.cityStays).length > 0 || draft.carId !== null
  useEffect(() => {
    if (estimates && !picky) setLevelPrices(estimates)
  }, [estimates, picky])

  /* ---------- The plan itself, before he says who he is ---------- */

  const reading = step === 'review' || step === 'details'
  const planKey =
    reading && tripInput && (draft.budgetMode === 'auto' || budgetCents > 0)
      ? JSON.stringify({ ...tripInput, level, budgetMode: draft.budgetMode, budgetCents: draft.budgetMode === 'set' ? budgetCents : undefined })
      : ''
  const [drawn, setDrawn] = useState<{ key: string; plan: PlanPreviewDto | null; why?: string } | null>(null)
  const [round, setRound] = useState(0)
  useEffect(() => {
    if (!planKey) return
    let gone = false
    setDrawn((now) => (now?.key === planKey && now.plan ? now : null))
    apiFetch<PlanPreviewDto>(apiPath('/plans/preview'), { method: 'POST', body: planKey })
      .then((plan) => !gone && setDrawn({ key: planKey, plan }))
      .catch((caught) => !gone && setDrawn({ key: planKey, plan: null, why: explain(caught) }))
    return () => {
      gone = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planKey, round])
  /** The same plan that is created when he sends it. Null while it is drawn, or when it failed (`previewError`). */
  const preview = drawn?.key === planKey ? drawn.plan : null
  const previewError = drawn?.key === planKey && !drawn.plan ? (drawn.why ?? '') : null
  const drawAgain = () => {
    setDrawn(null)
    setRound((now) => now + 1)
  }

  /** What the trip costs: the plan's own total once it is drawn, before that an estimate, never above a budget he has set. */
  // Never the traveller's own budget: an estimate stays an estimate, and over-budget is shown as such.
  const total = preview ? preview.totals.totalCents : estimate
  /** A total only means something once the prices have been seen: from the comfort step on. */
  const showTotal = total > 0 && order(step) >= order('level')
  const { exchange } = useCurrency()
  const money = (cents: number) =>
    writePrice(cents, INTL_TAG[locale], exchange, { minimumFractionDigits: 0, maximumFractionDigits: 0 })
  /** Small sums keep their cents: a tourist tax, a price per kilometre. */
  const exact = (cents: number) =>
    writePrice(cents, INTL_TAG[locale], exchange, { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })

  /* ---------- The road from the airport to the stay ---------- */

  const booked = draft.stayMode === 'booked'
  /** The stay he picked; once the plan is drawn, the one we found for him. */
  const home = stay ?? preview?.items.find((one) => one.service?.type === 'stay' && one.service.city === stayCity?.name)?.service ?? null
  const bed = booked ? draft.stayPlace : home && home.lat !== null && home.lon !== null ? { lat: home.lat, lon: home.lon } : null
  /* The far end of the road on the transport step: his stay once he has one, the city he is going to before that. */
  // The road from the airport is the road to his first city.
  const landing = stayIndex === 0 ? airport : null
  const roadEnd = bed ?? (step === "transport" && draft.transportMode !== "none" && city ? { lat: city.lat, lon: city.lon } : null)
  const roadKey = landing && roadEnd ? `from=${landing.lat},${landing.lon}&to=${roadEnd.lat.toFixed(4)},${roadEnd.lon.toFixed(4)}` : ''
  const [roads, setRoads] = useState<Record<string, GeoRouteDto | null>>({})
  useEffect(() => {
    if (!roadKey || roads[roadKey] !== undefined) return
    let gone = false
    apiFetch<{ route: GeoRouteDto | null }>(apiPath(`/geo/route?${roadKey}`))
      .then(({ route }) => !gone && setRoads((now) => ({ ...now, [roadKey]: route })))
      .catch(() => !gone && setRoads((now) => ({ ...now, [roadKey]: null })))
    return () => {
      gone = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roadKey])
  /** undefined while it is being looked up, null when no road could be found. */
  const road = roadKey ? roads[roadKey] : null
  const bedKm = landing && bed ? distanceKm(landing.lat, landing.lon, bed.lat, bed.lon) : null
  const roadKm = landing && roadEnd ? distanceKm(landing.lat, landing.lon, roadEnd.lat, roadEnd.lon) : null

  /* ---------- Every way of the trip, from landing to take-off ---------- */

  /** Where he sleeps in a city: his own place, the stay he picked or was given, or the middle of the city before that. */
  const sleepsAt = (leg: (typeof legs)[number]): LonLat => {
    if (bookedIn(leg.key)) {
      const own = held.cityBooked[leg.key]?.place
      return own ? [own.lon, own.lat] : [leg.dest.lon, leg.dest.lat]
    }
    const picked = services?.find((one) => one.id === held.cityStays[leg.key]) ?? preview?.items.find((one) => one.service?.type === 'stay' && one.service.city === leg.city)?.service
    return picked && picked.lat !== null && picked.lon !== null ? [picked.lon, picked.lat] : [leg.dest.lon, leg.dest.lat]
  }
  const ways: Way[] = (() => {
    const [first, last] = [legs[0], legs[legs.length - 1]]
    if (!first || !last) return []
    const spotIn = (name: string, field: Airport | null): LonLat => {
      const leg = legs.find((one) => one.city === name)
      if (leg) return sleepsAt(leg)
      const trip = trips.find((one) => one.city === name)
      return trip ? [trip.dest.lon, trip.dest.lat] : field ? [field.lon, field.lat] : [first.dest.lon, first.dest.lat]
    }
    const list: Way[] = journeys.map((one) => ({ id: `${one.from}>${one.to}`, kind: 'road', day: one.day, mode: one.mode, journey: one, fromCity: one.from, toCity: one.to, from: spotIn(one.from, one.day === 0 ? airport : leavesFrom), to: spotIn(one.to, one.day === 0 ? airport : leavesFrom) }))
    if (airport && !(ends?.first && ends.city !== first.city)) list.unshift({ id: 'in', kind: 'in', day: 0, mode: airportMode(airportTrip, 'in'), fromCity: airport.city, toCity: first.city, from: [airport.lon, airport.lat], to: sleepsAt(first) })
    if (leavesFrom && !(ends?.last && ends.home !== last.city)) list.push({ id: 'out', kind: 'out', day: draft.nights, mode: airportMode(airportTrip, 'out'), fromCity: last.city, toCity: leavesFrom.city, from: sleepsAt(last), to: [leavesFrom.lon, leavesFrom.lat] })
    return list.sort((a, b) => a.day - b.day)
  })()

  /* ---------- Address search ("I already booked") ---------- */

  const [places, setPlaces] = useState<GeoPlaceDto[]>([])
  const [rates, setRates] = useState<Record<string, Rate>>({})
  const [searching, setSearching] = useState(false)
  const wanted = step === 'stay' && booked ? query.trim() : ''
  // The city whose stay is being asked for, not the first one of the trip.
  const lat = stayCity?.lat
  const lon = stayCity?.lon
  const stayKeyName = stayCity?.name ?? null
  const stayFrom = stayLeg?.startDate ?? draft.startDate
  useEffect(() => {
    if (wanted.length < 3 || lat === undefined || lon === undefined || !stayKeyName) {
      setPlaces([])
      setSearching(false)
      return
    }
    let gone = false
    setSearching(true)
    const timer = window.setTimeout(() => {
      apiFetch<{ places: GeoPlaceDto[] }>(apiPath(`/geo/search?q=${encodeURIComponent(wanted)}&lat=${lat}&lon=${lon}&near=${encodeURIComponent(stayKeyName)}`))
        .then((next) => !gone && setPlaces(next.places))
        .catch(() => !gone && setPlaces([]))
        .finally(() => !gone && setSearching(false))
    }, 450)
    return () => {
      gone = true
      window.clearTimeout(timer)
    }
  }, [wanted, lat, lon, stayKeyName])

  const placesKey = places
    .slice(0, 3)
    .map((place) => place.id)
    .join(',')
  useEffect(() => {
    if (!placesKey || !stayKeyName || !isDay(stayFrom)) return
    let gone = false
    const ask = async (place: GeoPlaceDto) => {
      const params = new URLSearchParams({
        city: stayKeyName,
        name: place.name,
        checkIn: stayFrom,
        checkOut: addDaysIso(stayFrom, stayNights),
        adults: String(people),
        rooms: '1',
      })
      const answer = await apiFetch<{ rate: Rate | null }>(apiPath(`/geo/rate?${params.toString()}`)).catch(() => null)
      if (!gone && answer?.rate) setRates((now) => ({ ...now, [place.id]: answer.rate! }))
    }
    places.slice(0, 3).forEach((place) => void ask(place))
    return () => {
      gone = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placesKey, stayKeyName, stayFrom, stayNights, people])

  /* ---------- Moving between the steps ---------- */

  const check = (id: StepId): Problem[] => problemsIn(id, draft, { city, now: new Date(), interestsOptional, account: account ?? null, driverMin, cars: cars?.length === 0 ? 'none' : carsFailed ? 'failed' : null, flightLookup })
  const problemFor = (field: Field) => (tried.includes(field) ? (check(step).find((one) => one.field === field)?.message ?? null) : null)
  /** What stops the traveller before this step, if anything. */
  const stopBefore = (target: StepId) => {
    for (const id of steps.slice(0, Math.max(0, steps.indexOf(target)))) {
      const found = check(id)
      if (found.length > 0) return found
    }
    return null
  }

  function move(target: StepId, how: 'push' | 'replace' = 'push') {
    setWay(order(target) >= order(step) ? 1 : -1)
    setStep(target)
    setLayer(null)
    setQuery('')
    setFocus(null)
    setPeek(null)
    setError(null)
    setLow(false)
    setStayPrompt(false)
    setStayDetailId(null)
    setStayAt(null)
    const here = entry()
    const nextEntry: Entry = {
      trip: trip.current,
      step: target,
      depth: how === 'replace' || here?.layer ? (here?.depth ?? 0) : (here?.depth ?? 0) + 1,
      prev: how === 'replace' || here?.layer ? (here?.prev ?? null) : step,
    }
    // An open list or calendar gives its history entry to the next step.
    write(how === 'replace' || here?.layer ? 'replaceState' : 'pushState', nextEntry)
  }

  function halt(problems: Problem[]) {
    const first = problems[0]!
    setTried((now) => [...new Set([...now, ...problems.map((one) => one.field)])])
    if (first.step !== step) move(first.step)
    if (first.field === 'stay' && !(stayKey && unnamedStays(held).includes(stayKey))) setStayAt(unnamedStays(held)[0] ?? null)
    if (first.field === 'car' || first.field === 'driver') setRideTab('car')
    setLow(false)
    // The day is the one thing nobody can guess for him: the calendar opens instead of only asking.
    if (first.field === 'date') return openLayer('calendar', first.step)
    focusField(first.field)
  }

  /** Opens a step, or the first one before it that still needs something. */
  function go(target: StepId): boolean {
    if (target === step) return true
    const stop = order(target) > order(step) ? stopBefore(target) : null
    if (stop) {
      halt(stop)
      return false
    }
    setTried([])
    move(target)
    return true
  }

  /** A time makes the landing his own choice; null goes back to the one the plan assumes. */
  function chooseClock(clock: string | null) {
    set({ clock: clock ?? DEFAULT_CLOCK })
    setClockChosen(clock !== null)
  }

  /** His nights per city, before he chose one bed for all of them. */
  const sharedNights = useRef<number[]>([])
  /** One bed for the whole trip in this city, or null for a stay in each. What he picked in the others is kept. */
  function pickBase(key: string | null) {
    lookStays(key ?? stayKey ?? '')
    setDraft((now) => {
      if (key !== null && baseOf(now) === null) sharedNights.current = now.cityNights
      // Back to a stay in each: the nights he had shared out, when they still fit.
      const before = sharedNights.current
      const back = before.length === now.cities.length && before.reduce((sum, one) => sum + one, 0) === now.nights ? before : []
      return { ...now, cityNights: key === null ? back : now.cities.map((one) => (one === key ? now.nights : 0)), dayPicks: null, agencyId: null, carId: null }
    })
  }

  /** The same step, for the stay of another city. */
  function lookStays(key: string) {
    setWay(legs.findIndex((leg) => leg.key === key) >= stayIndex ? 1 : -1)
    setStayAt(key)
    // What was found in the other city is not an answer here.
    setPlaces([])
    setStayPrompt(false)
    setStayDetailId(null)
    setFocus(null)
    setPeek(null)
    setTried([])
    setQuery('')
  }

  const legTime = (leg: FlightLeg) => (leg === 'arrival' ? clockChosen : Boolean(draft.leaveClock))
  /** Whether a flight sheet holds something to confirm. */
  const legFilled = (leg: FlightLeg) => legTime(leg) || legPicked[leg]
  /**
   * Whether he already answered this flight, in whatever order he filled step 1.
   * Arrival needs its city (its hour is optional, so a city alone is an answer;
   * an hour alone is not). Return is answered by its city, its hour, or a skip.
   * An answered flight is never presented again by the flow: only tapping its
   * card reopens it, to change it.
   */
  const legEntered = (leg: FlightLeg) =>
    legSettled.current.has(leg) || (leg === 'arrival' ? Boolean(draft.airport) : legPicked.return || Boolean(draft.home) || Boolean(draft.leaveClock))
  const legMissing = (leg: FlightLeg) => !legEntered(leg)

  function openLeg(leg: FlightLeg | null) {
    legAsked.current = false
    setLegOpen(leg)
  }

  /** The answer to a flight sheet: what he filled in, or nothing. Then the other flight, then the next step. */
  function settleLeg(leg: FlightLeg, skip: boolean) {
    // Where he lands is the one thing the trip cannot do without.
    if (leg === 'arrival' && !draft.airport) return setTried((now) => [...new Set<Field>([...now, 'airport'])])
    if (skip) {
      if (leg === 'arrival') chooseClock(null)
      else {
        set({ leaveClock: '' })
        if (draft.airport) pickHome(draft.airport)
      }
      setLegPicked((now) => ({ ...now, [leg]: false }))
    }
    legSettled.current.add(leg)
    if (leg === 'arrival' && legMissing('return')) return setLegOpen('return')
    setLegOpen(null)
    if (leg === 'return' || legAsked.current) return next()
    // He filled the flights before the dates: the dates are what is asked next,
    // and confirming them will not present these sheets again.
    if (!draft.startDate && !editing) openLayer('calendar')
  }

  function advanceFromStay() {
    // One city after the other, then on to the transport.
    const following = legs[stayIndex + 1]
    if (following && !editing) return lookStays(following.key)
    if (editing) {
      const wrong = check(step)
      if (wrong.length > 0) return halt(wrong)
      if (!go('review')) return
      setEditing(false)
      setEditContact(false)
      return
    }
    go(steps[index + 1]!)
  }

  function next() {
    if (busy) return
    // Continue only moves on with a stay chosen, or once he has left the choice to us.
    if (step === 'stay' && draft.stayMode === 'recommend') {
      // No stay in the city yet, or none free on his dates: with nothing to choose, Continue moves on.
      if (staysReady && staySuggestions.length === 0) return letSafarChooseStay()
      if (!draft.stayId) {
        setStayPrompt(true)
        setLow(false)
        return
      }
      return advanceFromStay()
    }
    if (step === 'stay') {
      // Only this city: the next ones are asked in their turn.
      if (draft.stayName.trim().length < 2) return halt(check('stay'))
      return advanceFromStay()
    }
    // The cars decide whether this step can be left: wait for them, it is a matter of a second.
    if (step === 'transport' && draft.transportMode === 'rental' && cars === null && !carsFailed) return setNotice(st('Loading the rental cars…'))
    if (editing) {
      // His details come after the plan, so going back to it does not look at them by itself.
      const wrong = check(step)
      if (wrong.length > 0) return halt(wrong)
      if (!go('review')) return
      setEditing(false)
      setEditContact(false)
      return
    }
    if (index === steps.length - 1) return void submit()
    // Continue with no arrival date answers in the calendar itself: it opens on the missing
    // date, and the step does not move until one is chosen.
    if (!draft.startDate && step === 'arrival' && draft.flightEntry === 'number' && flightLookup) return halt(check(step))
    if (!draft.startDate && step === 'arrival') return openLayer('calendar')
    // A flight he has not filled in yet is asked for once; he can skip it.
    if (step === 'arrival' && draft.flightEntry === 'manual') {
      const missing = (['arrival', 'return'] as const).find(legMissing)
      if (missing) {
        legAsked.current = true
        return setLegOpen(missing)
      }
    }
    // The time sheet comes up once, with 14:00 ready, when he has never picked a time himself.
    // By flight number the lookup sets the time (or the default stands): no time sheet is mounted.
    go(steps[index + 1]!)
  }

  function back() {
    if (step === 'stay' && stayIndex > 0) return lookStays(legs[stayIndex - 1]!.key)
    const target = editing ? 'review' : steps[index - 1]
    if (!target) return
    const here = entry()
    if (here && here.depth > 0 && here.prev === target) return window.history.back()
    setEditing(false)
    setTried([])
    move(target)
  }

  function edit(target: StepId) {
    if (target === 'details') setEditContact(true)
    setEditing(true)
    setTried([])
    move(target)
  }

  function openLayer(name: Layer, over: StepId = step) {
    const here = entry()
    if (here?.layer) write('replaceState', { ...here, layer: name })
    else
      write('pushState', {
        trip: trip.current,
        step: over,
        depth: (here?.depth ?? 0) + 1,
        prev: over,
        layer: name,
      })
    setLayer(name)
  }

  const closing = useRef(false)
  function closeLayer() {
    // Going back takes a moment: a second close before it lands must not leave the step as well.
    if (entry()?.layer && !closing.current) {
      closing.current = true
      window.history.back()
    }
    setLayer(null)
  }

  /* ---------- Restore, remember, browser Back ---------- */

  useEffect(() => {
    // Returning to the planner starts a fresh trip. An earlier plan stays reachable at its own
    // link, so nothing of a past visit is carried back into the steps.
    const nextDraft = newDraft(destinations, prefill, airports)
    // The card of the landing page has asked all of step 1 already, so the trip goes on from step 2.
    let nextStep: StepId = nextDraft.startDate && prefill.airport === nextDraft.airport ? 'city' : 'arrival'
    trip.current = newTrip()
    const here = entry()
    const same = here?.trip === trip.current && nextStep !== 'arrival'
    if (same) nextStep = here!.step
    // Never reopen past a step that is no longer complete, such as a date that has gone by.
    const known = { city: destinations.find((dest) => dest.key === nextDraft.city) ?? null, now: new Date(), interestsOptional: true, account: null }
    const gap = STEP_IDS.slice(0, order(nextStep)).find((id) => id !== 'details' && problemsIn(id, nextDraft, known).length > 0)
    if (gap) nextStep = gap
    setDraft((now) => ({ ...nextDraft, name: nextDraft.name || now.name, email: nextDraft.email || now.email, whatsapp: nextDraft.whatsapp || now.whatsapp }))
    setStep(nextStep)
    write('replaceState', {
      trip: trip.current,
      step: nextStep,
      depth: same ? here!.depth : 0,
      prev: same ? here!.prev : null,
    })
    setReady(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Landing today: the time moves on with the clock, so it is never one that has gone by.
  useEffect(() => {
    // A time he never gave stays unknown: nothing moves it, and nobody reads it as his.
    if (!ready || !clockChosen) return
    const keepUp = () => {
      const least = earliestMinute(draft.startDate)
      if (least <= LAST_MINUTE && clockMinutes(draft.clock) < least) set({ clock: minutesClock(least) })
    }
    keepUp()
    const timer = window.setInterval(keepUp, 20_000)
    return () => window.clearInterval(timer)
  }, [ready, clockChosen, draft.startDate, draft.clock])

  // The account answered while the details step was open: it is not needed any more.
  useEffect(() => {
    if (ready && !steps.includes(step)) move('review', 'replace')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, steps, step])

  const onPop = useRef(() => undefined as void)
  onPop.current = () => {
    closing.current = false
    const here = entry()
    if (!here) return
    // Steps of a trip that has already been sent: pass over them.
    if (here.trip !== trip.current) return window.history.back()
    let target = steps.includes(here.step) ? here.step : 'review'
    const stop = order(target) > order(step) ? stopBefore(target) : null
    if (stop) target = stop[0]!.step
    if (target !== 'stay') setStayAt(null)
    setWay(order(target) >= order(step) ? 1 : -1)
    setStep(target)
    setLayer(here.layer ?? null)
    setQuery('')
    setError(null)
    setLow(false)
    setStayPrompt(false)
    if (target !== step) {
      setFocus(null)
      setPeek(null)
      setTried([])
      setEditing(false)
    }
  }
  useEffect(() => {
    const listen = () => onPop.current()
    window.addEventListener('popstate', listen)
    return () => window.removeEventListener('popstate', listen)
  }, [])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 6500)
    return () => window.clearTimeout(timer)
  }, [notice])
  useEffect(() => setNotice(null), [step])

  /* ---------- Send ---------- */

  function explain(caught: unknown): string {
    if (!(caught instanceof ApiError)) return st('Connection lost. Please try again.')
    if (caught.status === 429) return st('Too many tries in a short time. Wait a minute, then try again.')
    // The API answers in English: show its words only when they exist in this language.
    const known = locale === 'en' || translateSt(locale, caught.message) !== caught.message
    return caught.status < 500 && known ? st(caught.message) : st('We could not build your itinerary. Please try again.')
  }

  async function submit() {
    const stop = steps.map(check).find((found) => found.length > 0)
    if (stop) return halt(stop)
    if (!tripInput) return
    const phone = toInternational(draft.whatsapp)
    const parsed = createPlanSchema.safeParse({
      ...tripInput,
      children: draft.children,
      flightNumber: draft.flight.trim() || undefined,
      returnFlightNumber: draft.returnFlight.trim() || undefined,
      childAges: draft.ages.filter((age): age is number => age !== null),
      driverAge: draft.transportMode === 'rental' && Number(draft.driverAge) >= 18 ? Number(draft.driverAge) : undefined,
      notes: draft.notes.trim() || undefined,
      travellerName: draft.name,
      travellerContact: draft.email.trim() || phone,
      whatsapp: phone || undefined,
      stayName: legs.length === 1 && allBooked ? held.cityBooked[legs[0]!.key]!.name.trim() : undefined,
      cityBooked: legs.length > 1 ? planned.map((one) => (bookedIn(one.key) && one.nights ? held.cityBooked[one.key]!.name.trim() : null)) : undefined,
      level,
      budgetMode: draft.budgetMode,
      budgetCents: draft.budgetMode === 'set' ? budgetCents : undefined,
      locale,
      // The plan he read on step 8 travels with the order: the server saves that allocation, not a
      // second one drawn from the catalogue as it happens to be at this instant.
      previewToken: preview?.previewToken,
    })
    if (!parsed.success) {
      const at = STEP_OF_INPUT[String(parsed.error.issues[0]?.path[0])]
      if (at && at !== step) edit(at)
      setError(st('Something here needs fixing. Check it and try again.'))
      return
    }
    setBusy(true)
    setError(null)
    try {
      const created = await apiFetch<{ plan: { id: string; publicToken: string } }>(apiPath('/plans'), { method: 'POST', body: JSON.stringify(parsed.data) })
      // First number given by a signed-in traveller: keep it for the next trip. It must not
      // hold him on this screen — the plan already exists, so it saves behind the redirect.
      if (account && phone && !isWhatsapp(account.phone)) {
        void apiFetch(apiPath('/me/profile?role=traveller'), { method: 'PATCH', body: JSON.stringify({ phone }) }).catch(() => undefined)
      }
      rememberTrip(created.plan.id, created.plan.publicToken)
      setOpening(true)
      // The traveller page reads the plan by its public token, not by its id.
      router.push(embedded && account ? `/me/plans/${created.plan.id}` : `/plan/${created.plan.publicToken}`)
    } catch (caught) {
      setError(explain(caught))
      setBusy(false)
    }
  }

  /* ---------- Choices that touch more than one field ---------- */

  function pickAirport(code: string) {
    setLegPicked((now) => ({ ...now, arrival: true }))
    const one = airports.find((airport) => airport.code === code)
    const changed = code !== draft.airport
    set({ airport: code })
    setFocus(code)
    setTried([])
    if (!changed || !one) return
    setDraft((now) => {
      // The city he lands in is chosen for him in step 2, with the one he flies home from;
      // the cities he chose himself stay. Picking the airport he already has changes nothing.
      const back = now.home === code ? null : now.home
      const leaving = airports.find((airport) => airport.code === back)
      return withAutoCities({ ...now, home: back }, destinations, one, leaving)
    })
  }

  /** The airport he flies home from. Its city joins the trip as the last one, and leaves it again with the airport. */
  function pickHome(code: string) {
    setLegPicked((now) => ({ ...now, return: true }))
    const one = airports.find((airport) => airport.code === code)
    if (!one || code === leavesFrom?.code) return
    setTried([])
    setDraft((now) => {
      const back = code === now.airport ? null : code
      return withAutoCities({ ...now, home: back }, destinations, airport, one)
    })
  }

  /** New dates: each city keeps its nights as far as they still fit, and so does the rental car. */
  function pickDates(startDate: string, nights: number) {
    setTried([])
    setDraft((now) => ({
      ...now,
      startDate,
      nights,
      cityNights: now.cityNights.length === now.cities.length && now.cityNights.length > 0 ? (stretchNights(now.cityNights, nights) ?? []) : [],
      carDays: stretchCarDays(now.carDays, now.nights, nights),
      dayPicks: nights === now.nights && startDate === now.startDate ? now.dayPicks : null,
    }))
  }

  /**
   * Dates confirmed: ask only for the flights he has not answered yet, in order.
   * Both already answered (or skipped) goes straight to the cities step; a sheet
   * he answered before choosing dates is not presented again.
   */
  function confirmDates(startDate: string, nights: number) {
    pickDates(startDate, nights)
    if (step !== 'arrival' || draft.flightEntry !== 'manual') return
    const missing = (['arrival', 'return'] as const).find(legMissing)
    if (missing) {
      legAsked.current = true
      return setLegOpen(missing)
    }
    if (!editing) move(steps[index + 1]!)
  }

  /** A city's chip or pin: chosen it is taken out again, so several can be held and any can be dropped. */
  function pickCity(key: string) {
    const dest = destinations.find((one) => one.key === key)
    if (!dest) return
    if (dest.comingSoon) {
      setFocus(dest.key)
      setNotice(st('{city} is not open yet. We open each city as soon as we can deliver a trip there.', { city: placeName(dest.name, locale) }))
      return
    }
    // Arrival and departure cities stay chosen: they are where he lands and leaves.
    if (draft.cities.includes(dest.key) && draft.autoCities.includes(dest.key)) return
    if (!draft.cities.includes(dest.key) && draft.cities.length >= draft.nights) return setNotice(st('Your trip is too short for all these cities. Remove one, or choose longer dates.'))
    setNotice(null)
    setTried([])
    // Chosen or dropped, the info card closes so the route shows on the map.
    setFocus(null)
    setPeek(null)
    setDraft((now) => {
      // The city he lands in comes first; the others follow along the road to his flight home.
      const next = now.cities.includes(dest.key) ? now.cities.filter((other) => other !== dest.key) : [...now.cities, dest.key]
      // Taking an auto city out by hand is his choice: it stops being auto, so it is not put back.
      return withCities({ ...now, autoCities: now.autoCities.filter((key) => key !== dest.key) }, orderCities(next, destinations, airport, leavesFrom))
    })
  }

  /**
   * His own order of the cities, dragged on the timeline. The nights each city
   * holds travel with it; the flight cities keep their ends of the trip.
   */
  function moveCity(key: string, to: number) {
    setNotice(null)
    setDraft((now) => {
      const from = now.cities.indexOf(key)
      if (from < 0 || now.autoCities.includes(key)) return now
      const next = [...now.cities]
      next.splice(from, 1)
      next.splice(Math.max(0, Math.min(next.length, to)), 0, key)
      return withCities(now, next)
    })
  }

  /** Any number of nights here, 0 included: the other cities share what is left of the trip. */
  function shareCityNights(key: string, nights: number) {
    setDraft((now) => {
      const at = now.cities.indexOf(key)
      if (at < 0 || now.cities.length < 2) return now
      const cityNights = setNightsAt(nightsPerCity(now), at, nights)
      const moved = sleepsIn({ ...now, cityNights })[0] !== sleepsIn(now)[0]
      return { ...now, cityNights, dayPicks: null, ...(moved ? { agencyId: null, carId: null } : {}) }
    })
  }

  /** Looking at a city on the map without choosing it: its pin opens, the choice stays as it was. */
  function lookCity(key: string) {
    const dest = destinations.find((one) => one.key === key)
    if (!dest) return
    setNotice(null)
    setPeek(null)
    setFocus(dest.key)
  }

  /** A city card the hand scrolled to: the map looks at it too, and no card of another city stays open. */
  function peekCity(key: string) {
    setPeek(key)
    setFocus((now) => (now === key ? now : null))
  }

  function pickStay(id: string | null) {
    // The same row again gives the choice back to us.
    const next = id === draft.stayId ? null : id
    set({ stayId: next, stayMode: 'recommend' })
    setStayPrompt(false)
    // Chosen: its card makes way for the road that leads to it.
    setFocus(null)
    setPeek(null)
  }

  /** The explicit Choose button on a suggestion or in its detail: never a toggle. */
  function chooseStay(id: string) {
    set({ stayId: id, stayMode: 'recommend' })
    setStayPrompt(false)
    setFocus(null)
    setPeek(null)
  }

  /** The explicit escape from the suggestions: Safar keeps the choice, as before. */
  function letSafarChooseStay() {
    set({ stayId: null, stayMode: 'recommend' })
    setStayPrompt(false)
    setFocus(null)
    setPeek(null)
    advanceFromStay()
  }

  function pickStayMode(stayMode: Draft['stayMode']) {
    setStayPrompt(false)
    setStayDetailId(null)
    setFocus(null)
    setPeek(null)
    set({ stayMode })
  }

  function openStayDetail(id: string) {
    setStayDetailId(id)
    setFocus(null)
    setPeek(id)
    openLayer('stay')
  }

  /** Where a stay is: its pin alone on the map, over a small sheet. */
  function openStaySpot(id: string) {
    setStayDetailId(id)
    setFocus(null)
    setPeek(id)
    openLayer('spot')
  }

  /** An outing he adds to his trip, or takes out again, from its card on the map. */
  function toggleOuting(one: ServiceDto) {
    set({ outings: outings.some((other) => other.id === one.id) ? outings.filter((other) => other.id !== one.id) : [...outings, { id: one.id, title: one.title }].slice(-20) })
    setTried([])
  }

  /** One activity of the plan taken out of its day, put on another one, replaced, or added. */
  function changeDay(from: { day: number; serviceId: string } | null, to: { day: number; serviceId: string } | null) {
    const now = preview ? preview.items.flatMap((one) => (one.service?.type === 'activity' ? [{ day: one.dayIndex, serviceId: one.service.id }] : [])) : draft.dayPicks
    if (!now) return
    const next = now.filter((one) => !(from && one.day === from.day && one.serviceId === from.serviceId))
    if (to) next.push(to)
    setDraft((current) => ({
      ...current,
      dayPicks: next,
      outings: current.outings.filter((one) => one.id !== from?.serviceId || to?.serviceId === one.id),
    }))
  }

  /** The stay he has already booked, found on the map or typed. */
  function pickPlace(name: string, place: Draft['stayPlace']) {
    set({ stayName: name, stayPlace: place })
    setTried([])
    setFocus(null)
  }

  function pickKind(kind: StayKind | null) {
    setStayPrompt(false)
    // A picked stay of another kind would contradict the new wish.
    set({ stayKind: kind, stayId: stay && kind !== null && stay.stayKind !== kind ? null : draft.stayId })
  }

  // A detail whose stay left the catalogue must not leave the panel inert behind it.
  useEffect(() => {
    if ((layer === 'stay' || layer === 'spot') && services !== null && !stayDetail) closeLayer()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layer, services, stayDetail])

  return {
    embedded,
    destinations,
    airports,
    draft,
    set,
    step,
    steps,
    index,
    way,
    ready,
    low,
    setLow,
    layer,
    legOpen,
    legPicked,
    openLeg,
    legFilled,
    settleLeg,
    openLayer,
    closeLayer,
    editing,
    busy,
    opening,
    error,
    notice,
    setNotice,
    account: account ?? null,
    city,
    cityName,
    legs,
    stayIndex,
    stayCity,
    stayCityName,
    stayNights,
    lookStays,
    baseKey,
    pickBase,
    chosenCities,
    trips,
    leftOut,
    passing,
    nightsIn,
    bookedIn,
    shareCityNights,
    moveCity,
    arrivalKey,
    level,
    carsFailed,
    driverMin,
    loadOffers: () => setOffersRound((now) => now + 1),
    flightLookup,
    airport,
    far,
    farKm,
    services,
    activities,
    chefs,
    chefsAround,
    chefId,
    matching,
    covered,
    interestsOptional,
    allStays,
    openStays,
    staysReady,
    stays,
    stay,
    staySuggestions,
    stayDetail,
    stayPrompt,
    cars,
    rides,
    car,
    agencies,
    route,
    journeys,
    carCity,
    carRent,
    pickJourney,
    pickTicket,
    ways,
    pickAirportRide,
    pickTransport,
    sameForAll,
    rideTab,
    setRideTab,
    rideId,
    openRide: (id: string) => {
      setRideId(id)
      setFocus(null)
      if (layer !== 'ride') openLayer('ride')
    },
    outings,
    toggleOuting,
    changeDay,
    carPrice,
    nightly,
    exact,
    estimates,
    estimate,
    total,
    showTotal,
    preview,
    previewError,
    drawAgain,
    home,
    people,
    bed,
    roadEnd,
    roadKey,
    road,
    bedKm,
    roadKm,
    pricing,
    budgetCents,
    money,
    query,
    setQuery,
    places,
    rates,
    searching,
    problemFor,
    clockChosen,
    chooseClock,
    go,
    next,
    back,
    edit,
    pickAirport,
    pickCity,
    leavesFrom,
    homeKey,
    pickHome,
    pickDates,
    confirmDates,
    cities: chosenCities,
    citiesName,
    interestList,
    lookCity,
    peekCity,
    pickStay,
    chooseStay,
    letSafarChooseStay,
    pickStayMode,
    openStayDetail,
    openStaySpot,
    pickPlace,
    focus,
    setFocus,
    peek,
    setPeek,
    pickKind,
  }
}

export type Planner = ReturnType<typeof usePlanner>
export const PlannerContext = createContext<Planner | null>(null)
export function usePlan(): Planner {
  const value = useContext(PlannerContext)
  if (!value) throw new Error('usePlan must be used inside the trip planner')
  return value
}

/** Brings a field into view inside the step and puts the cursor there, once it has been drawn. */
function focusField(field: Field) {
  window.setTimeout(() => {
    const node = document.querySelector<HTMLElement>(`.pl [data-field='${field}']`)
    if (!node) return
    reveal(node)
    node.focus({ preventScroll: true })
  }, 120)
}

/** Scrolls only the step's own list, never the page around it. */
export function reveal(node: HTMLElement) {
  const body = node.closest<HTMLElement>('.pl-scroll')
  if (!body) return
  const at = node.getBoundingClientRect()
  const box = body.getBoundingClientRect()
  body.scrollTo({ top: body.scrollTop + at.top - box.top - (box.height - at.height) / 2, behavior: 'smooth' })
}

const priceOf = (v: unknown): number | null => (typeof v === 'number' && v > 0 ? v : null)
const capOf = (v: unknown): number | null => (typeof v === 'number' && v > 0 ? v : null)
