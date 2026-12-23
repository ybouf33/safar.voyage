'use client'

import { useEffect, useId, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight, Clock } from 'lucide-react'
import { addDaysIso, arrivalTimeOf } from '@safar/shared'
import { INTL_TAG } from '../format'
import { useLanguage } from '../language'
import { useSt } from '../start-i18n'
import { clockMinutes, isDay, localDay, minutesClock } from './model'
import { Pop } from './pop'
import { sunShare, sunTimes } from './sky'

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

/** The knob's own colours: moonlight at night, sunlight through the day, mixed between by the hour. */
const MOON_FILL = [234, 239, 255]
const MOON_GLOW = [172, 190, 255]
const SUN_FILL = [255, 223, 160]
const SUN_GLOW = [255, 203, 128]
const mixRgb = (a: number[], b: number[], t: number) => `rgb(${a.map((v, i) => Math.round(v + (b[i]! - v) * t)).join(' ')})`
/** Only used before a city is picked: Marrakech's rough year-round average. */
const FALLBACK_LIGHT = { sunrise: 6.6, sunset: 19.2 }

/** Landing time: one handle that follows the value, and a designed picker instead of a raw field. */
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
  const pick = (h: number, m: number) => onChange(minutesClock(Math.min(1425, h * 60 + m)))

  return (
    <div className="pl-time">
      <div className="pl-time-head">
        <span className="pl-label">{st('Landing time')}</span>
        <button
          type="button"
          className="pl-clock-chip"
          data-field="clock"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
        >
          <Clock size={15} aria-hidden="true" />
          <b dir="ltr">{value}</b>
          <ChevronDown size={14} aria-hidden="true" />
        </button>
      </div>
      <div
        className="pl-daysky"
        data-body={sun > 0.5 ? 'sun' : 'moon'}
        data-light={`${lat.toFixed(2)}/${lon.toFixed(2)} ${iso} ${times.sunrise.toFixed(2)}/${times.sunset.toFixed(2)}`}
        style={{ '--t': minutes / 1425, '--sun': sun.toFixed(3), '--orb': mixRgb(MOON_FILL, SUN_FILL, sun), '--glow': mixRgb(MOON_GLOW, SUN_GLOW, sun) } as CSSProperties}
      >
        {/* One shape that turns from a moon into a sun with the hour: the bite slides off the disc. */}
        <span className="pl-daysky-orb" aria-hidden="true">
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
      <Pop
        open={open}
        title={st('Landing time')}
        onClose={() => setOpen(false)}
        foot={
          <button type="button" className="pl-cta pl-cta--plain" onClick={() => setOpen(false)}>
            {st('Done')}
          </button>
        }
      >
        <div className="pl-clock-grid">
          {Array.from({ length: 24 }, (_, h) => (
            <button key={h} type="button" data-on={h === hour || undefined} onClick={() => pick(h, minute)}>
              {String(h).padStart(2, '0')}
            </button>
          ))}
        </div>
        <div className="pl-clock-mins">
          {[0, 15, 30, 45].map((m) => (
            <button key={m} type="button" data-on={m === minute || undefined} onClick={() => pick(hour, m)}>
              :{String(m).padStart(2, '0')}
            </button>
          ))}
        </div>
        <p className="pl-hint">{st(HINTS[arrivalTimeOf(value)])}</p>
      </Pop>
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
              <span>{i + 1}</span>
            </button>
          )
        })}
      </div>
    </Pop>
  )
}
