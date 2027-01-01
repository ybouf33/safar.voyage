'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { addDaysIso, cleanServiceTitle, type OutsideReservationDto, type PartnerBlockDto, type PartnerChannelsDto, type PartnerItemRow, type PartnerProfileDto, type PartnerSummaryDto, type ReviewDto, type ServiceDto, type UserDto } from '@safar/shared'
import { placeName } from '@/components/landing/home/names'
import { moroccoToday } from '@/components/landing/planner/model'
import { ApiError, apiFetch, apiPath } from '@/lib/api'
import { useDash } from '../i18n'
import { useW } from '../me/words'
import { PARTNER_REFRESH_EVENT } from '../partner-kit'
import { useCities } from '../use-cities'

export type Row = PartnerItemRow
const REFRESH_MS = 20_000

export const nameOfRow = (row: Row) => cleanServiceTitle(row.service.title) || row.service.title
/** A stay lasts from the first night to the morning he leaves, a rented car until its return; anything else happens on its own day. */
export const firstDay = ({ service, plan, item }: Row) => addDaysIso(plan.startDate, Math.max(0, item.dayIndex))
export const lastDay = (row: Row) => (row.service.type === 'stay' || row.service.details?.car ? addDaysIso(firstDay(row), row.item.quantity) : firstDay(row))
export const covers = (row: Row, day: string) => firstDay(row) <= day && day <= lastDay(row)
export const amountOf = ({ item }: Row) => item.confirmedPriceCents ?? item.offeredPriceCents ?? item.proposedTotalCents ?? 0
export const isBooked = ({ item, plan }: Row) => item.status === 'accepted' && plan.status !== 'cancelled'
/** He asked for another price: the traveller answers next. */
export const isOffered = ({ item }: Row) => item.status === 'sent' && item.offeredPriceCents !== null
export const isWaiting = (row: Row) => row.item.status === 'sent' && !isOffered(row)
/** The state of a request from the partner's side. */
export const stateOf = (row: Row) => (isOffered(row) ? 'offered' : row.item.status)
/** A reservation of Airbnb or Booking.com that still holds its nights. */
export const isLive = (one: OutsideReservationDto) => one.status === 'new' || one.status === 'confirmed'
/** What he still has to look at. Dates he closed there himself need no answer. */
export const toCheck = (one: OutsideReservationDto) => one.status === 'new' && one.kind !== 'closed'
/** The nights it takes; the morning he leaves is not one of them. */
export const sleepsOn = (one: OutsideReservationDto, day: string) => one.startDate <= day && day < one.endDate
export const isClosed = (block: PartnerBlockDto, day: string) => block.startDate <= day && day <= block.endDate

type Toast = { id: number; text: string; href?: string; bad?: boolean }

type ProValue = {
  user: UserDto
  profile: PartnerProfileDto | null
  summary: PartnerSummaryDto | null
  /** Null until the first answer of the server. */
  rows: Row[] | null
  /** Requests without an answer, the oldest first. */
  waiting: Row[]
  /** Confirmed bookings, by date. */
  booked: Row[]
  /** The ones that are not over. */
  ahead: Row[]
  services: ServiceDto[] | null
  blocks: PartnerBlockDto[]
  /** His calendars on Airbnb and Booking.com. */
  channels: PartnerChannelsDto | null
  /** The reservations of those sites that hold their nights, by date. */
  outside: OutsideReservationDto[]
  reviews: ReviewDto[] | null
  failed: boolean
  /** The account has no business yet. */
  missing: boolean
  reload: () => Promise<void>
  setBlocks: (next: PartnerBlockDto[]) => void
  setChannels: (next: PartnerChannelsDto) => void
  setReviews: (next: ReviewDto[]) => void
  photoOf: (city: string) => string | null
  /** Where a city lies, for a business without a place of its own yet. */
  spotOf: (city: string) => { lat: number; lon: number } | null
  cityName: (city: string) => string
  toast: Toast | null
  say: (text: string, extra?: { href?: string; bad?: boolean }) => void
  hush: () => void
}

const ProContext = createContext<ProValue | null>(null)

export function usePro(): ProValue {
  const value = useContext(ProContext)
  if (!value) throw new Error('usePro must be used inside ProProvider')
  return value
}

/** Everything the partner's pages show, loaded once and kept fresh while the tab is open. */
export function ProProvider({ user, children }: { user: UserDto; children: ReactNode }) {
  const w = useW()
  const { locale } = useDash()
  const { cities } = useCities()
  const [profile, setProfile] = useState<PartnerProfileDto | null>(null)
  const [summary, setSummary] = useState<PartnerSummaryDto | null>(null)
  const [rows, setRows] = useState<Row[] | null>(null)
  const [services, setServices] = useState<ServiceDto[] | null>(null)
  const [blocks, setBlocks] = useState<PartnerBlockDto[]>([])
  const [channels, setChannels] = useState<PartnerChannelsDto | null>(null)
  const [reviews, setReviews] = useState<ReviewDto[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [missing, setMissing] = useState(!user.partnerId)
  const [toast, setToast] = useState<Toast | null>(null)

  const say = useCallback<ProValue['say']>((text, extra) => setToast({ id: Date.now(), text, ...extra }), [])
  const hush = useCallback(() => setToast(null), [])
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(hush, toast.href ? 8_000 : 4_000)
    return () => window.clearTimeout(timer)
  }, [toast, hush])

  // A slow answer must not put back what a newer one already replaced.
  const turn = useRef(0)
  const linked = Boolean(user.partnerId)
  const reload = useCallback(async () => {
    if (!linked) return setMissing(true)
    const mine = ++turn.current
    const [own, counts, items, offers, closed, rated, sites] = await Promise.allSettled([
      apiFetch<PartnerProfileDto>(apiPath('/partners/me')),
      apiFetch<PartnerSummaryDto>(apiPath('/partner/summary')),
      apiFetch<Row[]>(apiPath('/partner/items')),
      apiFetch<ServiceDto[]>(apiPath('/partner/services')),
      apiFetch<PartnerBlockDto[]>(apiPath('/partner/blocks')),
      apiFetch<ReviewDto[]>(apiPath('/partner/reviews')),
      apiFetch<PartnerChannelsDto>(apiPath('/partner/channels')),
    ])
    if (mine !== turn.current) return
    if (own.status === 'fulfilled') setProfile(own.value)
    if (counts.status === 'fulfilled') setSummary(counts.value)
    if (items.status === 'fulfilled') setRows(items.value)
    if (offers.status === 'fulfilled') setServices(offers.value)
    if (closed.status === 'fulfilled') setBlocks(closed.value)
    if (rated.status === 'fulfilled') setReviews(rated.value)
    if (sites.status === 'fulfilled') setChannels(sites.value)
    // The server answers 404 when no business is linked to the account.
    const none = items.status === 'rejected' && items.reason instanceof ApiError && items.reason.status === 404
    setMissing(none)
    setFailed(items.status === 'rejected' && !none)
  }, [linked])

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') void reload()
    }
    const now = () => void reload()
    now()
    const timer = window.setInterval(refresh, REFRESH_MS)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    window.addEventListener(PARTNER_REFRESH_EVENT, now)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
      window.removeEventListener(PARTNER_REFRESH_EVENT, now)
    }
  }, [reload])

  // A request that arrives while the page is open says so at once.
  const known = useRef<Set<string> | null>(null)
  useEffect(() => {
    if (!rows) return
    const before = known.current
    known.current = new Set(rows.filter(isWaiting).map(({ item }) => item.id))
    const fresh = before && rows.find((row) => isWaiting(row) && !before.has(row.item.id))
    if (fresh) say(w('New request: {title}', { title: nameOfRow(fresh) }), { href: `/partner/inbox?status=sent&item=${fresh.item.id}` })
  }, [rows, say, w])

  const value = useMemo<ProValue>(() => {
    const places = new Map(cities.map((row) => [row.city.toLowerCase(), row]))
    const all = rows ?? []
    const today = moroccoToday()
    const booked = all.filter(isBooked).sort((a, b) => firstDay(a).localeCompare(firstDay(b)))
    return {
      user,
      profile,
      summary,
      rows,
      waiting: all.filter(isWaiting).sort((a, b) => (a.item.sentAt ?? '').localeCompare(b.item.sentAt ?? '')),
      booked,
      ahead: booked.filter((row) => lastDay(row) >= today),
      services,
      blocks,
      channels,
      outside: (channels?.reservations ?? []).filter(isLive),
      reviews,
      failed,
      missing,
      reload,
      setBlocks,
      setChannels,
      setReviews,
      photoOf: (city) => places.get(city.toLowerCase())?.image || null,
      spotOf: (city) => {
        const place = places.get(city.toLowerCase())
        return place ? { lat: place.lat, lon: place.lon } : null
      },
      cityName: (city) => placeName(city, locale),
      toast,
      say,
      hush,
    }
  }, [user, profile, summary, rows, services, blocks, channels, reviews, failed, missing, reload, cities, locale, toast, say, hush])

  return <ProContext.Provider value={value}>{children}</ProContext.Provider>
}
