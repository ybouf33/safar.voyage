'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell, CheckCircle2, Clock3, MessageCircle, XCircle } from 'lucide-react'
import type { TravellerNoteDto } from '@safar/shared'
import { TOP_ICON } from '@/components/admin/styles'
import { useAgo, useTx } from '@/components/admin/wa-i18n'
import { apiFetch, apiPath } from '@/lib/api'
import { savePref } from '@/lib/prefs'
import { cn } from '@/lib/utils'

const SEEN_KEY = 'safar-me-notif-seen'
const KIND = {
  accepted: { Icon: CheckCircle2, tone: 'bg-dash-ok/15 text-dash-ok', text: '{title} is confirmed' },
  declined: { Icon: XCircle, tone: 'bg-dash-bad/15 text-dash-bad', text: '{title} was rejected' },
  expired: { Icon: Clock3, tone: 'bg-dash-warn/15 text-dash-warn', text: '{title}: no answer in time' },
  message: { Icon: MessageCircle, tone: 'bg-dash-atlas/15 text-dash-atlas', text: 'New message from Safar' },
} as const

/** Bell of the traveller panel: partner answers and messages from the Safar team. */
export function TravellerNotifications() {
  const tx = useTx()
  const ago = useAgo()
  const [notes, setNotes] = useState<TravellerNoteDto[] | null>(null)
  // What counts as new stays marked while the menu is open.
  const [seenAt, setSeenAt] = useState(0)
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement | null>(null)

  const load = useCallback(() => apiFetch<TravellerNoteDto[]>(apiPath('/me/notifications')).then(setNotes).catch(() => undefined), [])
  useEffect(() => {
    setSeenAt(Number(window.localStorage.getItem(SEEN_KEY)) || 0)
    void load()
    const timer = window.setInterval(() => document.visibilityState === 'visible' && void load(), 30_000)
    return () => window.clearInterval(timer)
  }, [load])

  const close = useCallback(() => {
    setOpen(false)
    setSeenAt(Number(window.localStorage.getItem(SEEN_KEY)) || 0)
  }, [])
  useEffect(() => {
    if (!open) return
    const onDown = (event: MouseEvent) => !root.current?.contains(event.target as Node) && close()
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && close()
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, close])

  const isNew = (note: TravellerNoteDto) => new Date(note.at).getTime() > seenAt
  const unread = (notes ?? []).filter(isNew).length

  function toggle() {
    if (open) return close()
    setOpen(true)
    const latest = Math.max(seenAt, ...(notes ?? []).map((note) => new Date(note.at).getTime()))
    if (latest > seenAt) savePref(SEEN_KEY, String(latest))
  }

  return (
    <div ref={root} className="relative">
      <button type="button" aria-label={`${tx('Notifications')} (${unread})`} aria-expanded={open} onClick={toggle} className={cn(TOP_ICON, 'relative')}>
        <Bell className="h-[19px] w-[19px]" strokeWidth={1.8} aria-hidden="true" />
        {unread > 0 ? <span className="absolute -end-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-sneat-red px-1 text-[10px] font-semibold leading-none text-white">{unread > 9 ? '9+' : unread}</span> : null}
      </button>
      {open ? (
        <div className="admin-pop fixed inset-x-3 top-16 z-50 overflow-hidden rounded-lg border border-sneat-line bg-sneat-card shadow-[0_0.5rem_1.75rem_0_var(--admin-top-shadow)] sm:absolute sm:inset-x-auto sm:end-0 sm:top-full sm:mt-3 sm:w-[380px]">
          <h2 className="border-b border-sneat-line px-5 py-3.5 text-[15px] font-semibold text-sneat-ink">{tx('Notifications')}</h2>
          {notes?.length === 0 ? <p className="px-5 py-8 text-center text-sm text-sneat-muted">{tx('Partner answers about your trips appear here.')}</p> : null}
          <ul className="max-h-[60vh] divide-y divide-sneat-line overflow-y-auto">
            {notes?.map((note) => {
              const { Icon, tone, text } = KIND[note.kind]
              return (
                <li key={note.id}>
                  <Link href={`/me/plans/${note.planId}`} onClick={close} className={cn('flex gap-3 px-5 py-3.5 transition-colors hover:bg-sneat-hover', isNew(note) && 'bg-dash-atlas/[0.06]')}>
                    <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full', tone)}><Icon className="h-[18px] w-[18px]" aria-hidden="true" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-sneat-ink">{tx(text, { title: note.title })}</span>
                      {note.detail ? <span className="mt-0.5 line-clamp-2 block text-[13px] text-sneat-muted">{note.detail}</span> : null}
                      <span className="mt-0.5 block text-xs text-sneat-muted">{note.city} · {ago(note.at)}</span>
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
