'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Clock3, Copy, MapPin, Ticket, UserRound, UsersRound } from 'lucide-react'
import { addDaysIso, type ServiceDto } from '@safar/shared'
import { moroccoToday } from '@/components/landing/planner/model'
import { useDash } from '../i18n'
import { Empty, Head, Pill, useDates } from '../me/parts'
import { useW } from '../me/words'
import { AnswerPill, ServicePhoto, Tabs, useLength } from '../pro/parts'
import { firstDay, usePro, type Row } from '../pro/store'
import './modules.css'

export type Outing = { key: string; day: string; service: ServiceDto; rows: Row[]; asked: Row[]; people: number }

/** One outing is one activity on one day, whoever booked it. */
export function useOutings(): Outing[] {
  const { rows } = usePro()
  const list = new Map<string, Outing>()
  for (const row of rows ?? []) {
    if (row.service.type !== 'activity' || row.plan.status === 'cancelled') continue
    if (row.item.status !== 'accepted' && row.item.status !== 'sent') continue
    const day = firstDay(row)
    const key = `${day}|${row.service.id}`
    const one = list.get(key) ?? { key, day, service: row.service, rows: [], asked: [], people: 0 }
    if (row.item.status === 'accepted') {
      one.rows.push(row)
      one.people += row.plan.people
    } else one.asked.push(row)
    list.set(key, one)
  }
  return [...list.values()].sort((a, b) => a.day.localeCompare(b.day) || a.service.title.localeCompare(b.service.title))
}

export function OutingCard({ outing }: { outing: Outing }) {
  const w = useW()
  const { unit, t } = useDash()
  const { show } = useDates()
  const length = useLength()
  const { say } = usePro()
  const { service, rows, asked, people, day } = outing
  const more = service.details ?? {}
  const today = moroccoToday()
  const min = more.minPeople ?? 1
  const full = people >= service.capacity
  const copy = async () => {
    const lines = [`${service.title} · ${show(day, { weekday: 'long', day: 'numeric', month: 'long' })}`, ...rows.map((row, index) => `${index + 1}. ${row.plan.travellerName} – ${unit('person', row.plan.people)}`)]
    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      say(w('List copied'))
    } catch {
      say(t('common.errorTitle'), { bad: true })
    }
  }
  return (
    <article className="sd-card pm-outing">
      <header>
        <ServicePhoto service={service} mark={false} />
        <span className="sd-two">
          <small>{day === today ? w('Today') : day === addDaysIso(today, 1) ? w('Tomorrow') : show(day, { weekday: 'long', day: 'numeric', month: 'long' })}</small>
          <b>{service.title}</b>
        </span>
        {full ? <Pill tone="mint">{w('Full')}</Pill> : people < min ? <Pill tone="peach">{w('{n} more to go ahead', { n: min - people })}</Pill> : <Pill tone="mint">{w('Goes ahead')}</Pill>}
      </header>
      <div className="pm-seats">
        <p><b>{people}</b> / {service.capacity} {w('places taken')}</p>
        <div aria-hidden="true"><i style={{ inlineSize: `${Math.min(100, (people / Math.max(1, service.capacity)) * 100)}%` }} />{min > 1 && min < service.capacity && <em style={{ insetInlineStart: `${(min / service.capacity) * 100}%` }} />}</div>
      </div>
      <p className="pro-tags">
        {(more.slots?.length ?? 0) > 0 && <span><Clock3 size={14} aria-hidden="true" />{more.slots!.join(' · ')}</span>}
        {more.minutes ? <span>{length(more.minutes)}</span> : null}
        {(more.meeting || service.location) && <span><MapPin size={14} aria-hidden="true" />{more.meeting || service.location}</span>}
        {more.guide && <span><UserRound size={14} aria-hidden="true" />{more.guide}</span>}
      </p>
      {(rows.length > 0 || asked.length > 0) && (
        <ul>
          {[...rows, ...asked].map((row) => (
            <li key={row.item.id}>
              <Link href={`/partner/inbox?item=${row.item.id}`}>
                <b>{row.plan.travellerName}</b>
                <span>{unit('person', row.plan.people)}{row.plan.children > 0 && ` · ${w('{n} children', { n: row.plan.children })}`}</span>
                {row.item.status === 'sent' && <AnswerPill row={row} />}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {rows.length > 0 && <button type="button" className="sd-soft" onClick={() => void copy()}><Copy size={16} aria-hidden="true" />{w('Copy the list')}</button>}
    </article>
  )
}

/** /partner/sessions — every outing with its participants and the places left. */
export function PartnerSessions() {
  const w = useW()
  const { rows, services } = usePro()
  const outings = useOutings()
  const today = moroccoToday()
  const [view, setView] = useState<'next' | 'past'>('next')
  const lists = { next: outings.filter((one) => one.day >= today), past: outings.filter((one) => one.day < today && one.rows.length > 0).reverse() }
  return (
    <>
      <Head title={w('Outings')} body={w('Who joins, on which day, and how many places are left.')} />
      {rows === null ? (
        <div className="sd-wait" aria-hidden="true"><span /><span /><span /></div>
      ) : (services ?? []).length === 0 && outings.length === 0 ? (
        <Empty Icon={Ticket} title={w('Add your first activity')} body={w('Its outings fill up here as travellers book.')} action={<Link href="/partner/services?new=1" className="sd-main">{w('Add an activity')}</Link>} />
      ) : (
        <>
          <Tabs label={w('Outings')} value={view} onPick={setView} options={[{ id: 'next' as const, label: w('Coming up'), count: lists.next.length }, { id: 'past' as const, label: w('Past'), count: lists.past.length }]} />
          {lists[view].length === 0 ? (
            <Empty Icon={UsersRound} title={w('No outing here yet')} body={w('A booking you accept opens the outing of its day.')} />
          ) : (
            <div className="pm-outs">{lists[view].map((outing) => <OutingCard key={outing.key} outing={outing} />)}</div>
          )}
        </>
      )}
    </>
  )
}
