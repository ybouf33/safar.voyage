'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowRight, BedDouble, Check, CircleCheck, Clock3, MessageCircle, Repeat, Send, Star, Sun, Tag, X, type LucideIcon } from 'lucide-react'
import { addDaysIso, buildTimeline, ownStayIn, tripLegs, type ReviewDto, type ServiceType } from '@safar/shared'
import { useAgo } from '@/components/admin/wa-i18n'
import { INTL_TAG } from '@/components/landing/format'
import { isChange, isOff, isOffer } from '@/components/landing/trip/model'
import { apiFetch, apiPath } from '@/lib/api'
import { useDash } from '../i18n'
import type { Agenda } from './agenda'
import { canRate, Lens, Ring, titleOf, tripHref, TYPE_TONE, useDates, useShare, type Tone } from './parts'
import { isOpen, useMe, type Booking, type Trip } from './store'
import { useW } from './words'
import { useCurrency, writePrice } from '@/lib/currency'

// ---------------------------------------------------------------- What to do next

type Step = { key: string; tone: Tone; Icon: LucideIcon; title: string; note: string; go: string; href?: string; run?: () => void }

/** The few things that move his trips forward, the most pressing first. */
export function NextSteps() {
  const w = useW()
  const ago = useAgo()
  const { trips, upcoming, messages, nameOf, unreadIn } = useMe()
  const { money } = useDash()
  const { show } = useDates()
  const share = useShare()
  const past = (trips ?? []).flatMap((trip) => trip.items.map((item): Booking => ({ item, trip }))).filter(canRate)
  const [rated, setRated] = useState<Set<string> | null>(null)
  const rateable = past.length > 0
  useEffect(() => {
    if (rateable) apiFetch<ReviewDto[]>(apiPath('/me/reviews')).then((rows) => setRated(new Set(rows.map((row) => row.planItemId))), () => undefined)
  }, [rateable])
  if (trips === null) return <div className="hq-next sd-wait" aria-hidden="true"><span /><span /><span /></div>

  const steps: Step[] = []
  for (const trip of upcoming) {
    const { plan, items } = trip
    const where = `${nameOf(plan)} · ${show(plan.startDate)}`
    const lost = items.filter(isOff)
    const first = lost[0]
    // Several refusals are one job: he picks the replacements on the trip itself.
    if (first && lost.length === 1) steps.push({ key: first.id, tone: 'rose', Icon: Repeat, title: w(first.status === 'declined' ? '{title} was declined' : '{title}: no answer in time', { title: titleOf(first) }), note: where, go: w('Choose another'), href: tripHref(trip, `?do=swap&item=${first.id}`) })
    else if (first) steps.push({ key: first.id, tone: 'rose', Icon: Repeat, title: w('{n} bookings need another choice', { n: lost.length }), note: where, go: w('Choose others'), href: tripHref(trip) })
  }
  for (const trip of upcoming) {
    for (const item of trip.items.filter(isOffer))
      steps.push({ key: `price-${item.id}`, tone: 'sun', Icon: Tag, title: w(isChange(item) ? 'Change proposed for {title}' : 'New price for {title}', { title: titleOf(item) }), note: `${item.proposedTotalCents && item.proposedTotalCents !== item.offeredPriceCents ? `${money(item.proposedTotalCents)} → ` : ''}${money(item.offeredPriceCents ?? 0)} · ${nameOf(trip.plan)}`, go: w('Accept or refuse'), href: tripHref(trip, `?do=item&item=${item.id}`) })
  }
  for (const trip of trips) {
    const count = unreadIn(trip.plan.id)
    const last = messages.find((one) => one.planId === trip.plan.id && one.author === 'admin')
    if (count > 0 && last) steps.push({ key: `chat-${trip.plan.id}`, tone: 'sky', Icon: MessageCircle, title: w('New message from Safar'), note: last.body, go: w('Read it'), href: `/me/messages?trip=${trip.plan.id}` })
  }
  for (const trip of upcoming) {
    const { plan, items } = trip
    const where = `${nameOf(plan)} · ${show(plan.startDate)}`
    const asks = items.filter((item) => item.status === 'proposed').length
    if (asks > 0) steps.push({ key: `send-${plan.id}`, tone: 'sun', Icon: Send, title: w('Ask your partners to confirm'), note: `${where} · ${w('{n} to send', { n: asks })}`, go: w('Review and send'), href: tripHref(trip, '?do=send') })
    if (tripLegs(plan).some((leg, _, all) => ownStayIn(plan, leg.city) === null && !items.some((item) => item.service?.type === 'stay' && isOpen(item) && (all.length === 1 || item.service.city === leg.city)))) steps.push({ key: `bed-${plan.id}`, tone: 'sun', Icon: BedDouble, title: w('Choose where you sleep'), note: where, go: w('Open the trip'), href: tripHref(trip) })
    const gap = buildTimeline(items, plan.startDate, plan.nights).find((day) => day.kind === 'day' && !day.entries.some(({ item }) => isOpen(item)))
    if (gap) steps.push({ key: `gap-${plan.id}`, tone: 'peach', Icon: Sun, title: w('{day} is still free', { day: show(gap.date, { weekday: 'long', day: 'numeric', month: 'long' }) }), note: where, go: w('Add something'), href: tripHref(trip, `?do=add&day=${gap.dayIndex}`) })
    const waiting = items.filter((item) => item.status === 'sent' && !isOffer(item))
    const since = waiting.map((item) => item.sentAt).filter((one) => one !== null).sort()[0]
    if (waiting.length > 0) steps.push({ key: `wait-${plan.id}`, tone: 'peach', Icon: Clock3, title: w('Partners are answering'), note: `${where} · ${since ? w('sent {ago}', { ago: ago(since) }) : w('Waiting')}`, go: w('See who'), href: '/me/bookings?status=sent' })
  }
  if (rated) {
    const due = past.filter(({ item }) => !rated.has(item.id))
    if (due[0]) steps.push({ key: 'rate', tone: 'peach', Icon: Star, title: w('How was {title}?', { title: titleOf(due[0].item) }), note: nameOf(due[0].trip.plan), go: w('Write a review'), href: `/me/reviews#${due[0].item.id}` })
  }
  const first = upcoming[0]
  if (steps.length === 0 && first && first.items.length > 0 && first.items.every((item) => item.status === 'accepted'))
    steps.push({ key: 'done', tone: 'mint', Icon: CircleCheck, title: w('Everything is confirmed'), note: `${nameOf(first.plan)} · ${show(first.plan.startDate)}`, go: w('Share my trip'), run: () => void share(first) })
  if (steps.length === 0) return null

  return (
    <section>
      <header className="sd-title"><h2>{w('Next steps')}</h2>{steps.length > 3 && <small className="hq-more">{w('{n} more after these', { n: steps.length - 3 })}</small>}</header>
      <ul className="hq-next">
        {steps.slice(0, 3).map(({ key, tone, Icon, title, note, go, href, run }) => {
          const inside = (
            <>
              <span className="sd-chip" data-tone={tone}><Icon size={19} aria-hidden="true" /></span>
              <span className="sd-two"><b>{title}</b><small>{note}</small></span>
              <span className="hq-go">{go}<i><ArrowRight size={16} className="rtl:rotate-180" aria-hidden="true" /></i></span>
            </>
          )
          return <li key={key}>{href ? <Link href={href}>{inside}</Link> : <button type="button" onClick={run}>{inside}</button>}</li>
        })}
      </ul>
    </section>
  )
}

// ---------------------------------------------------------------- What it costs

type Kind = 'stay' | 'activity' | 'ride' | 'fee'
const KINDS: { id: Kind; label: string }[] = [
  { id: 'stay', label: 'Stays' },
  { id: 'activity', label: 'Activities' },
  { id: 'ride', label: 'Rides' },
]
const KIND_OF: Record<ServiceType, Kind> = { stay: 'stay', activity: 'activity', transport: 'ride' }

/** What each day costs. A stay is spread over its nights, so one day does not carry the whole hotel. */
function costByDay({ plan, items }: Trip) {
  const days = Array.from({ length: plan.nights + 1 }, () => ({ stay: 0, activity: 0, ride: 0, fee: 0 }))
  for (const item of items) {
    const cents = item.confirmedPriceCents ?? item.proposedTotalCents
    if (!isOpen(item) || !item.service || !cents) continue
    const kind = KIND_OF[item.service.type]
    const nights = kind === 'stay' ? Math.max(1, item.quantity) : 1
    for (let i = 0; i < nights; i += 1) days[Math.min(item.dayIndex + i, plan.nights)]![kind] += cents / nights
  }
  return days
}
const sumOf = (costs: Record<Kind, number>) => costs.stay + costs.activity + costs.ride + costs.fee

/** The money of the trip on screen: by kind, by day, or next to the other trips. */
export function MoneyCard({ agenda }: { agenda: Agenda }) {
  const w = useW()
  const { locale } = useDash()
  const { upcoming, nameOf } = useMe()
  const { show } = useDates()
  const [view, setView] = useState<'kind' | 'day' | 'trip'>('kind')
  const [hot, setHot] = useState<string | null>(null)
  const { trip } = agenda
  useEffect(() => setHot(null), [view, trip?.plan.id])
  if (!trip) return null
  const { plan, totals } = trip
  const { exchange } = useCurrency()
  const euros = (cents: number) => writePrice(cents, INTL_TAG[locale], exchange, { minimumFractionDigits: 0, maximumFractionDigits: 0 })
  const costs: Record<Kind, number> = { stay: totals.stayCents, activity: totals.activitiesCents, ride: totals.transportCents, fee: 0 }
  const kinds = KINDS.filter(({ id }) => costs[id] > 0)
  const days = costByDay(trip)
  const top = Math.max(1, ...days.map(sumOf))
  const most = Math.max(1, ...upcoming.map((one) => one.totals.totalCents))
  const open = trip.items.filter((item) => isOpen(item) && !(item.confirmedPriceCents ?? item.proposedTotalCents)).length
  const point = (key: string) => ({ onPointerEnter: () => setHot(key), onPointerLeave: () => setHot(null), onFocus: () => setHot(key), onBlur: () => setHot(null) })
  const dayText = (index: number) => show(addDaysIso(plan.startDate, index), { weekday: 'long', day: 'numeric', month: 'short' })
  const views = [
    { id: 'kind' as const, label: 'By type' },
    { id: 'day' as const, label: 'By day' },
    ...(upcoming.length > 1 ? [{ id: 'trip' as const, label: 'By trip' }] : []),
  ]
  const shown = views.some((one) => one.id === view) ? view : 'kind'

  // The big figure follows what he points at, as in the charts on a phone.
  const hotDay = shown === 'day' && hot !== null ? Number(hot) : null
  const hotKind = shown === 'kind' ? kinds.find((one) => one.id === hot) : undefined
  const figure = hotDay !== null ? sumOf(days[hotDay]!) : hotKind ? costs[hotKind.id] : totals.totalCents
  const said =
    hotDay !== null
      ? dayText(hotDay)
      : hotKind
        ? `${w(hotKind.label)} · ${Math.round((costs[hotKind.id] / totals.totalCents) * 100)}%`
        : plan.people > 1
          ? w('{amount} per traveller', { amount: euros(totals.totalCents / plan.people) })
          : w('Trip total')

  return (
    <section className="sd-card hq-money">
      <header>
        <h2>{w('What it costs')}</h2>
        <div className="sd-tabs" role="group" aria-label={w('What it costs')}>
          <Lens at={shown} />
          {views.map((one) => <button key={one.id} type="button" aria-pressed={one.id === shown} onClick={() => setView(one.id)}>{w(one.label)}</button>)}
        </div>
      </header>
      {totals.totalCents === 0 && shown !== 'trip' ? (
        <p className="sd-quiet">{w('The prices of this trip are on request.')}</p>
      ) : (
        <>
          <p className="hq-figure" aria-live="polite"><b><bdi>{euros(figure)}</bdi></b><span>{said}</span></p>
          {shown === 'kind' && (
            <>
              <div className="hq-bar" aria-hidden="true">
                {kinds.map(({ id }) => <i key={id} data-tone={id} data-dim={(hot !== null && hot !== id) || undefined} style={{ flexGrow: costs[id] }} {...point(id)} />)}
              </div>
              <ul className="hq-kinds">
                {kinds.map(({ id, label }) => (
                  <li key={id} data-tone={id} data-dim={(hot !== null && hot !== id) || undefined} {...point(id)}>
                    <i aria-hidden="true" />
                    <span>{w(label)}</span>
                    <small>{Math.round((costs[id] / totals.totalCents) * 100)}%</small>
                    <b><bdi>{euros(costs[id])}</bdi></b>
                  </li>
                ))}
              </ul>
            </>
          )}
          {shown === 'day' && (
            <>
              <ol className="hq-columns">
                {days.map((day, index) => (
                  <li key={index} data-dim={(hot !== null && hot !== String(index)) || undefined}>
                    <button type="button" aria-label={`${dayText(index)}: ${euros(sumOf(day))}`} onClick={() => agenda.pickDay(addDaysIso(plan.startDate, index))} {...point(String(index))}>
                      <span style={{ height: `${(sumOf(day) / top) * 100}%` }}>
                        {(['ride', 'activity', 'stay'] as const).map((id) => day[id] > 0 && <i key={id} data-tone={id} style={{ flexGrow: day[id] }} />)}
                      </span>
                      <small>{show(addDaysIso(plan.startDate, index), days.length > 8 ? { day: 'numeric' } : { weekday: 'short' })}</small>
                    </button>
                  </li>
                ))}
              </ol>
              <ul className="hq-legend">
                {kinds.filter(({ id }) => id !== 'fee').map(({ id, label }) => <li key={id} data-tone={id}><i aria-hidden="true" />{w(label)}</li>)}
              </ul>
              <p className="hq-foot">{w('Stays are spread over their nights.')}</p>
            </>
          )}
          {shown === 'trip' && (
            <ul className="hq-trips">
              {upcoming.map((one) => (
                <li key={one.plan.id}>
                  <button type="button" aria-pressed={one.plan.id === plan.id} onClick={() => agenda.pickTrip(one.plan.id)}>
                    <span>{nameOf(one.plan)} · {show(one.plan.startDate)}</span>
                    <b><bdi>{one.totals.totalCents > 0 ? euros(one.totals.totalCents) : w('On request')}</bdi></b>
                    <i style={{ width: `${(one.totals.totalCents / most) * 100}%` }} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {shown === 'kind' && plan.budgetMode !== 'auto' && totals.budgetCents > 0 && (
            <p className="hq-foot" data-over={totals.remainingCents < 0 || undefined}>{w(totals.remainingCents < 0 ? '{amount} over your budget of {budget}' : '{amount} left of your budget of {budget}', { amount: euros(Math.abs(totals.remainingCents)), budget: euros(totals.budgetCents) })}</p>
          )}
          {open > 0 && shown !== 'trip' && <p className="hq-foot">{w('{n} on request, not in the total', { n: open })}</p>}
        </>
      )}
    </section>
  )
}

// ---------------------------------------------------------------- What the partners say

const ANSWERS: { id: string; label: string; tone: Tone; Icon: LucideIcon; is: string[]; status: string }[] = [
  { id: 'yes', label: 'Confirmed', tone: 'mint', Icon: Check, is: ['accepted'], status: 'accepted' },
  { id: 'wait', label: 'Waiting', tone: 'peach', Icon: Clock3, is: ['sent'], status: 'sent' },
  { id: 'price', label: 'Yours to answer', tone: 'sun', Icon: Tag, is: ['offer'], status: 'todo' },
  { id: 'send', label: 'To send', tone: 'grey', Icon: Send, is: ['proposed'], status: 'todo' },
  { id: 'no', label: 'Said no or no answer', tone: 'rose', Icon: X, is: ['declined', 'expired'], status: 'todo' },
]

/** How the bookings of the trip stand, and how fast partners have answered him so far. */
export function AnswersCard({ agenda }: { agenda: Agenda }) {
  const w = useW()
  const ago = useAgo()
  const { trips } = useMe()
  const { trip } = agenda
  if (!trip) return null
  const parts = ANSWERS.map((one) => ({ ...one, value: trip.items.filter((item) => one.is.includes(isOffer(item) ? 'offer' : item.status)).length }))
  const total = trip.items.length
  const yes = parts[0]!.value
  const times = (trips ?? []).flatMap(({ items }) => items).flatMap((item) => (item.sentAt && item.answeredAt && item.status !== 'expired' ? [Date.parse(item.answeredAt) - Date.parse(item.sentAt)] : [])).filter((ms) => ms >= 0).sort((a, b) => a - b)
  const usual = times.length > 0 ? times[Math.floor(times.length / 2)]! / 60_000 : null
  const long = usual === null ? '' : usual < 60 ? w('{n} min', { n: Math.max(1, Math.round(usual)) }) : usual < 2880 ? w('{n} h', { n: Math.round(usual / 60) }) : w('{n} days', { n: Math.round(usual / 1440) })
  const waiting = trip.items.filter((item) => item.status === 'sent' && !isOffer(item)).slice(0, 3)
  return (
    <section className="sd-card hq-answers">
      <header><h2>{w('Partner answers')}</h2></header>
      {total === 0 ? <p className="sd-quiet">{w('No bookings yet')}</p> : (
        <div className="hq-split">
          <Ring parts={parts} total={total} label={parts.map((one) => `${w(one.label)}: ${one.value}`).join(', ')}><b>{Math.round((yes / total) * 100)}<small>%</small></b><small>{w('Confirmed')}</small></Ring>
          <ul>
            {parts.map(({ id, label, tone, Icon, value, status }) => (
              <li key={id} data-tone={tone} data-none={value === 0 || undefined}>
                <Link href={`/me/bookings?status=${status}`}><i><Icon size={13} strokeWidth={2.8} aria-hidden="true" /></i><span>{w(label)}</span><b>{value}</b></Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      {waiting.length > 0 && (
        <ul className="hq-waiting">
          {waiting.map((item) => <li key={item.id}><i data-tone={TYPE_TONE[item.service?.type ?? 'activity']} aria-hidden="true" /><span>{titleOf(item)}</span><small>{item.sentAt ? ago(item.sentAt) : w('Waiting')}</small></li>)}
        </ul>
      )}
      {usual !== null && <p className="hq-foot">{w('Partners usually answered you within {time} ({n} answers)', { time: long, n: times.length })}</p>}
    </section>
  )
}
