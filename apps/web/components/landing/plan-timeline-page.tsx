'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import {
  AlertCircle,
  ArrowRight,
  ArrowLeftRight,
  Baby,
  BedDouble,
  Binoculars,
  BookmarkPlus,
  CalendarDays,
  CalendarPlus,
  Car,
  Check,
  ChevronUp,
  Info,
  Loader2,
  Map as MapIcon,
  MapPin,
  Minus,
  Moon,
  Pencil,
  PlaneLanding,
  PlaneTakeoff,
  Plus,
  Printer,
  Send,
  Share2,
  Shuffle,
  Sun,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import {
  addDaysIso,
  buildTimeline,
  CITY_PHOTOS,
  cleanServiceTitle,
  type CatalogCityDto,
  type ItemStatus,
  type PlanItemDto,
  type PlanResponse,
  type ServiceDto,
  fareOf, homeAirport, dayTrips, tripLegs, type ServiceType, type Interest } from '@safar/shared'
import { useKnownAirports } from '@/lib/airports'
import { Terms } from '@/components/modules/terms'
import { apiFetch, apiPath } from '@/lib/api'
import { moduleSay } from '@/lib/module-words'
import { CURRENCY_WORDS } from '@/components/currency/words'
import '@/components/currency/currency.css'
import { useCurrency } from '@/lib/currency'
import { formatMoney } from './format'
import { placeName } from './home/names'
import { INTEREST_INFO } from './interests'
import { useLanguage } from './language'
import { moroccoToday } from './planner/model'
import { PlacePage, usePlace } from './planner/place-page'
import { CalendarGrid, useDay, useDrive, useNights, useParty, usePeople, useRange } from './planner/when'
import { planNote, useSt } from './start-i18n'
import { download, tripCalendar } from './trip/calendar'
import { BuyTicket, JOURNEY_INFO, useJourney } from './planner/journeys'
import { canMoveTo, cleanText, costOf, fits, ideasFor, lineLabel, isChange, isIn, isLocked, isOff, isOffer, LEVEL_LABEL, paidFor, rowsOf, SLOT_LABEL, swapsFor, TYPE_LABEL, undoOf, withFee, type Day, type FreePart, type PlanEdit } from './trip/model'
import { LiveTrip, type LiveStop } from './trip/live-trip'
import { metersBetween, tellHere, useDone, useLivePosition, useLiveRoad, useTripPush } from './trip/use-live'
import { directionsLink } from './planner/place-page'
import { Sheet } from './trip/sheet'
import { DayRoute } from './trip/day-route'
import { CENTRE, type Centres, serviceSubject, spotOf, stopsOf, TripMap, useLegs, useWide } from './trip/trip-map'
import './planner/planner.css'
import './trip/trip.css'

const TYPE_ICON: Record<ServiceType, typeof Car> = { transport: Car, stay: BedDouble, activity: Binoculars }
const FREE: Record<FreePart, { label: string; Icon: typeof Sun }> = {
  day: { label: 'Free day', Icon: Sun },
  afternoon: { label: 'Free afternoon', Icon: Sun },
  evening: { label: 'Free evening', Icon: Moon },
}
const NEW_PRICE = { label: 'New price: your approval is required', tone: 'ask' }
const CHANGE = { label: 'Proposed change: your approval is required', tone: 'ask' }
const ITEM_STATUS: Record<ItemStatus, { label: string; tone: string } | null> = {
  proposed: null,
  sent: { label: 'Awaiting partner confirmation', tone: 'wait' },
  accepted: { label: 'Confirmed', tone: 'yes' },
  declined: { label: 'Declined', tone: 'no' },
  expired: { label: 'No response', tone: 'no' },
}
const TYPES: ServiceType[] = ['activity', 'stay', 'transport']
const POLL_MS = 20_000
const UNDO_MS = 8_000
/** Close enough to have arrived: an address is rarely the door itself. */
const HERE_M = 150

type Panel =
  | { view: 'item' | 'swap' | 'move'; id: string }
  | { view: 'add'; day: number; part: FreePart | null; type: ServiceType }
  | { view: 'trip' | 'total' | 'send' | 'cancel' }

/** fetch throws a TypeError when the server cannot be reached. Only for calls that are safe to repeat. */
async function withRetry<T>(call: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await call()
    } catch (caught) {
      if (!(caught instanceof TypeError) || attempt === 4) throw caught
      await new Promise((resolve) => window.setTimeout(resolve, attempt * 1000))
    }
  }
}

const shapeOf = ({ startDate, nights, people, children }: PlanResponse['plan']) => ({ startDate, nights, adults: people - children, children })

/** What to show first, asked for by a menu of the dashboard. */
export type OpenAt = { view: 'item' | 'swap' | 'move' | 'add' | 'trip' | 'send' | 'cancel'; item: string | null; day: number }

/** The trip page. `embedded` is the same trip inside the traveller's dashboard, addressed by its own id. */
const IS_ID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

export function PlanTimelinePage({ id, embedded = false, openAt, onOpened, onChange }: { id: string; embedded?: boolean; openAt?: OpenAt; onOpened?: () => void; onChange?: (next: PlanResponse) => void }) {
  const st = useSt()
  const road = useJourney()
  const { locale } = useLanguage()
  const dayText = useDay()
  const nightsText = useNights()
  const peopleText = usePeople()
  const partyText = useParty()
  const rangeText = useRange()
  const { time, length } = useDrive()
  const wide = useWide()
  const { exchange } = useCurrency()
  const money = (cents: number | null, whole = false) => formatMoney(cents || null, locale, exchange, whole)

  const [data, setData] = useState<PlanResponse | null>(null)
  const [catalog, setCatalog] = useState<ServiceDto[]>([])
  const [photo, setPhoto] = useState(CITY_PHOTOS.marrakech.src)
  const [centres, setCentres] = useState<Centres>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [panel, setPanel] = useState<Panel | null>(null)
  /** Keeps the last panel drawn while the sheet slides away. */
  const lastPanel = useRef<Panel>({ view: 'total' })
  if (panel) lastPanel.current = panel
  const [toast, setToast] = useState<{ text: string; undo?: PlanEdit } | null>(null)
  const [skipped, setSkipped] = useState<Record<string, number>>({})
  /** The day on show, in the list and on the map. Null is the whole trip. */
  const [picked, setPicked] = useState<{ day: number | null; way: 'on' | 'back' }>({ day: null, way: 'on' })
  /** The pin whose card is open, and the row under the mouse. */
  const [focus, setFocus] = useState<string | null>(null)
  const [lit, setLit] = useState<string | null>(null)
  const spot = usePlace()
  const [shape, setShape] = useState({ startDate: '', nights: 1, adults: 1, children: 0 })
  const railRef = useRef<HTMLDivElement>(null)
  const topRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<HTMLDivElement>(null)

  const say = useCallback(
    (caught: unknown) => (caught instanceof TypeError ? st('Connection lost. Please try again.') : caught instanceof Error ? st(caught.message) : st('Something went wrong. Please try again.')),
    [st],
  )

  // The traveller's links carry the public token, older WhatsApp links the plan's id (read only); every change addresses the plan by its id.
  const planId = data?.plan.id ?? id
  const airports = useKnownAirports()
  /**
   * The plan's own link token. The API asks for it on every change, so a leaked id on its own can no
   * longer answer prices, cancel or edit: the traveller's link carries the token with it.
   */
  const planToken = data?.plan.publicToken ?? (IS_ID.test(id) ? '' : id)
  const withToken = (init: RequestInit): RequestInit =>
    planToken ? { ...init, headers: { ...(init.headers as Record<string, string> | undefined), 'x-plan-token': planToken } } : init
  const load = useCallback(() => withRetry(() => apiFetch<PlanResponse>(apiPath(embedded ? `/me/plans/${id}` : IS_ID.test(id) ? `/plans/${id}` : `/public/status/${id}`))).then(setData), [id, embedded])
  useEffect(() => {
    load().catch((caught) => setError(say(caught)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load])

  const city = data?.plan.city
  const cityList = data ? JSON.stringify([...tripLegs(data.plan), ...dayTrips(data.plan)].map((one) => one.city)) : ''
  useEffect(() => {
    if (!city || !cityList) return
    const names = JSON.parse(cityList) as string[]
    Promise.all(names.map((name) => apiFetch<ServiceDto[]>(apiPath(`/catalog/services?city=${encodeURIComponent(name)}`))))
      .then((rows) => setCatalog(rows.flat()))
      .catch(() => undefined)
    apiFetch<CatalogCityDto[]>(apiPath('/catalog/cities'))
      .then((rows) => {
        const row = rows.find((one) => one.city === city)
        if (row?.image) setPhoto(row.image)
        setCentres(Object.fromEntries(rows.filter((one) => names.includes(one.city)).map((one) => [one.city, { lat: one.lat, lon: one.lon }])))
      })
      .catch(() => undefined)
  }, [city, cityList])

  // Partner answers appear on their own while some are still pending.
  const waiting = data?.items.some((item) => item.status === 'sent') ?? false
  useEffect(() => {
    if (!waiting || busy) return
    const timer = window.setInterval(() => void load().catch(() => undefined), POLL_MS)
    return () => window.clearInterval(timer)
  }, [waiting, busy, load])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), toast.undo ? UNDO_MS : 4_000)
    return () => window.clearTimeout(timer)
  }, [toast])

  const days = useMemo(() => (data ? buildTimeline(data.items, data.plan.startDate, data.plan.nights) : []), [data])
  const over = data ? addDaysIso(data.plan.startDate, data.plan.nights) < moroccoToday() : false
  const editable = Boolean(data) && Boolean(planToken) && data!.plan.status !== 'cancelled' && !over
  const shaping = editable && data!.plan.status === 'planned'

  // One idea per free moment, never the same one twice on the page.
  const ideas = useMemo(() => {
    const found = new Map<string, { service: ServiceDto; more: boolean }>()
    if (!data || !shaping) return found
    const shown = new Set<string>()
    for (const day of days) {
      for (const row of rowsOf(day, data.plan, true)) {
        if (row.kind !== 'free') continue
        const key = `${day.dayIndex}-${row.part}`
        const list = ideasFor(catalog, data, row.part).filter((one) => !shown.has(one.id) && isIn(data.plan, one, day.dayIndex))
        const service = list[(skipped[key] ?? 0) % list.length]
        if (!service) continue
        shown.add(service.id)
        found.set(key, { service, more: list.length > 1 })
      }
    }
    return found
  }, [data, days, catalog, skipped, shaping])

  // A shorter trip can leave the day on show behind.
  const shownDay = picked.day !== null && picked.day < days.length ? picked.day : null
  const airport = airports.find((one) => one.code === data?.plan.arrivalAirport)
  const home = airports.find((one) => one.code === (data ? homeAirport(data.plan) : null))
  // The drives of the day on show: the same stops the map draws.
  const stops = data && shownDay !== null ? stopsOf(data, days[shownDay], airport, centres, home) : []
  const legs = useLegs(stops.map((stop) => stop.at))
  /** The drive that ends at this stop. */
  const driveTo = (id: string | undefined) => {
    const index = stops.findIndex((stop) => stop.id === id)
    const leg = index > 0 ? legs[index - 1] : null
    return leg && leg.meters > 150 ? `${time(leg.seconds)} · ${length(leg.meters / 1000)}` : null
  }

  /* ---------- The trip as it happens ---------- */
  const [now, setNow] = useState(() => moroccoToday())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(moroccoToday()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  const mine = Boolean(data) && (embedded || Boolean(planToken)) && data!.plan.status !== 'cancelled' && !over
  const todayAt = mine ? days.findIndex((day) => day.date === now) : -1
  const today = todayAt >= 0 ? days[todayAt] : undefined
  const done = useDone(planId)
  const position = useLivePosition(planId, Boolean(today))
  const push = useTripPush(planId, (path, body) => apiFetch(apiPath(`/plans/${planId}${path}`), withToken({ method: 'POST', body: JSON.stringify(body) })))
  const [asking, setAsking] = useState(false)
  const ahead = useMemo<LiveStop[]>(() => {
    if (!data || !today) return []
    const named = stopsOf(data, today, airport, centres, home).map((stop): LiveStop => ({ ...stop, name: stop.kind === 'city' ? st('City centre') : stop.kind === 'airport' ? st('{city} airport', { city: placeName((stop.id === home?.code ? home : airport)?.city ?? '', locale) }) : stop.name }))
    // The day starts where he slept, or where he landed: that place is behind him.
    const list = named[0] && named[0].kind !== 'activity' ? named.slice(1) : named
    for (const { item } of today.entries) {
      if (item.service?.type === 'activity' && !isOff(item) && !spotOf(item)) list.push({ id: item.id, kind: 'activity', at: null, name: cleanServiceTitle(item.service.title) })
    }
    // In the evening he goes back to where he sleeps tonight.
    const bed = today.kind === 'return' ? undefined : named.filter((stop) => stop.kind === 'stay' || stop.kind === 'city').at(-1)
    return bed && list.at(-1)?.id !== bed.id && !(today.kind !== 'day' && list.length === 0) ? [...list, { ...bed, id: `${bed.id}:night` }] : list
  }, [data, today, airport, centres, home, st, locale])
  const isDone = (id: string) => done.done.includes(`${now}:${id}`)
  const nextStop = ahead.find((stop) => !isDone(stop.id)) ?? null
  const way = useLiveRoad(position.at, nextStop?.at ?? null)
  const here = Boolean(position.at && nextStop?.at && metersBetween(position.at, nextStop.at) < HERE_M)
  const arrived = here && nextStop ? `${now}:${nextStop.id}` : null
  const told = useRef<string | null>(null)
  useEffect(() => {
    if (!arrived || told.current === arrived) return
    told.current = arrived
    void tellHere(st('You have arrived'), nextStop?.name ?? '', window.location.pathname).catch(() => undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each place he reaches
  }, [arrived])
  async function askPush(off = false) {
    setAsking(true)
    try {
      if (off) await push.disable()
      else await push.enable()
    } catch {
      setToast({ text: st('Notifications could not be changed. Please try again.') })
    } finally {
      setAsking(false)
    }
  }
  /** One tap asks for both: notifications first, as a browser only asks right after a tap. */
  async function startLive() {
    if (push.state === 'off') await askPush()
    position.start()
    showLive()
  }
  function showLive() {
    if (todayAt < 0) return
    pick(todayAt)
    if (!wide) mapRef.current?.parentElement?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }

  /** Opens a place on the map, on its own day. */
  const look = (id: string, day: number) => {
    if (day !== shownDay) pick(day)
    setFocus((now) => (now === id && day === shownDay ? null : id))
    // On a phone the map may be out of sight above the list.
    if (!wide) mapRef.current?.parentElement?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }
  const pick = (day: number | null) => {
    setPicked({ day, way: (day ?? -1) >= (shownDay ?? -1) ? 'on' : 'back' })
    setFocus(null)
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    // Deep in a long list, the day he asks for starts at its top again.
    const top = topRef.current
    if (top && top.getBoundingClientRect().top < 0) top.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' })
  }
  useEffect(() => {
    const rail = railRef.current
    const chip = rail?.children[shownDay === null ? 0 : shownDay + 1] as HTMLElement | undefined
    if (!rail || !chip) return
    rail.scrollBy({ left: chip.getBoundingClientRect().left - rail.getBoundingClientRect().left - (rail.clientWidth - chip.clientWidth) / 2, behavior: 'smooth' })
  }, [shownDay])

  const open = (next: Panel) => {
    setError(null)
    setPanel(next)
  }
  const close = () => {
    setError(null)
    setPanel(null)
  }

  // Opens what was asked for once, and only when the trip still allows it.
  useEffect(() => {
    if (!openAt || !data) return
    const { view, item: itemId, day } = openAt
    const item = data.items.find((one) => one.id === itemId)
    const free = !item || !isLocked(item)
    if (view === 'item' && item) open({ view, id: item.id })
    else if ((view === 'swap' || view === 'move') && item) open({ view: editable && free ? view : 'item', id: item.id })
    else if (view === 'add' && editable) open({ view, day: Math.min(Math.max(day, 0), data.plan.nights), part: null, type: day >= data.plan.nights ? 'transport' : 'activity' })
    else if (view === 'send' && editable && data.items.some((one) => one.status === 'proposed')) open({ view })
    else if (view === 'cancel' && editable) open({ view })
    else if (view === 'trip' && editable && !data.items.some(isLocked)) {
      setShape(shapeOf(data.plan))
      open({ view })
    }
    onOpened?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the request or the trip arrives, not on every edit
  }, [openAt, data === null])

  async function run(key: string, call: () => Promise<PlanResponse>): Promise<PlanResponse | null> {
    if (busy) return null
    setBusy(key)
    setError(null)
    try {
      const next = await call()
      setData(next)
      onChange?.(next)
      return next
    } catch (caught) {
      setError(say(caught))
      return null
    } finally {
      setBusy(null)
    }
  }

  /** Saves one edit, closes the sheet and offers the way back. */
  async function edit(key: string, body: PlanEdit, done: string, undoable = true): Promise<void> {
    const before = data
    const after = await run(key, () => apiFetch<PlanResponse>(apiPath(`/plans/${planId}`), withToken({ method: 'PATCH', body: JSON.stringify(body) })))
    if (!before || !after) return
    setPanel(null)
    setToast({ text: done, undo: undoable ? undoOf(before, after) : undefined })
  }
  /** His yes or no to what a partner proposes instead. */
  async function answerPrice(item: PlanItemDto, accept: boolean) {
    const priceCents = item.offeredPriceCents
    if (priceCents === null) return
    const next = await run(accept ? 'price-yes' : 'price-no', () => apiFetch<PlanResponse>(apiPath(`/plans/${planId}/items/${item.id}/price`), withToken({ method: 'POST', body: JSON.stringify({ accept, priceCents, offeredAt: item.offeredAt ?? undefined }) })))
    // The proposal may have moved in the meantime: he sees the one that counts now.
    if (!next) return void load().catch(() => undefined)
    if (accept) close()
    setToast({ text: st(accept ? '{title} is confirmed' : isChange(item) ? 'You declined the change. You can choose another option.' : 'You declined the new price. You can choose another option.', { title: cleanServiceTitle(item.offeredService?.title) || nameOf(item) }) })
  }
  const post = (key: string, path: string) => run(key, () => withRetry(() => apiFetch<PlanResponse>(apiPath(`/plans/${planId}${path}`), withToken({ method: 'POST' }))))

  if (!data) {
    return error ? (
      <div className="tp-gone">
        <AlertCircle size={30} aria-hidden="true" />
        <h1>{st('This trip could not be opened')}</h1>
        <p>{error}</p>
        <Link href={embedded ? '/me/new' : '/start'} className="tp-cta">
          {st('Plan a new trip')}
        </Link>
      </div>
    ) : (
      <div className="tp tp-wait" aria-busy="true">
        <span />
        <span />
        <span />
      </div>
    )
  }

  const { plan, totals, items } = data
  const cityText = (plan.cities?.length > 0 ? plan.cities : [plan.city]).map((name) => placeName(name, locale)).join(' · ')
  const landsIn = airport ? placeName(airport.city, locale) : cityText
  const locked = items.some(isLocked)
  const fresh = items.filter((item) => item.status === 'proposed')
  const live = items.filter((item) => !isOff(item))
  const accepted = items.filter((item) => item.status === 'accepted').length
  const partners = new Set(fresh.map((item) => item.partnerId)).size
  const overBudget = plan.budgetMode === 'set' && totals.remainingCents < 0
  const endDate = addDaysIso(plan.startDate, plan.nights)

  const list = (change?: { id: string; serviceId?: string; dayIndex?: number }) =>
    items.map((item) => ({ id: item.id, serviceId: change?.id === item.id && change.serviceId ? change.serviceId : item.serviceId, ...(change?.id === item.id && change.dayIndex !== undefined ? { dayIndex: change.dayIndex } : {}) }))
  const nameOf = (item: PlanItemDto) => cleanServiceTitle(item.service?.title)
  const dayName = (day: Day) => `${st('Day {n}', { n: day.dayIndex + 1 })}${day.kind === 'day' ? '' : ` · ${st(day.kind === 'arrival' ? 'Arrival' : 'Departure')}`}${day.kind === 'day' && plan.journeys.some((one) => one.day === day.dayIndex) ? ` · ${st('Travel day')}` : ''}`

  const canChange = (item: PlanItemDto) => editable && !isLocked(item)
  const wordsOf = (item: PlanItemDto) => ({
    type: item.service ? st(TYPE_LABEL[item.service.type]) : '',
    facts: item.service?.level ? [st(LEVEL_LABEL[item.service.level])] : [],
    price: paidFor(item) ? money(paidFor(item)) : '',
  })

  const add = (service: ServiceDto, day: number) => void edit(service.id, { addItems: [{ serviceId: service.id, dayIndex: day }] }, st('{title} added', { title: cleanServiceTitle(service.title) }))
  const remove = (item: PlanItemDto) => void edit(item.id, { items: list().filter((one) => one.id !== item.id) }, st('{title} removed', { title: nameOf(item) }))
  const swap = (item: PlanItemDto, service: ServiceDto) => void edit(service.id, { items: list({ id: item.id, serviceId: service.id }) }, st('Replaced with {title}', { title: cleanServiceTitle(service.title) }))
  const move = (item: PlanItemDto, day: Day) => void edit(`move-${day.dayIndex}`, { items: list({ id: item.id, dayIndex: day.dayIndex }) }, st('Moved to {day}', { day: dayText(day.date) }))

  async function share() {
    const url = `${window.location.origin}/status/${plan.publicToken}`
    try {
      if (navigator.share) await navigator.share({ title: `Safar · ${cityText}`, url })
      else {
        await navigator.clipboard.writeText(url)
        setToast({ text: st('Link copied') })
      }
    } catch (caught) {
      // Closing the share menu is not a problem worth a message.
      if (!(caught instanceof DOMException && caught.name === 'AbortError')) setToast({ text: url })
    }
  }
  function toCalendar() {
    const notes = days
      .map((day) => {
        const lines = day.entries.filter(({ item }) => !isOff(item)).map(({ item, slot }) => `• ${st(lineLabel(item, slot))}: ${nameOf(item)}`)
        const roads = plan.journeys.filter((one) => one.day === day.dayIndex && one.mode !== 'driver').map((one) => `• ${st(JOURNEY_INFO[one.mode].label)}: ${road.title(one)}`)
        return [`${dayName(day)} · ${dayText(day.date)}`, ...roads, ...lines].join('\n')
      })
      .join('\n\n')
    const url = planToken ? `${window.location.origin}/status/${planToken}` : window.location.href
    download('safar-trip.ics', 'text/calendar;charset=utf-8', tripCalendar({ id: plan.id, title: `Safar · ${cityText}`, startDate: plan.startDate, nights: plan.nights, notes, url }))
  }
  function print() {
    // On paper the trip is whole, whatever day was on show.
    flushSync(() => setPicked({ day: null, way: 'on' }))
    window.print()
  }
  async function send() {
    const asked = partners
    if (await post('send', '/send')) {
      setPanel(null)
      setToast({ text: asked === 1 ? st('Sent to 1 partner') : st('Sent to {n} partners', { n: asked }) })
    }
  }

  const stage = plan.status === 'confirmed' ? 3 : plan.status === 'cancelled' || over ? 0 : locked || plan.status === 'sent' || plan.status === 'partially_confirmed' ? 2 : 1
  const story =
    plan.status === 'cancelled'
      ? st('This trip has been cancelled.')
      : over
        ? st('This trip has ended. Thank you for travelling with Safar.')
        : stage === 3
          ? st('All your bookings are confirmed. We wish you a pleasant trip.')
          : stage === 2
            ? st('{n} of {total} services confirmed. This page updates automatically.', { n: accepted, total: live.length })
            : planToken
              ? st('Review your itinerary and adjust any service. Nothing is booked until you confirm.')
              : ''

  const spin = <Loader2 size={17} className="animate-spin" aria-hidden="true" />
  const chooser = (service: ServiceDto, onPick: () => void, side: React.ReactNode) => {
    const Icon = TYPE_ICON[service.type]
    return (
      <li key={service.id}>
        <button type="button" className="tp-pick" disabled={busy !== null} onClick={onPick}>
          <span className="tp-tile" data-type={service.type}>
            {busy === service.id ? spin : <Icon size={19} aria-hidden="true" />}
          </span>
          <span className="tp-pick-text">
            <b>{cleanServiceTitle(service.title)}</b>
            <small>{service.location ?? cleanText(service.description)}</small>
          </span>
          {side}
        </button>
      </li>
    )
  }

  /* ---------- The sheet ---------- */
  const view = panel ?? lastPanel.current
  const target = 'id' in view ? items.find((item) => item.id === view.id) : undefined
  const party = shape.adults + shape.children
  const shapeChanged = shape.startDate !== plan.startDate || shape.nights !== plan.nights || party !== plan.people || shape.children !== plan.children
  const comesOff = shape.nights < plan.nights ? live.filter((item) => item.service?.type === 'activity' && item.dayIndex >= shape.nights) : []
  const tooSmall = party > plan.people ? live.filter((item) => item.service && !fits(item.service, party)) : []

  let sheet: { title: string; note?: React.ReactNode; back?: () => void; body: React.ReactNode; foot?: React.ReactNode } = { title: st('Trip total'), body: null }
  if (view.view === 'item' && target?.service) {
    const item = target
    const service = target.service
    const offer = isOffer(item) ? item.offeredPriceCents : null
    const status = offer !== null ? (isChange(item) ? CHANGE : NEW_PRICE) : ITEM_STATUS[item.status]
    const own = editable && !isLocked(item)
    const about = serviceSubject(service, wordsOf(item))
    const place = service.lat !== null && service.lon !== null ? `${service.lat},${service.lon}` : service.location ? `${service.location}, ${plan.city}` : null
    sheet = {
      title: nameOf(item),
      body: (
        <>
          <p className="tp-price">
            {offer !== null && paidFor(item) !== null && paidFor(item) !== offer && <s><bdi>{money(paidFor(item))}</bdi></s>}
            <bdi>{money(offer ?? paidFor(item))}</bdi>
            {offer === null && item.quantity > 1 && item.unitPriceCents ? (
              <small>
                <bdi>
                  {item.quantity} × {money(item.unitPriceCents)}
                </bdi>
              </small>
            ) : null}
          </p>
          {status && (
            <span className="tp-tag" data-tone={status.tone}>
              {st(status.label)}
            </span>
          )}
          {offer !== null && (
            <div className="tp-offer">
              <p>{st(isChange(item) ? 'The partner can take this booking with this change. It is only booked if you accept.' : 'The partner can take this booking at this price. It is only booked if you accept.')}</p>
              {isChange(item) && (
                <dl>
                  {item.offeredService && (
                    <div>
                      <dt>{st('Instead of {title}', { title: nameOf(item) })}</dt>
                      <dd>
                        {/* eslint-disable-next-line @next/next/no-img-element -- may come from the partner's own site */}
                        {item.offeredService.imageUrl && <img src={item.offeredService.imageUrl} alt="" loading="lazy" />}
                        {cleanServiceTitle(item.offeredService.title)}
                      </dd>
                    </div>
                  )}
                  {item.offeredDayIndex !== null && (
                    <div>
                      <dt>{st('Instead of {title}', { title: dayText(addDaysIso(plan.startDate, item.dayIndex)) })}</dt>
                      <dd>{dayText(addDaysIso(plan.startDate, item.offeredDayIndex))}</dd>
                    </div>
                  )}
                </dl>
              )}
              {item.offerNote && <blockquote dir="auto">{item.offerNote}</blockquote>}
              {editable && (
                <div>
                  <button type="button" className="tp-cta" disabled={busy !== null} onClick={() => void answerPrice(item, true)}>
                    <span>
                      {st('Accept')} · <bdi>{money(offer)}</bdi>
                    </span>
                    {busy === 'price-yes' ? spin : <Check size={18} aria-hidden="true" />}
                  </button>
                  <button type="button" className="tp-no" disabled={busy !== null} onClick={() => void answerPrice(item, false)}>
                    {busy === 'price-no' ? spin : <X size={17} aria-hidden="true" />}
                    {st('Refuse')}
                  </button>
                </div>
              )}
            </div>
          )}
          <p className="tp-about">{isOff(item) && item.declineReason ? st(item.declineReason) : cleanText(service.description)}</p>
          {!isOff(item) && <Terms terms={service.terms} offer={service.details} type={service.type} say={moduleSay(locale)} money={(cents) => formatMoney(cents, locale)} title={moduleSay(locale)('Before you confirm')} />}
          {isLocked(item) && offer === null && <p className="tp-note">{st('This request has been sent to the partner and can no longer be changed online.')}</p>}
          <div className="tp-acts">
            {about && (
              <button type="button" onClick={() => (close(), spot.show(about))}>
                <Info size={18} aria-hidden="true" />
                {st('Details')}
              </button>
            )}
            {own && (
              <button type="button" onClick={() => open({ view: 'swap', id: item.id })}>
                <ArrowLeftRight size={18} aria-hidden="true" />
                {st('Replace')}
              </button>
            )}
            {own && service.type === 'activity' && days.length > 1 && (
              <button type="button" onClick={() => open({ view: 'move', id: item.id })}>
                <CalendarDays size={18} aria-hidden="true" />
                {st('Change day')}
              </button>
            )}
            {place && (
              <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`} target="_blank" rel="noreferrer">
                <MapPin size={18} aria-hidden="true" />
                {st('Open in Maps')}
              </a>
            )}
            {own && (
              <button type="button" data-tone="no" disabled={busy !== null} onClick={() => remove(item)}>
                {busy === item.id ? spin : <Trash2 size={18} aria-hidden="true" />}
                {st('Remove')}
              </button>
            )}
          </div>
        </>
      ),
    }
  } else if (view.view === 'swap' && target) {
    const item = target
    const now = paidFor(item)
    const options = swapsFor(catalog, data, item)
    sheet = {
      title: st('Replace {title}', { title: nameOf(item) }),
      note: options.length > 0 ? st('Price differences are applied to your trip total.') : undefined,
      back: () => open({ view: 'item', id: item.id }),
      body: (
        <ul className="tp-picks">
          {options.length === 0 && <li className="tp-empty">{st('No other options are currently available.')}</li>}
          {options.map((service) => {
            const cost = costOf(service, plan)
            const gap = cost === null || now === null ? null : withFee(cost) - withFee(now)
            return chooser(
              service,
              () => swap(item, service),
              <span className="tp-gap" data-sign={gap === null ? undefined : gap < 0 ? 'less' : gap > 0 ? 'more' : undefined}>
                <bdi>{gap === null ? money(cost) : gap === 0 ? st('Same price') : `${gap > 0 ? '+' : '−'}${money(Math.abs(gap))}`}</bdi>
              </span>,
            )
          })}
        </ul>
      ),
    }
  } else if (view.view === 'move' && target) {
    const item = target
    const free = days.filter((day) => canMoveTo(day, item, plan))
    sheet = {
      title: st('Choose a day for {title}', { title: nameOf(item) }),
      back: () => open({ view: 'item', id: item.id }),
      body: (
        <ul className="tp-picks">
          {free.length === 0 && <li className="tp-empty">{st('No other day is available for this activity.')}</li>}
          {free.map((day) => {
            const count = day.entries.filter((entry) => entry.item.service?.type === 'activity' && !isOff(entry.item)).length
            return (
              <li key={day.dayIndex}>
                <button type="button" className="tp-pick" disabled={busy !== null} onClick={() => move(item, day)}>
                  <span className="tp-tile">{busy === `move-${day.dayIndex}` ? spin : <CalendarDays size={19} aria-hidden="true" />}</span>
                  <span className="tp-pick-text">
                    <b>{dayText(day.date, { weekday: 'long', day: 'numeric', month: 'long' })}</b>
                    <small>{count === 0 ? st('No activities planned') : count === 1 ? st('1 activity planned') : st('{n} activities planned', { n: count })}</small>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      ),
    }
  } else if (view.view === 'add') {
    const day = days[view.day]
    const taken = new Set(items.map((item) => item.serviceId))
    const options = (view.type === 'activity' ? ideasFor(catalog, data, view.part) : catalog).filter((one) => isIn(plan, one, view.day) && one.type === view.type && !taken.has(one.id) && fits(one, plan.people))
    sheet = {
      title: view.part ? st(view.part === 'evening' ? 'Suggestions for the evening' : view.part === 'afternoon' ? 'Suggestions for the afternoon' : 'Suggestions for the day') : st('Add a service'),
      note: day && dayText(day.date, { weekday: 'long', day: 'numeric', month: 'long' }),
      body: (
        <>
          {!view.part && (
            <div className="tp-types">
              {TYPES.map((type) => (
                <button key={type} type="button" aria-pressed={view.type === type} onClick={() => open({ ...view, type })}>
                  {st(TYPE_LABEL[type])}
                </button>
              ))}
            </div>
          )}
          <ul className="tp-picks">
            {options.length === 0 && <li className="tp-empty">{st('No other options are currently available.')}</li>}
            {options.map((service) =>
              chooser(
                service,
                () => add(service, view.day),
                <span className="tp-gap">
                  <bdi>{money(costOf(service, plan))}</bdi>
                  <Plus size={16} aria-hidden="true" />
                </span>,
              ),
            )}
          </ul>
        </>
      ),
    }
  } else if (view.view === 'trip') {
    const stepper = (key: 'nights' | 'adults' | 'children', label: string, min: number, max: number) => (
      <div className="tp-stepper">
        <span>{st(label)}</span>
        <button type="button" className="tp-round" aria-label={`${st(label)} −1`} disabled={shape[key] <= min} onClick={() => setShape((now) => ({ ...now, [key]: now[key] - 1 }))}>
          <Minus size={17} aria-hidden="true" />
        </button>
        <b aria-live="polite">{shape[key]}</b>
        <button type="button" className="tp-round" aria-label={`${st(label)} +1`} disabled={shape[key] >= max} onClick={() => setShape((now) => ({ ...now, [key]: now[key] + 1 }))}>
          <Plus size={17} aria-hidden="true" />
        </button>
      </div>
    )
    sheet = {
      title: st('Dates and travellers'),
      body: (
        <>
          <div className="tp-steppers">
            {stepper('nights', 'Nights', 1, 21)}
            {stepper('adults', 'Adults', 1, 20 - shape.children)}
            {stepper('children', 'Children', 0, Math.min(19, 20 - shape.adults))}
          </div>
          <CalendarGrid key={plan.startDate} value={shape.startDate} nights={shape.nights} onPick={(startDate) => setShape((now) => ({ ...now, startDate }))} />
        </>
      ),
      foot: (
        <>
          {tooSmall.length > 0 ? (
            <p className="tp-note">{st('Not suitable for {n} travellers: {list}. Please replace it first.', { n: party, list: tooSmall.map(nameOf).join(', ') })}</p>
          ) : (
            comesOff.length > 0 && <p className="tp-note">{st('The following will be removed: {list}.', { list: comesOff.map(nameOf).join(', ') })}</p>
          )}
          <div className="tp-foot">
            <p>
              <b>
                {dayText(shape.startDate || plan.startDate)} <ArrowRight size={14} className="rtl:rotate-180" aria-hidden="true" /> {dayText(addDaysIso(shape.startDate || plan.startDate, shape.nights))}
              </b>
              <small>
                {nightsText(shape.nights)} · {partyText(shape.adults, shape.children)}
              </small>
            </p>
            <button
              type="button"
              className="tp-cta"
              disabled={!shapeChanged || tooSmall.length > 0 || busy !== null}
              onClick={() =>
                void edit(
                  'trip',
                  {
                    ...(shape.startDate !== plan.startDate ? { startDate: shape.startDate } : {}),
                    ...(shape.nights !== plan.nights ? { nights: shape.nights } : {}),
                    ...(party !== plan.people || shape.children !== plan.children ? { people: party, children: shape.children } : {}),
                  },
                  st('Trip updated'),
                )
              }
            >
              {busy === 'trip' && spin}
              {st('Update my trip')}
            </button>
          </div>
        </>
      ),
    }
  } else if (view.view === 'send') {
    sheet = {
      title: st('Confirm your trip'),
      body: (
        <>
          <ol className="tp-next">
            <li>{partners === 1 ? st('We send your request to 1 local partner via WhatsApp.') : st('We send your request to {n} local partners via WhatsApp.', { n: partners })}</li>
            <li>{st('Partners aim to reply within 24 hours. Their replies appear on this page.')}</li>
            <li>{st('Once sent, these services and your travel dates can no longer be changed online.')}</li>
          </ol>
          <dl className="tp-lines">
            {fresh.map((item) => (
              <div key={item.id}>
                <dt>{nameOf(item)}</dt>
                <dd>
                  <bdi>{money(paidFor(item))}</bdi>
                </dd>
              </div>
            ))}
          </dl>
        </>
      ),
      foot: (
        <div className="tp-foot">
          <p>
            <small>{st('Trip total')}</small>
            <b>
              <bdi>{totals.totalCents > 0 ? money(totals.totalCents, true) : st('Total at confirmation')}</bdi>
            </b>
          </p>
          <button type="button" className="tp-cta" disabled={busy !== null || fresh.length === 0} onClick={() => void send()}>
            {busy === 'send' ? spin : <Send size={16} className="rtl:-scale-x-100" aria-hidden="true" />}
            {st('Send to partners')}
          </button>
        </div>
      ),
    }
  } else if (view.view === 'cancel') {
    sheet = {
      title: st('Cancel this trip?'),
      body: <p className="tp-about">{st('All pending requests will be cancelled. This action cannot be undone.')}</p>,
      foot: (
        <div className="tp-foot tp-foot--two">
          <button type="button" className="tp-cta tp-cta--soft" onClick={close}>
            {st('Keep my trip')}
          </button>
          <button
            type="button"
            className="tp-cta tp-cta--no"
            disabled={busy !== null}
            onClick={async () => {
              if (await post('cancel', '/cancel')) close()
            }}
          >
            {busy === 'cancel' && spin}
            {st('Cancel trip')}
          </button>
        </div>
      ),
    }
  }

  const costs = [
    { label: 'Accommodation', cents: totals.stayCents, tone: 'stay' },
    { label: 'Activities', cents: totals.activitiesCents, tone: 'activity' },
    { label: 'Transport', cents: totals.transportCents, tone: 'transport' },
  ]
  const breakdown = (
    <>
      <p className="tp-sum">
        <bdi key={totals.totalCents}>{totals.totalCents > 0 ? money(totals.totalCents, true) : st('Total at confirmation')}</bdi>
      </p>
      {totals.totalCents > 0 && plan.people > 1 && (
        <p className="tp-each">
          <bdi>{st('{amount} per traveller', { amount: money(Math.round(totals.totalCents / plan.people), true) ?? '' })}</bdi>
        </p>
      )}
      {overBudget && <p className="tp-over">{st('{amount} over your budget', { amount: money(-totals.remainingCents, true) })}</p>}
      <div className="tp-bar" aria-hidden="true">
        {costs.filter((one) => one.cents > 0).map((one) => <span key={one.tone} data-tone={one.tone} style={{ flexGrow: one.cents }} />)}
      </div>
      <dl className="tp-lines">
        {costs.filter((one) => one.cents > 0).map((one) => (
          <div key={one.tone}>
            <dt>
              <i data-tone={one.tone} aria-hidden="true" />
              {st(one.label)}
            </dt>
            <dd>
              <bdi>{money(one.cents)}</bdi>
            </dd>
          </div>
        ))}
      </dl>
      {exchange.currency !== 'EUR' && <p className="cur-note">{CURRENCY_WORDS[locale].approx}</p>}
    </>
  )
  if (view.view === 'total') sheet = { title: st('Trip total'), body: breakdown }

  const confirm = editable && fresh.length > 0 && (
    <button type="button" className="tp-cta tp-cta--go" onClick={() => open({ view: 'send' })}>
      <span>{plan.status === 'planned' ? st('Confirm my trip') : st('Confirm new services')}</span>
      <i>
        <ArrowRight size={18} className="rtl:rotate-180" aria-hidden="true" />
      </i>
    </button>
  )
  const state = !confirm && stage >= 2 && (
    <span className="tp-tag" data-tone={stage === 3 ? 'yes' : 'wait'}>
      {stage === 3 ? st('Confirmed') : st('Awaiting confirmation')}
    </span>
  )
  const canReshape = editable && !locked
  const reshape = () => {
    setShape(shapeOf(plan))
    open({ view: 'trip' })
  }
  const Facts = canReshape ? 'button' : 'div'
  const count = (day: Day) => Math.min(3, day.entries.filter(({ item }) => !isOff(item)).length)
  const lights = (id: string | undefined) => ({
    onPointerEnter: (event: React.PointerEvent) => event.pointerType === 'mouse' && id !== undefined && setLit(id),
    onPointerLeave: () => setLit(null),
  })
  const driveLine = (id: string | undefined) => {
    const drive = driveTo(id)
    return drive && (
      <p className="tp-drive">
        <Car size={13} aria-hidden="true" />
        <bdi>{drive}</bdi>
      </p>
    )
  }
  const mapKey = (id: string, day: number, name: string) => (
    <button type="button" className="tp-key" aria-pressed={focus === id} aria-label={`${st('Show on the map')}: ${name}`} onClick={() => look(id, day)}>
      <MapPin size={18} aria-hidden="true" />
    </button>
  )
  const dayRows = (day: Day) =>
    rowsOf(day, plan, shaping, items).map((row) => {
      if (row.kind === 'journey') {
        const { label, Icon } = JOURNEY_INFO[row.journey.mode]
        const ticket = fareOf(row.journey)
        return (
          <li key={`road-${row.journey.to}`} className="tp-row" data-quiet>
            <span className="tp-tile" data-type="transport">
              <Icon size={18} aria-hidden="true" />
            </span>
            <p className="tp-row-text">
              <small>{st(label)}</small>
              <b>{road.title(row.journey)}</b>
              <small>{road.about(row.journey)}</small>
              {ticket && <small>{st('{price} for your group', { price: road.fare(ticket.lowMad * plan.people, ticket.highMad * plan.people) })}</small>}
              {row.journey.ticket && <BuyTicket from={row.journey.from} to={row.journey.to} date={row.journey.ticket.date} />}
            </p>
          </li>
        )
      }
      if (row.kind === 'car-back') {
        return (
          <li key={`back-${row.item.id}`} className="tp-row" data-quiet>
            <span className="tp-tile" data-type="transport">
              <Car size={18} aria-hidden="true" />
            </span>
            <p className="tp-row-text">
              <small>{st('Car return')}</small>
              <b>{nameOf(row.item)}</b>
            </p>
          </li>
        )
      }
      if (row.kind === 'land' || row.kind === 'home') {
        const landing = row.kind === 'land'
        const Icon = landing ? PlaneLanding : PlaneTakeoff
        const field = landing ? airport : home
        const clock = landing ? plan.arrivalClock : plan.departureClock
        return (
          <li key={row.kind} className="tp-row" data-quiet data-lit={(field && focus === field.code) || undefined} {...lights(field?.code)}>
            {!landing && driveLine(field?.code)}
            <span className="tp-tile" data-type="flight">
              <Icon size={18} aria-hidden="true" />
            </span>
            <p className="tp-row-text">
              <b>{st(landing ? 'Arrival in {city}' : 'Departure from {city}', { city: landing || !home ? landsIn : placeName(home.city, locale) })}</b>
              <small>
                {clock ? <bdi>{clock}</bdi> : st('Time to confirm')}
                {field && ` · ${field.name}`}
              </small>
            </p>
            {field && mapKey(field.code, day.dayIndex, field.name)}
          </li>
        )
      }
      if (row.kind === 'own-stay') {
        return (
          <li key="own" className="tp-row" data-quiet>
            {driveLine(CENTRE)}
            <span className="tp-tile" data-type="stay">
              <BedDouble size={19} aria-hidden="true" />
            </span>
            <p className="tp-row-text">
              <small>{st('Booked separately')}</small>
              <b>{row.name || st('Your own accommodation')}</b>
            </p>
          </li>
        )
      }
      if (row.kind === 'no-stay') {
        return (
          <li key="stay" className="tp-row" data-free>
            <button type="button" className="tp-open" onClick={() => open({ view: 'add', day: 0, part: null, type: 'stay' })}>
              <span className="tp-tile">
                <BedDouble size={19} aria-hidden="true" />
              </span>
              <span className="tp-row-text">
                <b>{st('No accommodation selected')}</b>
                <small>{st('Choose your accommodation')}</small>
              </span>
            </button>
            <span className="tp-key" data-main aria-hidden="true">
              <Plus size={18} />
            </span>
          </li>
        )
      }
      if (row.kind === 'free') {
        const key = `${day.dayIndex}-${row.part}`
        const idea = ideas.get(key)
        const { label, Icon } = FREE[row.part]
        if (!idea) return null
        return (
          <li key={key} className="tp-row" data-free>
            <button type="button" className="tp-open" onClick={() => open({ view: 'add', day: day.dayIndex, part: row.part, type: 'activity' })}>
              <span className="tp-tile">
                <Icon size={18} aria-hidden="true" />
              </span>
              <span className="tp-row-text">
                <small>{st('{moment} · Suggestion', { moment: st(label) })}</small>
                <b key={idea.service.id} className="tp-idea">
                  {cleanServiceTitle(idea.service.title)}
                </b>
                <small>
                  <bdi>{money(costOf(idea.service, plan))}</bdi>
                </small>
              </span>
            </button>
            {idea.more && (
              <button type="button" className="tp-key" aria-label={st('Show another suggestion')} onClick={() => setSkipped((now) => ({ ...now, [key]: (now[key] ?? 0) + 1 }))}>
                <Shuffle size={17} aria-hidden="true" />
              </button>
            )}
            <button type="button" className="tp-key" data-main aria-label={st('Add {title}', { title: cleanServiceTitle(idea.service.title) })} disabled={busy !== null} onClick={() => add(idea.service, day.dayIndex)}>
              {busy === idea.service.id ? spin : <Plus size={19} aria-hidden="true" />}
            </button>
          </li>
        )
      }
      if (row.kind !== 'item') return null
      const { item, slot } = row
      const type = item.service?.type ?? 'activity'
      const Icon = TYPE_ICON[type]
      const placed = spotOf(item) !== null
      const n = stops.find((stop) => stop.id === item.id)?.n
      const offer = isOffer(item) ? item.offeredPriceCents : null
      const status = offer !== null ? (isChange(item) ? CHANGE : NEW_PRICE) : ITEM_STATUS[item.status]
      return (
        <li key={item.id} className="tp-row" data-off={isOff(item) || undefined} data-lit={focus === item.id || undefined} {...lights(item.id)}>
          {driveLine(type === 'stay' && !placed ? CENTRE : item.id)}
          <button type="button" className="tp-open" onClick={() => open({ view: 'item', id: item.id })}>
            <span className="tp-tile" data-type={type}>
              <Icon size={19} aria-hidden="true" />
              {n && <em>{n}</em>}
            </span>
            <span className="tp-row-text">
              <small>{st(lineLabel(item, slot))}</small>
              <b>{nameOf(item)}</b>
              <small>
                {offer !== null && paidFor(item) !== null && paidFor(item) !== offer && <><s><bdi>{money(paidFor(item))}</bdi></s> </>}
                <bdi>{money(offer ?? paidFor(item))}</bdi>
                {type !== 'transport' && item.service?.location && ` · ${item.service.location}`}
              </small>
              {shownDay !== null && type !== 'transport' && !placed && !isOff(item) && <small>{st('Exact location to be confirmed')}</small>}
              {status && (
                <span className="tp-tag" data-tone={status.tone}>
                  {item.status === 'accepted' && <Check size={13} strokeWidth={3} aria-hidden="true" />}
                  {st(status.label)}
                </span>
              )}
            </span>
          </button>
          {placed && !isOff(item) && mapKey(item.id, day.dayIndex, nameOf(item))}
          {canChange(item) && (
            <button type="button" className="tp-key" aria-label={st('Replace {title}', { title: nameOf(item) })} onClick={() => open({ view: 'swap', id: item.id })}>
              <ArrowLeftRight size={17} aria-hidden="true" />
            </button>
          )}
        </li>
      )
    })

  return (
    <div className="tp">
      <div className="tp-map" ref={mapRef}>
        <Image src={photo} alt="" fill priority sizes="(min-width: 1000px) 60vw, 100vw" className="object-cover" />
        <TripMap
          data={data}
          days={days}
          day={shownDay}
          airport={airport}
          home={home}
          centres={centres}
          focus={focus}
          lit={lit}
          slotLabel={SLOT_LABEL}
          words={wordsOf}
          changeable={canChange}
          onFocus={setFocus}
          onChange={(item) => open({ view: 'item', id: item.id })}
          onDetails={spot.show}
          onCopied={() => setToast({ text: st('Link copied') })}
          live={position.at && shownDay === todayAt && way !== 'away' ? { at: position.at, to: nextStop?.at ?? null, toId: nextStop?.id ?? '', road: way } : null}
        />
        {wide && shownDay !== null && days[shownDay] && (
          <DayRoute
            title={dayName(days[shownDay])}
            date={dayText(days[shownDay].date, { weekday: 'long', day: 'numeric', month: 'long' })}
            stops={stops.map((stop) => (stop.kind === 'city' ? { ...stop, name: st('City centre') } : stop))}
            legs={legs}
            focus={focus}
            onFocus={setFocus}
            onLight={setLit}
            onBack={shownDay > 0 ? () => pick(shownDay - 1) : undefined}
            onNext={shownDay < days.length - 1 ? () => pick(shownDay + 1) : undefined}
          />
        )}
        <div className="tp-top">
          {embedded ? (
            <span />
          ) : (
            <Link href="/" className="tp-glass" aria-label={st('Back to Safar')}>
              <ArrowRight size={17} className="rotate-180 rtl:rotate-0" aria-hidden="true" />
              Safar
            </Link>
          )}
          {planToken && (
            <button type="button" className="tp-glass tp-glass--round" aria-label={st('Share')} onClick={() => void share()}>
              <Share2 size={18} aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="tp-panel">
        <header className="tp-head">
          <h1>{cityText}</h1>
          <Facts
            className="tp-facts"
            {...(canReshape ? { type: 'button' as const, onClick: reshape, 'aria-label': `${st('Dates and travellers')}: ${dayText(plan.startDate)} – ${dayText(endDate)}, ${nightsText(plan.nights)}, ${partyText(plan.people - plan.children, plan.children)}` } : {})}
          >
            <span>
              <small>{st('Dates')}</small>
              <b>
                {rangeText(plan.startDate, endDate)}
              </b>
            </span>
            <span>
              <small>{st('Nights')}</small>
              <b>{plan.nights}</b>
            </span>
            <span>
              <small>{st('Travellers')}</small>
              <b>
                <Users size={15} aria-hidden="true" /> {plan.people - plan.children}
                {plan.children > 0 && (
                  <>
                    <Baby size={16} aria-label={st('Children')} /> {plan.children}
                  </>
                )}
              </b>
            </span>
            {canReshape && (
              <i>
                <Pencil size={15} aria-hidden="true" />
              </i>
            )}
          </Facts>
        </header>

        <section className="tp-story" data-stage={stage} aria-label={st('Trip status')}>
          <ol>
            {['Your itinerary', 'Partner confirmation', 'Confirmed'].map((label, index) => {
              const done = stage > index + 1 || stage === 3
              return (
                <li key={label} data-state={done ? 'done' : stage === index + 1 ? 'now' : undefined} aria-current={stage === index + 1 ? 'step' : undefined}>
                  <i aria-hidden="true">{done ? <Check size={14} strokeWidth={3} /> : index + 1}</i>
                  {st(label)}
                </li>
              )
            })}
          </ol>
          <p>{story}</p>
        </section>

        {mine && (todayAt >= 0 || now < plan.startDate) && (
          <LiveTrip
            today={today ? `${dayName(today)} · ${dayText(today.date, { weekday: 'long', day: 'numeric', month: 'long' })}` : null}
            from={dayText(plan.startDate)}
            stops={ahead}
            next={nextStop}
            road={way && way !== 'away' ? `${time(way.seconds)} · ${length(way.meters / 1000)}` : null}
            here={here}
            away={way === 'away'}
            done={isDone}
            live={position}
            push={push.state}
            busy={asking}
            directions={nextStop?.at ? directionsLink({ lon: nextStop.at[0], lat: nextStop.at[1] }) : null}
            onDone={(id) => done.toggle(`${now}:${id}`)}
            onStart={() => void startLive()}
            onStop={position.stop}
            onPush={() => void askPush(push.state === 'on')}
            onShow={nextStop?.at && way !== 'away' ? showLive : null}
          />
        )}

        <div ref={topRef} className="tp-anchor" />
        <nav aria-label={st('Days of your trip')} className="tp-rail">
          <div ref={railRef}>
            <button type="button" data-all aria-pressed={shownDay === null} onClick={() => pick(null)}>
              <MapIcon size={18} aria-hidden="true" />
              <small>{st('Whole trip')}</small>
            </button>
            {days.map((day, index) => (
              <button key={day.dayIndex} type="button" aria-pressed={shownDay === index} aria-label={`${dayName(day)} · ${dayText(day.date)}`} onClick={() => pick(index)}>
                <small>{dayText(day.date, { weekday: 'short' })}</small>
                <b>{dayText(day.date, { day: 'numeric' })}</b>
                <i data-n={count(day)} aria-hidden="true" />
              </button>
            ))}
          </div>
        </nav>

        {totals.messages.map((message) => (
          <p key={message} className="tp-note">
            <Info size={16} aria-hidden="true" />
            <span>{planNote(st, message)}</span>
          </p>
        ))}

        <ol key={shownDay ?? 'all'} className="tp-days" data-way={picked.way} aria-label={st('Day-by-day timeline')}>
          {days.map((day, index) =>
            shownDay !== null && shownDay !== index ? null : (
              <li key={day.dayIndex} className="tp-day">
                <h2>
                  <span>
                    {dayName(day)}
                    <small>{dayText(day.date, { weekday: 'long', day: 'numeric', month: 'long' })}</small>
                  </span>
                  {shownDay === null && (
                    <button type="button" className="tp-key" aria-label={`${st('Show on the map')} · ${dayName(day)}`} onClick={() => pick(index)}>
                      <MapIcon size={18} aria-hidden="true" />
                    </button>
                  )}
                </h2>
                <div className="tp-group">
                  <ul>{dayRows(day)}</ul>
                  {editable && (
                    <button type="button" className="tp-add" onClick={() => open({ view: 'add', day: day.dayIndex, part: null, type: day.kind === 'return' ? 'transport' : 'activity' })}>
                      <Plus size={17} aria-hidden="true" />
                      {st('Add a service')}
                    </button>
                  )}
                </div>
              </li>
            ),
          )}
        </ol>

        <div className="tp-keys">
          {editable && (
            <button type="button" onClick={() => open({ view: 'add', day: shownDay ?? Math.min(1, plan.nights), part: null, type: shownDay === plan.nights ? 'transport' : 'activity' })}>
              <i>
                <Plus size={21} aria-hidden="true" />
              </i>
              {st('Add')}
            </button>
          )}
          {planToken && (
            <button type="button" onClick={() => void share()}>
              <i>
                <Share2 size={19} aria-hidden="true" />
              </i>
              {st('Share')}
            </button>
          )}
          <button type="button" onClick={toCalendar}>
            <i>
              <CalendarPlus size={20} aria-hidden="true" />
            </i>
            {st('Calendar')}
          </button>
          <button type="button" onClick={print}>
            <i>
              <Printer size={20} aria-hidden="true" />
            </i>
            {st('Print')}
          </button>
          {!embedded && planToken && (
            <Link href={`/me?claim=${plan.id}.${planToken}`} aria-label={st('Save to my account')}>
              <i>
                <BookmarkPlus size={20} aria-hidden="true" />
              </i>
              {st('Save')}
            </Link>
          )}
        </div>

        <section className="tp-card">
          <h2>{st('Your preferences')}</h2>
          <ul className="tp-likes">
            {[st(LEVEL_LABEL[plan.level]), ...plan.interests.map((one) => st(INTEREST_INFO[one as Interest]?.label ?? one))].map((one) => (
              <li key={one}>{one}</li>
            ))}
          </ul>
        </section>
        {editable && (
          <button type="button" className="tp-quit" onClick={() => open({ view: 'cancel' })}>
            {st('Cancel trip')}
          </button>
        )}

        <div className="tp-dock">
          <button type="button" className="tp-dock-sum" onClick={() => open({ view: 'total' })}>
            <small>
              {st('Trip total')}
              <ChevronUp size={13} aria-hidden="true" />
            </small>
            <b data-over={overBudget || undefined}>
              <bdi key={totals.totalCents}>{totals.totalCents > 0 ? money(totals.totalCents, true) : st('Total at confirmation')}</bdi>
            </b>
          </button>
          {confirm || state}
        </div>
      </div>

      <div className="tp-toasts" aria-live="polite">
        {error && !panel && (
          <div className="tp-toast" role="alert" data-tone="no">
            <span>{error}</span>
            <button type="button" aria-label={st('Close')} onClick={() => setError(null)}>
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        )}
        {toast && (
          <div key={toast.text} className="tp-toast">
            <span>{toast.text}</span>
            {toast.undo && (
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => {
                  const back = toast.undo!
                  setToast(null)
                  void edit('undo', back, st('Change undone'), false)
                }}
              >
                {st('Undo')}
              </button>
            )}
          </div>
        )}
      </div>

      <Sheet open={panel !== null && !('id' in panel && !target)} title={sheet.title} note={sheet.note} error={error} onBack={sheet.back} onClose={close} foot={sheet.foot}>
        {sheet.body}
      </Sheet>
      <PlacePage page {...spot.page} side={wide} onCopied={() => setToast({ text: st('Link copied') })} />
    </div>
  )
}
