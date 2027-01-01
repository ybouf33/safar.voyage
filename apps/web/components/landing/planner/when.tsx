'use client'

import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { Check, ChevronLeft, ChevronRight, PlaneLanding, PlaneTakeoff } from 'lucide-react'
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

/**
 * Counted nouns in every plural the languages need: Arabic takes one form for
 * 3–10 and another from 11 up, French and Spanish the singular for 1. The
 * "in total" keys are the 11+ form; in English they read as written.
 */
function useCounted() {
  const st = useSt()
  const { locale } = useLanguage()
  return (n: number, one: string, two: string, few: string, many: string) => {
    const form = new Intl.PluralRules(INTL_TAG[locale]).select(n)
    return form === 'one' ? st(one, { n }) : form === 'two' ? st(two, { n }) : form === 'many' ? st(many, { n }) : st(few, { n })
  }
}

export function useNights() {
  const counted = useCounted()
  return (nights: number) => counted(nights, '1 night', '2 nights', '{n} nights', '{n} nights in total')
}

export function usePeople() {
  const counted = useCounted()
  return (people: number) => counted(people, '1 traveller', '2 travellers', '{n} travellers', '{n} travellers in total')
}

/** Property capacity: "Sleeps 4" — guests, not travellers. */
export function useSleeps() {
  const counted = useCounted()
  return (n: number) => counted(n, 'Sleeps 1', 'Sleeps 2', 'Sleeps {n}', 'Sleeps {n} in total')
}

export function useGuestsCap() {
  const counted = useCounted()
  return (n: number) => counted(n, 'Up to 1 guest', 'Up to 2 guests', 'Up to {n} guests', 'Up to {n} guests in total')
}

export function useStaysCount() {
  const counted = useCounted()
  return (n: number) => counted(n, '1 stay · best fit first', '{n} stays · best fit first', '{n} stays · best fit first', '{n} stays in total · best fit first')
}

export function useCarsAvailable() {
  const counted = useCounted()
  return (n: number) => counted(n, '1 car available', '{n} cars available', '{n} cars available', '{n} cars available in total')
}

export const HINTS = {
  morning: 'We plan one activity on your arrival day.',
  afternoon: 'Your arrival day stays free until the evening.',
  evening: 'Your plan starts the morning after you land.',
} as const

/** "2 adults, 1 child". */
export function useParty() {
  const counted = useCounted()
  return (adults: number, children: number) =>
    [
      counted(adults, '1 adult', '2 adults', '{n} adults', '{n} adults in total'),
      children === 0 ? '' : counted(children, '1 child', '2 children', '{n} children', '{n} children in total'),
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
    return minutes < 60 ? st('{n} min', { n: minutes }) : minutes % 60 === 0 ? st('{h} h', { h: minutes / 60 }) : st('{h} h {m} min', { h: Math.floor(minutes / 60), m: minutes % 60 })
  }
  const length = (km: number) => st('{km} km', { km: new Intl.NumberFormat(INTL_TAG[locale], { maximumFractionDigits: km < 20 ? 1 : 0 }).format(km) })
  return { time, length }
}

/**
 * The sun/moon glyph's colours, cross-faded by how much of the hour is sun:
 * silver-blue at night, gold at midday, and terracotta where the two meet at
 * dawn and dusk (the warmth peaks halfway through either ramp, so there is
 * never a threshold where the glyph jumps).
 */
type Rgb = [number, number, number]
const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [0, 1, 2].map((i) => Math.round(a[i]! + (b[i]! - a[i]!) * t)) as Rgb
const rgb = (c: Rgb) => `rgb(${c.join(' ')})`
const NIGHT_FILL: Rgb = [174, 191, 224]
const DAY_FILL: Rgb = [250, 176, 45]
const DUSK_FILL: Rgb = [217, 84, 32]
const NIGHT_STROKE: Rgb = [125, 144, 184]
const DAY_STROKE: Rgb = [217, 95, 26]
const DUSK_STROKE: Rgb = [168, 67, 26]
const RAY_LOW: Rgb = [229, 103, 32]
const RAY_HIGH: Rgb = [245, 166, 35]
/** Only used before a city is picked: Marrakech's rough year-round average. */
const FALLBACK_LIGHT = { sunrise: 6.6, sunset: 19.2 }

/**
 * One clean glyph, no disc behind it and no ring around it: a gold sun whose
 * rays rotate and retract as the hour leaves the day, while a shadow sweeps
 * across the disc and leaves a silver-blue crescent with stars. Everything
 * moves with the sun share, so dawn and dusk are a morph, not a swap.
 */
function SunMoon({ sun }: { sun: number }) {
  const maskId = 'pl-orb-' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const warmth = sun * (1 - sun) * 4
  const fill = rgb(mixRgb(mixRgb(NIGHT_FILL, DAY_FILL, sun), DUSK_FILL, warmth * 0.5))
  const stroke = rgb(mixRgb(mixRgb(NIGHT_STROKE, DAY_STROKE, sun), DUSK_STROKE, warmth * 0.45))
  const ray = rgb(mixRgb(mixRgb(RAY_LOW, RAY_HIGH, sun), DUSK_FILL, warmth * 0.35))
  return (
    <span className="pl-orb" aria-hidden="true">
      <svg viewBox="0 0 24 24" focusable="false">
        <defs>
          <mask id={maskId}>
            <rect width="24" height="24" fill="#fff" />
            {/* The bite: off the disc by day, swept across it by night. */}
            <circle className="pl-orb-bite" cx={(12 + 4.9 + sun * 13.2).toFixed(2)} cy="12" r="6.8" fill="#000" />
          </mask>
        </defs>
        <g className="pl-orb-stars" style={{ opacity: (1 - sun) * (1 - sun) * 0.95 }}>
          <path d="M18.8 3.5v3M17.3 5h3" />
          <circle cx="20.8" cy="10.6" r="0.8" />
          <circle cx="15.9" cy="2.7" r="0.55" />
        </g>
        <g
          className="pl-orb-rays"
          style={{ opacity: sun, stroke: ray, transform: `rotate(${((sun - 0.5) * 36).toFixed(2)}deg) scale(${(0.55 + sun * 0.45).toFixed(3)})` }}
        >
          <path d="M12 1v2.4M12 20.6v2.4M1 12h2.4M20.6 12h2.4M4.2 4.2l1.7 1.7M18.1 18.1l1.7 1.7M19.8 4.2l-1.7 1.7M5.9 18.1l-1.7 1.7" />
        </g>
        <circle className="pl-orb-disc" cx="12" cy="12" r="6.4" fill={fill} stroke={stroke} mask={`url(#${maskId})`} />
      </svg>
    </span>
  )
}

const WHEEL_ITEM = 52
const HOURS = Array.from({ length: 24 }, (_, hour) => hour)
const MINUTES = Array.from({ length: 60 }, (_, minute) => minute)
/** The hours most flights land and leave at, one tap away. */
const PRESETS = [
  { hour: 9, label: 'Morning' },
  { hour: 12, label: 'Midday' },
  { hour: 15, label: 'Afternoon' },
  { hour: 18, label: 'Evening' },
  { hour: 21, label: 'Night' },
] as const

/**
 * One drum of the time picker: the chosen number sits large between two
 * hairlines, the rest shrink, fade and tilt away above and below it. A thumb
 * drag or a fling settles on one of them, a tap jumps to it, the arrows step
 * it. The tilt is painted straight onto the rows once a frame — transform and
 * opacity only, so the drum never makes React render per scroll tick.
 */
function ClockWheel({
  label,
  items,
  value,
  pageBy,
  onPick,
  blocked,
}: {
  label: string
  items: readonly number[]
  value: number
  /** How far PageUp/PageDown step this drum. */
  pageBy: number
  onPick: (item: number) => void
  /** What cannot be picked any more today. */
  blocked?: (item: number) => boolean
}) {
  const box = useRef<HTMLDivElement>(null)
  const quiet = useRef<number | null>(null)
  /** The wheel is moving under his thumb: it is not to be pushed back to the value. */
  const dragged = useRef(false)
  /** A scroll we caused ourselves (a tap, a preset) must not be read back as a thumb drag. */
  const mine = useRef(0)
  /** Opening puts the value under the hairlines at once, without a slide from the top. */
  const placed = useRef(false)
  /** The row last ticked past, so the haptic tick fires once per number. */
  const ticked = useRef<number | null>(null)
  const frame = useRef(0)
  const flingFrame = useRef(0)
  const suppressClickUntil = useRef(0)
  const drag = useRef<{ id: number; y: number; top: number; lastY: number; lastT: number; vel: number; moved: boolean } | null>(null)

  /** Paint the drum: rows shrink, fade and tilt with their distance from the middle. */
  const paint = () => {
    const node = box.current
    if (!node) return
    const center = node.scrollTop / WHEEL_ITEM
    const rows = node.children
    for (let i = 0; i < rows.length; i++) {
      const el = rows[i] as HTMLElement
      const away = center - i
      const dist = Math.min(Math.abs(away), 2.6)
      const tilt = Math.max(-2, Math.min(2, away)) * -16
      el.style.transform = `rotateX(${tilt.toFixed(2)}deg) scale(${(1 - dist * 0.21).toFixed(3)})`
      let opacity = Math.max(0.12, 1 - dist * 0.34)
      if (el.dataset.blocked) opacity *= 0.35
      el.style.opacity = opacity.toFixed(3)
    }
    const index = Math.min(items.length - 1, Math.max(0, Math.round(center)))
    if (placed.current && ticked.current !== null && ticked.current !== index) {
      try {
        navigator.vibrate?.(2)
      } catch {
        // No haptics on this device: the drum still turns.
      }
    }
    ticked.current = index
  }
  const queuePaint = () => {
    if (frame.current) return
    frame.current = window.requestAnimationFrame(() => {
      frame.current = 0
      paint()
    })
  }

  // The value can come from a preset or a tap: put its item back under the middle.
  useEffect(() => {
    const node = box.current
    if (!node) return
    if (dragged.current) {
      dragged.current = false
      queuePaint()
      return
    }
    const index = Math.max(0, items.indexOf(value))
    const top = index * WHEEL_ITEM
    if (!placed.current) ticked.current = index
    if (Math.abs(node.scrollTop - top) > 2) {
      mine.current = Date.now() + 900
      node.scrollTo({ top, behavior: placed.current ? 'smooth' : 'auto' })
    }
    placed.current = true
    queuePaint()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, items])

  useEffect(
    () => () => {
      if (quiet.current) window.clearTimeout(quiet.current)
      if (frame.current) window.cancelAnimationFrame(frame.current)
      if (flingFrame.current) window.cancelAnimationFrame(flingFrame.current)
    },
    [],
  )

  const at = (node: HTMLElement) => {
    const index = Math.min(items.length - 1, Math.max(0, Math.round(node.scrollTop / WHEEL_ITEM)))
    return items[index]
  }

  /** The wheel is moving: whatever sits under the hairlines is the value, the moment it gets there. */
  const follow = () => {
    const node = box.current
    if (!node || Date.now() < mine.current) return
    const item = at(node)
    if (item === undefined || item === value || blocked?.(item)) return
    dragged.current = true
    onPick(item)
  }

  /** Let go: settle on the row the hairlines are over, and say it once more so nothing is left half way. */
  const settle = () => {
    const node = box.current
    if (!node || Date.now() < mine.current) return
    const item = at(node)
    if (item === undefined) return
    if (item !== value && !blocked?.(item)) {
      dragged.current = true
      onPick(item)
    }
  }

  const step = (by: number) => {
    const index = items.indexOf(value)
    let next = Math.min(items.length - 1, Math.max(0, index + by))
    // A step into the hours already gone lands on the first one still open.
    while (next !== index && blocked?.(items[next]!)) next += by > 0 ? -1 : 1
    const item = items[next]
    if (item === undefined || item === value || blocked?.(item)) return
    onPick(item)
  }

  /* A mouse has no swipe: dragging the drum with it turns it, and letting go
     with speed flings it. Touch keeps the native scroll, momentum and snap. */
  const stopFling = () => {
    if (flingFrame.current) window.cancelAnimationFrame(flingFrame.current)
    flingFrame.current = 0
  }
  const settleSnap = () => {
    const node = box.current
    if (!node) return
    delete node.dataset.dragging
    const index = Math.min(items.length - 1, Math.max(0, Math.round(node.scrollTop / WHEEL_ITEM)))
    node.scrollTo({ top: index * WHEEL_ITEM, behavior: 'smooth' })
  }
  const fling = (vel: number) => {
    const node = box.current
    if (!node) return
    let speed = vel
    let last = performance.now()
    const glide = (now: number) => {
      const dt = Math.min(50, now - last)
      last = now
      const max = (items.length - 1) * WHEEL_ITEM
      const top = Math.min(max, Math.max(0, node.scrollTop + speed * dt))
      node.scrollTop = top
      speed *= Math.exp(-dt / 190)
      if (Math.abs(speed) < 0.02 || top <= 0 || top >= max) {
        flingFrame.current = 0
        settleSnap()
        return
      }
      flingFrame.current = window.requestAnimationFrame(glide)
    }
    flingFrame.current = window.requestAnimationFrame(glide)
  }

  return (
    <div className="pl-wheel">
      <span className="pl-wheel-key" dir="auto" aria-hidden="true">{label}</span>
      <div className="pl-wheel-frame">
        <div
          ref={box}
          className="pl-wheel-box"
          role="group"
          aria-label={label}
          tabIndex={0}
          onScroll={() => {
            queuePaint()
            follow()
            if (quiet.current) window.clearTimeout(quiet.current)
            quiet.current = window.setTimeout(settle, 110)
          }}
          onWheel={() => {
            // His own scroll takes the drum back from a preset still travelling.
            mine.current = 0
            stopFling()
          }}
          onTouchStart={() => {
            mine.current = 0
            stopFling()
          }}
          onPointerDown={(event) => {
            if (event.pointerType === 'touch' || event.button !== 0) return
            const node = box.current
            if (!node) return
            mine.current = 0
            stopFling()
            drag.current = { id: event.pointerId, y: event.clientY, top: node.scrollTop, lastY: event.clientY, lastT: performance.now(), vel: 0, moved: false }
          }}
          onPointerMove={(event) => {
            const held = drag.current
            const node = box.current
            if (!held || held.id !== event.pointerId || !node) return
            const dy = event.clientY - held.y
            if (!held.moved && Math.abs(dy) <= 4) return
            if (!held.moved) {
              held.moved = true
              node.dataset.dragging = ''
              node.setPointerCapture(event.pointerId)
            }
            const now = performance.now()
            held.vel = -(event.clientY - held.lastY) / Math.max(1, now - held.lastT)
            held.lastY = event.clientY
            held.lastT = now
            node.scrollTop = held.top - dy
          }}
          onPointerUp={(event) => {
            const held = drag.current
            drag.current = null
            if (!held || held.id !== event.pointerId || !held.moved) return
            // A drag that ends on a number must not also tap it.
            suppressClickUntil.current = Date.now() + 350
            if (Math.abs(held.vel) > 0.08) fling(held.vel)
            else settleSnap()
          }}
          onPointerCancel={() => {
            drag.current = null
            settleSnap()
          }}
          onClickCapture={(event) => {
            if (Date.now() < suppressClickUntil.current) {
              event.preventDefault()
              event.stopPropagation()
            }
          }}
          onKeyDown={(event) => {
            const by = ({ ArrowUp: -1, ArrowDown: 1, PageUp: -pageBy, PageDown: pageBy } as Record<string, number>)[event.key]
            if (by) {
              event.preventDefault()
              step(by)
            }
            if (event.key === 'Home') {
              event.preventDefault()
              onPick(items[0]!)
            }
            if (event.key === 'End') {
              event.preventDefault()
              onPick(items[items.length - 1]!)
            }
          }}
        >
          {items.map((item) => (
            <button
              key={item}
              type="button"
              className="pl-wheel-item"
              aria-pressed={item === value}
              data-on={item === value || undefined}
              data-blocked={blocked?.(item) || undefined}
              disabled={blocked?.(item)}
              onClick={() => {
                mine.current = Date.now() + 900
                onPick(item)
              }}
            >
              {String(item).padStart(2, '0')}
            </button>
          ))}
        </div>
        {/* The chosen row is marked, not boxed: two hairlines and a terracotta tick at each end. */}
        <span className="pl-wheel-band" aria-hidden="true">
          <i />
          <i />
        </span>
      </div>
    </div>
  )
}

export type FlightTab = 'leave' | 'clock'

type Place = { lat: number; lon: number } | null

/**
 * The time itself: big beside its sun or moon, the common hours in one
 * segmented row, and two drums for the rest. Unset, it rests on a time without
 * choosing it, and only a pick writes one down.
 */
function ClockBoard({
  label,
  value,
  rest,
  least = 0,
  latest,
  city,
  date,
  onChange,
}: {
  label: string
  value: string
  /** Where the drums stand while nothing is chosen. */
  rest: string
  least?: number
  latest: number
  /** The city he flies to or from, so dawn and dusk are its own rather than a guess. */
  city: Place
  /** The day itself: the sun moves with the season. */
  date: string | null
  onChange: (clock: string) => void
}) {
  const st = useSt()
  const shown = value || rest
  const minutes = clockMinutes(shown)
  const lat = Number(city?.lat)
  const lon = Number(city?.lon)
  const wanted = (date ?? '').slice(0, 10)
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(wanted) ? wanted : new Date().toISOString().slice(0, 10)
  const times = Number.isFinite(lat) && Number.isFinite(lon) ? sunTimes(lat, lon, iso) : FALLBACK_LIGHT
  const hour = Math.floor(minutes / 60)
  const minute = minutes % 60
  const pick = (h: number, m: number) => onChange(minutesClock(Math.min(latest, Math.max(least, h * 60 + m))))

  return (
    <>
      <div className="pl-clock-face">
        <SunMoon sun={sunShare(shown, times.sunrise, times.sunset)} />
        <b key={shown} dir="ltr" data-unset={!value || undefined}>{shown}</b>
      </div>
      <div className="pl-clock-presets" role="group" aria-label={label}>
        {PRESETS.map((preset) => {
          const on = Boolean(value) && preset.hour === hour && minute === 0
          return (
            <button key={preset.hour} type="button" aria-pressed={on} data-on={on || undefined} disabled={preset.hour * 60 < least} onClick={() => pick(preset.hour, 0)}>
              <small>{st(preset.label)}</small>
              <b dir="ltr">{String(preset.hour).padStart(2, '0')}:00</b>
            </button>
          )
        })}
      </div>
      <div className="pl-clock-wheels" data-unset={!value || undefined} dir="ltr">
        <ClockWheel label={st('Hour')} items={HOURS} value={hour} pageBy={3} onPick={(h) => pick(h, minute)} blocked={(h) => h * 60 + 59 < least} />
        <span className="pl-clock-colon" aria-hidden="true">:</span>
        <ClockWheel label={st('Minutes')} items={MINUTES} value={minute} pageBy={5} onPick={(m) => pick(hour, m)} blocked={(m) => hour * 60 + m < least} />
      </div>
    </>
  )
}

/** Where the drums of the flight home stand until he picks a time. */
const LEAVE_REST = '12:00'

/**
 * Both flight times on one card, a tab each, in the order he flies: the arrival
 * first, then the flight home, which stays off until he switches it on or picks a time.
 */
export function FlightTimes({
  tab,
  onTab,
  onClose,
  leave,
  onLeave,
  clock,
  clockOn,
  onClock,
  city,
  home = city,
  from,
  to,
}: {
  /** The tab in front; null while the card is closed. */
  tab: FlightTab | null
  onTab: (tab: FlightTab) => void
  onClose: () => void
  /** Departure time, empty while unset. */
  leave: string
  onLeave: (clock: string) => void
  /** Arrival time. It always holds the time the plan assumes; `clockOn` says he chose it. */
  clock: string
  clockOn: boolean
  /** null clears the arrival time again. */
  onClock: (clock: string | null) => void
  city: Place
  /** The city he flies home from, when it is another one. */
  home?: Place
  /** The days he lands and leaves. */
  from: string | null
  to: string | null
}) {
  const st = useSt()
  const day = useDay()
  const id = useId()
  const tabs = useRef<HTMLDivElement>(null)
  // The card keeps its tab while it slides away.
  const [last, setLast] = useState<FlightTab>('clock')
  if (tab && tab !== last) setLast(tab)
  const now = tab ?? last
  const arriving = now === 'clock'
  const fullDay = (iso: string) => day(iso, { weekday: 'long', day: 'numeric', month: 'long' })
  // Landing today: what has gone by cannot be picked, in a preset or in a wheel.
  const least = from ? Math.min(LAST_MINUTE, earliestMinute(from)) : 0
  const options = [
    { key: 'clock' as const, label: st('Arrival time'), Icon: PlaneLanding, time: clockOn ? clock : '' },
    { key: 'leave' as const, label: st('Departure time'), Icon: PlaneTakeoff, time: leave },
  ]
  const label = arriving ? st('Arrival time') : st('Departure time')

  return (
    <Pop
      open={tab !== null}
      tall
      title={st('Flight times')}
      onClose={onClose}
      foot={
        <>
          {arriving && clockOn && (
            <button type="button" className="pl-clock-clear" onClick={() => onClock(null)}>
              {st('Clear')}
            </button>
          )}
          <button type="button" className="pl-cta pl-clock-done" onClick={onClose}>
            <span>{st('Done')}</span>
            <i aria-hidden="true"><Check size={18} /></i>
          </button>
        </>
      }
    >
      <div
        ref={tabs}
        className="pl-seg pl-clock-tabs"
        role="tablist"
        aria-label={st('Flight times')}
        style={{ '--n': 2, '--at': arriving ? 0 : 1 } as CSSProperties}
        onKeyDown={(event) => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
          event.preventDefault()
          const next: FlightTab = event.key === 'Home' ? 'clock' : event.key === 'End' ? 'leave' : arriving ? 'leave' : 'clock'
          onTab(next)
          tabs.current?.querySelector<HTMLElement>(`[data-tab='${next}']`)?.focus()
        }}
      >
        <span className="pl-seg-lens" aria-hidden="true">
          <i key={now} />
        </span>
        {options.map(({ key, label: text, Icon, time }) => (
          <button
            key={key}
            type="button"
            role="tab"
            id={`${id}-${key}`}
            data-tab={key}
            aria-selected={key === now}
            aria-controls={`${id}-panel`}
            tabIndex={key === now ? 0 : -1}
            onClick={() => onTab(key)}
          >
            <Icon size={18} aria-hidden="true" />
            <span>
              <small>{text}</small>
              {time || key === 'clock' ? <b dir="ltr" data-unset={!time || undefined}>{time || '--:--'}</b> : <b data-unset>{st('Optional')}</b>}
            </span>
          </button>
        ))}
      </div>
      <div key={now} className="pl-clock" role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${now}`}>
        {arriving ? (
          <p className="pl-clock-row">
            <span>
              <b>{from ? fullDay(from) : st('Arrival')}</b>
              <small>
                {least > 0 && `${st('Today, you can land from {time}.', { time: `\u2066${minutesClock(least)}\u2069` })} `}
                {st(clockOn ? HINTS[arrivalTimeOf(clock)] : 'Your landing time decides what fits on the first day.')}
              </small>
            </span>
          </p>
        ) : (
          <button type="button" className="pl-clock-row" role="switch" aria-checked={Boolean(leave)} aria-label={st('Departure time')} aria-describedby={`${id}-hint`} onClick={() => onLeave(leave ? '' : LEAVE_REST)}>
            <span>
              <b>{!leave ? st('Add departure time (optional)') : to ? fullDay(to) : st('Departure')}</b>
              <small id={`${id}-hint`}>{st('Your flight home.')}</small>
            </span>
            <i className="pl-clock-switch" aria-hidden="true" />
          </button>
        )}
        {arriving ? (
          <ClockBoard label={label} value={clockOn ? clock : ''} rest={clock} least={least} latest={LAST_MINUTE} city={city} date={from} onChange={onClock} />
        ) : (
          <ClockBoard label={label} value={leave} rest={LEAVE_REST} latest={23 * 60 + 59} city={home} date={to} onChange={onLeave} />
        )}
      </div>
    </Pop>
  )
}

/** The month itself: quick picks, arrows, and the days of the stay marked. Shared with the trip page. */
export function CalendarGrid({ value, nights, end, onPick, onQuick = onPick }: { value: string; nights: number; end?: string; onPick: (day: string) => void; onQuick?: (day: string) => void }) {
  const st = useSt()
  const day = useDay()
  const { locale } = useLanguage()
  const [today] = useState(() => moroccoToday())
  /** The first day that can still be chosen. */
  const [from] = useState(() => firstArrivalDay())
  const [month, setMonth] = useState(() => (isDay(value) && value >= from ? value : from).slice(0, 7))
  const canPrev = month > from.slice(0, 7)
  const canNext = month < addDaysIso(today, 730).slice(0, 7)
  // Which way the month grid slides in: set by the arrows, the quick picks and the swipe alike.
  const [slideDir, setSlideDir] = useState<'next' | 'prev'>('next')

  const shift = (by: number) => {
    if ((by < 0 && !canPrev) || (by > 0 && !canNext)) return
    setSlideDir(by > 0 ? 'next' : 'prev')
    const [y, m] = month.split('-').map(Number) as [number, number]
    setMonth(new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7))
  }
  // Swipe the grid sideways to change month; the content follows the finger, so in RTL the
  // directions mirror (swipe right = next month). Vertical movement stays a scroll: the grid
  // is touch-pan-y and a mostly-vertical drag never locks onto the swipe.
  const rtl = locale === 'ar'
  const [dragging, setDragging] = useState(false)
  const gridRef = useRef<HTMLDivElement>(null)
  const dragFrame = useRef(0)
  const dragPending = useRef(0)
  // The grid follows the finger straight in the DOM, once per frame, with no render per move.
  const setDragX = (x: number) => {
    dragPending.current = x
    if (dragFrame.current) return
    dragFrame.current = window.requestAnimationFrame(() => {
      dragFrame.current = 0
      if (gridRef.current) gridRef.current.style.transform = dragPending.current ? `translateX(${dragPending.current}px)` : ''
    })
  }
  const swipeRef = useRef<{ id: number; x: number; y: number; at: number; locked: boolean } | null>(null)
  const suppressClickUntil = useRef(0)
  const swipeHandlers = {
    onPointerDown: (event: React.PointerEvent) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return
      swipeRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, at: Date.now(), locked: false }
    },
    onPointerMove: (event: React.PointerEvent) => {
      const swipe = swipeRef.current
      if (!swipe || swipe.id !== event.pointerId) return
      const dx = event.clientX - swipe.x
      const dy = event.clientY - swipe.y
      if (!swipe.locked) {
        if (Math.abs(dy) > 12 && Math.abs(dy) >= Math.abs(dx)) {
          swipeRef.current = null // a scroll, not a swipe
          return
        }
        if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.2) return
        swipe.locked = true
        setDragging(true)
      }
      // Resistance at either end of the bookable months.
      const wantsNext = rtl ? dx > 0 : dx < 0
      const blocked = wantsNext ? !canNext : !canPrev
      setDragX(Math.max(-110, Math.min(110, blocked ? dx * 0.3 : dx)))
    },
    onPointerUp: (event: React.PointerEvent) => {
      const swipe = swipeRef.current
      swipeRef.current = null
      setDragging(false)
      setDragX(0)
      if (!swipe || swipe.id !== event.pointerId || !swipe.locked) return
      const dx = event.clientX - swipe.x
      const dy = event.clientY - swipe.y
      // A real swipe must not also tap the day under the finger.
      suppressClickUntil.current = Date.now() + 350
      const quick = Date.now() - swipe.at < 450 && Math.abs(dx) >= 28
      if ((Math.abs(dx) >= 48 || quick) && Math.abs(dx) > Math.abs(dy)) {
        shift((dx < 0) !== rtl ? 1 : -1)
      }
    },
    onPointerCancel: () => {
      swipeRef.current = null
      setDragging(false)
      setDragX(0)
    },
    onClickCapture: (event: React.MouseEvent) => {
      if (Date.now() < suppressClickUntil.current) {
        event.preventDefault()
        event.stopPropagation()
      }
    },
  }
  const first = `${month}-01`
  const blanks = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7
  const days = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate()
  const leave = value ? addDaysIso(value, nights) : ''
  // No explicit end (the trip page): the stay itself is the range. An empty end (the planner
  // pop) means the traveller has only tapped the arrival day so far.
  const rangeEnd = end === undefined ? leave : end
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
              onQuick(one.iso)
              setSlideDir(one.iso.slice(0, 7) >= month ? 'next' : 'prev')
              setMonth(one.iso.slice(0, 7))
            }}
          >
            {one.label}
          </button>
        ))}
      </div>
      <div className="pl-cal-head">
        <button type="button" className="pl-round" aria-label={st('Previous month')} disabled={!canPrev} onClick={() => shift(-1)}>
          <ChevronLeft size={19} className="pl-flip" aria-hidden="true" />
        </button>
        <b key={month} className="pl-cal-title" aria-live="polite">{day(first, { month: 'long', year: 'numeric' })}</b>
        <button type="button" className="pl-round" aria-label={st('Next month')} disabled={!canNext} onClick={() => shift(1)}>
          <ChevronRight size={19} className="pl-flip" aria-hidden="true" />
        </button>
      </div>
      {/* Swipe sideways anywhere on the grid to change month; vertical stays a scroll. */}
      <div {...swipeHandlers} className="pl-cal-swipe">
        <div className="pl-cal-week" aria-hidden="true">
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i} data-weekend={i >= 5 || undefined}>{day(addDaysIso('2024-01-01', i), { weekday: 'short' })}</span>
          ))}
        </div>
        <div
          ref={gridRef}
          key={month}
          data-dir={slideDir}
          data-dragging={dragging || undefined}
          className="pl-cal"
          onKeyDown={onKeyDown}
        >
          {Array.from({ length: blanks }, (_, i) => (
            <span key={`blank-${i}`} />
          ))}
          {Array.from({ length: days }, (_, i) => {
            const iso = `${month}-${String(i + 1).padStart(2, '0')}`
            // The stay runs from the arrival day to the day it ends; the days between are marked too.
            const part = iso === value ? 'start' : rangeEnd && iso === rangeEnd ? 'end' : rangeEnd && value && iso > value && iso < rangeEnd ? 'mid' : undefined
            const inRange = Boolean(part && rangeEnd && rangeEnd !== value)
            const col = (blanks + i) % 7
            return (
              <button
                key={iso}
                type="button"
                data-day={iso}
                data-part={part}
                data-single={(part === 'start' && !inRange) || undefined}
                data-band-start={(inRange && (part === 'start' || col === 0 || i === 0)) || undefined}
                data-band-end={(inRange && (part === 'end' || col === 6 || i === days - 1)) || undefined}
                data-weekend={col >= 5 || undefined}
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
      </div>
    </>
  )
}

/** How many nights between two days. */
const nightsBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000)

/** The stay: the day it starts and the day it ends. Nothing changes until Confirm, so a slip of the finger costs nothing. */
export function CalendarPop({ open, value, nights, onClose, onConfirm }: { open: boolean; value: string; nights: number; onClose: () => void; onConfirm: (day: string, nights: number) => void }) {
  const st = useSt()
  const day = useDay()
  const nightsText = useNights()
  const [pick, setPick] = useState('')
  const [pickEnd, setPickEnd] = useState('')
  const [round, setRound] = useState(0)
  useEffect(() => {
    if (!open) return
    const start = isDay(value) && value >= firstArrivalDay() ? value : ''
    setPick(start)
    setPickEnd(start ? addDaysIso(start, nights) : '')
    setRound((n) => n + 1)
  }, [open, value, nights])
  const chosen = pick && pickEnd ? nightsBetween(pick, pickEnd) : 0

  /** A shortcut is always about the arrival: the day he leaves is asked after it. */
  const arrive = (iso: string) => {
    setPick(iso)
    setPickEnd('')
  }
  /** First tap starts the stay, second tap ends it, a tap before the start begins again. */
  const choose = (iso: string) => {
    if (!pick || pickEnd) {
      setPick(iso)
      setPickEnd('')
      return
    }
    if (iso > pick) {
      setPickEnd(iso)
      return
    }
    setPick(iso)
    setPickEnd('')
  }

  return (
    <Pop
      open={open}
      title={st('When do you arrive and leave?')}
      onClose={onClose}
      foot={
        <>
          <p className="pl-cal-sum" aria-live="polite">
            {pick ? (
              <>
                <b>{pickEnd ? `${day(pick)} → ${day(pickEnd)}` : `${day(pick)} →`}</b>
                {chosen > 0 ? <span>{nightsText(chosen)}</span> : <span data-ask>{st('Choose your departure day')}</span>}
              </>
            ) : (
              <span>{st('Choose your arrival and departure days.')}</span>
            )}
          </p>
          <button type="button" className="pl-cta pl-cta--plain" disabled={chosen < 1} onClick={() => onConfirm(pick, chosen)}>
            {st('Confirm')}
          </button>
        </>
      }
    >
      {/* A fresh month each time it opens. */}
      <CalendarGrid key={round} value={pick} end={pickEnd} nights={nights} onPick={choose} onQuick={arrive} />
    </Pop>
  )
}
