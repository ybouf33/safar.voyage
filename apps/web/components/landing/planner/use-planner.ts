'use client'

import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  AIRPORTS,
  airportServes,
  arrivalTimeOf,
  addDaysIso,
  createPlanSchema,
  distanceKm,
  type GeoPlaceDto,
  type PlanEstimateDto,
  type ServiceDto,
  type StayKind,
  type UserDto,
} from '@safar/shared'
import { ApiError, apiFetch, apiPath } from '@/lib/api'
import { rememberTrip } from '@/lib/prefs'
import type { Destination } from '../destinations-data'
import { INTL_TAG } from '../format'
import { placeName } from '../home/names'
import { useLanguage } from '../language'
import { translateSt, useSt } from '../start-i18n'
import {
  STEP_IDS,
  STEP_OF_INPUT,
  isDay,
  isWhatsapp,
  newDraft,
  problemsIn,
  readDraft,
  toInternational,
  withPrefill,
  type Draft,
  type Field,
  type Problem,
  type StepId,
  type TripPrefill,
} from './model'

const STORE = 'safar.wizard.v2'
type Saved = { trip: string; asked: string; step: StepId; draft: unknown }

/** Something open over the step. It has its own history entry, so the phone's Back key closes it. */
export type Layer = 'search' | 'calendar' | 'countries' | 'city'
type Entry = { trip: string; step: StepId; depth: number; prev: StepId | null; layer?: Layer }
export type Rate = { provider: string; amount: number; currency: string }

const entry = () => ((window.history.state as { safarPlanner?: Entry } | null)?.safarPlanner ?? null)
// The router keeps its own keys in the same state, so they are always carried along.
const write = (how: 'pushState' | 'replaceState', next: Entry) => window.history[how]({ ...window.history.state, safarPlanner: next }, '')
const newTrip = () => Math.random().toString(36).slice(2, 10)
const order = (step: StepId) => STEP_IDS.indexOf(step)

export function usePlanner({ destinations, prefill, embedded }: { destinations: Destination[]; prefill: TripPrefill; embedded: boolean }) {
  const st = useSt()
  const router = useRouter()
  const { locale } = useLanguage()
  const [draft, setDraft] = useState<Draft>(() => newDraft(destinations, prefill))
  const [step, setStep] = useState<StepId>('arrival')
  const [way, setWay] = useState<1 | -1>(1)
  const [layer, setLayer] = useState<Layer | null>(null)
  const [ready, setReady] = useState(false)
  const [tried, setTried] = useState<Field[]>([])
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // Opened from the review: Continue goes straight back there instead of through every step.
  const [editing, setEditing] = useState(false)
  const [low, setLow] = useState(false)
  const [query, setQuery] = useState('')
  const trip = useRef('')
  const asked = useMemo(() => JSON.stringify(prefill), [prefill])
  const set = (patch: Partial<Draft>) => setDraft((current) => ({ ...current, ...patch }))

  /* ---------- Account ---------- */

  const [account, setAccount] = useState<UserDto | null | undefined>(undefined)
  const [editContact, setEditContact] = useState(false)
  useEffect(() => {
    let gone = false
    apiFetch<UserDto>(apiPath('/auth/me'))
      .then((me) => {
        if (gone) return
        if (me.role !== 'traveller') return setAccount(null)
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

  /* ---------- Catalogue ---------- */

  const city = destinations.find((dest) => dest.key === draft.city && !dest.comingSoon) ?? null
  const cityName = city ? placeName(city.name, locale) : ''
  const airport = AIRPORTS.find((one) => one.code === draft.airport) ?? null
  /** Landing at an airport of another city: nothing in the plan covers the way between the two. */
  const far = Boolean(airport && city && !airportServes(airport.code, city.name, city.lat, city.lon))
  const farKm = airport && city ? Math.round(distanceKm(airport.lat, airport.lon, city.lat, city.lon) / 10) * 10 : 0

  const [services, setServices] = useState<ServiceDto[] | null>(null)
  const cityKey = city?.name ?? null
  useEffect(() => {
    setServices(null)
    if (!cityKey) return
    let gone = false
    let timer = 0
    // A failed load is retried: an empty list would wrongly say the city has nothing.
    const load = (attempt: number) => {
      apiFetch<ServiceDto[]>(apiPath(`/catalog/services?city=${encodeURIComponent(cityKey)}`))
        .then((rows) => !gone && setServices(rows))
        .catch(() => {
          if (!gone && attempt < 6) timer = window.setTimeout(() => load(attempt + 1), 2000 * attempt)
        })
    }
    load(1)
    return () => {
      gone = true
      window.clearTimeout(timer)
    }
  }, [cityKey])

  const fitting = useMemo(() => (services ?? []).filter((one) => { const fit = capOf(one.capacity); return fit === null || fit >= draft.people }), [services, draft.people])
  const activities = useMemo(() => fitting.filter((one) => one.type === 'activity'), [fitting])
  const matching = useMemo(
    () => (draft.interests.length === 0 ? activities : activities.filter((one) => one.interests.some((interest) => draft.interests.includes(interest)))),
    [activities, draft.interests],
  )
  const covered = useMemo(() => new Set(activities.flatMap((one) => one.interests)), [activities])
  const interestsOptional = services !== null && covered.size === 0
  const allStays = useMemo(() => fitting.filter((one) => one.type === 'stay'), [fitting])
  const stays = useMemo(
    () =>
      allStays
        .filter((one) => draft.stayKind === null || one.stayKind === draft.stayKind)
        .sort((a, b) => Number(b.level === draft.level) - Number(a.level === draft.level) || (priceOf(a.priceCents) ?? Number.MAX_SAFE_INTEGER) - (priceOf(b.priceCents) ?? Number.MAX_SAFE_INTEGER)),
    [allStays, draft.stayKind, draft.level],
  )
  const stay = draft.stayId ? (allStays.find((one) => one.id === draft.stayId) ?? null) : null

  // More travellers than the picked stay can hold: say so instead of quietly dropping it.
  const lostStay = services !== null && draft.stayId !== null && stay === null
  useEffect(() => {
    if (!lostStay) return
    set({ stayId: null })
    setNotice(st('The stay you picked does not fit your group any more. Choose another, or leave it to us.'))
  }, [lostStay, st])

  /* ---------- Prices ---------- */

  const tripInput =
    city && isDay(draft.startDate)
      ? {
          city: city.name,
          startDate: draft.startDate,
          nights: draft.nights,
          people: draft.people,
          interests: draft.interests,
          pace: draft.pace,
          arrivalTime: arrivalTimeOf(draft.clock),
          arrivalAirport: draft.airport ?? undefined,
          stayMode: draft.stayMode,
          stayKind: draft.stayMode === 'recommend' ? (draft.stayKind ?? undefined) : undefined,
          stayServiceId: draft.stayMode === 'recommend' ? (draft.stayId ?? undefined) : undefined,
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
  const estimate = estimates?.[draft.level] ?? 0
  const budgetCents = Math.round(Number(draft.budget) * 100) || 0
  /** What the trip is expected to cost: never more than a budget the traveller has set. */
  const total = draft.budgetMode === 'set' && estimate > budgetCents ? budgetCents : estimate
  const money = (cents: number) =>
    new Intl.NumberFormat(INTL_TAG[locale], { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(cents / 100)

  /* ---------- Address search ("I already booked") ---------- */

  const [places, setPlaces] = useState<GeoPlaceDto[]>([])
  const [rates, setRates] = useState<Record<string, Rate>>({})
  const [searching, setSearching] = useState(false)
  const wanted = step === 'stay' && draft.stayMode === 'booked' ? query.trim() : ''
  const lat = city?.lat
  const lon = city?.lon
  useEffect(() => {
    if (wanted.length < 3 || lat === undefined || lon === undefined || !cityKey) {
      setPlaces([])
      setSearching(false)
      return
    }
    let gone = false
    setSearching(true)
    const timer = window.setTimeout(() => {
      apiFetch<{ places: GeoPlaceDto[] }>(apiPath(`/geo/search?q=${encodeURIComponent(wanted)}&lat=${lat}&lon=${lon}&near=${encodeURIComponent(cityKey)}`))
        .then((next) => !gone && setPlaces(next.places))
        .catch(() => !gone && setPlaces([]))
        .finally(() => !gone && setSearching(false))
    }, 450)
    return () => {
      gone = true
      window.clearTimeout(timer)
    }
  }, [wanted, lat, lon, cityKey])

  const placesKey = places
    .slice(0, 3)
    .map((place) => place.id)
    .join(',')
  useEffect(() => {
    if (!placesKey || !cityKey || !isDay(draft.startDate)) return
    let gone = false
    const ask = async (place: GeoPlaceDto) => {
      const params = new URLSearchParams({
        city: cityKey,
        name: place.name,
        checkIn: draft.startDate,
        checkOut: addDaysIso(draft.startDate, draft.nights),
        adults: String(draft.people),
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
  }, [placesKey, cityKey, draft.startDate, draft.nights, draft.people])

  /* ---------- Moving between the steps ---------- */

  const check = (id: StepId): Problem[] => problemsIn(id, draft, { city, now: new Date(), interestsOptional, account: account ?? null })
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
    setError(null)
    setLow(false)
    const here = entry()
    // An open list or calendar gives its history entry to the next step.
    if (how === 'replace' || here?.layer) write('replaceState', { trip: trip.current, step: target, depth: here?.depth ?? 0, prev: here?.prev ?? null })
    else write('pushState', { trip: trip.current, step: target, depth: (here?.depth ?? 0) + 1, prev: step })
  }

  function halt(problems: Problem[]) {
    const first = problems[0]!
    setTried((now) => [...new Set([...now, ...problems.map((one) => one.field)])])
    if (first.step !== step) move(first.step)
    setLow(false)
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

  function next() {
    if (busy) return
    if (step === 'review') return void submit()
    if (editing) {
      if (!go('review')) return
      setEditing(false)
      setEditContact(false)
      return
    }
    go(steps[index + 1]!)
  }

  function back() {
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

  function openLayer(name: Layer) {
    const here = entry()
    if (here?.layer) write('replaceState', { ...here, layer: name })
    else write('pushState', { trip: trip.current, step, depth: (here?.depth ?? 0) + 1, prev: step, layer: name })
    setLayer(name)
  }

  function closeLayer() {
    if (entry()?.layer) window.history.back()
    setLayer(null)
  }

  /* ---------- Restore, remember, browser Back ---------- */

  useEffect(() => {
    const fresh = newDraft(destinations, prefill)
    let nextDraft = fresh
    let nextStep: StepId = 'arrival'
    trip.current = newTrip()
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(STORE) ?? 'null') as Saved | null
      if (saved?.trip) {
        trip.current = saved.trip
        // The opening step always opens on the default city: a draft that never left it holds no
        // choice worth keeping, and restoring it would reopen on whatever was tapped last time.
        const past = STEP_IDS.includes(saved.step) && saved.step !== 'arrival'
        nextDraft = past ? readDraft(saved.draft, destinations, fresh) : fresh
        if (past) nextStep = saved.step
        // The link asks for something this draft was not started from: the newer choice wins.
        if (asked !== '{}' && saved.asked !== asked) {
          nextDraft = withPrefill(nextDraft, destinations, prefill)
          nextStep = 'arrival'
        }
      }
    } catch {
      // A damaged draft is not worth a broken planner: start clean.
    }
    const here = entry()
    const same = here?.trip === trip.current && nextStep !== 'arrival'
    if (same) nextStep = here!.step
    // Never reopen past a step that is no longer complete, such as a date that has gone by.
    const known = { city: destinations.find((dest) => dest.key === nextDraft.city) ?? null, now: new Date(), interestsOptional: true, account: null }
    const gap = STEP_IDS.slice(0, order(nextStep)).find((id) => id !== 'details' && problemsIn(id, nextDraft, known).length > 0)
    if (gap) nextStep = gap
    setDraft((now) => ({ ...nextDraft, name: nextDraft.name || now.name, email: nextDraft.email || now.email, whatsapp: nextDraft.whatsapp || now.whatsapp }))
    setStep(nextStep)
    write('replaceState', { trip: trip.current, step: nextStep, depth: same ? here!.depth : 0, prev: same ? here!.prev : null })
    setReady(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const sent = useRef(false)
  useEffect(() => {
    if (!ready || sent.current) return
    try {
      window.sessionStorage.setItem(STORE, JSON.stringify({ trip: trip.current, asked, step, draft } satisfies Saved))
    } catch {
      // Storage can be full or blocked; the planner works without it.
    }
  }, [ready, asked, step, draft])

  // The account answered while the details step was open: it is not needed any more.
  useEffect(() => {
    if (ready && !steps.includes(step)) move('review', 'replace')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, steps, step])

  const onPop = useRef(() => undefined as void)
  onPop.current = () => {
    const here = entry()
    if (!here) return
    // Steps of a trip that has already been sent: pass over them.
    if (here.trip !== trip.current) return window.history.back()
    let target = steps.includes(here.step) ? here.step : 'review'
    const stop = order(target) > order(step) ? stopBefore(target) : null
    if (stop) target = stop[0]!.step
    setWay(order(target) >= order(step) ? 1 : -1)
    setStep(target)
    setLayer(here.layer ?? null)
    setQuery('')
    setError(null)
    setLow(false)
    if (target !== step) {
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
    return caught.status < 500 && known ? st(caught.message) : st('Could not build the plan. Please try again.')
  }

  async function submit() {
    const stop = stopBefore('review')
    if (stop) return halt(stop)
    if (!tripInput) return
    const phone = toInternational(draft.whatsapp)
    const parsed = createPlanSchema.safeParse({
      ...tripInput,
      cities: [tripInput.city],
      travellerName: draft.name,
      travellerContact: draft.email.trim() || phone,
      whatsapp: phone || undefined,
      arrivalClock: draft.clock,
      stayName: draft.stayMode === 'booked' ? draft.stayName.trim() : undefined,
      level: draft.level,
      budgetMode: draft.budgetMode,
      budgetCents: draft.budgetMode === 'set' ? budgetCents : undefined,
      locale,
    })
    if (!parsed.success) {
      const at = STEP_OF_INPUT[String(parsed.error.issues[0]?.path[0])]
      if (at) edit(at)
      setError(st('Something here is not accepted. Please check it and try again.'))
      return
    }
    setBusy(true)
    setError(null)
    try {
      const created = await apiFetch<{ plan: { id: string; publicToken: string } }>(apiPath('/plans'), { method: 'POST', body: JSON.stringify(parsed.data) })
      // First number given by a signed-in traveller: keep it for the next trip.
      if (account && phone && !isWhatsapp(account.phone)) {
        await apiFetch(apiPath('/me/profile'), { method: 'PATCH', body: JSON.stringify({ phone }) }).catch(() => undefined)
      }
      rememberTrip(created.plan.id)
      // This trip is done: the planner opens empty next time.
      sent.current = true
      try {
        window.sessionStorage.removeItem(STORE)
      } catch {
        // Nothing was stored then.
      }
      // The traveller page reads the plan by its public token, not by its id.
      router.push(embedded && account ? `/me/plans/${created.plan.id}` : `/plan/${created.plan.publicToken}`)
    } catch (caught) {
      setError(explain(caught))
      setBusy(false)
    }
  }

  /* ---------- Choices that touch more than one field ---------- */

  function pickAirport(code: string) {
    set({ airport: code })
    setTried([])
  }

  function pickCity(key: string) {
    const dest = destinations.find((one) => one.key === key)
    if (!dest) return
    if (dest.comingSoon) {
      setNotice(st('{city} is not open yet. We open each city as soon as we can deliver a trip there.', { city: placeName(dest.name, locale) }))
      return
    }
    setNotice(null)
    setTried([])
    if (dest.key === draft.city) return
    set({ city: dest.key, stayId: null, stayChosen: null, stayName: '', stayPlace: null })
  }

  function pickStay(id: string | null) {
    // Closing the card clears stayId but not the choice, so the chosen pin keeps its colour.
    set({ stayId: id === draft.stayId ? null : id, stayChosen: id ?? draft.stayChosen, stayMode: 'recommend' })
  }

  function pickKind(kind: StayKind | null) {
    // A picked stay of another kind would contradict the new wish.
    set({ stayKind: kind, stayId: stay && kind !== null && stay.stayKind !== kind ? null : draft.stayId })
  }

  return {
    embedded,
    destinations,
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
    openLayer,
    closeLayer,
    editing,
    busy,
    error,
    notice,
    setNotice,
    account: account ?? null,
    city,
    cityName,
    airport,
    far,
    farKm,
    services,
    activities,
    matching,
    covered,
    interestsOptional,
    allStays,
    stays,
    stay,
    estimates,
    estimate,
    total,
    pricing,
    budgetCents,
    money,
    query,
    setQuery,
    places,
    rates,
    searching,
    problemFor,
    go,
    next,
    back,
    edit,
    pickAirport,
    pickCity,
    pickStay,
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
  const body = node.closest<HTMLElement>('.pl-body')
  if (!body) return
  const at = node.getBoundingClientRect()
  const box = body.getBoundingClientRect()
  body.scrollTo({ top: body.scrollTop + at.top - box.top - (box.height - at.height) / 2, behavior: 'smooth' })
}

const priceOf = (v: unknown): number | null => (typeof v === 'number' && v > 0 ? v : null)
const capOf = (v: unknown): number | null => (typeof v === 'number' && v > 0 ? v : null)
