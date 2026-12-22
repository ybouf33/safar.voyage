'use client'

import { useEffect, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react'
import { addDaysIso, arrivalTimeOf } from '@safar/shared'
import { INTL_TAG } from '../format'
import { useLanguage } from '../language'
import { useSt } from '../start-i18n'
import { clockMinutes, isClock, isDay, localDay, minutesClock } from './model'
import { Pop } from './pop'
import { lightAt } from './scene'

export function useDay() {
  const { locale } = useLanguage()
  return (iso: string, options: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) =>
    new Intl.DateTimeFormat(INTL_TAG[locale], { ...options, timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))
}

export function useNights() {
  const st = useSt()
  return (nights: number) => (nights === 1 ? st('1 night') : nights === 2 ? st('2 nights') : st('{n} nights', { n: nights }))
}

export function usePeople() {
  const st = useSt()
  return (people: number) => (people === 1 ? st('1 traveller') : people === 2 ? st('2 travellers') : st('{n} travellers', { n: people }))
}

const HINTS = {
  morning: 'We plan one activity on your arrival day.',
  afternoon: 'Your arrival day stays free until the evening.',
  evening: 'Your plan starts the morning after you land.',
} as const

/** Landing time as a day you can drag through: the light behind the planner follows it. */
export function LandingTime({ value, onChange }: { value: string; onChange: (clock: string) => void }) {
  const st = useSt()
  const minutes = clockMinutes(value)
  const light = lightAt(value)
  const [text, setText] = useState(value)
  useEffect(() => setText(value), [value])

  /** Reads 14:35, 1435, 9:5 or 9; anything else goes back to the last good time. */
  const commit = () => {
    const parts = /^\s*(\d{1,2})\s*[:h.]?\s*(\d{0,2})\s*$/i.exec(text)
    const clock = parts ? `${parts[1]!.padStart(2, '0')}:${(parts[2] || '0').padStart(2, '0')}` : ''
    if (isClock(clock)) onChange(clock)
    setText(isClock(clock) ? clock : value)
  }

  return (
    <div className="pl-time">
      <div className="pl-time-head">
        <label className="pl-label" htmlFor="pl-clock">
          {st('Landing time')}
        </label>
        <input
          id="pl-clock"
          data-field="clock"
          dir="ltr"
          inputMode="numeric"
          autoComplete="off"
          maxLength={5}
          value={text}
          onFocus={(event) => event.target.select()}
          onChange={(event) => setText(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            event.preventDefault()
            commit()
          }}
        />
      </div>
      <div className="pl-daysky" data-body={light.day ? 'sun' : 'moon'} style={{ '--t': minutes / 1425 } as CSSProperties}>
        <span className="pl-daysky-orb" aria-hidden="true" />
        <input
          type="range"
          min={0}
          max={1425}
          step={15}
          value={Math.min(1425, minutes)}
          aria-label={st('Landing time')}
          aria-valuetext={value}
          onChange={(event) => onChange(minutesClock(Number(event.target.value)))}
        />
      </div>
      <p className="pl-hint">{st(HINTS[arrivalTimeOf(value)])}</p>
    </div>
  )
}

/** The arrival day. Nothing changes until Confirm, so a slip of the finger costs nothing. */
export function CalendarPop({ open, value, nights, onClose, onConfirm }: { open: boolean; value: string; nights: number; onClose: () => void; onConfirm: (day: string) => void }) {
  const st = useSt()
  const day = useDay()
  const nightsText = useNights()
  const [today, setToday] = useState('')
  const [pick, setPick] = useState('')
  const [month, setMonth] = useState('')
  useEffect(() => {
    if (!open) return
    const now = localDay()
    const start = isDay(value) && value >= now ? value : ''
    setToday(now)
    setPick(start)
    setMonth((start || now).slice(0, 7))
  }, [open, value])

  const shift = (by: number) => {
    const [y, m] = month.split('-').map(Number) as [number, number]
    setMonth(new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7))
  }
  const first = month ? `${month}-01` : ''
  const blanks = first ? (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7 : 0
  const days = first ? new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate() : 0
  const leave = pick ? addDaysIso(pick, nights) : ''
  const choose = (iso: string) => {
    setPick(iso)
    setMonth(iso.slice(0, 7))
  }
  const quick = today
    ? [
        { label: st('Tomorrow'), iso: addDaysIso(today, 1) },
        { label: st('In a week'), iso: addDaysIso(today, 7) },
        { label: st('In a month'), iso: addDaysIso(today, 30) },
      ]
    : []

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const iso = (event.target as HTMLElement).dataset.day
    const flip = document.documentElement.dir === 'rtl' ? -1 : 1
    const by = { ArrowLeft: -flip, ArrowRight: flip, ArrowUp: -7, ArrowDown: 7 }[event.key]
    if (!iso || !by) return
    event.preventDefault()
    const next = addDaysIso(iso, by)
    if (next < today) return
    const grid = event.currentTarget
    setMonth(next.slice(0, 7))
    window.requestAnimationFrame(() => grid.querySelector<HTMLElement>(`[data-day='${next}']`)?.focus())
  }

  return (
    <Pop
      open={open}
      title={st('When does your trip start?')}
      onClose={onClose}
      foot={
        <>
          <p className="pl-cal-sum" aria-live="polite">
            {pick ? (
              <>
                <b>
                  {day(pick)} <ArrowRight size={15} className="pl-flip" aria-hidden="true" /> {day(leave)}
                </b>
                <span>{nightsText(nights)}</span>
              </>
            ) : (
              <span>{st('Choose your arrival day.')}</span>
            )}
          </p>
          <button type="button" className="pl-cta pl-cta--plain" disabled={!pick} onClick={() => onConfirm(pick)}>
            {st('Confirm')}
          </button>
        </>
      }
    >
      <div className="pl-cal-quick">
        {quick.map((one) => (
          <button key={one.iso} type="button" aria-pressed={pick === one.iso} onClick={() => choose(one.iso)}>
            {one.label}
          </button>
        ))}
      </div>
      <div className="pl-cal-head">
        <button type="button" className="pl-round" aria-label={st('Previous month')} disabled={month <= today.slice(0, 7)} onClick={() => shift(-1)}>
          <ChevronLeft size={19} className="pl-flip" aria-hidden="true" />
        </button>
        <b aria-live="polite">{first && day(first, { month: 'long', year: 'numeric' })}</b>
        <button type="button" className="pl-round" aria-label={st('Next month')} disabled={!today || month >= addDaysIso(today, 730).slice(0, 7)} onClick={() => shift(1)}>
          <ChevronRight size={19} className="pl-flip" aria-hidden="true" />
        </button>
      </div>
      <div className="pl-cal-week" aria-hidden="true">
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i}>{day(addDaysIso('2024-01-01', i), { weekday: 'short' })}</span>
        ))}
      </div>
      <div key={month} className="pl-cal" onKeyDown={onKeyDown}>
        {Array.from({ length: blanks }, (_, i) => (
          <span key={`blank-${i}`} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const iso = `${month}-${String(i + 1).padStart(2, '0')}`
          const part = iso === pick ? 'start' : iso === leave ? 'end' : pick && iso > pick && iso < leave ? 'mid' : undefined
          return (
            <button
              key={iso}
              type="button"
              data-day={iso}
              data-part={part}
              data-today={iso === today || undefined}
              data-first-focus={iso === (pick || today) || undefined}
              disabled={iso < today}
              aria-pressed={iso === pick}
              aria-label={day(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
              onClick={() => setPick(iso)}
            >
              {i + 1}
            </button>
          )
        })}
      </div>
    </Pop>
  )
}
