'use client'

import { useEffect, useId, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, Clock } from 'lucide-react'
import { addDaysIso, arrivalTimeOf } from '@safar/shared'
import { INTL_TAG } from '../format'
import { useLanguage } from '../language'
import { useSt } from '../start-i18n'
import { clockMinutes, earliestMinute, firstArrivalDay, isDay, LAST_MINUTE, minutesClock, moroccoToday } from './model'
import { Pop } from './pop'
import { sunShare, sunTimes } from './sky'

export function useDay() {
  const { locale } = useLanguage()
  return (iso: string, options: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) =>
    new Intl.DateTimeFormat(INTL_TAG[locale], { ...options, timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))
}

/** "28 – 31 Dec": the month only once when it is the same. */
export function useRange() {
  const { locale } = useLanguage()
  return (from: string, to: string) =>
    new Intl.DateTimeFormat(INTL_TAG[locale], { day: 'numeric', month: 'short', timeZone: 'UTC' }).formatRange(new Date(`${from}T00:00:00Z`), new Date(`${to}T00:00:00Z`))
}

export function useNights() {
  const st = useSt()
  return (nights: number) => (nights === 1 ? st('1 night') : nights === 2 ? st('2 nights') : st('{n} nights', { n: nights }))
}

export function usePeople() {
  const st = useSt()
  return (people: number) => (people === 1 ? st('1 traveller') : people === 2 ? st('2 travellers') : st('{n} travellers', { n: people }))
}

export const HINTS = {
  morning: 'We plan one activity on your arrival day.',
  afternoon: 'Your arrival day stays free until the evening.',
  evening: 'Your plan starts the morning after you land.',
} as const

/** "2 adults, 1 child". */
export function useParty() {
  const st = useSt()
  return (adults: number, children: number) =>
    [
      adults === 1 ? st('1 adult') : adults === 2 ? st('2 adults') : st('{n} adults', { n: adults }),
      children === 0 ? '' : children === 1 ? st('1 child') : children === 2 ? st('2 children') : st('{n} children', { n: children }),
    ]
      .filter(Boolean)
      .join(' · ')
}

/** A drive the way a sat-nav says it: "16 min · 9.7 km". */
export function useDrive() {
  const st = useSt()
  const { locale } = useLanguage()
  const time = (seconds: number) => {
    const minutes = Math.max(1, Math.round(seconds / 60))
    return minutes < 60 ? st('{n} min', { n: minutes }) : st('{h} h {m} min', { h: Math.floor(minutes / 60), m: minutes % 60 })
  }
  const length = (km: number) => st('{km} km', { km: new Intl.NumberFormat(INTL_TAG[locale], { maximumFractionDigits: km < 20 ? 1 : 0 }).format(km) })
  return { time, length }
}

/** The knob's own colours: moonlight at night, sunlight through the day, mixed between by the hour. */
const MOON_FILL = [234, 239, 255]
const MOON_GLOW = [172, 190, 255]
const SUN_FILL = [255, 223, 160]
const SUN_GLOW = [255, 203, 128]
const mixRgb = (a: number[], b: number[], t: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i]! - v) * t)).join(' ')})`
/** Only used before a city is picked: Marrakech's rough year-round average. */
const FALLBACK_LIGHT = { sunrise: 6.6, sunset: 19.2 }

/** Landing time: a field that opens a slider through the day and exact hours, instead of a raw input. */
export function LandingTime({
  value,
  onChange,
  city,
  date,
}: {
  value: string
  onChange: (clock: string) => void
  /** The city he flies to, so dawn and dusk are its own rather than a guess. */
  city: { lat: number; lon: number } | null
  /** The day he lands: the sun moves with the season. */
  date: string | null
}) {
  const st = useSt()
  const minutes = clockMinutes(value)
  const maskId = 'pl-orb-' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const lat = Number(city?.lat)
  const lon = Number(city?.lon)
  const wanted = (date ?? '').slice(0, 10)
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(wanted) ? wanted : new Date().toISOString().slice(0, 10)
  const times = Number.isFinite(lat) && Number.isFinite(lon) ? sunTimes(lat, lon, iso) : FALLBACK_LIGHT
  const sun = sunShare(value, times.sunrise, times.sunset)
  const [open, setOpen] = useState(false)
  const hour = Math.floor(minutes / 60)
  const minute = minutes % 60
  // Landing today: what has gone by cannot be picked, in the slider or in the list.
  const least = date ? Math.min(LAST_MINUTE, earliestMinute(date)) : 0
  const choose = (next: number) => onChange(minutesClock(Math.min(LAST_MINUTE, Math.max(least, next))))
  const pick = (h: number, m: number) => choose(h * 60 + m)
  const hint = (
    <p className="pl-hint">
      {least > 0 && `${st('Today, you can land from {time}.', { time: `\u2066${minutesClock(least)}\u2069` })} `}
      {st(HINTS[arrivalTimeOf(value)])}
    </p>
  )
  const orb = (
    <span className="pl-daysky-orb" aria-hidden="true">
      {/* One shape that turns from a moon into a sun with the hour: the bite slides off the disc. */}
      <svg viewBox="0 0 24 24" focusable="false">
        <defs>
          <mask id={maskId}>
            <rect width="24" height="24" fill="#fff" />
            <circle cx={(12 + 4.2 + sun * 14).toFixed(2)} cy="12" r="7.4" fill="#000" />
          </mask>
        </defs>
        <g className="pl-orb-rays" opacity={sun.toFixed(3)}>
          <path d="M12 1.2v2.2M12 20.6v2.2M1.2 12h2.2M20.6 12h2.2M4.4 4.4l1.6 1.6M18 18l1.6 1.6M19.6 4.4L18 6M6 18l-1.6 1.6" />
        </g>
        <circle cx="12" cy="12" r="7.2" fill="var(--orb)" mask={`url(#${maskId})`} />
      </svg>
    </span>
  )

  return (
    <>
      <button type="button" className="pl-date" data-field="clock" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        <Clock size={20} aria-hidden="true" />
        <span>
          <small>{st('Landing time')}</small>
          <b dir="ltr">{value}</b>
        </span>
      </button>
      <Pop
        open={open}
        title={st('Landing time')}
        onClose={() => setOpen(false)}
        foot={
          <>
            <output className="pl-clock-now" dir="ltr">{value}</output>
            <button type="button" className="pl-cta pl-cta--plain" onClick={() => setOpen(false)}>
              {st('Done')}
            </button>
          </>
        }
      >
        <div
          className="pl-daysky"
          style={{ '--t': minutes / LAST_MINUTE, '--sun': sun.toFixed(3), '--orb': mixRgb(MOON_FILL, SUN_FILL, sun), '--glow': mixRgb(MOON_GLOW, SUN_GLOW, sun) } as CSSProperties}
        >
          {orb}
          <input
            type="range"
            min={0}
            max={LAST_MINUTE}
            step={15}
            value={Math.min(LAST_MINUTE, minutes)}
            aria-label={st('Landing time')}
            aria-valuetext={value}
            onChange={(event) => choose(Number(event.target.value))}
          />
        </div>
        <div className="pl-clock-grid">
          {Array.from({ length: 24 }, (_, h) => (
            <button key={h} type="button" disabled={h * 60 + 45 < least} data-on={h === hour || undefined} onClick={() => pick(h, minute)}>
              {String(h).padStart(2, '0')}
            </button>
          ))}
        </div>
        <div className="pl-clock-mins">
          {[0, 15, 30, 45].map((m) => (
            <button key={m} type="button" disabled={hour * 60 + m < least} data-on={m === minute || undefined} onClick={() => pick(hour, m)}>
              :{String(m).padStart(2, '0')}
            </button>
          ))}
        </div>
        {hint}
      </Pop>
    </>
  )
}

/** The month itself: quick picks, arrows, and the days of the stay marked. Shared with the trip page. */
export function CalendarGrid({ value, nights, onPick }: { value: string; nights: number; onPick: (day: string) => void }) {
  const st = useSt()
  const day = useDay()
  const [today] = useState(() => moroccoToday())
  /** The first day that can still be chosen. */
  const [from] = useState(() => firstArrivalDay())
  const [month, setMonth] = useState(() => (isDay(value) && value >= from ? value : from).slice(0, 7))

  const shift = (by: number) => {
    const [y, m] = month.split('-').map(Number) as [number, number]
    setMonth(new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7))
  }
  const first = `${month}-01`
  const blanks = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7
  const days = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate()
  const leave = value ? addDaysIso(value, nights) : ''
  const quick = [
    { label: st('Tomorrow'), iso: addDaysIso(today, 1) },
    { label: st('In a week'), iso: addDaysIso(today, 7) },
    { label: st('In a month'), iso: addDaysIso(today, 30) },
  ]

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const iso = (event.target as HTMLElement).dataset.day
    const flip = document.documentElement.dir === 'rtl' ? -1 : 1
    const by = { ArrowLeft: -flip, ArrowRight: flip, ArrowUp: -7, ArrowDown: 7 }[event.key]
    if (!iso || !by) return
    event.preventDefault()
    const next = addDaysIso(iso, by)
    if (next < from) return
    const grid = event.currentTarget
    setMonth(next.slice(0, 7))
    window.requestAnimationFrame(() => grid.querySelector<HTMLElement>(`[data-day='${next}']`)?.focus())
  }

  return (
    <>
      <div className="pl-cal-quick">
        {quick.map((one) => (
          <button
            key={one.iso}
            type="button"
            aria-pressed={value === one.iso}
            onClick={() => {
              onPick(one.iso)
              setMonth(one.iso.slice(0, 7))
            }}
          >
            {one.label}
          </button>
        ))}
      </div>
      <div className="pl-cal-head">
        <button type="button" className="pl-round" aria-label={st('Previous month')} disabled={month <= from.slice(0, 7)} onClick={() => shift(-1)}>
          <ChevronLeft size={19} className="pl-flip" aria-hidden="true" />
        </button>
        <b aria-live="polite">{day(first, { month: 'long', year: 'numeric' })}</b>
        <button type="button" className="pl-round" aria-label={st('Next month')} disabled={month >= addDaysIso(today, 730).slice(0, 7)} onClick={() => shift(1)}>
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
          const part = iso === value ? 'start' : iso === leave ? 'end' : value && iso > value && iso < leave ? 'mid' : undefined
          return (
            <button
              key={iso}
              type="button"
              data-day={iso}
              data-part={part}
              data-today={iso === today || undefined}
              data-first-focus={iso === (value || from) || undefined}
              disabled={iso < from}
              aria-pressed={iso === value}
              aria-label={day(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
              onClick={() => onPick(iso)}
            >
              <span>{i + 1}</span>
            </button>
          )
        })}
      </div>
    </>
  )
}

/** The arrival day. Nothing changes until Confirm, so a slip of the finger costs nothing. */
export function CalendarPop({ open, value, nights, onClose, onConfirm }: { open: boolean; value: string; nights: number; onClose: () => void; onConfirm: (day: string) => void }) {
  const st = useSt()
  const day = useDay()
  const nightsText = useNights()
  const [pick, setPick] = useState('')
  const [round, setRound] = useState(0)
  useEffect(() => {
    if (!open) return
    setPick(isDay(value) && value >= firstArrivalDay() ? value : '')
    setRound((n) => n + 1)
  }, [open, value])
  const leave = pick ? addDaysIso(pick, nights) : ''

  return (
    <Pop
      open={open}
      title={st('Which day do you land?')}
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
      {/* A fresh month each time it opens. */}
      <CalendarGrid key={round} value={pick} nights={nights} onPick={setPick} />
    </Pop>
  )
}
