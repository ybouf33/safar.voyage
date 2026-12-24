'use client'

import Link from 'next/link'
import { Bell, CheckCircle2, Clock3, Mail, MessageCircle, Pencil, RefreshCw, Send, Sparkles, Tag, XCircle, type LucideIcon } from 'lucide-react'
import type { TravellerNoteDto } from '@safar/shared'
import { useAgo } from '@/components/admin/wa-i18n'
import { usePop, type Tone } from './parts'
import { useMe, useNoteText } from './store'
import { useW } from './words'

const LOOK: Record<TravellerNoteDto['kind'], [LucideIcon, Tone]> = {
  accepted: [CheckCircle2, 'mint'],
  declined: [XCircle, 'rose'],
  expired: [Clock3, 'peach'],
  price: [Tag, 'sun'],
  change: [Pencil, 'sun'],
  replacement: [RefreshCw, 'sky'],
  message: [MessageCircle, 'sun'],
  created: [Sparkles, 'sun'],
  updated: [Pencil, 'grey'],
  sent: [Send, 'sky'],
  cancelled: [XCircle, 'grey'],
}

export function NoteRow({ note, onOpen }: { note: TravellerNoteDto; onOpen?: () => void }) {
  const ago = useAgo()
  const textOf = useNoteText()
  const w = useW()
  const { isNew, trips } = useMe()
  const [Icon, tone] = LOOK[note.kind]
  // The booking can be gone from the trip by now: then the trip itself opens.
  const there = note.itemId !== null && trips?.some((trip) => trip.items.some((item) => item.id === note.itemId))
  const href = note.kind === 'message' ? `/me/messages?trip=${note.planId}` : `/me/plans/${note.planId}${there ? `?do=item&item=${note.itemId}` : ''}`
  return (
    <li>
      <Link href={href} onClick={onOpen} className="sd-note" data-new={isNew(note) || undefined}>
        <span className="sd-chip" data-tone={tone}><Icon size={17} aria-hidden="true" /></span>
        <span className="sd-two">
          <b>{textOf(note)}</b>
          {note.detail && <span>{w(note.detail)}</span>}
          <small>{ago(note.at)}</small>
        </span>
      </Link>
    </li>
  )
}

/** Bell of the top bar. What was new keeps its mark until the menu closes. */
export function NotesMenu() {
  const w = useW()
  const { notes, unreadNotes, readNotes } = useMe()
  const { open, setOpen, root } = usePop<HTMLDivElement>()
  return (
    <div ref={root} className="sd-pop">
      <button type="button" className="sd-icon" aria-label={`${w('Notifications')} (${unreadNotes})`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Bell size={21} strokeWidth={1.7} aria-hidden="true" />
        {unreadNotes > 0 && <i className="sd-dot">{unreadNotes > 9 ? '9+' : unreadNotes}</i>}
      </button>
      {open && (
        <div className="sd-layer sd-layer--wide">
          <header>
            <b>{w('Notifications')}</b>
            {unreadNotes > 0 && <button type="button" onClick={readNotes}>{w('Mark all as read')}</button>}
          </header>
          <ul className="sd-notes">
            {(notes ?? []).slice(0, 12).map((note) => <NoteRow key={note.id} note={note} onOpen={() => { readNotes(); setOpen(false) }} />)}
            {notes?.length === 0 && <li className="sd-quiet">{w('You are up to date')}</li>}
          </ul>
          <Link href="/me/notifications" onClick={() => setOpen(false)} className="sd-layer-foot">{w('View all')}</Link>
        </div>
      )}
    </div>
  )
}

export function MailLink() {
  const w = useW()
  const { unreadMessages } = useMe()
  return (
    <Link href="/me/messages" className="sd-icon sd-mail" aria-label={`${w('Messages')} (${unreadMessages})`}>
      <Mail size={21} strokeWidth={1.7} aria-hidden="true" />
      {unreadMessages > 0 && <i className="sd-dot">{unreadMessages}</i>}
    </Link>
  )
}
