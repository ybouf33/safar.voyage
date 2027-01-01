'use client'

import Image from 'next/image'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { addDaysIso, type ServiceDto } from '@safar/shared'
import { useDash } from '../i18n'
import { Lens, Pill, TYPE_ICON, TYPE_TONE, useDates, type Tone } from '../me/parts'
import { useW } from '../me/words'
import { covers, firstDay, isClosed, lastDay, stateOf, sleepsOn, usePro, type Row } from './store'

/** The state of a request, seen from the partner's side. */
export const ANSWER: Record<string, [string, Tone]> = {
  sent: ['To answer', 'peach'],
  offered: ['The traveller decides', 'sky'],
  accepted: ['Confirmed', 'mint'],
  declined: ['Declined', 'rose'],
  expired: ['No answer', 'grey'],
}
export function AnswerPill({ row }: { row: Row }) {
  const w = useW()
  const [text, tone]: [string, Tone] = row.plan.status === 'cancelled' ? ['Trip cancelled', 'grey'] : (ANSWER[stateOf(row)] ?? ANSWER.expired!)
  return <Pill tone={tone}>{w(text)}</Pill>
}

/** The time, renewed while a countdown is on screen. */
export function useClock(everyMs = 30_000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), everyMs)
    return () => window.clearInterval(timer)
  }, [everyMs])
  return now
}

/** "3 h", "2 days": the most useful unit for a length of time. */
export function useLength() {
  const { t, unit } = useDash()
  return (minutes: number) => {
    const size = Math.max(0, Math.round(minutes))
    if (size < 60) return `${size} ${t('unit.minutes')}`
    if (size < 2880) return `${Math.round(size / 60)} ${t('unit.hours')}`
    return unit('day', Math.round(size / 1440))
  }
}

/** How much of his own answer goal is left for a request. */
export function useLeft() {
  const w = useW()
  const length = useLength()
  const { profile } = usePro()
  const goal = (profile?.responseTargetHours ?? 24) * 60
  return (row: Row, now: number): { text: string; tone: Tone; share: number } | null => {
    if (!row.item.sentAt) return null
    const left = (Date.parse(row.item.sentAt) - now) / 60_000 + goal
    const share = Math.max(0, Math.min(1, left / goal))
    return { text: w(left < 0 ? '{time} over your goal' : '{time} left', { time: length(Math.abs(left)) }), tone: left < 0 ? 'rose' : share < 0.3 ? 'peach' : 'mint', share }
  }
}

/** "3 – 6 Feb", or one day. */
export function useSpan() {
  const { show } = useDates()
  return (from: string, to: string) => (from === to ? show(from, { weekday: 'short', day: 'numeric', month: 'short' }) : `${show(from)} – ${show(to)}`)
}
export function useRowSpan() {
  const span = useSpan()
  return (row: Row) => span(firstDay(row), lastDay(row))
}

/** What a service looks like: its own picture, or the city it is in. */
export function ServicePhoto({ service, sizes = '96px', mark = true }: { service: ServiceDto; sizes?: string; mark?: boolean }) {
  const { photoOf } = usePro()
  const [broken, setBroken] = useState(false)
  const city = photoOf(service.city)
  const Icon = TYPE_ICON[service.type]
  return (
    <span className="sd-thumb">
      {service.imageUrl && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element -- comes from the partner's own site
        <img src={service.imageUrl} alt="" loading="lazy" onError={() => setBroken(true)} />
      ) : (
        city && <Image src={city} alt="" fill sizes={sizes} />
      )}
      {mark && <i data-tone={TYPE_TONE[service.type]}><Icon size={14} aria-hidden="true" /></i>}
    </span>
  )
}

/** A row of choices with the lens that runs between them. */
export function Tabs<T extends string>({ value, options, onPick, label }: { value: T; options: { id: T; label: string; count?: number }[]; onPick: (id: T) => void; label: string }) {
  return (
    <div className="sd-tabs" role="group" aria-label={label}>
      <Lens at={`${value}${options.map((one) => one.count ?? '').join()}`} />
      {options.map((one) => (
        <button key={one.id} type="button" aria-pressed={one.id === value} onClick={() => onPick(one.id)}>
          {one.label}
          {one.count !== undefined && <i>{one.count}</i>}
        </button>
      ))}
    </div>
  )
}

export function Switch({ on, label, disabled, onChange }: { on: boolean; label: string; disabled?: boolean; onChange: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} title={label} disabled={disabled} onClick={onChange} className="sd-switch pro-switch">
      <i aria-hidden="true" />
    </button>
  )
}

/** His own diary around the days a request asks for: what is taken, what is closed, what is free. */
export function DayStrip({ row }: { row: Row }) {
  const w = useW()
  const { booked, blocks, outside } = usePro()
  const { show } = useDates()
  const from = firstDay(row)
  const to = lastDay(row)
  const days: string[] = []
  for (let day = addDaysIso(from, -2); day <= addDaysIso(to, 2) && days.length < 21; day = addDaysIso(day, 1)) days.push(day)
  const same = booked.filter((one) => one.service.id === row.service.id && one.item.id !== row.item.id)
  const shut = blocks.filter((block) => block.serviceId === null || block.serviceId === row.service.id)
  const asked = (day: string) => from <= day && day <= to
  const sold = outside.filter((one) => one.serviceId === row.service.id)
  const clash = same.filter((one) => days.some((day) => asked(day) && covers(one, day))).length + sold.filter((one) => days.some((day) => asked(day) && day < to && sleepsOn(one, day))).length
  const closed = days.some((day) => asked(day) && shut.some((block) => isClosed(block, day)))
  const [text, tone]: [string, Tone] = closed ? [w('You closed some of these dates.'), 'rose'] : clash > 0 ? [w('Confirmed for the same dates: {n}', { n: clash }), 'peach'] : [w('You are free on these dates.'), 'mint']
  return (
    <section className="pro-strip">
      <h3>{w('Your calendar')}<Pill tone={tone}>{text}</Pill></h3>
      <ol>
        {days.map((day) => {
          const taken = same.filter((one) => covers(one, day)).length + sold.filter((one) => sleepsOn(one, day)).length
          const off = shut.some((block) => isClosed(block, day))
          return (
            <li key={day} data-asked={asked(day) || undefined} data-off={off || undefined} title={`${show(day, { weekday: 'long', day: 'numeric', month: 'long' })}${off ? ` · ${w('Closed')}` : taken ? ` · ${w('Confirmed bookings')}: ${taken}` : ''}`}>
              <small>{show(day, { weekday: 'short' })}</small>
              <b>{show(day, { day: 'numeric' })}</b>
              <i aria-hidden="true" data-n={Math.min(taken, 3) || undefined} />
            </li>
          )
        })}
      </ol>
    </section>
  )
}

/** A pane from the side, or from the bottom on a phone. The browser keeps the focus inside it. */
export function Sheet({ label, locked, onClose, children }: { label: string; locked?: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = ref.current
    if (node && !node.open) node.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      className="pro-sheet"
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault()
        if (!locked) onClose()
      }}
      onClick={(event) => event.target === event.currentTarget && !locked && onClose()}
    >
      {children}
    </dialog>
  )
}
