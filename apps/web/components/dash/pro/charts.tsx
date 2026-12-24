'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { ArrowRight, Check, Clock3, Layers, MapPin, Star, Tag, UserRound, X, type LucideIcon } from 'lucide-react'
import { addDaysIso, cleanServiceTitle, type ServiceType } from '@safar/shared'
import { moroccoToday } from '@/components/landing/planner/model'
import type { DashKey } from '../dict'
import { useDash } from '../i18n'
import { Ring, TYPE_TONE, useDates, type Tone } from '../me/parts'
import { useW } from '../me/words'
import { Tabs, useClock, useLeft, useLength } from './parts'
import { amountOf, firstDay, nameOfRow, stateOf, usePro } from './store'

type Step = { key: string; Icon: LucideIcon; tone: Tone; title: string; note: string; go: string; href: string }

/** The few things that bring him more bookings, the most urgent first. */
export function Steps() {
  const w = useW()
  const { t, unit } = useDash()
  const { waiting, ahead, services, reviews, rows } = usePro()
  const { show } = useDates()
  const left = useLeft()
  const now = useClock()
  const today = moroccoToday()
  if (rows === null || services === null) return null

  const steps: Step[] = []
  const oldest = waiting[0]
  if (oldest) {
    const time = left(oldest, now)
    steps.push({
      key: 'answer',
      Icon: Clock3,
      tone: time?.tone ?? 'peach',
      title: waiting.length === 1 ? w('Answer {name}', { name: oldest.plan.travellerName }) : w('Requests waiting for you: {n}', { n: waiting.length }),
      note: [nameOfRow(oldest), time?.text].filter(Boolean).join(' · '),
      go: w('Answer now'),
      href: `/partner/inbox?status=sent&item=${oldest.item.id}`,
    })
  }
  const soon = ahead.find((row) => firstDay(row) >= today && firstDay(row) <= addDaysIso(today, 3))
  if (soon) {
    const day = firstDay(soon)
    steps.push({
      key: 'soon',
      Icon: UserRound,
      tone: 'mint',
      title: w('Get ready for {name}', { name: soon.plan.travellerName }),
      note: `${day === today ? w('Today') : day === addDaysIso(today, 1) ? w('Tomorrow') : show(day, { weekday: 'long' })} · ${unit('person', soon.plan.people)}`,
      go: w('See the booking'),
      href: `/partner/inbox?item=${soon.item.id}`,
    })
  }
  if (services.length === 0) steps.push({ key: 'first', Icon: Layers, tone: 'sun', title: t('services.empty'), note: t('services.emptyBody'), go: t('partner.addService'), href: '/partner/services?new=1' })
  const lost = services.filter((one) => one.active && one.type !== 'transport' && (one.lat === null || one.lon === null))
  if (lost[0]) {
    steps.push({
      key: 'map',
      Icon: MapPin,
      tone: 'sky',
      title: lost.length === 1 ? w('Put {title} on the map', { title: cleanServiceTitle(lost[0].title) }) : w('Services missing on the map: {n}', { n: lost.length }),
      note: w('Travellers choose their places on the map.'),
      go: w('Add the place'),
      href: `/partner/services?edit=${lost[0].id}`,
    })
  }
  const quiet = (reviews ?? []).filter((one) => !one.reply)
  if (quiet[0]) {
    steps.push({
      key: 'review',
      Icon: Star,
      tone: 'peach',
      title: quiet.length === 1 ? w('Reply to {name}', { name: quiet[0].travellerName }) : w('Reviews without a reply: {n}', { n: quiet.length }),
      note: quiet[0].serviceTitle,
      go: w('Reply'),
      href: '/partner/reviews',
    })
  }
  if (steps.length === 0) return null
  return (
    <section>
      <div className="sd-title"><h2>{w('Next steps')}</h2></div>
      <ul className="hq-next">
        {steps.slice(0, 4).map(({ key, Icon, tone, title, note, go, href }) => (
          <li key={key}>
            <Link href={href}>
              <span className="sd-chip" data-tone={tone}><Icon size={18} aria-hidden="true" /></span>
              <span className="sd-two"><b>{title}</b><small>{note}</small></span>
              <span className="hq-go">{go}<i><ArrowRight size={16} className="rtl:rotate-180" aria-hidden="true" /></i></span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

const TYPES: ServiceType[] = ['stay', 'activity', 'transport']
const monthOf = (iso: string, step: number) => {
  const [year, month] = iso.split('-').map(Number)
  return new Date(Date.UTC(year!, month! - 1 + step, 1)).toISOString().slice(0, 7)
}

/** What his confirmed bookings are worth, and how many requests reach him. */
export function Income() {
  const w = useW()
  const router = useRouter()
  const { t, money } = useDash()
  const { booked, rows } = usePro()
  const { show } = useDates()
  const [view, setView] = useState<'month' | 'service' | 'requests'>('month')
  /** The column under the mouse or the focus. */
  const [hot, setHot] = useState<number | null>(null)
  const today = moroccoToday()

  // Two months back, this one and three ahead: what is behind him and what is coming.
  const months = useMemo(
    () =>
      Array.from({ length: 6 }, (_, index) => {
        const month = monthOf(today, index - 2)
        const own = booked.filter((row) => firstDay(row).startsWith(month))
        const parts = TYPES.map((type) => ({ type, sum: own.filter((row) => row.service.type === type).reduce((sum, row) => sum + amountOf(row), 0) }))
        return { month, parts, sum: parts.reduce((sum, part) => sum + part.sum, 0) }
      }),
    [booked, today],
  )
  const offers = useMemo(() => {
    const map = new Map<string, { id: string; title: string; sum: number; count: number }>()
    for (const row of booked) {
      const one = map.get(row.service.id) ?? { id: row.service.id, title: nameOfRow(row), sum: 0, count: 0 }
      map.set(row.service.id, { ...one, sum: one.sum + amountOf(row), count: one.count + 1 })
    }
    return [...map.values()].sort((a, b) => b.sum - a.sum)
  }, [booked])
  // Six weeks that start on Monday, the current one last.
  const weeks = useMemo(() => {
    const monday = addDaysIso(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7))
    const sent = (rows ?? []).flatMap(({ item }) => (item.sentAt ? [item.sentAt.slice(0, 10)] : []))
    return Array.from({ length: 6 }, (_, index) => {
      const from = addDaysIso(monday, (index - 5) * 7)
      const to = addDaysIso(from, 7)
      return { from, count: sent.filter((day) => day >= from && day < to).length }
    })
  }, [rows, today])

  const point = (index: number) => ({ onPointerEnter: () => setHot(index), onPointerLeave: () => setHot(null), onFocus: () => setHot(index), onBlur: () => setHot(null) })
  const monthName = (month: string, long = false) => show(`${month}-01`, long ? { month: 'long', year: 'numeric' } : { month: 'short' })
  const topMonth = Math.max(1, ...months.map((one) => one.sum))
  const topWeek = Math.max(1, ...weeks.map((one) => one.count))
  const topOffer = Math.max(1, ...offers.map((one) => one.sum))
  const seen = TYPES.filter((type) => months.some((one) => one.parts.some((part) => part.type === type && part.sum > 0)))
  const hotMonth = hot === null ? undefined : months[hot]
  const hotWeek = hot === null ? undefined : weeks[hot]
  const [figure, said] =
    view === 'requests'
      ? hotWeek
        ? [String(hotWeek.count), w('requests in the week of {day}', { day: show(hotWeek.from) })]
        : [String(weeks.reduce((sum, one) => sum + one.count, 0)), w('requests in six weeks')]
      : view === 'service'
        ? [money(offers.reduce((sum, one) => sum + one.sum, 0)), w('confirmed since you joined')]
        : hotMonth
          ? [money(hotMonth.sum), monthName(hotMonth.month, true)]
          : [money(months.reduce((sum, one) => sum + one.sum, 0)), `${monthName(months[0]!.month)} – ${monthName(months[5]!.month)}`]
  const empty = view === 'requests' ? weeks.every((one) => one.count === 0) : booked.length === 0

  return (
    <section className="sd-card hq-money">
      <header>
        <h2>{view === 'requests' ? w('Requests') : w('Confirmed bookings')}</h2>
        <Tabs
          label={w('Show')}
          value={view}
          onPick={(id) => {
            setHot(null)
            setView(id)
          }}
          options={[
            { id: 'month', label: w('By month') },
            { id: 'service', label: w('By service') },
            { id: 'requests', label: w('Requests') },
          ]}
        />
      </header>
      <p className="hq-figure" aria-live="polite"><b><bdi>{figure}</bdi></b><span>{said}</span></p>
      {empty ? (
        <p className="sd-quiet">{view === 'requests' ? t('partner.scaleEmpty') : w('Your confirmed bookings will add up here.')}</p>
      ) : view === 'month' ? (
        <>
          <ol className="hq-columns">
            {months.map((one, index) => (
              <li key={one.month} data-dim={(hot !== null && hot !== index) || undefined}>
                <button type="button" aria-label={`${monthName(one.month, true)}: ${money(one.sum)}`} onClick={() => router.push(`/partner/calendar?day=${today.startsWith(one.month) ? today : `${one.month}-01`}`)} {...point(index)}>
                  <span style={{ height: `${(one.sum / topMonth) * 100}%` }}>
                    {[...one.parts].reverse().map((part) => part.sum > 0 && <i key={part.type} data-tone={TYPE_TONE[part.type]} style={{ flexGrow: part.sum }} />)}
                  </span>
                  <small>{monthName(one.month)}</small>
                </button>
              </li>
            ))}
          </ol>
          {seen.length > 1 && <ul className="hq-legend">{seen.map((type) => <li key={type} data-tone={TYPE_TONE[type]}><i aria-hidden="true" />{t(`types.${type}` as DashKey)}</li>)}</ul>}
          <p className="hq-foot">{w('Your prices for confirmed bookings, by the month they start.')}</p>
        </>
      ) : view === 'service' ? (
        <ul className="hq-trips">
          {offers.slice(0, 6).map((one) => (
            <li key={one.id}>
              <button type="button" onClick={() => router.push(`/partner/services?edit=${one.id}`)}>
                <span>{one.title} · {one.count}</span>
                <b><bdi>{money(one.sum)}</bdi></b>
                <i style={{ width: `${(one.sum / topOffer) * 100}%` }} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <ol className="hq-columns">
          {weeks.map((one, index) => (
            <li key={one.from} data-dim={(hot !== null && hot !== index) || undefined}>
              <button type="button" aria-label={`${show(one.from)}: ${one.count}`} onClick={() => router.push('/partner/inbox')} {...point(index)}>
                <span style={{ height: `${(one.count / topWeek) * 100}%` }}>{one.count > 0 && <i data-tone="sun" style={{ flexGrow: 1 }} />}</span>
                <small>{show(one.from)}</small>
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

/** How he answers, and how fast against his own goal. */
export function Answers() {
  const w = useW()
  const { t } = useDash()
  const { rows, summary, profile } = usePro()
  const length = useLength()
  const count = (status: string) => (rows ?? []).filter((row) => stateOf(row) === status).length
  const parts: { id: string; label: string; tone: Tone; Icon: LucideIcon; value: number }[] = [
    { id: 'accepted', label: 'Accepted', tone: 'mint', Icon: Check, value: count('accepted') },
    { id: 'sent', label: 'To answer', tone: 'peach', Icon: Clock3, value: count('sent') },
    { id: 'offered', label: 'The traveller decides', tone: 'sky', Icon: Tag, value: count('offered') },
    { id: 'declined', label: 'Declined', tone: 'rose', Icon: X, value: count('declined') },
    { id: 'expired', label: 'No answer', tone: 'grey', Icon: X, value: count('expired') },
  ]
  const total = parts.reduce((sum, one) => sum + one.value, 0)
  const goal = (profile?.responseTargetHours ?? 24) * 60
  const pace = summary?.averageResponseMinutes ?? 0
  const good = pace <= goal
  return (
    <section className="sd-card hq-answers">
      <header><h2>{w('Your answers')}</h2></header>
      {total === 0 ? (
        <p className="sd-quiet">{t('partner.inboxEmptyBody')}</p>
      ) : (
        <div className="hq-split">
          <Ring parts={parts} total={total} label={parts.map((one) => `${w(one.label)}: ${one.value}`).join(', ')}>
            <b>{Math.round((parts[0]!.value / total) * 100)}<small>%</small></b>
            <small>{w('Accepted')}</small>
          </Ring>
          <ul>
            {parts.map(({ id, label, tone, Icon, value }) => (
              <li key={id} data-tone={tone} data-none={value === 0 || undefined}>
                <Link href={`/partner/inbox?status=${id}`}><i><Icon size={13} strokeWidth={2.8} aria-hidden="true" /></i><span>{w(label)}</span><b>{value}</b></Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="pro-goal" data-tone={pace === 0 ? 'grey' : good ? 'mint' : 'peach'}>
        <p><b>{t('partner.goalTitle')}</b><span>{pace === 0 ? t('partner.goalNoData') : good ? t('partner.goalOnTrack') : t('partner.goalOverdue')}</span></p>
        <div aria-hidden="true"><i style={{ width: `${Math.min(100, (pace / (goal * 2)) * 100)}%` }} /></div>
        <p><small>{pace === 0 ? '—' : w('{time} on average', { time: length(pace) })}</small><small>{t('partner.goalTarget', { hours: goal / 60 })}</small></p>
      </div>
    </section>
  )
}
