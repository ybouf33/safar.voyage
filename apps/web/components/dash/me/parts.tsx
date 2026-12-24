'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ArrowLeftRight,
  BedDouble,
  Binoculars,
  CalendarDays,
  Car,
  ChevronLeft,
  ChevronRight,
  Copy,
  EllipsisVertical,
  ExternalLink,
  MapPin,
  MessageCircle,
  Repeat,
  Send,
  Star,
  Trash2,
  XCircle,
  type LucideIcon,
} from 'lucide-react'
import { addDaysIso, cleanServiceTitle, type ItemStatus, type PlanItemDto, type PlanResponse, type ServiceType, type TimelineSlot } from '@safar/shared'
import { INTL_TAG } from '@/components/landing/format'
import { moroccoToday } from '@/components/landing/planner/model'
import { isChange, isLocked, isOff, isOffer, paidFor } from '@/components/landing/trip/model'
import { apiFetch, apiPath } from '@/lib/api'
import { useDash } from '../i18n'
import { covers, isLive, isOver, useMe, type Booking, type Trip } from './store'
import { useW } from './words'

export type Tone = 'stay' | 'activity' | 'ride' | 'fee' | 'sun' | 'mint' | 'sky' | 'peach' | 'rose' | 'grey'
export const TYPE_ICON: Record<ServiceType, LucideIcon> = { stay: BedDouble, activity: Binoculars, transport: Car }
export const TYPE_TONE: Record<ServiceType, Tone> = { stay: 'stay', activity: 'activity', transport: 'ride' }
export const titleOf = (item: PlanItemDto) => cleanServiceTitle(item.service?.title) || '—'

/** Dates in the language of the page. Trip days are plain dates, so they never shift with the device clock. */
export function useDates() {
  const { locale } = useDash()
  return useMemo(() => {
    const show = (iso: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) =>
      new Intl.DateTimeFormat(INTL_TAG[locale], { ...options, timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))
    return { show, span: (trip: Trip) => `${show(trip.plan.startDate)} – ${show(addDaysIso(trip.plan.startDate, trip.plan.nights))}` }
  }, [locale])
}

/** A layer that closes on a click elsewhere, on Escape, or when focus leaves it. */
export function usePop<T extends HTMLElement>() {
  const [open, setOpen] = useState(false)
  const root = useRef<T>(null)
  const path = usePathname()
  // Another page: nothing stays open over it.
  useEffect(() => setOpen(false), [path])
  useEffect(() => {
    if (!open) return
    const onDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      root.current?.querySelector<HTMLElement>('[aria-expanded]')?.focus()
    }
    const onFocus = (event: FocusEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    document.addEventListener('focusin', onFocus)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('focusin', onFocus)
    }
  }, [open])
  return { open, setOpen, root }
}

export type Action = { label: string; Icon: LucideIcon; href?: string; out?: boolean; run?: () => void; bad?: boolean } | false | null | undefined

/** The three dots at the end of a row. */
export function Dots({ label, actions }: { label: string; actions: Action[] }) {
  const { open, setOpen, root } = usePop<HTMLDivElement>()
  const [up, setUp] = useState(false)
  const list = actions.filter((one): one is Exclude<Action, false | null | undefined> => Boolean(one))
  return (
    <div ref={root} className="sd-dots" data-open={open || undefined}>
      <button
        type="button"
        className="sd-icon"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(event) => {
          setUp(window.innerHeight - event.currentTarget.getBoundingClientRect().bottom < list.length * 44 + 24)
          setOpen(!open)
        }}
      >
        <EllipsisVertical size={18} aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" className="sd-menu" data-up={up || undefined}>
          {list.map(({ label: text, Icon, href, out, run, bad }) => {
            const inside = (
              <>
                <Icon size={17} aria-hidden="true" />
                {text}
              </>
            )
            const common = { role: 'menuitem', 'data-bad': bad || undefined }
            if (href && out) return <a key={text} {...common} href={href} target="_blank" rel="noreferrer" onClick={() => setOpen(false)}>{inside}</a>
            if (href) return <Link key={text} {...common} href={href} onClick={() => setOpen(false)}>{inside}</Link>
            return <button key={text} type="button" {...common} onClick={() => { setOpen(false); run?.() }}>{inside}</button>
          })}
        </div>
      )}
    </div>
  )
}

export async function copyLink(token: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(`${window.location.origin}/status/${token}`)
    return true
  } catch {
    return false
  }
}

export const tripHref = (trip: Trip, extra = '') => `/me/plans/${trip.plan.id}${extra}`

export function TripDots({ trip }: { trip: Trip }) {
  const w = useW()
  const { say, nameOf } = useMe()
  const { plan, items } = trip
  const live = isLive(trip)
  const again = new URLSearchParams({ city: plan.city, nights: String(plan.nights), people: String(plan.people) })
  return (
    <Dots
      label={w('Actions for {title}', { title: nameOf(plan) })}
      actions={[
        { label: w('Open the trip'), Icon: ExternalLink, href: tripHref(trip) },
        live && items.some((item) => item.status === 'proposed') && { label: w('Send to partners'), Icon: Send, href: tripHref(trip, '?do=send') },
        live && !items.some(isLocked) && { label: w('Dates and travellers'), Icon: CalendarDays, href: tripHref(trip, '?do=trip') },
        { label: w('Copy the link'), Icon: Copy, run: () => void copyLink(plan.publicToken).then((ok) => say(ok ? w('Link copied') : `${window.location.origin}/status/${plan.publicToken}`)) },
        { label: w('Ask Safar'), Icon: MessageCircle, href: `/me/messages?trip=${plan.id}` },
        { label: w('Plan it again'), Icon: Repeat, href: `/me/new?${again}` },
        live && { label: w('Cancel the trip'), Icon: XCircle, href: tripHref(trip, '?do=cancel'), bad: true },
      ]}
    />
  )
}

export function BookingDots({ booking: { item, trip } }: { booking: Booking }) {
  const w = useW()
  const { keep, say } = useMe()
  const own = isLive(trip) && !isLocked(item)
  const { service } = item
  const place = service?.lat != null && service.lon != null ? `${service.lat},${service.lon}` : service?.location ? `${service.location}, ${trip.plan.city}` : null
  const link = (view: string) => tripHref(trip, `?do=${view}&item=${item.id}`)

  async function remove() {
    try {
      const items = trip.items.filter((one) => one.id !== item.id).map((one) => ({ id: one.id, serviceId: one.serviceId }))
      keep(await apiFetch<PlanResponse>(apiPath(`/plans/${trip.plan.id}`), { method: 'PATCH', body: JSON.stringify({ items }) }))
      say(w('{title} removed', { title: titleOf(item) }))
    } catch (caught) {
      say(caught instanceof Error && !(caught instanceof TypeError) ? w(caught.message) : w('Something went wrong. Please try again.'), { bad: true })
    }
  }

  return (
    <Dots
      label={w('Actions for {title}', { title: titleOf(item) })}
      actions={[
        { label: w('Open'), Icon: ExternalLink, href: link('item') },
        own && { label: w('Swap'), Icon: ArrowLeftRight, href: link('swap') },
        own && service?.type === 'activity' && { label: w('Change day'), Icon: CalendarDays, href: link('move') },
        place !== null && { label: w('Open in Maps'), Icon: MapPin, href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`, out: true },
        canRate({ item, trip }) && { label: w('Write a review'), Icon: Star, href: `/me/reviews#${item.id}` },
        { label: w('Ask Safar'), Icon: MessageCircle, href: `/me/messages?trip=${trip.plan.id}` },
        own && { label: w('Remove'), Icon: Trash2, run: () => void remove(), bad: true },
      ]}
    />
  )
}

export const canRate = ({ item, trip }: Booking) => item.status === 'accepted' && trip.plan.status !== 'cancelled' && trip.plan.startDate <= moroccoToday()

export const ITEM_PILL: Record<ItemStatus, [string, Tone]> = {
  proposed: ['To send', 'sun'],
  sent: ['Waiting', 'peach'],
  accepted: ['Confirmed', 'mint'],
  declined: ['Declined', 'rose'],
  expired: ['No answer', 'grey'],
}
/** A price that waits for his answer is not the same as a partner who has not answered. */
export const pillOf = (item: PlanItemDto): [string, Tone] => (isOffer(item) ? [isChange(item) ? 'Change proposed' : 'New price', 'sun'] : ITEM_PILL[item.status])
const TRIP_PILL: Record<string, [string, Tone]> = {
  draft: ['Draft', 'grey'],
  planned: ['Not sent yet', 'sun'],
  sent: ['Waiting for partners', 'peach'],
  partially_confirmed: ['Partly confirmed', 'sky'],
  confirmed: ['Confirmed', 'mint'],
  expired: ['No answer', 'grey'],
  cancelled: ['Cancelled', 'grey'],
}
export function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className="sd-pill" data-tone={tone}>{children}</span>
}
export function BookingPill({ booking: { item, trip } }: { booking: Booking }) {
  const w = useW()
  const [text, tone]: [string, Tone] = trip.plan.status === 'cancelled' ? ['Cancelled', 'grey'] : pillOf(item)
  return <Pill tone={tone}>{w(text)}</Pill>
}
export function TripPill({ trip }: { trip: Trip }) {
  const w = useW()
  const [text, tone]: [string, Tone] = trip.plan.status !== 'cancelled' && isOver(trip) ? ['Trip over', 'grey'] : (TRIP_PILL[trip.plan.status] ?? TRIP_PILL.planned!)
  return <Pill tone={tone}>{w(text)}</Pill>
}

/** The photo of the city, with the kind of booking on it: services have no photos of their own yet. */
export function Thumb({ city, type }: { city: string; type?: ServiceType }) {
  const { photoOf } = useMe()
  const photo = photoOf(city)
  const Icon = type ? TYPE_ICON[type] : MapPin
  return (
    <span className="sd-thumb">
      {photo ? <Image src={photo} alt="" fill sizes="96px" /> : null}
      {(type || !photo) && (
        <i data-tone={type ? TYPE_TONE[type] : 'sun'}>
          <Icon size={14} aria-hidden="true" />
        </i>
      )}
    </span>
  )
}

export function BookingRow({ booking }: { booking: Booking }) {
  const { item, trip } = booking
  const { unit } = useDash()
  const { nameOf } = useMe()
  const { show } = useDates()
  const day = addDaysIso(trip.plan.startDate, item.dayIndex)
  const stay = item.service?.type === 'stay'
  const w = useW()
  const { money } = useDash()
  return (
    <li className="sd-row" data-off={isOff(item) || undefined}>
      <Link href={tripHref(trip, `?do=item&item=${item.id}`)} className="sd-row-main">
        <Thumb city={item.service?.city ?? trip.plan.city} type={item.service?.type} />
        <span className="sd-two">
          <b>{titleOf(item)}</b>
          <small>{paidFor(item) ? <bdi>{money(paidFor(item))}</bdi> : w('On request')}</small>
        </span>
        <span className="sd-two sd-row-trip">
          <span>{nameOf(trip.plan)}</span>
          <small>{unit('person', trip.plan.people)}</small>
        </span>
        <span className="sd-two sd-row-when">
          <span>{stay ? `${show(day)} – ${show(addDaysIso(trip.plan.startDate, trip.plan.nights))}` : show(day, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
          <small>{stay ? unit('night', trip.plan.nights) : w('Day {n} of {total}', { n: item.dayIndex + 1, total: trip.plan.nights + 1 })}</small>
        </span>
      </Link>
      <BookingPill booking={booking} />
      <BookingDots booking={booking} />
    </li>
  )
}

export function Empty({ Icon, title, body, action }: { Icon: LucideIcon; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="sd-empty">
      <span className="sd-chip" data-tone="sun"><Icon size={20} aria-hidden="true" /></span>
      <b>{title}</b>
      {body && <p>{body}</p>}
      {action}
    </div>
  )
}

export function Head({ title, body, children }: { title: string; body?: string; children?: ReactNode }) {
  return (
    <div className="sd-head">
      <div>
        <h1>{title}</h1>
        {body && <p>{body}</p>}
      </div>
      {children}
    </div>
  )
}

/** Month grid. Trip days are tinted, days with bookings carry a dot, the chosen day is solid. */
export function Month({ day, on, trip, onPick }: { /** The month on show is the one of this day. */ day: string; /** The chosen day, if any. */ on: string | null; trip: Trip | null; onPick: (day: string) => void }) {
  const w = useW()
  const { locale } = useDash()
  const { upcoming } = useMe()
  const { show } = useDates()
  const [month, setMonth] = useState(day.slice(0, 7))
  useEffect(() => setMonth(day.slice(0, 7)), [day])
  const today = moroccoToday()

  const turn = (step: number) => {
    const [year, index] = month.split('-').map(Number)
    setMonth(new Date(Date.UTC(year!, index! - 1 + step, 1)).toISOString().slice(0, 7))
  }
  const cells = useMemo(() => {
    const first = `${month}-01`
    const start = addDaysIso(first, -new Date(`${first}T00:00:00Z`).getUTCDay())
    const last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10)
    const list = Array.from({ length: 42 }, (_, index) => addDaysIso(start, index))
    return list.slice(0, list.indexOf(last) < 28 ? 28 : list.indexOf(last) < 35 ? 35 : 42)
  }, [month])
  // The trip on screen is tinted orange, the others grey.
  const others = upcoming.filter((one) => one.plan.id !== trip?.plan.id)
  const busy = useMemo(() => {
    const set = new Set<string>()
    for (const one of upcoming) for (const item of one.items) if (!isOff(item)) set.add(addDaysIso(one.plan.startDate, item.dayIndex))
    return set
  }, [upcoming])

  return (
    <div className="sd-month">
      <header>
        <h2>
          {new Intl.DateTimeFormat(INTL_TAG[locale], { month: 'long', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`))} <span>{month.slice(0, 4)}</span>
        </h2>
        <button type="button" className="sd-icon" aria-label={w('Previous month')} onClick={() => turn(-1)}><ChevronLeft size={19} className="rtl:rotate-180" aria-hidden="true" /></button>
        <button type="button" className="sd-icon" aria-label={w('Next month')} onClick={() => turn(1)}><ChevronRight size={19} className="rtl:rotate-180" aria-hidden="true" /></button>
      </header>
      <div className="sd-days" aria-hidden="true">
        {cells.slice(0, 7).map((one) => <span key={one}>{show(one, { weekday: 'short' })}</span>)}
      </div>
      <div className="sd-cells">
        {cells.map((one) => {
          const own = trip !== null && covers(trip, one)
          return (
            <button
              key={one}
              type="button"
              data-out={one.slice(0, 7) !== month || undefined}
              data-tint={own ? 'own' : others.some((other) => covers(other, one)) ? 'other' : undefined}
              data-on={one === on || undefined}
              data-dot={busy.has(one) || undefined}
              aria-pressed={one === on}
              aria-current={one === today ? 'date' : undefined}
              aria-label={show(one, { weekday: 'long', day: 'numeric', month: 'long' })}
              onClick={() => onPick(one)}
            >
              {Number(one.slice(8))}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export const SLOT: Record<TimelineSlot, string> = { arrival: 'Pick-up', checkin: 'Check-in', fullday: 'All day', morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', checkout: 'Check-out', departure: 'Transfer' }

/** The lens under the chosen button of a row. It runs to the next one instead of appearing there. */
export function Lens({ at }: { at: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const lens = ref.current
    const row = lens?.parentElement
    if (!lens || !row) return
    const place = () => {
      const on = row.querySelector<HTMLElement>('[aria-pressed="true"]')
      if (!on) return
      lens.style.width = `${on.offsetWidth}px`
      lens.style.translate = `${on.offsetLeft}px 0`
    }
    place()
    // Names change width with the language and the font.
    const watch = new ResizeObserver(place)
    for (const child of row.children) if (child !== lens) watch.observe(child)
    const frame = requestAnimationFrame(() => (lens.dataset.ready = ''))
    return () => {
      cancelAnimationFrame(frame)
      watch.disconnect()
    }
  }, [at])
  return <span ref={ref} className="sd-lens-run" aria-hidden="true" />
}

/** Parts of a whole as a ring, with what matters written inside. */
export function Ring({ parts, total, label, children }: { parts: { tone: Tone; value: number }[]; total: number; label: string; children?: ReactNode }) {
  const seen = parts.filter((part) => part.value > 0)
  const gap = seen.length > 1 ? 1.6 : 0
  let from = 0
  return (
    <span className="hq-ring" role="img" aria-label={label}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="43" />
        {seen.map(({ tone, value }) => {
          const share = total > 0 ? (value / total) * 100 : 0
          const start = from
          from += share
          return <circle key={tone} data-tone={tone} cx="50" cy="50" r="43" pathLength={100} strokeDasharray={`${share > 99.9 ? 101 : Math.max(0.5, share - gap)} 101`} strokeDashoffset={-(start + gap / 2)} />
        })}
      </svg>
      {children && <span aria-hidden="true">{children}</span>}
    </span>
  )
}

/** The phone's own share sheet, or the link copied where there is none. */
export function useShare() {
  const w = useW()
  const { nameOf, say } = useMe()
  return async (trip: Trip) => {
    const url = `${window.location.origin}/status/${trip.plan.publicToken}`
    if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
      await navigator.share({ title: `Safar · ${nameOf(trip.plan)}`, url }).catch(() => undefined) // Closing the share menu is not an error.
      return
    }
    say((await copyLink(trip.plan.publicToken)) ? w('Link copied') : url)
  }
}
