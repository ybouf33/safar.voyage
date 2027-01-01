'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { ReactNode } from 'react'
import { ArrowRight, BedDouble, CarFront, Clock3, KeyRound, LogIn, LogOut, MoonStar, Route, Ticket, UsersRound, type LucideIcon } from 'lucide-react'
import { addDaysIso, isNightRide, moduleOf, NEW_TARIFF, type OutsideReservationDto } from '@safar/shared'
import { moroccoToday } from '@/components/landing/planner/model'
import { useDash } from '../i18n'
import { Pill, useDates } from '../me/parts'
import { useW } from '../me/words'
import { useRoadText } from '../pro/road-map'
import { covers, firstDay, isBooked, lastDay, nameOfRow, sleepsOn, usePro, type Row } from '../pro/store'
import { CHANNEL } from './channels'
import { OutCard, useMoment } from './rentals'
import { byReturn, byStart, carName, isCar, useRentals, useStamp } from './rental-store'
import { OutingCard, useOutings } from './sessions'
import './modules.css'

/** What this kind of business watches every morning. */
export function ModulePanel() {
  const { profile, services, rows } = usePro()
  if (!profile || services === null || rows === null) return null
  const module = moduleOf(profile)
  if (module === 'stay') return <StayPanel />
  if (module === 'rental') return <RentalPanel />
  if (module === 'activity') return <ActivityPanel />
  return <DriverPanel />
}

function Tile({ Icon, value, label, href, bad }: { Icon: LucideIcon; value: ReactNode; label: string; href: string; bad?: boolean }) {
  const w = useW()
  return (
    <Link href={href} className="sd-card pm-tile" data-tone={bad ? 'rose' : 'sun'}>
      <span className="sd-chip"><Icon size={18} aria-hidden="true" /></span>
      <strong>{value}</strong>
      <span>{w(label)}</span>
    </Link>
  )
}

function Panel({ title, href, go, children }: { title: string; href: string; go: string; children: ReactNode }) {
  const w = useW()
  return (
    <section className="pm-panel">
      <header><h2>{w(title)}</h2><Link href={href} className="sd-soft">{w(go)}<ArrowRight size={15} className="rtl:rotate-180" aria-hidden="true" /></Link></header>
      {children}
    </section>
  )
}

function Guests({ rows, outside = [], empty, note }: { rows: Row[]; outside?: OutsideReservationDto[]; empty: string; note?: (row: Row) => string }) {
  const w = useW()
  const { unit } = useDash()
  if (rows.length + outside.length === 0) return <p className="sd-quiet">{w(empty)}</p>
  return (
    <ul className="pm-guests">
      {outside.slice(0, 5).map((one) => (
        <li key={one.id}>
          <Link href="/partner/channels">
            <b>{one.guestName ?? CHANNEL[one.channel].name}</b>
            <span>{one.serviceTitle}{one.people ? ` · ${unit('person', one.people)}` : ''}{one.guestName ? ` · ${CHANNEL[one.channel].name}` : ''}</span>
          </Link>
        </li>
      ))}
      {rows.slice(0, 5).map((row) => (
        <li key={row.item.id}>
          <Link href={`/partner/inbox?item=${row.item.id}`}>
            <b>{row.plan.travellerName}</b>
            <span>{nameOfRow(row)} · {unit('person', row.plan.people)}{note ? ` · ${note(row)}` : ''}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** Tonight's house: who comes, who leaves, how full the next nights are. */
function StayPanel() {
  const w = useW()
  const { rows, services, profile, outside } = usePro()
  const { show } = useDates()
  const today = moroccoToday()
  const stays = (rows ?? []).filter((row) => row.service.type === 'stay' && isBooked(row))
  const rooms = (services ?? []).filter((one) => one.type === 'stay' && one.active).reduce((sum, one) => sum + (one.details?.rooms ?? 1), 0)
  // Guests of Airbnb and Booking.com sleep in the same rooms.
  const sold = outside.filter((one) => one.kind !== 'closed')
  const on = (day: string) => stays.filter((row) => covers(row, day) && day < lastDay(row)).length + sold.filter((one) => sleepsOn(one, day)).length
  const sitesIn = sold.filter((one) => one.startDate === today)
  const sitesOut = sold.filter((one) => one.endDate === today)
  const arrive = stays.filter((row) => firstDay(row) === today)
  const leave = stays.filter((row) => lastDay(row) === today)
  const villa = profile?.kind === 'villa'
  const nights = Array.from({ length: 14 }, (_, index) => addDaysIso(today, index))
  return (
    <Panel title="Your house today" href="/partner/nights" go="Night prices">
      <div className="pm-tiles">
        {villa ? (
          <Tile Icon={BedDouble} value={w(on(today) > 0 ? 'Yes' : 'No')} label="let tonight" href="/partner/nights" />
        ) : (
          <Tile Icon={BedDouble} value={<bdi>{on(today)}/{rooms}</bdi>} label="rooms taken tonight" href="/partner/nights" />
        )}
        <Tile Icon={LogIn} value={arrive.length + sitesIn.length} label="arrivals today" href="/partner/calendar" />
        <Tile Icon={LogOut} value={leave.length + sitesOut.length} label="departures today" href="/partner/calendar" />
      </div>
      <div className="pm-pair">
        <section className="sd-card">
          <h3>{w('How full the next nights are')}</h3>
          <ol className="pm-nightbars">
            {nights.map((day) => {
              const taken = on(day)
              return (
                <li key={day} title={`${show(day, { weekday: 'long', day: 'numeric', month: 'long' })}: ${taken}/${rooms}`}>
                  <i aria-hidden="true"><em style={{ blockSize: `${rooms ? Math.min(100, (taken / rooms) * 100) : 0}%` }} /></i>
                  <small>{show(day, { weekday: 'narrow' })}</small>
                  <b>{Number(day.slice(8))}</b>
                </li>
              )
            })}
          </ol>
        </section>
        <section className="sd-card">
          <h3>{w('Arriving today')}{profile?.details?.checkIn && <Pill tone="grey">{w('from {from}', { from: profile.details.checkIn })}</Pill>}</h3>
          <Guests rows={arrive} outside={sitesIn} empty="Nobody arrives today." />
          <h3>{w('Leaving today')}{profile?.details?.checkOut && <Pill tone="grey">{w('until {until}', { until: profile.details.checkOut })}</Pill>}</h3>
          <Guests rows={leave} outside={sitesOut} empty="Nobody leaves today." />
        </section>
      </div>
    </Panel>
  )
}

/** The next rides, with the hour and what the road brings. */
function DriverPanel() {
  const w = useW()
  const { money } = useDash()
  const { ahead, profile } = usePro()
  const { show } = useDates()
  const today = moroccoToday()
  const tariff = profile?.details?.tariff
  const rides = ahead.filter((row) => row.service.type === 'transport' && firstDay(row) >= today)
  const roadText = useRoadText()
  const at = (row: Row) => (row.item.dayIndex === 0 ? row.plan.arrivalClock : null)
  return (
    <Panel title="Your next rides" href="/partner/tariff" go="My tariff">
      <div className="pm-tiles">
        <Tile Icon={Route} value={rides.filter((row) => firstDay(row) === today).length} label="rides today" href="/partner/calendar" />
        <Tile Icon={Clock3} value={rides.filter((row) => firstDay(row) <= addDaysIso(today, 7)).length} label="rides in the next 7 days" href="/partner/calendar" />
        <Tile Icon={CarFront} value={<bdi>{money((tariff ?? NEW_TARIFF).perKmCents)}</bdi>} label={tariff ? 'per kilometre' : 'per kilometre, to confirm'} href="/partner/tariff" bad={!tariff} />
      </div>
      <section className="sd-card">
        {rides.length === 0 ? <p className="sd-quiet">{w('No ride planned yet.')}</p> : (
          <ul className="pm-rides">
            {rides.slice(0, 6).map((row) => {
              const time = at(row)
              return (
                <li key={row.item.id}>
                  <Link href={`/partner/inbox?item=${row.item.id}`}>
                    <span><b>{time ?? '–:–'}</b><small>{firstDay(row) === today ? w('Today') : show(firstDay(row), { weekday: 'short', day: 'numeric', month: 'short' })}</small></span>
                    <span className="sd-two"><b>{row.plan.travellerName}</b><small>{roadText(row.road) ?? nameOfRow(row)}</small></span>
                    {tariff && isNightRide(tariff, time) && <Pill tone="grey"><MoonStar size={13} aria-hidden="true" />{w('Night rate')}</Pill>}
                    <em><bdi>{money(row.item.confirmedPriceCents ?? row.item.proposedTotalCents ?? 0)}</bdi></em>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </Panel>
  )
}

/** The cars that are out as cards that count down to the return, and the keys to give next. */
function RentalPanel() {
  const w = useW()
  const { money } = useDash()
  const { services } = usePro()
  const { rentals } = useRentals()
  const now = useStamp()
  const moment = useMoment()
  const router = useRouter()
  const cars = (services ?? []).filter(isCar)
  const carOf = (id: string) => cars.find((one) => one.id === id)
  if (rentals === null) return <div className="sd-wait" aria-hidden="true"><span /><span /><span /></div>
  const out = rentals.filter((one) => one.status === 'out').sort(byReturn)
  const next = rentals.filter((one) => one.status === 'booked').sort(byStart)
  const late = out.filter((one) => one.endAt < now).length
  const month = now.slice(0, 7)
  const earned = rentals.filter((one) => one.status !== 'cancelled' && one.startAt.startsWith(month)).reduce((sum, one) => sum + one.totalCents, 0)
  return (
    <Panel title="Your cars today" href="/partner/rentals" go="All rentals">
      <div className="pm-tiles">
        <Tile Icon={CarFront} value={<bdi>{Math.max(0, cars.length - out.length)}/{cars.length}</bdi>} label="cars at home" href="/partner/services" />
        <Tile Icon={KeyRound} value={out.length} label="cars on the road" href="/partner/rentals" />
        <Tile Icon={Clock3} value={late} label="late returns" href="/partner/rentals" bad={late > 0} />
        <Tile Icon={Ticket} value={<bdi>{money(earned)}</bdi>} label="rentals of this month" href="/partner/rentals" />
      </div>
      {out.length > 0 && <div className="pm-outs">{out.slice(0, 6).map((rental) => <OutCard key={rental.id} rental={rental} car={carOf(rental.serviceId)} now={now} onBack={() => router.push(`/partner/rentals?back=${rental.id}`)} />)}</div>}
      <section className="sd-card">
        <h3>{w('Next keys to give')}</h3>
        {next.length === 0 ? <p className="sd-quiet">{w('No car to hand over')}</p> : (
          <ul className="pm-guests">
            {next.slice(0, 5).map((rental) => (
              <li key={rental.id}><Link href="/partner/rentals"><b>{rental.clientName}</b><span>{carName(carOf(rental.serviceId))} · {moment(rental.startAt)}</span></Link></li>
            ))}
          </ul>
        )}
      </section>
    </Panel>
  )
}

function ActivityPanel() {
  const w = useW()
  const { services } = usePro()
  const today = moroccoToday()
  const next = useOutings().filter((one) => one.day >= today)
  const day = next.filter((one) => one.day === today)
  const people = next.filter((one) => one.day <= addDaysIso(today, 7)).reduce((sum, one) => sum + one.people, 0)
  return (
    <Panel title="Your next outings" href="/partner/sessions" go="All outings">
      <div className="pm-tiles">
        <Tile Icon={Ticket} value={day.length} label="outings today" href="/partner/sessions" />
        <Tile Icon={UsersRound} value={people} label="participants in the next 7 days" href="/partner/sessions" />
        <Tile Icon={Route} value={(services ?? []).filter((one) => one.active).length} label="activities that can be booked" href="/partner/services" />
      </div>
      {next.length === 0 ? <section className="sd-card"><p className="sd-quiet">{w('No outing planned yet.')}</p></section> : <div className="pm-outs">{next.slice(0, 3).map((outing) => <OutingCard key={outing.key} outing={outing} />)}</div>}
    </Panel>
  )
}
