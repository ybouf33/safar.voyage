'use client'

import Link from 'next/link'
import { ChevronLeft, MessagesSquare, Route } from 'lucide-react'
import type { AdminThreadDto } from '@safar/shared'
import { Empty, useDates } from '@/components/dash/me/parts'
import { Tabs } from '@/components/dash/pro/parts'
import { TripChat } from '@/components/dash/trip-care'
import { useDash } from '@/components/dash/i18n'
import { Listed, PageHead, Refresh, useFilters, useHub, useLoad } from './kit'
import { useAgo } from './wa-i18n'
import { useA } from './words'

/** /admin/messages: the conversations of all trips in one place. */
export function MessagesPage() {
  const a = useA()
  const ago = useAgo()
  const { t } = useDash()
  const { show } = useDates()
  const { refresh } = useHub()
  const list = useLoad<AdminThreadDto[]>('/admin/threads', 20_000)
  const { get, set } = useFilters()
  const rows = list.data ?? []
  const open = get('trip')
  const waiting = rows.filter((one) => one.lastAuthor === 'traveller')
  const only = get('show') === 'waiting'
  const shown = only ? waiting : rows
  const thread = rows.find((one) => one.planId === open)
  return (
    <>
      <PageHead title={a('Messages')} body={a('Conversations with travellers')}><Refresh busy={list.busy} onClick={() => void list.load()} /></PageHead>
      <Listed from={list} Icon={MessagesSquare} empty={a('No messages yet.')} body={a('Travellers with an account can write to you from their trip.')}>
        {() => (
          <>
            <div className="ad-bar-row"><Tabs value={only ? 'waiting' : 'all'} label={a('Messages')} onPick={(id) => set({ show: id === 'all' ? '' : id })} options={[{ id: 'all', label: a('All'), count: rows.length }, { id: 'waiting', label: a('Without an answer'), count: waiting.length }]} /></div>
            <div className="sd-chat" data-open={thread ? '' : undefined}>
              <div className="sd-threads">
                {shown.length === 0 && <p className="ad-sub p-4">{a('Everyone has an answer.')}</p>}
                {shown.map((one) => (
                  <button key={one.planId} type="button" aria-pressed={one.planId === open} onClick={() => set({ trip: one.planId })}>
                    <span className="sd-face">{(one.travellerName.trim()[0] ?? '?').toUpperCase()}</span>
                    <span className="sd-two"><b>{one.travellerName}</b><small>{one.lastAuthor === 'admin' && `${a('You')}: `}{one.lastBody}</small></span>
                    {one.lastAuthor === 'traveller' ? <span className="sd-pill" data-tone="sun">{ago(one.lastAt)}</span> : <time dateTime={one.lastAt}>{ago(one.lastAt)}</time>}
                  </button>
                ))}
              </div>
              <div className="sd-thread">
                {thread ? (
                  <>
                    <header>
                      <button type="button" className="sd-icon" aria-label={t('common.back')} onClick={() => set({ trip: '' })}><ChevronLeft size={21} className="rtl:rotate-180" aria-hidden="true" /></button>
                      <p><b>{thread.travellerName}</b><small>{thread.city} · {show(thread.startDate)}</small></p>
                      <Link href={`/admin/plans/${thread.planId}`} className="sd-soft"><Route size={16} aria-hidden="true" />{a('Open the trip')}</Link>
                    </header>
                    <TripChat key={thread.planId} planId={thread.planId} as="admin" onSent={() => { void list.load(true); refresh() }} />
                  </>
                ) : <Empty Icon={MessagesSquare} title={a('Choose a conversation')} />}
              </div>
            </div>
          </>
        )}
      </Listed>
    </>
  )
}
