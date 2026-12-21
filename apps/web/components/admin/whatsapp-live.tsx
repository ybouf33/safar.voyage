'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { API_ORIGIN, apiPath } from '@/lib/api'
import { savePref } from '@/lib/prefs'
import { cn } from '@/lib/utils'

export type WhatsappSessionStatus = 'disconnected' | 'connecting' | 'qr_ready' | 'connected' | 'error'

export type WhatsappMessageDto = {
  id: string
  sessionKey: string
  direction: 'outbound' | 'inbound'
  toNumber: string
  senderName: string | null
  message: string
  kind: 'test' | 'partner' | 'client'
  status: 'sent' | 'failed'
  externalId: string | null
  error: string | null
  createdAt: string
}

export type WhatsappConfirmationDto = {
  id: string
  toNumber: string
  question: string
  status: 'pending' | 'confirmed' | 'declined' | 'expired'
  replyText: string | null
  replyName: string | null
  answeredAt: string | null
  createdAt: string
}

// ---------------------------------------------------------------------------
// Read state of received messages (this browser), shared by the inbox and the bell.
const READ_KEY = 'safar-wa-read'
const READ_EVENT = 'safar:wa-read'

function readSet(): Set<string> {
  try {
    return new Set(JSON.parse(window.localStorage.getItem(READ_KEY) || '[]') as string[])
  } catch {
    return new Set()
  }
}

export function markWhatsappRead(ids: string[]) {
  if (!ids.length) return
  const set = readSet()
  const before = set.size
  ids.forEach((id) => set.add(id))
  if (set.size === before) return
  savePref(READ_KEY, JSON.stringify([...set].slice(-2000)))
  window.dispatchEvent(new Event(READ_EVENT))
}

/** Set of read message ids; re-renders when any page marks messages read. */
export function useWhatsappRead(): Set<string> {
  const [ids, setIds] = useState<Set<string>>(() => new Set())
  useEffect(() => {
    const sync = () => setIds(readSet())
    sync()
    const onStorage = (e: StorageEvent) => e.key === READ_KEY && sync()
    window.addEventListener(READ_EVENT, sync)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(READ_EVENT, sync)
      window.removeEventListener('storage', onStorage)
    }
  }, [])
  return ids
}

/** Number of received messages not read yet (loads once, then follows the live stream). */
export function useWhatsappUnread(): number {
  const read = useWhatsappRead()
  const [inbound, setInbound] = useState<string[]>([])
  useEffect(() => {
    let cancelled = false
    import('@/lib/api')
      .then(({ apiFetch }) => apiFetch<{ messages: WhatsappMessageDto[] }>(apiPath('/admin/whatsapp')))
      .then((data) => {
        if (!cancelled) setInbound(data.messages.filter((m) => m.direction === 'inbound').map((m) => m.id))
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])
  useWhatsappLive((event) => {
    if (event.type === 'message' && event.message.direction === 'inbound') {
      const id = event.message.id
      setInbound((current) => (current.includes(id) ? current : [...current, id]))
    }
  })
  return inbound.filter((id) => !read.has(id)).length
}

export type WhatsappLiveEvent =
  | { type: 'message'; message: WhatsappMessageDto }
  | {
      type: 'status'
      status: WhatsappSessionStatus
      phoneNumber: string | null
      pushName: string | null
      lastError?: string | null
    }
  | { type: 'confirmation'; confirmation: WhatsappConfirmationDto }

// ---------------------------------------------------------------------------
// One shared EventSource per tab, opened while anything listens. The stream
// lives on the API origin (not the web origin), with the session cookie.
// ---------------------------------------------------------------------------

type Listener = (event: WhatsappLiveEvent) => void
type StatusListener = (live: boolean) => void

const listeners = new Set<Listener>()
const statusListeners = new Set<StatusListener>()
let source: EventSource | null = null
let live = false

function setLive(next: boolean) {
  live = next
  statusListeners.forEach((listener) => listener(next))
}

function open() {
  if (source || typeof window === 'undefined') return
  source = new EventSource(`${API_ORIGIN}${apiPath('/admin/whatsapp/stream')}`, { withCredentials: true })
  source.onopen = () => setLive(true)
  // EventSource reconnects by itself (the server sends retry: 3000).
  source.onerror = () => setLive(false)
  source.onmessage = (event) => {
    try {
      const payload = JSON.parse(event.data) as WhatsappLiveEvent
      listeners.forEach((listener) => listener(payload))
    } catch {
      // ignore malformed chunk
    }
  }
}

function closeIfIdle() {
  if (listeners.size > 0 || statusListeners.size > 0 || !source) return
  source.close()
  source = null
  setLive(false)
}

/** Listen to live WhatsApp events; returns whether the stream is currently connected. */
export function useWhatsappLive(onEvent: Listener): boolean {
  const handler = useRef(onEvent)
  handler.current = onEvent
  const [isLive, setIsLive] = useState(live)

  useEffect(() => {
    const listener: Listener = (event) => handler.current(event)
    const statusListener: StatusListener = (next) => setIsLive(next)
    listeners.add(listener)
    statusListeners.add(statusListener)
    open()
    setIsLive(live)
    return () => {
      listeners.delete(listener)
      statusListeners.delete(statusListener)
      closeIfIdle()
    }
  }, [])

  return isLive
}

// ---------------------------------------------------------------------------
// Notifier: toasts on every admin page, desktop notification + tab title count
// when the tab is in the background, and a short chime.
// ---------------------------------------------------------------------------

type Toast = {
  id: string
  tone: 'message' | 'confirmed' | 'declined'
  title: string
  body: string
  href: string
}

const DISMISS_KEY = 'safar-wa-notify-dismissed'

function chime() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    const now = ctx.currentTime
    for (const [index, freq] of [880, 1320].entries()) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0.0001, now + index * 0.12)
      gain.gain.exponentialRampToValueAtTime(0.12, now + index * 0.12 + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.12 + 0.25)
      osc.connect(gain).connect(ctx.destination)
      osc.start(now + index * 0.12)
      osc.stop(now + index * 0.12 + 0.3)
    }
    window.setTimeout(() => void ctx.close().catch(() => undefined), 800)
  } catch {
    // Audio can be blocked until the user interacts with the page.
  }
}

export function WhatsappNotifier() {
  const pathname = usePathname()
  const [toasts, setToasts] = useState<Toast[]>([])
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('unsupported')
  const [promptDismissed, setPromptDismissed] = useState(true)
  const unread = useRef(0)
  const baseTitle = useRef<string | null>(null)

  useEffect(() => {
    setPermission(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission)
    try {
      setPromptDismissed(window.localStorage.getItem(DISMISS_KEY) === '1')
    } catch {
      setPromptDismissed(false)
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible' && baseTitle.current !== null) {
        document.title = baseTitle.current
        baseTitle.current = null
        unread.current = 0
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  function push(toast: Omit<Toast, 'id'>) {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`
    setToasts((current) => [{ ...toast, id }, ...current].slice(0, 4))
    window.setTimeout(() => setToasts((current) => current.filter((item) => item.id !== id)), 9000)

    chime()

    if (document.visibilityState === 'hidden') {
      unread.current += 1
      if (baseTitle.current === null) baseTitle.current = document.title
      document.title = `(${unread.current}) ${baseTitle.current}`
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          const note = new Notification(toast.title, { body: toast.body, tag: id, icon: '/logo-safar.png' })
          note.onclick = () => {
            window.focus()
            window.location.assign(toast.href)
            note.close()
          }
        } catch {
          // Some browsers only allow notifications from a service worker.
        }
      }
    }
  }

  useWhatsappLive((event) => {
    if (event.type === 'message' && event.message.direction === 'inbound') {
      const who = event.message.senderName || event.message.toNumber
      // The inbox already shows it live; still chime, skip the toast there.
      if (pathname === '/admin/whatsapp/inbox' && document.visibilityState === 'visible') {
        chime()
        return
      }
      push({
        tone: 'message',
        title: `New WhatsApp message · ${who}`,
        body: event.message.message.slice(0, 160),
        href: '/admin/whatsapp/inbox',
      })
    }
    if (event.type === 'confirmation' && (event.confirmation.status === 'confirmed' || event.confirmation.status === 'declined')) {
      const who = event.confirmation.replyName || event.confirmation.toNumber
      push({
        tone: event.confirmation.status,
        title: `${who} ${event.confirmation.status === 'confirmed' ? 'confirmed ✅' : 'declined ❌'}`,
        body: event.confirmation.question.slice(0, 160),
        href: '/admin/whatsapp',
      })
    }
  })

  async function enableNotifications() {
    if (typeof Notification === 'undefined') return
    const result = await Notification.requestPermission()
    setPermission(result)
  }

  function dismissPrompt() {
    setPromptDismissed(true)
    try {
      window.localStorage.setItem(DISMISS_KEY, '1')
    } catch {
      // ignore
    }
  }

  const showPrompt = permission === 'default' && !promptDismissed

  return (
    <div className="pointer-events-none fixed bottom-4 end-4 z-[60] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2">
      {toasts.map((toast) => (
        <Link
          key={toast.id}
          href={toast.href}
          onClick={() => setToasts((current) => current.filter((item) => item.id !== toast.id))}
          className="admin-toast-in pointer-events-auto flex items-start gap-3 rounded-lg border border-sneat-line bg-sneat-card p-3.5 shadow-[0_12px_32px_-8px_rgba(0,0,0,0.45)] transition-transform hover:-translate-y-0.5"
          role="status"
        >
          <span
            className={cn(
              'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-base',
              toast.tone === 'message' && 'bg-emerald-500/15 text-emerald-400',
              toast.tone === 'confirmed' && 'bg-emerald-500/15',
              toast.tone === 'declined' && 'bg-red-500/15',
            )}
            aria-hidden
          >
            {toast.tone === 'message' ? (
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 11.5a8.4 8.4 0 0 1-12.2 7.5L3 21l2-5.6A8.4 8.4 0 1 1 21 11.5Z" strokeLinejoin="round" />
              </svg>
            ) : toast.tone === 'confirmed' ? (
              '✅'
            ) : (
              '❌'
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-sneat-ink">{toast.title}</span>
            <span className="mt-0.5 line-clamp-2 block text-xs text-sneat-muted">{toast.body}</span>
          </span>
        </Link>
      ))}

      {showPrompt ? (
        <div className="pointer-events-auto rounded-lg border border-sneat-line bg-sneat-card p-3.5 text-xs text-sneat-muted shadow-[0_12px_32px_-8px_rgba(0,0,0,0.45)]">
          <p className="font-semibold text-sneat-ink">Desktop alerts for WhatsApp</p>
          <p className="mt-0.5">Get notified of new messages and confirmations even when this tab is in the background.</p>
          <div className="mt-2.5 flex gap-2">
            <button
              type="button"
              onClick={() => void enableNotifications()}
              className="rounded-md bg-sneat-teal px-3 py-1.5 font-semibold text-white hover:bg-sneat-tealDark"
            >
              Enable
            </button>
            <button type="button" onClick={dismissPrompt} className="rounded-md px-3 py-1.5 font-medium hover:bg-sneat-hover hover:text-sneat-ink">
              Not now
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
