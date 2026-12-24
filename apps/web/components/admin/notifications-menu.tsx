'use client'

import type { AdminTripMessageDto } from '@safar/shared'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { apiFetch, apiPath } from '@/lib/api'
import { savePref } from '@/lib/prefs'
import { cn } from '@/lib/utils'
import { IconBell } from './icons'
import { TOP_ICON } from './styles'
import { useAgo, useTx } from './wa-i18n'
import type { AdminPartner, AdminPlan } from './types'
import { isWaiting, tellWaiting } from './waiting-partners'
import { useWhatsappLive, useWhatsappRead, type WhatsappConfirmationDto, type WhatsappMessageDto } from './whatsapp-live'

type Category = 'trip' | 'partner' | 'whatsapp'
type Note = {
  id: string
  category: Category
  kind: 'new-trip' | 'new-partner' | 'trip-confirmed' | 'trip-cancelled' | 'trip-sent' | 'wa-message' | 'wa-confirmed' | 'wa-declined'
  title: string
  body: string
  at: string
  href: string
  /** WhatsApp message id, so a message read in the inbox drops out of the bell. */
  msgId?: string
  /** Fills {name} in the title. */
  name?: string
}

const SEEN_KEY = 'safar-admin-notif-seen'
const DISMISSED_KEY = 'safar-admin-notif-dismissed'

function loadDismissed(): Set<string> {
  try {
    return new Set(JSON.parse(window.localStorage.getItem(DISMISSED_KEY) || '[]') as string[])
  } catch {
    return new Set()
  }
}
const TABS: { key: 'all' | Category; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'trip', label: 'Trips' },
  { key: 'partner', label: 'Partners' },
  { key: 'whatsapp', label: 'WhatsApp' },
]

const KIND_STYLE: Record<Note['kind'], { tile: string; icon: string }> = {
  'new-trip': { tile: 'bg-[rgb(var(--admin-teal-rgb)/0.16)] text-sneat-teal', icon: 'M3 12h4l3-8 4 16 3-8h4' },
  'new-partner': { tile: 'bg-sneat-gold/15 text-sneat-gold', icon: 'M3 21h18M5 21V8l7-5 7 5v13M10 21v-6h4v6' },
  'trip-sent': { tile: 'bg-sneat-gold/15 text-sneat-gold', icon: 'M22 2 11 13M22 2l-7 20-4-9-9-4 20-7Z' },
  'trip-confirmed': { tile: 'bg-sneat-green/15 text-sneat-green', icon: 'M20 6 9 17l-5-5' },
  'trip-cancelled': { tile: 'bg-sneat-red/15 text-sneat-red', icon: 'M18 6 6 18M6 6l12 12' },
  'wa-message': {
    tile: 'bg-emerald-500/15 text-emerald-500',
    icon: 'M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3 21l2.1-5.6A8.4 8.4 0 1 1 21 11.5Z',
  },
  'wa-confirmed': { tile: 'bg-sneat-green/15 text-sneat-green', icon: 'M20 6 9 17l-5-5' },
  'wa-declined': { tile: 'bg-sneat-red/15 text-sneat-red', icon: 'M18 6 6 18M6 6l12 12' },
}

function fromMessage(m: WhatsappMessageDto): Note {
  return {
    id: `wa-${m.id}`,
    msgId: m.id,
    category: 'whatsapp',
    kind: 'wa-message',
    title: m.senderName || `+${m.toNumber}`,
    body: m.message,
    at: m.createdAt,
    href: '/admin/whatsapp/inbox',
  }
}

function fromConfirmation(c: WhatsappConfirmationDto): Note | null {
  if (c.status !== 'confirmed' && c.status !== 'declined') return null
  return {
    id: `wc-${c.id}-${c.status}`,
    category: 'whatsapp',
    kind: c.status === 'confirmed' ? 'wa-confirmed' : 'wa-declined',
    title: c.status === 'confirmed' ? '{name} confirmed' : '{name} declined',
    name: c.replyName || `+${c.toNumber}`,
    body: c.question,
    at: c.answeredAt || c.createdAt,
    href: '/admin/whatsapp',
  }
}

function fromPlan({ plan }: AdminPlan): Note {
  const base = { category: 'trip' as const, at: plan.createdAt, href: `/admin/plans?plan=${plan.id}` }
  const who = `${plan.travellerName} · ${plan.city}`
  if (plan.status === 'confirmed') return { ...base, id: `p-${plan.id}-c`, kind: 'trip-confirmed', title: 'Trip confirmed', body: who }
  if (plan.status === 'cancelled') return { ...base, id: `p-${plan.id}-x`, kind: 'trip-cancelled', title: 'Trip cancelled', body: who }
  if (plan.status === 'sent' || plan.status === 'partially_confirmed')
    return { ...base, id: `p-${plan.id}-s`, kind: 'trip-sent', title: 'Waiting on partners', body: who }
  return { ...base, id: `p-${plan.id}-n`, kind: 'new-trip', title: 'New travel request', body: who }
}

function fromPartner(partner: AdminPartner): Note {
  return {
    id: `np-${partner.id}`,
    category: 'partner',
    kind: 'new-partner',
    title: 'New partner registration',
    body: `${partner.name} · ${partner.city}`,
    at: partner.createdAt,
    href: '/admin/partners',
  }
}

function fromTripMessage(message: AdminTripMessageDto): Note {
  return {
    id: `tm-${message.id}`,
    category: 'trip',
    kind: 'trip-sent',
    title: 'Message from {name}',
    name: message.authorName,
    body: message.body,
    at: message.createdAt,
    href: `/admin/plans?plan=${message.planId}`,
  }
}

export function NotificationsMenu() {
  const tx = useTx()
  const ago = useAgo()
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<'all' | Category>('all')
  const [notes, setNotes] = useState<Note[]>([])
  const [loaded, setLoaded] = useState(false)
  const [seenAt, setSeenAt] = useState(0)
  const [ring, setRing] = useState(false)
  const root = useRef<HTMLDivElement | null>(null)
  const readIds = useWhatsappRead()
  const [dismissed, setDismissed] = useState<Set<string>>(() => new Set())
  useEffect(() => setDismissed(loadDismissed()), [])

  function dismiss(ids: string[]) {
    setDismissed((current) => {
      const next = new Set(current)
      ids.forEach((id) => next.add(id))
      savePref(DISMISSED_KEY, JSON.stringify([...next].slice(-1000)))
      return next
    })
  }

  const merge = useCallback((incoming: Note[]) => {
    setNotes((current) => {
      const map = new Map(current.map((n) => [n.id, n]))
      for (const n of incoming) map.set(n.id, n)
      return [...map.values()].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 60)
    })
  }, [])

  const load = useCallback(async () => {
    const [wa, plans, messages, partners] = await Promise.allSettled([
      apiFetch<{ messages: WhatsappMessageDto[]; confirmations?: WhatsappConfirmationDto[] }>(apiPath('/admin/whatsapp')),
      apiFetch<AdminPlan[]>(apiPath('/admin/plans')),
      apiFetch<AdminTripMessageDto[]>(apiPath('/admin/messages')),
      apiFetch<AdminPartner[]>(apiPath('/admin/partners')),
    ])
    const next: Note[] = []
    if (wa.status === 'fulfilled') {
      next.push(...wa.value.messages.filter((m) => m.direction === 'inbound').map(fromMessage))
      for (const c of wa.value.confirmations ?? []) {
        const n = fromConfirmation(c)
        if (n) next.push(n)
      }
    }
    if (plans.status === 'fulfilled') next.push(...plans.value.slice(0, 30).map(fromPlan))
    if (messages.status === 'fulfilled') next.push(...messages.value.map(fromTripMessage))
    if (partners.status === 'fulfilled') {
      tellWaiting(partners.value)
      next.push(...partners.value.filter(isWaiting).map(fromPartner))
      // Approved in the meantime: there is nothing left to do about it.
      setNotes((current) => current.filter((n) => n.category !== 'partner'))
    }
    merge(next)
    setLoaded(true)
  }, [merge])

  useEffect(() => {
    setSeenAt(Number(window.localStorage.getItem(SEEN_KEY) || 0))
    void load()
    const again = () => void load()
    const timer = window.setInterval(again, 60_000)
    window.addEventListener('focus', again)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', again)
    }
  }, [load])

  useWhatsappLive((event) => {
    let n: Note | null = null
    if (event.type === 'message' && event.message.direction === 'inbound') n = fromMessage(event.message)
    if (event.type === 'confirmation') n = fromConfirmation(event.confirmation)
    if (!n) return
    merge([n])
    setRing(true)
    window.setTimeout(() => setRing(false), 1200)
  })

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => !root.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  // Read in the WhatsApp inbox or removed here: not shown any more.
  const shown = useMemo(
    () => notes.filter((n) => !dismissed.has(n.id) && !(n.msgId && readIds.has(n.msgId))),
    [notes, dismissed, readIds],
  )
  const isUnread = (n: Note) => new Date(n.at).getTime() > seenAt
  const unread = useMemo(() => shown.filter(isUnread), [shown, seenAt]) // eslint-disable-line react-hooks/exhaustive-deps
  const count = (key: 'all' | Category) => (key === 'all' ? unread.length : unread.filter((n) => n.category === key).length)
  const visible = tab === 'all' ? shown : shown.filter((n) => n.category === tab)

  function markAllRead() {
    const now = Date.now()
    savePref(SEEN_KEY, String(now))
    setSeenAt(now)
  }

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-label={tx('Notifications')}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={cn(TOP_ICON, 'relative', open && 'bg-sneat-hover text-sneat-ink')}
      >
        <IconBell className={cn('h-[20px] w-[20px]', ring && 'animate-[admin-bell_0.9s_ease-in-out]')} />
        {unread.length > 0 ? (
          <span className="absolute end-0 top-0 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-sneat-card bg-sneat-red px-1 text-[10px] font-semibold leading-none text-white">
            {unread.length > 9 ? '9+' : unread.length}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="admin-pop absolute end-0 top-full z-50 mt-3 w-[min(400px,calc(100vw-24px))] overflow-hidden rounded-xl border border-sneat-line bg-sneat-card shadow-[0_0.5rem_1.75rem_0_var(--admin-top-shadow)]">
          <div className="flex items-center px-5 pb-3 pt-4">
            <div className="me-auto flex items-center gap-2">
              <h3 className="text-[15px] font-semibold text-sneat-ink">{tx('Notifications')}</h3>
              {unread.length > 0 ? (
                <span className="rounded-md bg-[rgb(var(--admin-teal-rgb)/0.16)] px-2 py-0.5 text-[11px] font-semibold text-sneat-teal">
                  {tx('{n} new', { n: unread.length })}
                </span>
              ) : null}
            </div>
            <button
              type="button"
              onClick={markAllRead}
              disabled={unread.length === 0}
              className="text-xs font-medium text-sneat-teal transition hover:underline disabled:pointer-events-none disabled:text-sneat-faint"
            >
              {tx('Mark all as read')}
            </button>
            <button
              type="button"
              onClick={() => dismiss(visible.map((n) => n.id))}
              disabled={visible.length === 0}
              className="ms-3 text-xs font-medium text-sneat-muted transition hover:text-sneat-red disabled:pointer-events-none disabled:text-sneat-faint"
            >
              {tx('Clear')}
            </button>
          </div>

          <div className="flex gap-1 border-b border-sneat-line px-3">
            {TABS.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={cn(
                  'relative flex items-center gap-1.5 px-3 pb-2.5 pt-1 text-sm font-medium transition-colors',
                  tab === key ? 'text-sneat-teal' : 'text-sneat-muted hover:text-sneat-ink',
                )}
              >
                {tx(label)}
                {count(key) > 0 ? (
                  <span
                    className={cn(
                      'rounded-full px-1.5 text-[10px] font-semibold leading-4',
                      tab === key ? 'bg-sneat-teal text-white' : 'bg-sneat-tint text-sneat-muted',
                    )}
                  >
                    {count(key)}
                  </span>
                ) : null}
                <span
                  className={cn(
                    'absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-sneat-teal transition-transform duration-300',
                    tab === key ? 'scale-x-100' : 'scale-x-0',
                  )}
                />
              </button>
            ))}
          </div>

          <ul key={tab} className="admin-feed max-h-[420px] overflow-y-auto">
            {!loaded ? (
              Array.from({ length: 4 }).map((_, i) => (
                <li key={i} className="admin-shimmer flex gap-3 px-5 py-3.5">
                  <div className="h-10 w-10 rounded-full bg-sneat-tint" />
                  <div className="flex-1 space-y-2 pt-1">
                    <div className="h-3 w-1/2 rounded bg-sneat-tint" />
                    <div className="h-2.5 w-4/5 rounded bg-sneat-tint" />
                  </div>
                </li>
              ))
            ) : visible.length === 0 ? (
              <li className="flex flex-col items-center px-6 py-10 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-sneat-tint text-sneat-faint">
                  <IconBell className="h-5 w-5" />
                </span>
                <p className="mt-3 text-sm font-medium text-sneat-ink">{tx('You’re all caught up')}</p>
                <p className="mt-0.5 text-xs text-sneat-faint">{tx('New notifications will show up here.')}</p>
              </li>
            ) : (
              visible.map((n) => {
                const style = KIND_STYLE[n.kind]
                const fresh = isUnread(n)
                return (
                  <li key={n.id} className="group/note relative border-b border-sneat-lineSoft last:border-0">
                    <Link
                      href={n.href}
                      onClick={() => setOpen(false)}
                      className={cn(
                        'group flex gap-3 px-5 py-3 transition-colors hover:bg-sneat-hover',
                        fresh && 'bg-[rgb(var(--admin-teal-rgb)/0.05)]',
                      )}
                    >
                      <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-full', style.tile)}>
                        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                          <path d={style.icon} />
                        </svg>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium text-sneat-ink">{tx(n.title, { name: n.name ?? '' })}</span>
                          <span className="ms-auto shrink-0 text-[11px] text-sneat-faint">{ago(n.at)}</span>
                        </span>
                        <span className="mt-0.5 line-clamp-2 text-xs text-sneat-muted">{n.body}</span>
                        <span className="mt-1 inline-block rounded bg-sneat-tint px-1.5 py-px text-[10px] font-medium uppercase tracking-wide text-sneat-faint">
                          {tx(n.category === 'trip' ? 'Trip' : n.category === 'partner' ? 'Partner' : 'WhatsApp')}
                        </span>
                      </span>
                      <span
                        className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full transition', fresh ? 'bg-sneat-teal' : 'bg-transparent')}
                      />
                    </Link>
                    <button
                      type="button"
                      aria-label={tx('Remove notification')}
                      title="Remove"
                      onClick={() => dismiss([n.id])}
                      className="absolute bottom-2.5 end-3 flex h-7 w-7 items-center justify-center rounded-md text-sneat-faint opacity-0 transition-all duration-200 hover:bg-sneat-red hover:text-white focus-visible:opacity-100 group-hover/note:opacity-100"
                    >
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                        <path d="M18 6 6 18M6 6l12 12" />
                      </svg>
                    </button>
                  </li>
                )
              })
            )}
          </ul>

          <div className="grid grid-cols-2 gap-2 border-t border-sneat-line p-3">
            <Link
              href="/admin/plans"
              onClick={() => setOpen(false)}
              className="admin-ripple flex h-9 items-center justify-center rounded-md bg-sneat-tint text-xs font-medium text-sneat-ink transition hover:bg-sneat-hover"
            >
              {tx('All trips')}
            </Link>
            <Link
              href="/admin/whatsapp/inbox"
              onClick={() => setOpen(false)}
              className="admin-ripple flex h-9 items-center justify-center rounded-md bg-sneat-teal text-xs font-medium text-white transition hover:bg-sneat-tealDark"
            >
              {tx('WhatsApp inbox')}
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  )
}
