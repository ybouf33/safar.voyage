'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, Bell, CalendarPlus, CalendarRange, CheckCheck, Luggage, MessageCircle, Plus, Star } from 'lucide-react'
import { isOffer } from '@/components/landing/trip/model'
import type { ReviewDto } from '@safar/shared'
import { moroccoToday } from '@/components/landing/planner/model'
import { apiFetch, apiPath } from '@/lib/api'
import { useAgo } from '@/components/admin/wa-i18n'
import { useDash } from '../i18n'
import { ReviewRow, TripChat } from '../trip-care'
import { TripPicker, useAgenda } from './agenda'
import { NoteRow } from './notes'
import { BookingRow, canRate, Empty, Head, Lens, Month, Thumb, TripDots, tripHref, TripPill, useDates } from './parts'
import { TripStage } from './stage'
import { isLive, isOpen, useMe, type Booking } from './store'
import { useW } from './words'

function Tabs<T extends string>({ value, options, onPick, label }: { value: T; options: { id: T; label: string; count?: number }[]; onPick: (id: T) => void; label: string }) {
  return (
    <div className="sd-tabs" role="group" aria-label={label}>
      <Lens at={value} />
      {options.map((one) => (
        <button key={one.id} type="button" aria-pressed={one.id === value} onClick={() => onPick(one.id)}>
          {one.label}
          {one.count !== undefined && <i>{one.count}</i>}
        </button>
      ))}
    </div>
  )
}
const Waiting = () => <div className="sd-wait" aria-hidden="true"><span /><span /><span /><span /></div>

export function MeTrips() {
  const w = useW()
  const { unit, money } = useDash()
  const { trips, upcoming, nameOf } = useMe()
  const { span } = useDates()
  const [tab, setTab] = useState<'next' | 'past' | 'off'>('next')
  const lists = {
    next: upcoming,
    past: (trips ?? []).filter((trip) => trip.plan.status !== 'cancelled' && !isLive(trip)),
    off: (trips ?? []).filter((trip) => trip.plan.status === 'cancelled'),
  }
  return (
    <>
      <Head title={w('My trips')} body={w('Every trip you planned with Safar.')}>
        <Link href="/me/new" className="sd-main"><span>{w('New trip')}</span><i><Plus size={19} aria-hidden="true" /></i></Link>
      </Head>
      <Tabs label={w('My trips')} value={tab} onPick={setTab} options={[{ id: 'next', label: w('Upcoming'), count: lists.next.length }, { id: 'past', label: w('Past'), count: lists.past.length }, { id: 'off', label: w('Cancelled'), count: lists.off.length }]} />
      {trips === null ? <Waiting /> : lists[tab].length === 0 ? (
        <Empty Icon={Luggage} title={w('No trips here yet')} body={w('A day-by-day plan in Morocco, built around your dates.')} action={<Link href="/me/new" className="sd-main"><span>{w('Plan a trip')}</span><i><ArrowRight size={18} className="rtl:rotate-180" aria-hidden="true" /></i></Link>} />
      ) : (
        <ul className="sd-trips">
          {lists[tab].map((trip) => {
            const items = trip.items.filter(isOpen)
            const yes = items.filter((item) => item.status === 'accepted').length
            return (
              <li key={trip.plan.id}>
                <Link href={tripHref(trip)} className="sd-trip">
                  <Thumb city={trip.plan.city} />
                  <span className="sd-trip-text">
                    <b>{nameOf(trip.plan)}</b>
                    <small>{span(trip)} · {unit('night', trip.plan.nights)} · {unit('person', trip.plan.people)}</small>
                    <span className="sd-meter"><i style={{ width: `${items.length ? (yes / items.length) * 100 : 0}%` }} /></span>
                    <span className="sd-trip-foot">
                      <small>{w('{n} of {total} confirmed', { n: yes, total: items.length })}</small>
                      <b><bdi>{trip.totals.totalCents > 0 ? money(trip.totals.totalCents) : w('On request')}</bdi></b>
                    </span>
                  </span>
                </Link>
                <div className="sd-trip-top"><TripPill trip={trip} /><TripDots trip={trip} /></div>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}

type Filter = 'all' | 'todo' | 'sent' | 'accepted'
const PAGE = 20
export function MeBookings() {
  const w = useW()
  const { trips } = useMe()
  const wanted = useSearchParams().get('status')
  const [filter, setFilter] = useState<Filter>('all')
  const [room, setRoom] = useState(PAGE)
  useEffect(() => setFilter(wanted === 'todo' || wanted === 'sent' || wanted === 'accepted' ? wanted : 'all'), [wanted])
  const all = (trips ?? [])
    .flatMap((trip) => trip.items.map((item): Booking => ({ item, trip })))
    // What is still ahead first, soonest on top; then the past and the cancelled.
    .sort((a, b) => Number(isLive(b.trip)) - Number(isLive(a.trip)) || a.trip.plan.startDate.localeCompare(b.trip.plan.startDate) || a.trip.plan.id.localeCompare(b.trip.plan.id) || a.item.dayIndex - b.item.dayIndex)
  const fits: Record<Filter, (one: Booking) => boolean> = {
    all: () => true,
    todo: ({ item, trip }) => isLive(trip) && (isOffer(item) || ['proposed', 'declined', 'expired'].includes(item.status)),
    sent: ({ item, trip }) => isLive(trip) && item.status === 'sent' && !isOffer(item),
    accepted: ({ item, trip }) => trip.plan.status !== 'cancelled' && item.status === 'accepted',
  }
  const list = all.filter(fits[filter])
  const labels: Record<Filter, string> = { all: 'All', todo: 'Needs you', sent: 'Waiting', accepted: 'Confirmed' }
  return (
    <>
      <Head title={w('Bookings')} body={w('Stays, activities and rides of all your trips.')} />
      <Tabs label={w('Bookings')} value={filter} onPick={(id) => { setFilter(id); setRoom(PAGE) }} options={(Object.keys(labels) as Filter[]).map((id) => ({ id, label: w(labels[id]), count: all.filter(fits[id]).length }))} />
      {trips === null ? <Waiting /> : list.length === 0 ? <Empty Icon={CalendarRange} title={w('No bookings with this status.')} /> : (
        <>
          <ul className="sd-rows">{list.slice(0, room).map((one) => <BookingRow key={one.item.id} booking={one} />)}</ul>
          {list.length > room && <button type="button" className="sd-soft sd-more" onClick={() => setRoom(room + PAGE)}>{w('Show more')}</button>}
        </>
      )}
    </>
  )
}

export function MeSchedule() {
  const w = useW()
  const { show } = useDates()
  const agenda = useAgenda()
  const { trip, day, free } = agenda
  return (
    <>
      <Head title={w('Schedule')} body={w('Your trips, day by day.')}><TripPicker agenda={agenda} /></Head>
      <div className="hq-schedule">
        <div className="sd-card">
          <Month day={free ?? day ?? trip?.plan.startDate ?? moroccoToday()} on={free ?? day} trip={trip} onPick={agenda.pickDay} />
          {free && free >= moroccoToday() ? (
            <Link className="hq-from" href={`/me/new?start=${free}`}><CalendarPlus size={18} aria-hidden="true" /><span>{w('Plan a trip from {day}', { day: show(free, { day: 'numeric', month: 'long' }) })}</span><ArrowRight size={16} className="rtl:rotate-180" aria-hidden="true" /></Link>
          ) : (
            <p className="hq-foot">{w('Pick a coloured day to see its plan.')}</p>
          )}
        </div>
        <TripStage agenda={agenda} deck={false} />
      </div>
    </>
  )
}

export function MeMessages() {
  const w = useW()
  const ago = useAgo()
  const { trips, messages, nameOf, unreadIn, readThread, reload } = useMe()
  const { span, show } = useDates()
  const wanted = useSearchParams().get('trip')
  const [picked, setPicked] = useState<string | null>(null)
  useEffect(() => setPicked(wanted), [wanted])
  const lastOf = (id: string) => messages.find((one) => one.planId === id)
  const list = [...(trips ?? [])].sort((a, b) => (lastOf(b.plan.id)?.createdAt ?? '').localeCompare(lastOf(a.plan.id)?.createdAt ?? '') || Number(isLive(b)) - Number(isLive(a)) || a.plan.startDate.localeCompare(b.plan.startDate))
  const open = list.find((trip) => trip.plan.id === picked) ?? null
  const openId = open?.plan.id
  useEffect(() => {
    if (openId) readThread(openId)
  }, [openId, readThread])

  return (
    <>
      <Head title={w('Messages')} body={w('The Safar team answers here.')} />
      {trips === null ? <Waiting /> : list.length === 0 ? (
        <Empty Icon={MessageCircle} title={w('No messages yet')} body={w('Plan a trip first, then ask us anything about it.')} action={<Link href="/me/new" className="sd-main"><span>{w('Plan a trip')}</span><i><ArrowRight size={18} className="rtl:rotate-180" aria-hidden="true" /></i></Link>} />
      ) : (
        <div className="sd-chat" data-open={open ? true : undefined}>
          <ul className="sd-threads" aria-label={w('Choose a trip to write about')}>
            {list.map((trip) => {
              const last = lastOf(trip.plan.id)
              const unread = unreadIn(trip.plan.id)
              return (
                <li key={trip.plan.id}>
                  <button type="button" aria-pressed={trip.plan.id === openId} onClick={() => setPicked(trip.plan.id)}>
                    <Thumb city={trip.plan.city} />
                    <span className="sd-two">
                      <b>{nameOf(trip.plan)} · {show(trip.plan.startDate)}</b>
                      <small>{last ? (last.author === 'traveller' ? w('You: {text}', { text: last.body }) : last.body) : span(trip)}</small>
                    </span>
                    {unread > 0 ? <i className="sd-count">{unread}</i> : last ? <time>{ago(last.createdAt)}</time> : null}
                  </button>
                </li>
              )
            })}
          </ul>
          <div className="sd-thread">
            {open ? (
              <>
                <header>
                  <button type="button" className="sd-icon" aria-label={w('Messages')} onClick={() => setPicked(null)}><ArrowLeft size={19} className="rtl:rotate-180" aria-hidden="true" /></button>
                  <p><b>{nameOf(open.plan)}</b><small>{span(open)}</small></p>
                  <Link href={tripHref(open)} className="sd-soft">{w('Open the trip')}</Link>
                </header>
                <TripChat key={openId} planId={open.plan.id} as="traveller" onSent={() => void reload()} />
              </>
            ) : <Empty Icon={MessageCircle} title={w('Choose a trip to write about')} />}
          </div>
        </div>
      )}
    </>
  )
}

export function MeReviews() {
  const w = useW()
  const { trips, nameOf } = useMe()
  const [reviews, setReviews] = useState<ReviewDto[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    apiFetch<ReviewDto[]>(apiPath('/me/reviews')).then(setReviews).catch(() => setFailed(true))
  }, [])
  const ready = trips !== null && reviews !== null
  const list = (trips ?? []).flatMap((trip) => trip.items.map((item): Booking => ({ item, trip }))).filter(canRate)
  // A menu elsewhere can lead straight to one booking.
  useEffect(() => {
    if (ready && window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ block: 'center' })
  }, [ready])
  return (
    <>
      <Head title={w('Reviews')} body={w('Rate confirmed bookings once the trip has started.')} />
      {failed ? <Empty Icon={Star} title={w('Something went wrong. Please try again.')} /> : !ready ? <Waiting /> : list.length === 0 ? <Empty Icon={Star} title={w('Nothing to rate yet')} body={w('Rate confirmed bookings once the trip has started.')} /> : (
        <ul className="sd-rates">
          {list.map(({ item, trip }) => (
            <li key={item.id} id={item.id} className="sd-card">
              <p className="sd-over">{nameOf(trip.plan)}</p>
              <ul><ReviewRow item={item} review={reviews!.find((one) => one.planItemId === item.id)} onSaved={setReviews} /></ul>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

export function MeNotifications() {
  const w = useW()
  const { notes, isNew, unreadNotes, readNotes } = useMe()
  const [tab, setTab] = useState<'all' | 'new' | 'answers'>('all')
  const answers = ['accepted', 'declined', 'expired', 'replacement']
  const list = (notes ?? []).filter((note) => tab === 'all' || (tab === 'new' ? isNew(note) : answers.includes(note.kind)))
  return (
    <>
      <Head title={w('Notifications')} body={w('Everything that happened to your trips.')}>
        {unreadNotes > 0 && <button type="button" className="sd-soft" onClick={readNotes}><CheckCheck size={17} aria-hidden="true" />{w('Mark all as read')}</button>}
      </Head>
      <Tabs label={w('Notifications')} value={tab} onPick={setTab} options={[{ id: 'all', label: w('All') }, { id: 'new', label: w('Unread'), count: unreadNotes }, { id: 'answers', label: w('Partner answers') }]} />
      {notes === null ? <Waiting /> : list.length === 0 ? <Empty Icon={Bell} title={w('You are up to date')} /> : (
        <ul className="sd-card sd-notes">{list.map((note) => <NoteRow key={note.id} note={note} />)}</ul>
      )}
    </>
  )
}
