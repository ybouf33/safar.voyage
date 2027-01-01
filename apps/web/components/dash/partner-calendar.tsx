'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useMemo, useState, type FormEvent } from 'react'
import { CalendarCheck, CalendarOff, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { addDaysIso, type PartnerBlockDto } from '@safar/shared'
import { INTL_TAG } from '@/components/landing/format'
import { moroccoToday } from '@/components/landing/planner/model'
import { apiFetch, apiPath } from '@/lib/api'
import { useDash } from './i18n'
import { Head, TYPE_ICON, TYPE_TONE, useDates } from './me/parts'
import { useW } from './me/words'
import { CHANNEL, OutsideLine } from './modules/channels'
import { useRowSpan, useSpan } from './pro/parts'
import { amountOf, covers, firstDay, isClosed, lastDay, nameOfRow, usePro, type Row } from './pro/store'

type Range = { from: string; to: string }
const isDay = (text: string | null): text is string => text !== null && /^\d{4}-\d{2}-\d{2}$/.test(text)

/** Weeks of a month, with the days around it that fill the first and the last one. */
function weeksOf(month: string) {
  const first = `${month}-01`
  const start = addDaysIso(first, -((new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7))
  const last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10)
  const cells: string[] = []
  for (let day = start; day <= last || cells.length % 7 !== 0; day = addDaysIso(day, 1)) cells.push(day)
  return cells
}

/** /partner/calendar — the month with its bookings and closed days. One tap picks a day, a second one a period. */
export function PartnerCalendar() {
  const w = useW()
  const { locale } = useDash()
  const params = useSearchParams()
  const { booked, blocks, outside } = usePro()
  const { show } = useDates()
  const today = moroccoToday()
  const asked = params.get('day')
  const [range, setRange] = useState<Range | null>(() => (isDay(asked) ? { from: asked, to: asked } : null))
  const [month, setMonth] = useState(() => (isDay(asked) ? asked : today).slice(0, 7))
  const cells = useMemo(() => weeksOf(month), [month])

  const turn = (step: number) => {
    const [year, index] = month.split('-').map(Number)
    setMonth(new Date(Date.UTC(year!, index! - 1 + step, 1)).toISOString().slice(0, 7))
  }
  const pick = (day: string) => {
    if (range && range.from === range.to) {
      if (day === range.from) return setRange(null)
      if (day > range.from) return setRange({ from: range.from, to: day })
    }
    setRange({ from: day, to: day })
  }

  return (
    <>
      <Head title={w('Calendar')} body={w('Your confirmed bookings, and the days you cannot take guests.')}>
        <button type="button" className="sd-soft" onClick={() => { setMonth(today.slice(0, 7)); setRange({ from: today, to: today }) }}><CalendarCheck size={17} aria-hidden="true" />{w('Today')}</button>
      </Head>
      <div className="pro-cal">
        <section className="sd-card">
          <header>
            <h2>
              {new Intl.DateTimeFormat(INTL_TAG[locale], { month: 'long', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`))} <span>{month.slice(0, 4)}</span>
            </h2>
            <button type="button" className="sd-icon" aria-label={w('Previous month')} onClick={() => turn(-1)}><ChevronLeft size={19} className="rtl:rotate-180" aria-hidden="true" /></button>
            <button type="button" className="sd-icon" aria-label={w('Next month')} onClick={() => turn(1)}><ChevronRight size={19} className="rtl:rotate-180" aria-hidden="true" /></button>
          </header>
          <div className="pro-week" aria-hidden="true">{cells.slice(0, 7).map((day) => <span key={day}>{show(day, { weekday: 'short' })}</span>)}</div>
          <div className="pro-month" key={month}>
            {cells.map((day) => {
              const own = booked.filter((row) => covers(row, day))
              const sites = outside.filter((one) => one.startDate <= day && day <= one.endDate)
              const shut = blocks.filter((block) => isClosed(block, day))
              const said = [show(day, { weekday: 'long', day: 'numeric', month: 'long' }), own.length + sites.length ? `${w('Confirmed bookings')}: ${own.length + sites.length}` : '', shut.length ? w('Closed') : ''].filter(Boolean).join(', ')
              const inside = range !== null && range.from <= day && day <= range.to
              return (
                <button
                  key={day}
                  type="button"
                  data-out={!day.startsWith(month) || undefined}
                  data-past={day < today || undefined}
                  data-off={shut.some((block) => block.serviceId === null) ? 'all' : shut.length ? 'some' : undefined}
                  data-edge={inside && (day === range.from || day === range.to) || undefined}
                  aria-pressed={inside}
                  aria-current={day === today ? 'date' : undefined}
                  aria-label={said}
                  onClick={() => pick(day)}
                >
                  <b>{Number(day.slice(8))}</b>
                  <span aria-hidden="true">
                    {own.slice(0, 2).map((row) => <i key={row.item.id} data-tone={TYPE_TONE[row.service.type]}><em>{row.plan.travellerName}</em></i>)}
                    {sites.slice(0, Math.max(0, 2 - own.length)).map((one) => <i key={one.id} data-tone={CHANNEL[one.channel].tone}><em>{one.guestName ?? CHANNEL[one.channel].name}</em></i>)}
                    {own.length + sites.length > 2 && <small>+{own.length + sites.length - 2}</small>}
                  </span>
                </button>
              )
            })}
          </div>
          <ul className="hq-legend">
            <li data-tone="stay"><i aria-hidden="true" />{w('Stay')}</li>
            <li data-tone="activity"><i aria-hidden="true" />{w('Activity')}</li>
            <li data-tone="ride"><i aria-hidden="true" />{w('Transport')}</li>
            {outside.length > 0 && Object.values(CHANNEL).map((one) => <li key={one.name} data-tone={one.tone}><i aria-hidden="true" />{one.name}</li>)}
            <li className="pro-shut"><i aria-hidden="true" />{w('Closed')}</li>
          </ul>
        </section>
        {range ? <Period key={range.from} range={range} onClear={() => setRange(null)} /> : <Ahead onPick={(day) => { setMonth(day.slice(0, 7)); setRange({ from: day, to: day }) }} />}
      </div>
    </>
  )
}

function BookingLine({ row }: { row: Row }) {
  const { unit, money } = useDash()
  const span = useRowSpan()
  const Icon = TYPE_ICON[row.service.type]
  return (
    <li>
      <Link href={`/partner/inbox?item=${row.item.id}`} className="pro-ask">
        <span className="sd-chip" data-tone={TYPE_TONE[row.service.type]}><Icon size={18} aria-hidden="true" /></span>
        <span className="sd-two"><b>{row.plan.travellerName} · {unit('person', row.plan.people)}</b><span>{nameOfRow(row)}</span><small>{span(row)}{amountOf(row) > 0 ? <> · <bdi>{money(amountOf(row))}</bdi></> : null}</small></span>
        <ChevronRight size={17} className="rtl:rotate-180" aria-hidden="true" />
      </Link>
    </li>
  )
}

/** Adds and removes closed dates; the server answers with the whole list. */
function useBlocks() {
  const w = useW()
  const { setBlocks, say } = usePro()
  const [busy, setBusy] = useState(false)
  return {
    busy,
    change: async (path: string, init: RequestInit, done: string) => {
      setBusy(true)
      try {
        setBlocks(await apiFetch<PartnerBlockDto[]>(apiPath(path), init))
        say(done)
        return true
      } catch (caught) {
        say(caught instanceof Error && !(caught instanceof TypeError) ? w(caught.message) : w('Something went wrong.'), { bad: true })
        return false
      } finally {
        setBusy(false)
      }
    },
  }
}

function ClosedLine({ block }: { block: PartnerBlockDto }) {
  const w = useW()
  const span = useSpan()
  const { busy, change } = useBlocks()
  return (
    <li className="pro-closed">
      <span className="sd-chip" data-tone="grey"><CalendarOff size={18} aria-hidden="true" /></span>
      <span className="sd-two"><b>{span(block.startDate, block.endDate)}</b><small>{[block.serviceTitle ?? w('All my services'), block.note].filter(Boolean).join(' · ')}</small></span>
      <button type="button" className="sd-soft" disabled={busy} onClick={() => void change(`/partner/blocks/${block.id}`, { method: 'DELETE' }, w('These dates are open again'))}>{w('Open again')}</button>
    </li>
  )
}

/** Nothing chosen: what comes next, and every period he closed. */
function Ahead({ onPick }: { onPick: (day: string) => void }) {
  const w = useW()
  const { ahead, blocks, outside } = usePro()
  const today = moroccoToday()
  const closed = blocks.filter((block) => block.endDate >= today)
  const next = [
    ...ahead.map((row) => ({ day: firstDay(row), line: <BookingLine key={row.item.id} row={row} /> })),
    ...outside.filter((one) => one.endDate >= today && one.kind !== 'closed').map((one) => ({ day: one.startDate, line: <OutsideLine key={one.id} one={one} /> })),
  ].sort((a, b) => a.day.localeCompare(b.day)).slice(0, 6)
  return (
    <div className="sd-stack">
      <section className="sd-card pro-pane">
        <h2>{w('Upcoming bookings')}</h2>
        {next.length === 0 ? <p className="sd-quiet">{w('No upcoming bookings.')}</p> : <ul>{next.map(({ line }) => line)}</ul>}
      </section>
      <section className="sd-card pro-pane">
        <h2>{w('Closed dates')}</h2>
        <p>{w('Tap a day in the calendar to close it, then a second one for a whole period.')}</p>
        {closed.length > 0 ? <ul>{closed.map((block) => <ClosedLine key={block.id} block={block} />)}</ul> : <button type="button" className="sd-soft" onClick={() => onPick(today)}><CalendarOff size={17} aria-hidden="true" />{w('Close dates')}</button>}
      </section>
    </div>
  )
}

/** The chosen day or period: who comes, what is closed, and the button that closes it. */
function Period({ range, onClear }: { range: Range; onClear: () => void }) {
  const w = useW()
  const span = useSpan()
  const { booked, blocks, services, outside } = usePro()
  const { busy, change } = useBlocks()
  const [service, setService] = useState('')
  const [note, setNote] = useState('')
  const today = moroccoToday()
  const inside = booked.filter((row) => firstDay(row) <= range.to && lastDay(row) >= range.from)
  const sites = outside.filter((one) => one.startDate <= range.to && one.endDate >= range.from)
  const closed = blocks.filter((block) => block.startDate <= range.to && block.endDate >= range.from)
  const from = range.from < today ? today : range.from
  const past = range.to < today

  async function close(event: FormEvent) {
    event.preventDefault()
    const body = JSON.stringify({ serviceId: service || null, startDate: from, endDate: range.to, note })
    if (await change('/partner/blocks', { method: 'POST', body }, w('These dates are closed'))) setNote('')
  }

  return (
    <div className="sd-stack">
      <section className="sd-card pro-pane">
        <header><h2>{span(range.from, range.to)}</h2><button type="button" className="sd-icon" aria-label={w('Close')} onClick={onClear}><X size={18} aria-hidden="true" /></button></header>
        {inside.length + sites.length + closed.length === 0 && <p className="sd-quiet">{w('Nothing planned this day')}</p>}
        {inside.length + sites.length + closed.length > 0 && (
          <ul>
            {inside.map((row) => <BookingLine key={row.item.id} row={row} />)}
            {sites.map((one) => <OutsideLine key={one.id} one={one} />)}
            {closed.map((block) => <ClosedLine key={block.id} block={block} />)}
          </ul>
        )}
      </section>
      {!past && (
        <form className="sd-card pro-pane" onSubmit={close}>
          <h2>{w('Close these dates')}</h2>
          <p>{w('New trips on these days will not include your services.')}</p>
          <div className="pro-field">
            <label htmlFor="pro-block-service">{w('Service')}</label>
            <select id="pro-block-service" className="pro-input" value={service} onChange={(event) => setService(event.target.value)}>
              <option value="">{w('All my services')}</option>
              {(services ?? []).map((one) => <option key={one.id} value={one.id}>{one.title}</option>)}
            </select>
          </div>
          <div className="pro-field">
            <label htmlFor="pro-block-note">{w('Note (only you see it)')}</label>
            <input id="pro-block-note" className="pro-input" maxLength={200} placeholder={w('Holidays, works, private event…')} value={note} onChange={(event) => setNote(event.target.value)} />
          </div>
          <button type="submit" className="sd-main" disabled={busy}><span>{w('Close')} · {span(from, range.to)}</span><i><CalendarOff size={17} aria-hidden="true" /></i></button>
        </form>
      )}
    </div>
  )
}
