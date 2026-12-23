'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import {
  AlertCircle,
  ArrowRight,
  BedDouble,
  Binoculars,
  CalendarDays,
  Car,
  Check,
  ChevronDown,
  Clock,
  Home,
  Info,
  MapPin,
  Loader2,
  Plane,
  Plus,
  Send,
  Share2,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import {
  AIRPORTS,
  buildTimeline,
  cleanServiceTitle,
  type CatalogCityDto,
  type ItemStatus,
  type Level,
  type PlanItemDto,
  type PlanResponse,
  type ServiceDto,
  type ServiceType,
  type TimelineSlot,
} from '@safar/shared'
import { apiFetch, apiPath } from '@/lib/api'
import { cn, formatCents } from '@/lib/utils'
import { useLanguage } from './language'
import { INTEREST_INFO } from './interests'
import { planNote, useSt } from './start-i18n'
import { placeName } from './home/names'
import { cleanDescription } from './trip-wizard'

const SLOT_LABEL: Record<TimelineSlot, string> = {
  arrival: 'Arrival',
  checkin: 'Check-in',
  fullday: 'Full day',
  morning: 'Morning',
  afternoon: 'Afternoon',
  evening: 'Evening',
  checkout: 'Check-out',
  departure: 'Departure',
}
const TYPE_STYLE: Record<ServiceType, { label: string; box: string; Icon: typeof Plane }> = {
  transport: { label: 'Transport', box: 'bg-[var(--mist)] text-[var(--ink-2)]', Icon: Car },
  stay: { label: 'Stay', box: 'bg-[var(--leaf-tint)] text-[var(--leaf)]', Icon: BedDouble },
  activity: { label: 'Activity', box: 'bg-[var(--sun-tint)] text-[var(--sun-ink)]', Icon: Binoculars },
}
const ITEM_CHIP: Record<ItemStatus, { label: string; chip: string } | null> = {
  proposed: null,
  sent: { label: 'Waiting for the partner', chip: 'bg-amber-50 text-amber-700' },
  accepted: { label: 'Confirmed', chip: 'bg-[var(--leaf-tint)] text-[var(--leaf)]' },
  declined: { label: 'Declined', chip: 'bg-red-50 text-red-700' },
  expired: { label: 'No answer', chip: 'bg-[var(--mist)] text-[var(--ink-2)]' },
}
const PLAN_STATUS: Record<string, { label: string; chip: string }> = {
  draft: { label: 'To confirm', chip: 'bg-white text-safar-orangeInk' },
  planned: { label: 'To confirm', chip: 'bg-white text-safar-orangeInk' },
  sent: { label: 'Waiting for partners', chip: 'bg-amber-100 text-amber-800' },
  partially_confirmed: { label: 'Partly confirmed', chip: 'bg-amber-100 text-amber-800' },
  confirmed: { label: 'Confirmed', chip: 'bg-[var(--leaf-tint)] text-[var(--leaf)]' },
  expired: { label: 'Expired', chip: 'bg-white text-[var(--ink-2)]' },
  cancelled: { label: 'Cancelled', chip: 'bg-red-100 text-red-800' },
}
const LEVEL_LABEL: Record<Level, string> = { essential: 'Essential', comfort: 'Comfort', vip: 'VIP' }
const TYPES: ServiceType[] = ['activity', 'transport', 'stay']
const POLL_MS = 20_000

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

/** The cities of a trip, in order, in the reader's language; an older plan shows its single city. */
function tripCities(plan: { city: string; cities?: string[] }, locale: 'fr' | 'en' | 'ar' | 'es'): string {
  const list = plan.cities && plan.cities.length > 0 ? plan.cities : [plan.city]
  return list.map((name) => placeName(name, locale)).join(' · ')
}

export function PlanTimelinePage({ id }: { id: string }) {
  const st = useSt()
  const { locale } = useLanguage()
  const [data, setData] = useState<PlanResponse | null>(null)
  const [catalog, setCatalog] = useState<ServiceDto[]>([])
  const [photo, setPhoto] = useState('/media/destinations/marrakech.jpg')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [addingDay, setAddingDay] = useState<number | null>(null)
  const [addType, setAddType] = useState<ServiceType>('activity')
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [totalOpen, setTotalOpen] = useState(false)
  const [closedDays, setClosedDays] = useState<number[]>([])
  const [openItem, setOpenItem] = useState<string | null>(null)
  const [activeDay, setActiveDay] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const tabsRef = useRef<HTMLDivElement>(null)
  const costsRef = useRef<HTMLElement>(null)
  const totalPanelRef = useRef<HTMLDivElement>(null)
  const totalBtnRef = useRef<HTMLButtonElement>(null)

  // The trip total panel: one at a time, and it closes on an outside tap or any scroll.
  useEffect(() => {
    if (!totalOpen) return
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (totalPanelRef.current?.contains(target) || totalBtnRef.current?.contains(target)) return
      setTotalOpen(false)
    }
    const onScroll = () => setTotalOpen(false)
    document.addEventListener('pointerdown', onDown, true)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      document.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('scroll', onScroll)
    }
  }, [totalOpen])

  // The traveller opens the link by its public token, so the page reads it from the public endpoint;
  // every later change still addresses the plan by its own id, which that response carries.
  const planId = data?.plan.id ?? id
  const load = useCallback(
    () => withRetry(() => apiFetch<PlanResponse>(apiPath(`/public/status/${id}`))).then(setData),
    [id],
  )

  useEffect(() => {
    load().catch((caught) => setError(caught instanceof TypeError ? st('Connection lost. Please try again.') : caught instanceof Error ? caught.message : 'Error'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load])

  const city = data?.plan.city
  useEffect(() => {
    if (!city) return
    apiFetch<ServiceDto[]>(apiPath(`/catalog/services?city=${encodeURIComponent(city)}`)).then(setCatalog).catch(() => undefined)
    apiFetch<CatalogCityDto[]>(apiPath('/catalog/cities'))
      .then((rows) => {
        const image = rows.find((row) => row.city === city)?.image
        if (image) setPhoto(image)
      })
      .catch(() => undefined)
  }, [city])

  // Partner answers appear on their own while some are still pending.
  const waiting = data?.items.some((item) => item.status === 'sent') ?? false
  useEffect(() => {
    if (!waiting || busy) return
    const timer = window.setInterval(() => void load().catch(() => undefined), POLL_MS)
    return () => window.clearInterval(timer)
  }, [waiting, busy, load])

  const days = useMemo(() => (data ? buildTimeline(data.items, data.plan.startDate, data.plan.nights) : []), [data])

  // Scroll effects: hero parallax, the route line filling up, and the day tab that follows the page.
  useEffect(() => {
    const root = rootRef.current
    const list = listRef.current
    if (!root || !list || days.length === 0) return
    let frame = 0
    const update = () => {
      frame = 0
      const box = list.getBoundingClientRect()
      const progress = Math.min(1, Math.max(0, (window.innerHeight * 0.45 - box.top) / box.height))
      root.style.setProperty('--trip-progress', progress.toFixed(4))
      root.style.setProperty('--hero-shift', `${Math.min(60, window.scrollY * 0.14).toFixed(1)}px`)
      let current = 0
      Array.from(list.children).forEach((child, index) => {
        if (child.getBoundingClientRect().top < window.innerHeight * 0.4) current = index
      })
      setActiveDay(current)
    }
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((entry) => {
        if (!entry.isIntersecting) return
        entry.target.classList.add('is-in')
        observer.unobserve(entry.target)
      }),
      { rootMargin: '0px 0px -10% 0px' },
    )
    Array.from(list.children).forEach((child) => observer.observe(child))
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      window.cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [days.length])

  // Keep the current day's tab visible inside the horizontal strip.
  useEffect(() => {
    const strip = tabsRef.current
    const tab = strip?.children[activeDay] as HTMLElement | undefined
    if (!strip || !tab) return
    strip.scrollBy({ left: tab.getBoundingClientRect().left - strip.getBoundingClientRect().left - (strip.clientWidth - tab.clientWidth) / 2, behavior: 'smooth' })
  }, [activeDay])

  function jumpTo(index: number) {
    const dayIndex = days[index]?.dayIndex
    setClosedDays((list) => list.filter((day) => day !== dayIndex))
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    listRef.current?.children[index]?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' })
  }

  async function run(key: string, path: string, method: 'PATCH' | 'POST', body?: unknown): Promise<boolean> {
    setBusy(key)
    setError(null)
    try {
      const call = () => apiFetch<PlanResponse>(apiPath(`/plans/${planId}${path}`), { method, ...(body ? { body: JSON.stringify(body) } : {}) })
      // Confirming and cancelling can be repeated safely; adding an item cannot.
      setData(await (method === 'POST' ? withRetry(call) : call()))
      return true
    } catch (caught) {
      setError(caught instanceof TypeError ? st('Connection lost. Please try again.') : caught instanceof Error ? caught.message : 'Error')
      return false
    } finally {
      setBusy(null)
    }
  }

  const remove = (item: PlanItemDto) =>
    run(item.id, '', 'PATCH', {
      items: data!.items.filter((other) => other.id !== item.id).map((other) => ({ id: other.id, serviceId: other.serviceId })),
    })

  async function add(service: ServiceDto, dayIndex: number) {
    if (await run(service.id, '', 'PATCH', { addItems: [{ serviceId: service.id, dayIndex }] })) setAddingDay(null)
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
        {error ? (
          <div className="rounded-[28px] bg-white p-10 text-center">
            <AlertCircle className="mx-auto h-8 w-8 text-red-500" aria-hidden="true" />
            <h1 className="mt-3 text-xl font-bold text-[var(--ink)]">{st('We could not open this plan')}</h1>
            <p className="mt-1 text-sm text-[var(--ink-2)]">{error}</p>
            <Link href="/start" className="mt-5 inline-flex h-11 items-center rounded-full bg-safar-orange px-6 text-sm font-bold text-white">
              {st('Plan a new trip')}
            </Link>
          </div>
        ) : (
          <div aria-busy="true">
            <div className="cm-loading h-60 rounded-[28px]" />
            {[0, 1, 2].map((i) => <div key={i} className="cm-loading ms-14 mt-6 h-28 rounded-3xl" />)}
          </div>
        )}
      </div>
    )
  }

  const { plan, totals } = data
  const editable = plan.status !== 'cancelled'
  const toSend = data.items.some((item) => item.status === 'proposed')
  const status = PLAN_STATUS[plan.status] ?? PLAN_STATUS.planned
  const over = totals.remainingCents < 0
  const airport = AIRPORTS.find((a) => a.code === plan.arrivalAirport)
  const airportName = airport ? `${airport.name} (${airport.code})` : st('Airport')
  const stayItem = data.items.find((item) => item.service?.type === 'stay' && item.status !== 'declined' && item.status !== 'expired')
  const stayLabel = plan.stayMode === 'booked' ? (plan.stayName ?? st('Your own accommodation')) : stayItem ? cleanServiceTitle(stayItem.service?.title) : st('City centre')
  const intl = locale === 'ar' ? 'ar-MA' : locale
  const date = (iso: string) =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString(intl, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })

  const shortDate = (iso: string) =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString(intl, { day: 'numeric', month: 'short', timeZone: 'UTC' })
  const endDate = days.length > 0 ? days[days.length - 1]!.date : plan.startDate
  const dayName = (day: (typeof days)[number]) =>
    day.kind === 'arrival' ? st('Arrival') : day.kind === 'return' ? st('Return') : st('Day {n}', { n: day.dayIndex })
  const costs = [
    { label: 'Stay', cents: totals.stayCents, color: 'bg-[var(--ink)]' },
    { label: 'Activities', cents: totals.activitiesCents, color: 'bg-[var(--sun)]' },
    { label: 'Transport', cents: totals.transportCents, color: 'bg-[var(--sun-ink)]' },
    { label: 'Service fee (15%)', cents: totals.serviceFeeCents, color: 'bg-[#c9cbd6]' },
  ]

  const totalBlock = (
    <div>
      <p dir="ltr" className="text-2xl font-extrabold tabular-nums lg:text-[34px] lg:leading-tight rtl:text-right">{totals.totalCents > 0 ? formatCents(totals.totalCents) : st('Total at confirmation')}</p>
      <p className={cn('text-[12px]', over ? 'font-bold text-red-600' : 'text-[var(--ink-2)]')}>
        {over
          ? st('{amount} over your budget', { amount: formatCents(-totals.remainingCents) })
          : st('Including {fee} service fee (15%)', { fee: formatCents(totals.serviceFeeCents) })}
      </p>
    </div>
  )
  const summaryBody = (
    <>
      <h2 className="text-[15px] font-bold">{st('Trip total')}</h2>
      <div className="mt-2">{totalBlock}</div>
      <div className="mt-4 flex h-2 gap-0.5 overflow-hidden rounded-full bg-[var(--mist)]" aria-hidden="true">
        {costs.filter((cost) => cost.cents > 0).map((cost) => <span key={cost.label} className={cn('transition-[flex-grow] duration-700', cost.color)} style={{ flexGrow: cost.cents, flexBasis: 0 }} />)}
      </div>
      <dl className="mt-4 grid gap-2.5 text-[13.5px]">
        {costs.map((cost) => (
          <div key={cost.label} className="flex items-center gap-2.5">
            <span className={cn('h-2.5 w-2.5 rounded-full', cost.color)} aria-hidden="true" />
            <dt className="flex-1 text-[var(--ink-2)]">{st(cost.label)}</dt>
            <dd dir="ltr" className="font-bold tabular-nums">{cost.cents > 0 ? formatCents(cost.cents) : '—'}</dd>
          </div>
        ))}
      </dl>
    </>
  )
  const mainAction = (
    <>
      {editable && toSend && (
        <button type="button" disabled={busy !== null} onClick={() => void run('send', '/send', 'POST')} className="inline-flex h-12 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 text-[13.5px] font-bold text-white transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-60 sm:px-5 sm:text-sm lg:w-full bg-[var(--ink)]">
          {busy === 'send' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />}
          {plan.status === 'planned' ? st('Confirm my plan') : st('Confirm the new items')}
        </button>
      )}
      {!toSend && waiting && <span className="inline-flex items-center gap-2 text-[13px] font-bold"><Clock className="h-4 w-4" aria-hidden="true" />{st('Waiting for partners')}</span>}
      {plan.status === 'confirmed' && <span className="inline-flex items-center gap-2 text-[13px] font-bold text-[var(--leaf)] lg:text-emerald-300"><Check className="h-4 w-4" aria-hidden="true" />{st('Confirmed')}</span>}
    </>
  )
  const alert = error && (
    <div role="alert" className="mb-2.5 flex items-center gap-2 rounded-2xl bg-red-50 ps-3 text-[13px] font-semibold text-red-700">
      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1 py-2.5">{error}</span>
      <button type="button" onClick={() => setError(null)} aria-label={st('Close')} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition-colors hover:bg-red-100">
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  )
  const cancelAction = editable && (
    confirmCancel ? (
      <div className="flex items-center justify-center gap-2">
        <button type="button" onClick={() => setConfirmCancel(false)} className="h-11 rounded-full px-4 text-[13px] font-bold transition-colors hover:bg-black/5">{st('Keep it')}</button>
        <button
          type="button"
          disabled={busy !== null}
          onClick={async () => {
            if (await run('cancel', '/cancel', 'POST')) setConfirmCancel(false)
          }}
          className="h-11 rounded-full bg-red-600 px-5 text-[13px] font-bold text-white disabled:opacity-60"
        >
          {st('Yes, cancel it')}
        </button>
      </div>
    ) : (
      <button type="button" onClick={() => setConfirmCancel(true)} className="mx-auto block h-11 rounded-full px-4 text-[13px] font-bold text-[var(--ink-2)] transition-colors hover:bg-red-50 hover:text-red-600">
        {st('Cancel trip')}
      </button>
    )
  )

  return (
    <div ref={rootRef} className="mx-auto max-w-6xl text-[var(--ink)]">
      {/* The page stands alone; this is the only way back, and it is not a bar. */}
      <Link href="/" className="mb-2 inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[12px] font-semibold text-[var(--ink-2)] transition-colors hover:text-[var(--ink)]">
        <ArrowRight className="h-3.5 w-3.5 rotate-180 rtl:rotate-0" aria-hidden="true" />
        Safar
      </Link>
      <header className="tw-step rounded-[26px] bg-white p-2.5 shadow-[0_14px_30px_-24px_rgba(30,33,57,0.55)] ring-1 ring-[var(--line)] sm:p-4">
        {/* The trip as a boarding pass: the legs on the dark panel, the facts on the white sheet. */}
        <div className="bp">
          <Image src={photo} alt="" fill sizes="100vw" className="bp-photo object-cover" />
          <span className="bp-status">{st(status.label)}</span>
          <div className="bp-codes">
            <div className="bp-end">
              <b className="bp-code" dir="ltr">{plan.arrivalAirport || '—'}</b>
              {plan.arrivalClock && <span className="bp-time" dir="ltr">{plan.arrivalClock}</span>}
            </div>
            <div className="bp-end bp-end--to">
              <b className="bp-code bp-city truncate">{tripCities(plan, locale)}</b>
            </div>
          </div>
          <div className="bp-hero">
            <svg viewBox="0 0 320 46" preserveAspectRatio="none" className="bp-route-path" aria-hidden="true">
              <path d="M4 40 C 84 6, 236 2, 316 24" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="1.4" strokeDasharray="1 5" strokeLinecap="round" />
            </svg>
            <span className="bp-halo" aria-hidden="true" />
            <span className="bp-nights">{st('{n} nights', { n: plan.nights })}</span>
          </div>
        </div>

        <div className="bp-sheet">
          <div className="bp-fact"><span className="bp-fact-label">{st('Travel style')}</span><span className="bp-fact-value">{st(LEVEL_LABEL[plan.level])}</span></div>
          <span className="bp-div" aria-hidden="true" />
          <div className="bp-fact"><span className="bp-fact-label">{st('Travellers')}</span><span className="bp-fact-value">{plan.people}</span></div>
        </div>

        <div className="bp-actions">
          <Link href={`/me?claim=${plan.id}`} className="bp-action">{st('Save to my account')}</Link>
          <Link href={`/status/${plan.publicToken}`} className="bp-action">
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            {st('Share')}
          </Link>
        </div>

        {plan.interests.length > 0 && (
          <ul className="trip-interests mt-2.5 flex flex-nowrap gap-1.5 overflow-x-auto px-1">
            {plan.interests.map((interest) => {
              const { label, Icon } = INTEREST_INFO[interest]
              return (
                <li key={interest} className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--mist)] px-3 py-1.5 text-[12px] font-bold text-[var(--ink)]">
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  {st(label)}
                </li>
              )
            })}
          </ul>
        )}
      </header>

      {/* Day tabs follow the scroll */}
      <nav aria-label={st('Days of your trip')} className="trip-strip sticky top-2 z-30 -mx-3 mt-2 sm:-mx-6">
        <span className="trip-frost" aria-hidden="true" />
        <div ref={tabsRef} className="trip-tabs flex gap-2 overflow-x-auto px-3 sm:px-6">
          {days.map((day, index) => {
            const on = activeDay === index
            const label = day.kind === 'arrival' ? st('Arrival') : day.kind === 'return' ? st('Return') : String(day.dayIndex)
            return (
              <button
                key={day.dayIndex}
                type="button"
                onClick={() => jumpTo(index)}
                aria-current={on ? 'step' : undefined}
                aria-label={`${dayName(day)} · ${shortDate(day.date)}`}
                data-on={on || undefined}
                className={cn(
                  'trip-chip flex h-[46px] shrink-0 flex-col items-center justify-center gap-[3px] overflow-hidden rounded-full px-3.5 font-bold leading-none transition-colors duration-300',
                  on ? 'text-white' : 'text-[var(--ink)]',
                )}
              >
                <span className={cn('whitespace-nowrap', day.kind === 'day' ? 'text-[13.5px]' : 'text-[12px]')}>{label}</span>
                <span className={cn('whitespace-nowrap text-[10px] font-medium leading-none', on ? 'text-white/70' : 'text-[var(--ink-2)]')}>{shortDate(day.date)}</span>
              </button>
            )
          })}
        </div>
      </nav>

      <div className="mt-4 grid items-start gap-5 pb-24 sm:mt-6 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-8 lg:pb-0">
        <div className="min-w-0">
          {totals.messages.map((message) => (
            <p key={planNote(st, message)} className="mb-2.5 flex items-start gap-2.5 rounded-[18px] bg-white px-4 py-3 shadow-[0_14px_30px_-24px_rgba(30,33,57,0.55)] text-[13px] leading-relaxed text-[var(--ink-2)] ring-1 ring-[var(--line)]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-safar-orangeInk" aria-hidden="true" />
              {planNote(st, message)}
            </p>
          ))}

          <div className="relative">
            {/* Route line, filled as you scroll */}
            <div className="absolute bottom-10 start-[21px] top-6 hidden w-0.5 rounded-full bg-[var(--line)] sm:block" aria-hidden="true">
              <span className="trip-line absolute inset-0 rounded-full bg-safar-orange" />
            </div>

            <ol ref={listRef} aria-label={st('Day-by-day timeline')}>
              {days.map((day, index) => {
                const taken = new Set(day.entries.map(({ item }) => item.serviceId))
                const options = catalog.filter((s) => s.type === addType && !taken.has(s.id) && s.capacity >= plan.people)
                const ownStay = day.kind === 'arrival' && plan.stayMode === 'booked'
                const count = day.entries.length + (ownStay ? 1 : 0)
                const open = !closedDays.includes(day.dayIndex)
                const reached = index <= activeDay
                const DayIcon = day.kind === 'arrival' ? Plane : day.kind === 'return' ? Home : CalendarDays
                return (
                  <li key={day.dayIndex} className="trip-day relative scroll-mt-[5.5rem] pb-3.5 sm:pb-5 sm:ps-16">
                    <span
                      className={cn(
                        'absolute start-0 top-3 hidden h-11 w-11 items-center justify-center rounded-full text-base font-extrabold transition-all duration-500 sm:flex',
                        reached ? 'bg-safar-orange text-white' : 'border-2 border-[var(--line)] bg-white text-safar-orangeInk',
                        activeDay === index && 'scale-110 shadow-[0_0_0_7px_rgba(168,67,26,0.14)]',
                      )}
                      aria-hidden="true"
                    >
                      {day.kind === 'day' ? day.dayIndex : <DayIcon className="h-5 w-5" />}
                    </span>

                    <section className="rounded-[18px] bg-[var(--mist)] p-2.5 ring-1 ring-[var(--line)] sm:p-4">
                      <h2>
                        <button
                          type="button"
                          aria-expanded={open}
                          onClick={() => setClosedDays((list) => (open ? [...list, day.dayIndex] : list.filter((d) => d !== day.dayIndex)))}
                          className="flex min-h-[2.75rem] w-full items-center gap-3 rounded-2xl px-1 text-start"
                        >
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--sun-tint)] text-[var(--sun-ink)] sm:hidden">
                            <DayIcon className="h-5 w-5" aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[17px] font-bold leading-tight">{dayName(day)}</span>
                            <span className="block text-[13px] font-normal text-[var(--ink-2)]">{date(day.date)}</span>
                          </span>
                          <span className="shrink-0 text-[13px] font-medium text-[var(--ink-2)]">{count === 0 ? st('Free day') : st('{n} items', { n: count })}</span>
                          <ChevronDown className={cn('h-4 w-4 shrink-0 text-[var(--ink-2)] transition-transform duration-300', open && 'rotate-180')} aria-hidden="true" />
                        </button>
                      </h2>

                      <div className={cn('grid transition-[grid-template-rows] duration-500 ease-out', open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')} inert={!open}>
                        <div className="overflow-hidden">
                          <ul className="grid gap-2 p-px pt-2.5 sm:gap-2.5 sm:pt-3">
                            {count === 0 && <li className="rounded-2xl bg-white px-4 py-4 text-[13px] text-[var(--ink-2)]">{st('Free time to explore on your own.')}</li>}
                            {day.entries.map(({ item, slot }, row) => {
                              const service = item.service
                              const { Icon, box, label } = TYPE_STYLE[service?.type ?? 'activity']
                              const chip = ITEM_CHIP[item.status]
                              const title = cleanServiceTitle(service?.title)
                              const isTransfer = service?.type === 'transport' && (slot === 'arrival' || slot === 'departure')
                              const off = item.status === 'declined' || item.status === 'expired'
                              const shown = openItem === item.id
                              const RowIcon = isTransfer ? Plane : Icon
                              return (
                                <li key={item.id} style={{ order: slot === 'arrival' ? 0 : 2, '--row': row } as CSSProperties} className="trip-row rounded-2xl bg-white ring-1 ring-[var(--line)] transition-shadow hover:shadow-[0_16px_30px_-22px_rgba(30,33,57,0.6)]">
                                  <button type="button" aria-expanded={shown} onClick={() => setOpenItem(shown ? null : item.id)} className="flex w-full items-start gap-3 p-3 text-start sm:items-center sm:p-3.5">
                                    <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', box)}><RowIcon className="h-5 w-5" aria-hidden="true" /></span>
                                    <span className="min-w-0 flex-1">
                                      <span className={cn('block text-[15px] font-bold leading-snug', off && 'text-[var(--ink-2)] line-through')}>{title}</span>
                                      <span className="mt-0.5 block text-[13px] leading-snug text-[var(--ink-2)]">
                                        {isTransfer ? (
                                          <span className="inline-flex flex-wrap items-center gap-x-1.5">
                                            {slot === 'arrival' ? airportName : stayLabel}
                                            <ArrowRight className="h-3 w-3 shrink-0 text-safar-orangeInk rtl:rotate-180" aria-hidden="true" />
                                            {slot === 'arrival' ? stayLabel : airportName}
                                          </span>
                                        ) : (
                                          [st(SLOT_LABEL[slot]), service?.location].filter(Boolean).join(' · ')
                                        )}
                                      </span>
                                      <span className="mt-1.5 flex items-center gap-2 sm:hidden">
                                        <span dir="ltr" className="text-[15px] font-extrabold tabular-nums">{(item.confirmedPriceCents ?? item.proposedTotalCents) ? formatCents(item.confirmedPriceCents ?? item.proposedTotalCents, service?.currency) : st('Price on request')}</span>
                                        <span className={cn('rounded-full px-2 py-0.5 text-[12px] font-bold', box)}>{st(label)}</span>
                                      </span>
                                      {chip && item.status !== 'accepted' && <span className={cn('mt-1.5 inline-flex rounded-full px-2.5 py-0.5 text-[12px] font-bold', chip.chip)}>{st(chip.label)}</span>}
                                    </span>
                                    <span className={cn('hidden shrink-0 rounded-full px-2.5 py-1 text-[12px] font-bold md:block', box)}>{st(label)}</span>
                                    <span dir="ltr" className="hidden shrink-0 text-base font-extrabold tabular-nums sm:block">{(item.confirmedPriceCents ?? item.proposedTotalCents) ? formatCents(item.confirmedPriceCents ?? item.proposedTotalCents, service?.currency) : st('Price on request')}</span>
                                    {item.status === 'accepted' ? (
                                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--leaf)] text-white">
                                        <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
                                        <span className="sr-only">{st('Confirmed')}</span>
                                      </span>
                                    ) : (
                                      <ChevronDown className={cn('mt-3.5 h-4 w-4 shrink-0 text-[var(--ink-2)] sm:mt-0 transition-transform duration-300', shown && 'rotate-180')} aria-hidden="true" />
                                    )}
                                  </button>
                                  <div className={cn('grid transition-[grid-template-rows] duration-300 ease-out', shown ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')} inert={!shown}>
                                    <div className="overflow-hidden">
                                      <div className="px-3 pb-3.5 sm:px-3.5 sm:ps-[4.5rem]">
                                        <p className="max-w-[60ch] text-[13.5px] leading-relaxed text-[var(--ink-2)]">{off && item.declineReason ? item.declineReason : cleanDescription(service?.description)}</p>
                                        {item.quantity > 1 && <p dir="ltr" className="mt-1 text-[13px] tabular-nums text-[var(--ink-2)] rtl:text-right">{item.quantity} × {item.unitPriceCents ? formatCents(item.unitPriceCents, service?.currency) : st('Price on request')}</p>}
                                        <div className="mt-2 flex flex-wrap items-center gap-2">
                                          {!isTransfer && service?.location && (
                                            <a
                                              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(service.lat !== null && service.lon !== null ? `${service.lat},${service.lon}` : `${service.location}, ${plan.city}`)}`}
                                              target="_blank"
                                              rel="noreferrer"
                                              className="relative inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--sun-tint)] px-4 text-[13px] font-bold text-safar-orangeInk transition-colors after:absolute after:-inset-0.5 after:content-[''] hover:bg-[var(--sun-tint)]"
                                            >
                                              <MapPin className="h-4 w-4" aria-hidden="true" />
                                              {st('Open in Maps')}
                                            </a>
                                          )}
                                          {editable && item.status === 'proposed' && (
                                            <button
                                              type="button"
                                              onClick={() => void remove(item)}
                                              disabled={busy !== null}
                                              aria-label={st('Remove {title}', { title })}
                                              className="relative inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[13px] font-bold text-[var(--ink-2)] transition-colors after:absolute after:-inset-0.5 after:content-[''] hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                                            >
                                              {busy === item.id ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Trash2 className="h-4 w-4" aria-hidden="true" />}
                                              {st('Remove')}
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                </li>
                              )
                            })}
                            {ownStay && (
                              <li style={{ order: 1, '--row': 1 } as CSSProperties} className="trip-row flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-[var(--line)] sm:p-3.5">
                                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--leaf-tint)] text-[var(--leaf)]"><BedDouble className="h-5 w-5" aria-hidden="true" /></span>
                                <span className="min-w-0 flex-1">
                                  <span className="block break-words text-[15px] font-bold leading-snug">{stayLabel}</span>
                                  <span className="mt-0.5 block text-[13px] text-[var(--ink-2)]">{st('Check-in')} · {st('Already booked by you')}</span>
                                </span>
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--leaf)] text-white"><Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" /></span>
                              </li>
                            )}
                          </ul>

                          {editable && addingDay !== day.dayIndex && (
                            <button type="button" onClick={() => setAddingDay(day.dayIndex)} className="group mt-2.5 flex h-12 w-full items-center justify-center gap-2.5 rounded-2xl border border-dashed border-[var(--line)] text-[13.5px] font-bold text-[var(--ink-2)] transition-colors hover:border-safar-orange hover:bg-white hover:text-safar-orangeInk">
                              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-safar-orange text-white transition-transform duration-300 group-hover:rotate-90"><Plus className="h-4 w-4" aria-hidden="true" /></span>
                              {st('Add something')}
                            </button>
                          )}
                          {editable && addingDay === day.dayIndex && (
                            <div className="tw-step mt-2.5 rounded-2xl bg-white p-3 ring-1 ring-[var(--line)]">
                              <div className="flex items-center gap-1">
                                {TYPES.map((type) => (
                                  <button key={type} type="button" aria-pressed={addType === type} onClick={() => setAddType(type)} className={cn('h-10 rounded-full px-3 text-[13px] font-bold transition-colors sm:px-4', addType === type ? 'bg-safar-orange text-white' : 'text-[var(--ink-2)] hover:bg-[var(--sun-tint)]')}>
                                    {st(TYPE_STYLE[type].label)}
                                  </button>
                                ))}
                                <button type="button" onClick={() => setAddingDay(null)} aria-label={st('Close')} className="ms-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--ink-2)] transition-colors hover:bg-red-600 hover:text-white">
                                  <X className="h-4 w-4" aria-hidden="true" />
                                </button>
                              </div>
                              <ul className="mt-2 max-h-72 overflow-y-auto overscroll-contain">
                                {options.length === 0 && <li className="px-2 py-4 text-[13px] text-[var(--ink-2)]">{st('Nothing else is available here.')}</li>}
                                {options.map((service) => (
                                  <li key={service.id}>
                                    <button type="button" disabled={busy !== null} onClick={() => void add(service, day.dayIndex)} className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl px-2 py-2 text-start transition-colors hover:bg-[var(--sun-tint)] disabled:opacity-50">
                                      <span className="min-w-0 text-[13.5px] font-bold">
                                        {cleanServiceTitle(service.title)}
                                        {service.location && <span className="block truncate text-[12.5px] font-medium text-[var(--ink-2)]">{service.location}</span>}
                                      </span>
                                      <span className="flex shrink-0 items-center gap-2 text-[13.5px] font-bold">
                                        <span dir="ltr">{priceOf(service.priceCents) !== null ? formatCents(service.priceCents * (service.unit === 'person' ? plan.people : service.unit === 'night' ? plan.nights : 1), service.currency) : st('Price on request')}</span>
                                        {busy === service.id ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Plus className="h-4 w-4 text-safar-orangeInk" aria-hidden="true" />}
                                      </span>
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      </div>
                    </section>
                  </li>
                )
              })}
            </ol>
          </div>
        </div>

        {/* Summary: beside the days on desktop, below them on phones */}
        <aside ref={costsRef} className="scroll-mt-[5.5rem] lg:sticky lg:top-[4.5rem]">
          <div className="hidden rounded-[18px] bg-white p-5 text-[var(--ink)] shadow-[0_14px_30px_-24px_rgba(30,33,57,0.55)] ring-1 ring-[var(--line)] lg:block">
            {summaryBody}
            <div className="mt-5 hidden lg:block">{alert}{mainAction}</div>
          </div>
          <div className="mt-2">{cancelAction}</div>
        </aside>
      </div>

      {/* Phones: total and confirm stay within reach */}
      {/* While the total panel is open, the page behind it blurs and dims; the tap that lands here closes it. */}
      <div className="trip-scrim lg:hidden" data-open={totalOpen || undefined} aria-hidden="true" onClick={() => setTotalOpen(false)} />

      <div className="trip-bar sticky bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 mt-4 p-2.5 lg:hidden">
        {totalOpen && (
          <div
            ref={totalPanelRef}
            role="dialog"
            aria-label={st('Trip total')}
            className="trip-panel absolute inset-x-0 bottom-full mb-2 p-4 text-[var(--ink)]"
          >
            {summaryBody}
          </div>
        )}
        {alert}
        <div className="flex items-center justify-between gap-2">
          <button
            ref={totalBtnRef}
            type="button"
            aria-expanded={totalOpen}
            onClick={() => { setAddingDay(null); setTotalOpen((open) => !open) }}
            className="min-w-0 rounded-2xl px-2 py-0.5 text-start"
          >
            <span className="flex items-center gap-1 text-[11.5px] font-medium leading-tight text-[var(--ink-2)]">{st('Trip total')}<ChevronDown className={cn('h-3.5 w-3.5 transition-transform duration-300', totalOpen && 'rotate-180')} aria-hidden="true" /></span>
            <span dir="ltr" className="mt-0.5 block text-[15px] font-bold leading-tight tabular-nums">{totals.totalCents > 0 ? formatCents(totals.totalCents) : st('Total at confirmation')}</span>
          </button>
          {/* Always in the bar: it waits, greyed, until there is something to confirm. */}
          <button
            type="button"
            disabled={!(editable && toSend) || busy !== null}
            onClick={() => void run('send', '/send', 'POST')}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[var(--ink)] px-4 text-[13.5px] font-bold text-white transition-all active:scale-[0.98] disabled:opacity-70 disabled:active:scale-100"
          >
            {busy === 'send' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />}
            {editable && toSend && plan.status !== 'planned' ? st('Confirm the new items') : st('Confirm my plan')}
          </button>
        </div>
      </div>
    </div>
  )
}

const priceOf = (v: unknown): number | null => (typeof v === 'number' && v > 0 ? v : null)
const capOf = (v: unknown): number | null => (typeof v === 'number' && v > 0 ? v : null)
