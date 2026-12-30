'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react'
import { addDaysIso } from '@safar/shared'
import { cn } from '@/lib/utils'
import { useSt } from './start-i18n'
import { useVisualViewport } from './use-visual-viewport'

const isoOf = (year: number, month: number, day: number) => new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10)
/** Today in the traveller's own calendar, as YYYY-MM-DD. */
const today = () => {
  const now = new Date()
  return isoOf(now.getFullYear(), now.getMonth(), now.getDate())
}
const utc = (iso: string) => new Date(`${iso}T00:00:00Z`)

/** Start-date picker: a field that opens a month grid and paints the whole stay (first day to last). */
export function TripCalendar({
  id,
  value,
  nights,
  min,
  locale,
  onChange,
}: {
  id: string
  value: string
  nights: number
  min: string
  locale: string
  onChange: (iso: string) => void
}) {
  const st = useSt()
  const intl = locale === 'ar' ? 'ar-MA' : locale
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(value)
  const [open, setOpen] = useState(false)
  // A phone gets the grid as a popup over the step, closed until the field is tapped; a
  // desktop keeps the grid under the field, open until a date is chosen.
  const [phone, setPhone] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 639px)').matches,
  )
  useVisualViewport()
  useEffect(() => {
    const query = window.matchMedia('(max-width: 639px)')
    const apply = () => setPhone(query.matches)
    apply()
    query.addEventListener('change', apply)
    return () => query.removeEventListener('change', apply)
  }, [])
  // First day of the visible month; empty until the browser date is known.
  const [month, setMonth] = useState('')
  useEffect(() => {
    if (month === '' && (valid || min)) setMonth(`${(valid ? value : min).slice(0, 7)}-01`)
  }, [month, valid, value, min])

  const end = valid ? addDaysIso(value, nights) : ''
  const first = month ? utc(month) : null
  const year = first?.getUTCFullYear() ?? 0
  const monthIndex = first?.getUTCMonth() ?? 0
  const blanks = first ? (first.getUTCDay() + 6) % 7 : 0
  const total = first ? new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate() : 0
  const format = (iso: string, options: Intl.DateTimeFormatOptions) => utc(iso).toLocaleDateString(intl, { ...options, timeZone: 'UTC' })
  const canGoBack = month !== '' && month.slice(0, 7) > min.slice(0, 7)
  const arrow =
    'flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#1e2139] shadow-[0_4px_12px_-6px_rgba(30,33,57,0.35)] ring-1 ring-[#f1e6dd] transition-all hover:text-safar-orangeInk active:scale-90 disabled:pointer-events-none disabled:opacity-30'
  // On a phone the day is only a draft until "Confirm": the traveller sees the whole stay first.
  const [draft, setDraft] = useState(value)
  useEffect(() => {
    if (open) setDraft(value)
  }, [open, value])
  const picked = draft
  const pickedValid = /^\d{4}-\d{2}-\d{2}$/.test(picked)
  const pickedEnd = pickedValid ? addDaysIso(picked, nights) : ''
  // The day is only a draft until "Confirm": the traveller sees the whole stay first.
  const pick = (day: string) => setDraft(day)
  // Desktop: the pop-over closes on a click outside it or on Escape.
  const rootRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open || phone) return
    const onDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, phone])
  // Which way the month grid slides in: set by the arrows, the quick picks and the swipe alike.
  const [slideDir, setSlideDir] = useState<'next' | 'prev'>('next')
  const shiftMonth = (delta: 1 | -1) => {
    if (delta === -1 && !canGoBack) return
    setSlideDir(delta === 1 ? 'next' : 'prev')
    setMonth(isoOf(year, monthIndex + delta, 1))
  }
  const goToMonth = (iso: string) => {
    setSlideDir(iso.slice(0, 7) >= month.slice(0, 7) ? 'next' : 'prev')
    setMonth(`${iso.slice(0, 7)}-01`)
  }
  // Swipe the grid sideways to change month; the content follows the finger, so in RTL the
  // directions mirror (swipe right = next month). Vertical movement stays a scroll: the grid
  // is touch-pan-y and a mostly-vertical drag never locks onto the swipe.
  const rtl = locale === 'ar'
  const [dragX, setDragX] = useState(0)
  const [dragging, setDragging] = useState(false)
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
      // Resistance at the first month: there is nowhere earlier to swipe to.
      const wantsPrev = rtl ? dx < 0 : dx > 0
      const eased = wantsPrev && !canGoBack ? dx * 0.3 : dx
      setDragX(Math.max(-110, Math.min(110, eased)))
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
        shiftMonth((dx < 0) !== rtl ? 1 : -1)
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
  const quick = min
    ? [
        { label: 'Tomorrow', day: addDaysIso(min, min > today() ? 0 : 1) },
        { label: 'In a week', day: addDaysIso(today(), 7) },
        { label: 'In a month', day: addDaysIso(today(), 30) },
      ].filter((q) => q.day >= min)
    : []

  const grid = (
    <div className="p-3 sm:px-4">
      <div className="flex items-center justify-between gap-2">
        <button type="button" className={arrow} disabled={!canGoBack} aria-label={st('Previous month')} onClick={() => shiftMonth(-1)}>
          <ChevronLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
        </button>
        <p key={month} aria-live="polite" className="tw-rail-label font-serif text-[18px] font-bold capitalize text-[#1e2139]">
          {format(month, { month: 'long', year: 'numeric' })}
        </p>
        <button type="button" className={arrow} aria-label={st('Next month')} onClick={() => shiftMonth(1)}>
          <ChevronRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
        </button>
      </div>
      {/* Swipe sideways anywhere on the grid to change month; vertical stays a scroll. */}
      <div {...swipeHandlers} className="touch-pan-y select-none overflow-hidden">
        <div className="mt-3 grid grid-cols-7 text-center">
          {/* 1 January 2024 is a Monday */}
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i} className={cn('pb-1.5 text-[12px] font-bold uppercase tracking-wider', i >= 5 ? 'text-safar-orangeInk/70' : 'text-[#9ca3af]')} aria-hidden="true">
              {format(isoOf(2024, 0, 1 + i), { weekday: 'narrow' })}
            </span>
          ))}
        </div>
        <div
          key={month}
          data-dir={slideDir}
          style={{ transform: dragX ? `translateX(${dragX}px)` : undefined }}
          className={cn('tw-cal-month grid grid-cols-7 text-center', !dragging && 'transition-transform duration-300 ease-out')}
        >
          {Array.from({ length: total }, (_, i) => {
            const day = isoOf(year, monthIndex, i + 1)
            const past = min !== '' && day < min
            const start = pickedValid && day === picked
            const last = pickedValid && day === pickedEnd
            const inside = pickedValid && day > picked && day < pickedEnd
            const single = start && pickedEnd === picked
            const inRange = pickedValid && pickedEnd !== picked && day >= picked && day <= pickedEnd
            const col = (blanks + i) % 7
            const weekend = col >= 5
            // The band is one continuous ribbon: square where it runs through a row, rounded
            // only where the stay starts/ends or the ribbon breaks at a row or month edge.
            const bandStart = inRange && (start || col === 0 || i === 0)
            const bandEnd = inRange && (last || col === 6 || i === total - 1)
            const isToday = day === today()
            return (
              <span
                key={day}
                style={i === 0 ? { gridColumnStart: blanks + 1 } : undefined}
                className="relative flex h-11 items-center justify-center"
              >
                {inRange && (
                  <span
                    aria-hidden="true"
                    className={cn(
                      'absolute inset-x-0 inset-y-[3px] bg-gradient-to-b from-[#ffead9] to-[#fff1e6] ring-1 ring-inset ring-[#fde0c8]/70',
                      bandStart && 'rounded-s-full',
                      bandEnd && 'rounded-e-full',
                    )}
                  />
                )}
                <button
                  type="button"
                  disabled={past}
                  aria-pressed={start}
                  aria-label={format(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                  onClick={() => pick(day)}
                  className={cn(
                    'relative flex h-10 w-10 flex-col items-center justify-center rounded-full text-[14px] font-semibold tabular-nums outline-none transition-all duration-200 focus-visible:ring-2 focus-visible:ring-safar-orange focus-visible:ring-offset-1 active:scale-90',
                    past && 'cursor-not-allowed font-medium text-[#cfd2da]',
                    start && 'scale-[1.06] bg-safar-orange font-extrabold text-white shadow-[0_10px_20px_-8px_rgba(168,67,26,0.95)] ring-2 ring-white',
                    single && 'ring-4 ring-[#ffe0c7]',
                    last && !start && 'scale-[1.06] bg-[#1e2139] font-extrabold text-white shadow-[0_10px_20px_-10px_rgba(30,33,57,0.9)] ring-2 ring-white',
                    inside && 'font-bold text-safar-orangeInk hover:bg-white/70',
                    !past && !start && !last && !inside && (weekend ? 'text-[#b0795a] hover:bg-[#fff1e6] hover:text-safar-orangeInk' : 'text-[#1e2139] hover:bg-[#fff1e6] hover:text-safar-orangeInk'),
                  )}
                >
                  {i + 1}
                  {isToday && (
                    <span
                      className={cn('absolute bottom-[5px] h-1 w-1 rounded-full', start || last ? 'bg-white' : 'bg-safar-orange')}
                      aria-hidden="true"
                    />
                  )}
                </button>
              </span>
            )
          })}
        </div>
      </div>
      {/* Legend: the stay is painted from the landing day to the day you leave. */}
      <div className="mt-3 flex items-center justify-center gap-4 text-[12px] font-semibold text-[#6b7280]">
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-safar-orange ring-2 ring-[#ffe0c7]" />{st('Arrival')}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-6 rounded-full bg-gradient-to-b from-[#ffead9] to-[#fff1e6] ring-1 ring-inset ring-[#fde0c8]" />{st('{n} nights', { n: nights })}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-[#1e2139]" />{st('Departure')}</span>
      </div>
    </div>
  )

  const quickPicks = (
    <>
    {quick.length > 0 && (
      <div className="flex gap-2 overflow-x-auto px-4 pt-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {quick.map((q) => (
          <button
            key={q.label}
            type="button"
            onClick={() => {
              setDraft(q.day)
              goToMonth(q.day)
            }}
            className={cn(
              'h-8 shrink-0 rounded-full px-3.5 text-[12px] font-bold transition-all active:scale-95',
              draft === q.day ? 'bg-[#1e2139] text-white' : 'bg-[#fff1e6] text-safar-orangeInk',
            )}
          >
            {st(q.label)}
          </button>
        ))}
      </div>
    )}
    </>
  )

  const confirmBar = (
    <div className="mx-3 flex items-center gap-3 rounded-[18px] bg-[#fff7f1] p-2 ps-4">
      <div className="min-w-0 flex-1">
        {pickedValid ? (
          <>
            <p className="truncate text-[13px] font-bold text-[#1e2139]">
              {format(picked, { weekday: 'short', day: 'numeric', month: 'short' })} → {format(pickedEnd, { weekday: 'short', day: 'numeric', month: 'short' })}
            </p>
            <p className="text-[12px] text-[#6b7280]">{st('{n} nights', { n: nights })}</p>
          </>
        ) : (
          <p className="text-[13px] font-semibold text-[#6b7280]">{st('Choose your dates')}</p>
        )}
      </div>
      <button
        type="button"
        disabled={!pickedValid}
        onClick={() => {
          onChange(draft)
          setOpen(false)
        }}
        className="h-11 shrink-0 rounded-full px-6 text-[13px] font-bold text-white shadow-[0_10px_20px_-12px_rgba(168,67,26,0.9)] transition-all active:scale-95 disabled:opacity-40 bg-safar-orange"
      >
        {st('Confirm')}
      </button>
    </div>
  )

  return (
    <div ref={rootRef} className={cn('relative rounded-[18px] border bg-[#fffdfb] transition-colors', open ? 'border-safar-orange' : 'border-[#f0e4da] hover:border-[#f7c7a4]')}>
      <button id={id} type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-14 w-full items-center gap-3 rounded-[18px] px-3 text-start">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#fff1e6] text-safar-orange"><CalendarDays className="h-5 w-5" aria-hidden="true" /></span>
        <span className="min-w-0 flex-1 py-2">
          <span className={cn('block text-[15px] font-extrabold leading-tight text-[#1e2139] sm:text-[16px]', !valid && 'text-[#6b7280]')}>{valid ? format(value, { weekday: 'long', day: 'numeric', month: 'long' }) : st('Choose your dates')}</span>
          {valid && <span className="mt-0.5 block text-[13px] leading-tight text-[#6b7280]">→ {format(end, { weekday: 'long', day: 'numeric', month: 'long' })}</span>}
        </span>
        <ChevronDown className={cn('h-5 w-5 shrink-0 text-[#1e2139] transition-transform duration-300', open && 'rotate-180')} aria-hidden="true" />
      </button>

      {open && first && (phone && typeof document !== 'undefined' ? createPortal(
        <div className="vv-panel pp-backdrop fixed inset-0 z-[70] flex items-end justify-center bg-[#0f1424]/45 backdrop-blur-[2px]" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={st('Arrival & departure')}
            onClick={(event) => event.stopPropagation()}
            className="pp-sheet w-full max-w-md overflow-hidden rounded-t-[30px] bg-white pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-24px_50px_-24px_rgba(30,33,57,0.5)]"
          >
            <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-[#e7dcd3]" aria-hidden="true" />
            <div className="flex items-start justify-between px-4 pt-2">
              <div>
                <p className="font-serif text-[20px] font-bold leading-tight text-[#1e2139]">{st('Arrival & departure')}</p>
                <p className="text-[12px] text-[#6b7280]">{st('When does your trip start?')}</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label={st('Close')} className="flex h-11 w-11 items-center justify-center rounded-full">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f6f1ec] text-[#1e2139]">
                  <X className="h-4 w-4" aria-hidden="true" />
                </span>
              </button>
            </div>
            {quickPicks}
            {grid}
            {confirmBar}
          </div>
        </div>,
        document.body,
      ) : (
        <div
          role="dialog"
          aria-label={st('Arrival & departure')}
          className="tw-cal-pop absolute inset-x-0 top-[calc(100%+8px)] z-[60] overflow-hidden rounded-[22px] border border-[#f3e7de] bg-white pb-3 shadow-[0_30px_70px_-28px_rgba(30,33,57,0.55)]"
        >
          {quickPicks}
          {grid}
          {confirmBar}
        </div>
      ))}
    </div>
  )
}

/** The part of the day the planner actually uses: morning, afternoon or evening. */
function slotOf(clock: string): 'morning' | 'afternoon' | 'evening' {
  const hour = Number(clock.slice(0, 2))
  return hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'
}

/**
 * Landing time: one row, the same geometry as the arrival row above it. The row says the time
 * and opens the one control that sets it, the browser's own time picker, so there is nothing to
 * invent and nothing to fake. The four parts of the day are gone; the part of the day is read
 * from the clock by slotOf, exactly as the planner reads it with arrivalTimeOf, so the line
 * under the row still says what the time changes.
 */
export function ArrivalTimeField({
  value,
  onChange,
  locale,
}: {
  value: string
  onChange: (clock: string) => void
  locale?: string
}) {
  const st = useSt()
  const [open, setOpen] = useState(false)
  const intl = locale === 'ar' ? 'ar-MA' : locale
  const valid = /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
  const shown = valid
    ? new Date(`1970-01-01T${value}:00Z`).toLocaleTimeString(intl, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' })
    : value
  const slot = slotOf(value)
  const effect =
    slot === 'morning'
      ? st('We plan one activity on your arrival day.')
      : slot === 'afternoon'
        ? st('Your arrival day stays free until the evening.')
        : st('Your plan starts the morning after you land.')
  return (
    <div className={cn('rounded-[18px] border bg-white transition-colors', open ? 'border-safar-orange' : 'border-[#f0e4da] hover:border-[#f7c7a4]')}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-14 w-full items-center gap-3 rounded-[18px] px-3 text-start"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-[#fff1e6] text-safar-orange">
          <Clock className="h-5 w-5" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1 py-2">
          <span className="block text-[15px] font-extrabold leading-tight text-[#1e2139] sm:text-[16px]">{shown}</span>
        </span>
        <ChevronDown className={cn('h-5 w-5 shrink-0 text-[#1e2139] transition-transform duration-300', open && 'rotate-180')} aria-hidden="true" />
      </button>
      {open && (
        <div className="px-3">
          <input
            id="tw-arrival-time"
            type="time"
            step={900}
            dir="ltr"
            aria-label={st('Landing time')}
            value={value}
            onChange={(event) => {
              const next = event.target.value
              if (/^([01]\d|2[0-3]):[0-5]\d$/.test(next)) onChange(next)
            }}
            className="h-11 w-full rounded-[14px] border border-[#f0e4da] bg-white px-3 text-[16px] font-extrabold tabular-nums text-[#1e2139] outline-none transition focus:border-safar-orange"
          />
        </div>
      )}
      <p className="px-3 pb-3 pt-2 text-[12px] leading-snug text-[#6b7280]">{effect}</p>
    </div>
  )
}
