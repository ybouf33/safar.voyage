'use client'

import Link from 'next/link'
import { ArrowRight, CalendarPlus, CalendarRange, MessageCircle, Plus } from 'lucide-react'
import { moroccoToday } from '@/components/landing/planner/model'
import { useAgenda } from './agenda'
import { AnswersCard, MoneyCard, NextSteps } from './insights'
import { NoteRow } from './notes'
import { BookingRow, Empty, Month, useDates } from './parts'
import { TripStage } from './stage'
import { useMe, type Booking } from './store'
import { useW } from './words'

/** /me — the next trip live on its map, what to do about it, and what it costs. One day picked anywhere moves it all. */
export function MeHome() {
  const w = useW()
  const { user, trips, notes } = useMe()
  const { show } = useDates()
  const agenda = useAgenda()
  const { trip, free } = agenda
  const recent = (trips ?? [])
    .flatMap((one) => one.items.map((item): Booking => ({ item, trip: one })))
    // A cancelled trip or a refused booking is history: what still counts comes first.
    .map((booking) => ({ booking, over: Number(booking.trip.plan.status === 'cancelled' || booking.item.status === 'declined' || booking.item.status === 'expired'), at: booking.item.answeredAt ?? booking.item.sentAt ?? booking.trip.plan.createdAt }))
    .sort((a, b) => a.over - b.over || b.at.localeCompare(a.at) || a.booking.item.dayIndex - b.booking.item.dayIndex)
    .slice(0, 5)

  return (
    <div className="hq-home">
      <div className="sd-head">
        <div>
          <h1>{w('Welcome back, {name}!', { name: user.name.trim().split(/\s+/)[0] || user.name })}</h1>
          <p>{w('Here is where your trips stand today.')}</p>
        </div>
        <div className="hq-quick">
          <Link href={trip ? `/me/messages?trip=${trip.plan.id}` : '/me/messages'} className="sd-soft"><MessageCircle size={17} aria-hidden="true" />{w('Ask Safar')}</Link>
          <Link href="/me/new" className="sd-main"><span>{w('New trip')}</span><i><Plus size={19} aria-hidden="true" /></i></Link>
        </div>
      </div>

      <TripStage agenda={agenda} />
      <NextSteps />
      {trip && (
        <div className="hq-pair">
          <MoneyCard agenda={agenda} />
          <AnswersCard agenda={agenda} />
        </div>
      )}

      <div className="hq-pair hq-pair--wide">
        <section className="sd-col">
          <header className="sd-title">
            <h2>{w('Recent bookings')}</h2>
            <Link href="/me/bookings" className="sd-soft">{w('View all')}</Link>
          </header>
          {trips === null ? (
            <div className="sd-wait"><span /><span /><span /></div>
          ) : recent.length === 0 ? (
            <Empty Icon={CalendarRange} title={w('No bookings yet')} body={w('Plan a trip and its stays, activities and rides appear here.')} action={<Link href="/me/new" className="sd-main"><span>{w('Plan a trip')}</span><i><ArrowRight size={18} className="rtl:rotate-180" aria-hidden="true" /></i></Link>} />
          ) : (
            <ul className="sd-rows">{recent.map(({ booking }) => <BookingRow key={booking.item.id} booking={booking} />)}</ul>
          )}
        </section>
        <div className="hq-side">
          <section className="sd-card">
            <Month day={free ?? agenda.day ?? trip?.plan.startDate ?? moroccoToday()} on={free ?? agenda.day} trip={trip} onPick={agenda.pickDay} />
            {free && free >= moroccoToday() && (
              <Link className="hq-from" href={`/me/new?start=${free}`}><CalendarPlus size={18} aria-hidden="true" /><span>{w('Plan a trip from {day}', { day: show(free, { day: 'numeric', month: 'long' }) })}</span><ArrowRight size={16} className="rtl:rotate-180" aria-hidden="true" /></Link>
            )}
          </section>
          {notes !== null && notes.length > 0 && (
            <section className="sd-card">
              <header className="sd-title"><h2>{w('What is new')}</h2><Link href="/me/notifications" className="sd-soft">{w('View all')}</Link></header>
              <ul className="sd-notes">{notes.slice(0, 4).map((note) => <NoteRow key={note.id} note={note} />)}</ul>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
