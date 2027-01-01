'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { addDaysIso, type PlanDto, type PlanItemDto, type PlanResponse, type TotalsDto, type TravellerNoteDto, type TripMessageDto, type UserDto } from '@safar/shared'
import { placeName } from '@/components/landing/home/names'
import { moroccoToday } from '@/components/landing/planner/model'
import { apiFetch, apiPath } from '@/lib/api'
import { savePref } from '@/lib/prefs'
import { useDash } from '../i18n'
import { useCities } from '../use-cities'
import { useW } from './words'

export type Trip = { plan: PlanDto; items: PlanItemDto[]; totals: TotalsDto }
/** A booking together with the trip it is part of. */
export type Booking = { item: PlanItemDto; trip: Trip }

const NOTES_KEY = 'safar-me-notif-seen'
const THREADS_KEY = 'safar-me-msg-seen'
const REFRESH_MS = 15_000

export const endOf = (trip: Trip) => addDaysIso(trip.plan.startDate, trip.plan.nights)
export const isOver = (trip: Trip) => endOf(trip) < moroccoToday()
export const isLive = (trip: Trip) => trip.plan.status !== 'cancelled' && !isOver(trip)
export const covers = (trip: Trip, day: string) => trip.plan.startDate <= day && day <= endOf(trip)
/** What still has to happen: declined and unanswered bookings no longer count for the trip. */
export const isOpen = (item: PlanItemDto) => item.status !== 'declined' && item.status !== 'expired'

const FIRMNESS: PlanDto['status'][] = ['confirmed', 'partially_confirmed', 'sent']
const firmness = (trip: Trip) => (FIRMNESS.indexOf(trip.plan.status) + FIRMNESS.length + 1) % (FIRMNESS.length + 1)

/** Trips still ahead or under way: soonest first, and the most settled one first on the same day. */
function upcomingOf(trips: Trip[]): Trip[] {
  const today = moroccoToday()
  const from = (trip: Trip) => (trip.plan.startDate < today ? today : trip.plan.startDate)
  return trips.filter(isLive).sort((a, b) => from(a).localeCompare(from(b)) || firmness(a) - firmness(b) || b.plan.createdAt.localeCompare(a.plan.createdAt))
}

type Toast = { id: number; text: string; href?: string; bad?: boolean }

type MeValue = {
  user: UserDto
  /** Null until the first answer of the server. */
  trips: Trip[] | null
  upcoming: Trip[]
  notes: TravellerNoteDto[] | null
  messages: TripMessageDto[]
  failed: boolean
  reload: () => Promise<void>
  /** Puts a changed trip in place without waiting for the next refresh. */
  keep: (next: PlanResponse) => void
  photoOf: (city: string) => string | null
  /** The cities of a trip in the language of the page. */
  nameOf: (plan: PlanDto) => string
  isNew: (note: TravellerNoteDto) => boolean
  unreadNotes: number
  readNotes: () => void
  unreadIn: (planId: string) => number
  unreadMessages: number
  readThread: (planId: string) => void
  toast: Toast | null
  say: (text: string, extra?: { href?: string; bad?: boolean }) => void
  hush: () => void
}

const MeContext = createContext<MeValue | null>(null)

export function useMe(): MeValue {
  const value = useContext(MeContext)
  if (!value) throw new Error('useMe must be used inside MeProvider')
  return value
}

/** One line per notification, in the language of the page. */
export function useNoteText() {
  const w = useW()
  const { locale } = useDash()
  return useCallback(
    (note: TravellerNoteDto) => {
      const city = placeName(note.city, locale)
      const text = {
        accepted: '{title} is confirmed',
        declined: '{title} was declined',
        expired: '{title}: no answer in time',
        price: 'New price for {title}: accept or refuse',
        change: 'Change proposed for {title}: accept or refuse',
        replacement: 'We suggest {title} instead',
        message: 'New message from Safar',
        created: 'Your trip to {city} was created',
        updated: 'Your trip to {city} was changed',
        sent: 'Your trip to {city} was sent to the partners',
        cancelled: 'Your trip to {city} was cancelled',
      }[note.kind]
      return w(text, { title: note.title, city })
    },
    [w, locale],
  )
}

const readMap = (): Record<string, string> => {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(THREADS_KEY) || '{}')
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, string>) : {}
  } catch {
    return {}
  }
}
const readSeen = () => {
  try {
    return Number(window.localStorage.getItem(NOTES_KEY)) || 0
  } catch {
    return 0
  }
}

/** Everything the traveller's pages show, loaded once and kept fresh while the tab is open. */
export function MeProvider({ user, children }: { user: UserDto; children: ReactNode }) {
  const { locale } = useDash()
  const w = useW()
  const noteText = useNoteText()
  const { cities } = useCities()
  const [trips, setTrips] = useState<Trip[] | null>(null)
  const [notes, setNotes] = useState<TravellerNoteDto[] | null>(null)
  const [messages, setMessages] = useState<TripMessageDto[]>([])
  const [failed, setFailed] = useState(false)
  const [seenAt, setSeenAt] = useState(readSeen)
  const [threads, setThreads] = useState(readMap)
  const [toast, setToast] = useState<Toast | null>(null)

  const say = useCallback<MeValue['say']>((text, extra) => setToast({ id: Date.now(), text, ...extra }), [])
  const hush = useCallback(() => setToast(null), [])
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(hush, toast.href ? 8_000 : 4_000)
    return () => window.clearTimeout(timer)
  }, [toast, hush])

  // A slow answer must not put back what a newer change already replaced.
  const turn = useRef(0)
  const reload = useCallback(async () => {
    const mine = ++turn.current
    const [rows, news, chat] = await Promise.allSettled([
      apiFetch<Trip[]>(apiPath('/me/plans')),
      apiFetch<TravellerNoteDto[]>(apiPath('/me/notifications')),
      apiFetch<TripMessageDto[]>(apiPath('/me/messages')),
    ])
    if (mine !== turn.current) return
    if (rows.status === 'fulfilled') setTrips(rows.value)
    if (news.status === 'fulfilled') setNotes(news.value)
    if (chat.status === 'fulfilled') setMessages(chat.value)
    setFailed(rows.status === 'rejected')
  }, [])

  const keep = useCallback((next: PlanResponse) => {
    turn.current += 1
    setTrips((now) => now?.map((trip) => (trip.plan.id === next.plan.id ? { plan: { ...trip.plan, ...next.plan }, items: next.items, totals: next.totals } : trip)) ?? now)
  }, [])

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') void reload()
    }
    // "Save to my account" on a trip made without an account leads here with its id and the token of its link.
    const url = new URL(window.location.href)
    const claim = url.searchParams.get('claim')
    if (claim) {
      url.searchParams.delete('claim')
      window.history.replaceState(window.history.state, '', url)
      const [planId = '', token = ''] = claim.split('.')
      apiFetch(apiPath(`/me/plans/${encodeURIComponent(planId)}/claim`), { method: 'POST', headers: { 'x-plan-token': token } })
        .then(() => say(w('The trip is saved to your account'), { href: `/me/plans/${planId}` }))
        .catch(() => say(w('This trip already belongs to another account.'), { bad: true }))
        .finally(() => void reload())
    } else void reload()
    const timer = window.setInterval(refresh, REFRESH_MS)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- started once; the texts it uses are read when it runs
  }, [reload])

  // Read marks brought from the account, or made in another tab.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === NOTES_KEY) setSeenAt(Number(event.newValue) || 0)
      if (event.key === THREADS_KEY) setThreads(readMap())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  // An answer that arrives while the page is open says so at once. The traveller's own steps do not.
  const known = useRef<Set<string> | null>(null)
  useEffect(() => {
    if (!notes) return
    const before = known.current
    known.current = new Set(notes.map((note) => note.id))
    if (!before) return
    const fresh = notes.find((note) => !before.has(note.id) && ['accepted', 'declined', 'expired', 'price', 'change', 'message'].includes(note.kind))
    if (fresh) say(noteText(fresh), { href: fresh.kind === 'message' ? `/me/messages?trip=${fresh.planId}` : `/me/plans/${fresh.planId}`, bad: fresh.kind === 'declined' || fresh.kind === 'expired' })
  }, [notes, noteText, say])

  const readNotes = useCallback(() => {
    const latest = Math.max(0, ...(notes ?? []).map((note) => new Date(note.at).getTime()))
    if (latest <= readSeen()) return
    setSeenAt(latest)
    savePref(NOTES_KEY, String(latest))
  }, [notes])
  const readThread = useCallback(
    (planId: string) => {
      const last = messages.find((message) => message.planId === planId)
      const map = readMap()
      if (!last || (map[planId] ?? '') >= last.createdAt) return
      const next = { ...map, [planId]: last.createdAt }
      setThreads(next)
      savePref(THREADS_KEY, JSON.stringify(next))
    },
    [messages],
  )

  const value = useMemo<MeValue>(() => {
    const photos = new Map(cities.map((row) => [row.city.toLowerCase(), row.image]))
    const isNew = (note: TravellerNoteDto) => new Date(note.at).getTime() > seenAt
    const unreadIn = (planId: string) => messages.filter((one) => one.planId === planId && one.author === 'admin' && one.createdAt > (threads[planId] ?? '')).length
    return {
      user,
      trips,
      upcoming: upcomingOf(trips ?? []),
      notes,
      messages,
      failed,
      reload,
      keep,
      photoOf: (city) => photos.get(city.toLowerCase()) || null,
      nameOf: (plan) => (plan.cities?.length ? plan.cities : [plan.city]).map((city) => placeName(city, locale)).join(' · '),
      isNew,
      unreadNotes: (notes ?? []).filter(isNew).length,
      readNotes,
      unreadIn,
      unreadMessages: [...new Set(messages.map((one) => one.planId))].reduce((sum, planId) => sum + unreadIn(planId), 0),
      readThread,
      toast,
      say,
      hush,
    }
  }, [cities, seenAt, messages, threads, user, trips, notes, failed, reload, keep, locale, readNotes, readThread, toast, say, hush])

  return <MeContext.Provider value={value}>{children}</MeContext.Provider>
}
