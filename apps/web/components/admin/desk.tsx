'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { CalendarCheck, Check, ChevronRight, History, TriangleAlert } from 'lucide-react'
import type { AdminDeskDto, UserDto } from '@safar/shared'
import { useDash } from '@/components/dash/i18n'
import { Empty, Ring, useDates, type Tone } from '@/components/dash/me/parts'
import { Tabs } from '@/components/dash/pro/parts'
import { moroccoToday } from '@/components/landing/planner/model'
import { ActivityLines } from './activity'
import { BOOKING_STATE, PageHead, TripState, useHub, Wait, type BookingState } from './kit'
import { useA } from './words'

/** /admin: what waits for an admin, then how the business goes. */
export function AdminDesk({ user }: { user: UserDto }) {
  const a = useA()
  const { desk } = useHub()
  const { show } = useDates()
  return (
    <div className="adm-stack">
      <PageHead title={a('Hello {name}', { name: user.name.split(' ')[0] ?? user.name })} body={show(moroccoToday(), { weekday: 'long', day: 'numeric', month: 'long' })} />
      {desk ? <Loaded desk={desk} /> : <Wait rows={6} />}
    </div>
  )
}

function Loaded({ desk }: { desk: AdminDeskDto }) {
  const a = useA()
  const { money } = useDash()
  const { show } = useDates()
  const { todo, states } = desk
  const waits: [count: number, title: string, note: string, href: string, tone: Tone][] = [
    [todo.partners, 'New partner registrations', 'Read them and approve', '/admin/partners?show=waiting', 'sun'],
    [todo.toSend, 'Trips to send', 'Their partners were not asked yet', '/admin/plans?show=toSend', 'peach'],
    [todo.late, 'Late answers', 'Partners asked more than a day ago', '/admin/bookings?state=sent', 'rose'],
    [todo.offers, 'New prices', 'The traveller has to accept them', '/admin/bookings?state=offered', 'sky'],
    [todo.unanswered, 'Messages without an answer', 'Travellers wait for you', '/admin/messages', 'mint'],
    [todo.failed, 'Failed WhatsApp messages', 'Send them again or cancel them', '/admin/whatsapp/queue?state=failed', 'rose'],
  ]
  const open = waits.filter(([count]) => count > 0)
  const total = Object.values(states).reduce((sum, value) => sum + value, 0)
  const month = desk.months.at(-1)
  return (
    <>
      {desk.whatsapp !== 'connected' && (
        <div className="pro-note" data-tone="rose" role="status">
          <TriangleAlert size={20} aria-hidden="true" />
          <div><b>{a('WhatsApp is not connected')}</b><p>{a('Partners and travellers get no message until a phone is linked.')}</p></div>
          <Link href="/admin/whatsapp/link" className="sd-soft">{a('Link a phone')}</Link>
        </div>
      )}
      {open.length > 0 ? (
        <nav className="ad-todo" aria-label={a('What waits for you today')}>
          {open.map(([count, title, note, href, tone]) => (
            <Link key={href} href={href} data-tone={tone}>
              <b>{count}</b>
              <span className="sd-two"><strong>{a(title)}</strong><small>{a(note)}</small></span>
              <ChevronRight size={18} className="rtl:rotate-180" aria-hidden="true" />
            </Link>
          ))}
        </nav>
      ) : (
        <p className="pro-note" data-tone="mint"><Check size={20} aria-hidden="true" />{a('Nothing waits for you right now.')}</p>
      )}

      <ul className="ad-stats">
        <li><span>{a('Trip requests, last 7 days')}</span><b>{desk.requests7}</b><small>{a('{n} the week before', { n: desk.requestsBefore })}</small></li>
        <li><span>{a('Confirmed this month')}</span><b>{money(month?.confirmedCents ?? 0)}</b><small>{a('Prices partners said yes to')}</small></li>
        <li><span>{a('Waiting for partners')}</span><b>{todo.waiting}</b><small>{a('Bookings without an answer yet')}</small></li>
        <li><span>{a('In the WhatsApp queue')}</span><b>{todo.queued}</b><small>{a('They leave one by one')}</small></li>
      </ul>

      <div className="ad-pair">
        <Months months={desk.months} />
        <section className="sd-card" aria-label={a('Bookings by state')}>
          <div className="sd-title"><h2>{a('Bookings by state')}</h2></div>
          {total === 0 ? <p className="ad-sub">{a('No bookings yet.')}</p> : (
            <div className="ad-ring">
              <Ring parts={(Object.keys(BOOKING_STATE) as BookingState[]).map((key) => ({ tone: BOOKING_STATE[key][1], value: states[key] }))} total={total} label={a('{n} bookings', { n: total })}><b>{total}</b></Ring>
              <div className="ad-legend">
                {(Object.keys(BOOKING_STATE) as BookingState[]).filter((key) => states[key] > 0).map((key) => (
                  <Link key={key} href={`/admin/bookings?state=${key}`} data-tone={BOOKING_STATE[key][1]}><i aria-hidden="true" /><span>{a(BOOKING_STATE[key][0])}</span><b>{states[key]}</b></Link>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      <div className="ad-half">
        <section className="sd-card">
          <div className="sd-title"><h2>{a('Next arrivals')}</h2><Link href="/admin/plans" className="sd-soft">{a('All trips')}</Link></div>
          {desk.arrivals.length === 0 ? <Empty Icon={CalendarCheck} title={a('No trip is planned yet.')} /> : (
            <ul className="ad-lines">
              {desk.arrivals.map((trip) => (
                <li key={trip.planId}>
                  <Link href={`/admin/plans/${trip.planId}`} className="sd-two"><b>{trip.travellerName}</b><small>{trip.city} · {show(trip.startDate)} · {a('{n} nights', { n: trip.nights })} · {a('{n} people', { n: trip.people })}</small></Link>
                  <TripState status={trip.status} />
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="sd-card">
          <div className="sd-title"><h2>{a('Latest activity')}</h2><Link href="/admin/activity" className="sd-soft">{a('See all')}</Link></div>
          {desk.activity.length === 0 ? <Empty Icon={History} title={a('Nothing has happened yet.')} /> : <ActivityLines rows={desk.activity} />}
        </section>
      </div>
    </>
  )
}

/** Twelve months in columns: money or requests, never both on one scale. */
function Months({ months }: { months: AdminDeskDto['months'] }) {
  const a = useA()
  const { money } = useDash()
  const [what, setWhat] = useState<'money' | 'requests'>('money')
  const columns = useMemo(() => months.map((one) => ({ month: one.month, value: what === 'money' ? one.confirmedCents : one.requests })), [months, what])
  return (
    <section className="sd-card">
      <div className="sd-title">
        <h2>{a('The last 12 months')}</h2>
        <Tabs value={what} label={a('What to show')} onPick={setWhat} options={[{ id: 'money', label: a('Confirmed') }, { id: 'requests', label: a('Requests') }]} />
      </div>
      <Bars columns={columns} write={(value) => (what === 'money' ? money(value) : a('{n} trip requests', { n: value }))} label={a(what === 'money' ? 'Confirmed prices by month' : 'Trip requests by month')} />
    </section>
  )
}

/** Columns of one measure. Point at a month, or move with Tab, to read it. */
export function Bars({ columns, write, label }: { columns: { month: string; value: number }[]; write: (value: number) => string; label: string }) {
  const { show } = useDates()
  const [at, setAt] = useState<number | null>(null)
  const top = Math.max(1, ...columns.map((one) => one.value))
  const last = columns.length - 1
  const now = columns.findIndex((one) => one.month === moroccoToday().slice(0, 7))
  const picked = Math.min(at ?? (now < 0 ? last : now), last)
  const one = columns[picked]
  if (!one) return null
  return (
    <div className="ad-bars" onPointerLeave={() => setAt(null)}>
      <header aria-live="polite">
        <b>{write(one.value)}</b>
        <small>{show(`${one.month}-01`, { month: 'long', year: 'numeric' })}</small>
      </header>
      <ol aria-label={label}>
        {columns.map(({ month, value }, index) => (
          <li key={month}>
            <button type="button" aria-pressed={index === picked} aria-label={`${show(`${month}-01`, { month: 'long', year: 'numeric' })}: ${write(value)}`} onPointerEnter={() => setAt(index)} onFocus={() => setAt(index)} onClick={() => setAt(index)}>
              <i style={{ height: `${(value / top) * 100}%` }} />
              <small aria-hidden="true">{show(`${month}-01`, { month: 'narrow' })}</small>
            </button>
          </li>
        ))}
      </ol>
    </div>
  )
}
