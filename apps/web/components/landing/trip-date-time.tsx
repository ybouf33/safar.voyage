'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Clock, Moon, Sun, Sunrise, Sunset, X } from 'lucide-react'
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
    'flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#1e2139] shadow-[0_4px_12px_-6px_rgba(30,33,57,0.35)] ring-1 ring-[#f1e6dd] transition-all hover:text-[#ea580c] active:scale-90 disabled:pointer-events-none disabled:opacity-30'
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
  const goToMonth = (iso: string) => setMonth(`${iso.slice(0, 7)}-01`)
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
        <button type="button" className={arrow} disabled={!canGoBack} aria-label={st('Previous month')} onClick={() => setMonth(isoOf(year, monthIndex - 1, 1))}>
          <ChevronLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
        </button>
        <p key={month} aria-live="polite" className="tw-rail-label font-serif text-[18px] font-bold capitalize text-[#1e2139]">
          {format(month, { month: 'long', year: 'numeric' })}
        </p>
        <button type="button" className={arrow} aria-label={st('Next month')} onClick={() => setMonth(isoOf(year, monthIndex + 1, 1))}>
          <ChevronRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
        </button>
      </div>
      <div className="mt-3 grid grid-cols-7 text-center">
        {/* 1 January 2024 is a Monday */}
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} className={cn('pb-1.5 text-[10.5px] font-bold uppercase tracking-wider', i >= 5 ? 'text-[#ea580c]/70' : 'text-[#9ca3af]')} aria-hidden="true">
            {format(isoOf(2024, 0, 1 + i), { weekday: 'narrow' })}
          </span>
        ))}
      </div>
      <div key={month} className="tw-step grid grid-cols-7 gap-y-1 text-center">
        {Array.from({ length: total }, (_, i) => {
          const day = isoOf(year, monthIndex, i + 1)
          const past = min !== '' && day < min
          const start = pickedValid && day === picked
          const last = pickedValid && day === pickedEnd
          const inside = pickedValid && day > picked && day < pickedEnd
          const isToday = day === today()
          return (
            <span
              key={day}
              style={i === 0 ? { gridColumnStart: blanks + 1 } : undefined}
              className={cn(
                'relative',
                (inside || (start && pickedEnd !== picked) || last) && 'bg-[#fff1e6]',
                start && 'rounded-s-full',
                last && 'rounded-e-full',
              )}
            >
              <button
                type="button"
                disabled={past}
                aria-pressed={start}
                aria-label={format(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                onClick={() => pick(day)}
                className={cn(
                  'relative mx-auto flex h-10 w-10 flex-col items-center justify-center rounded-full text-[14px] font-semibold tabular-nums transition-all duration-200 active:scale-90',
                  past && 'cursor-not-allowed text-[#d6d8de] line-through decoration-[#e5e7eb]',
                  start && 'bg-gradient-to-b from-[#fb923c] to-[#ea580c] font-bold text-white shadow-[0_8px_18px_-8px_rgba(234,88,12,0.9)]',
                  last && 'bg-[#1e2139] font-bold text-white',
                  inside && 'text-[#9a3412]',
                  !past && !start && !last && !inside && 'text-[#1e2139] hover:bg-[#fff1e6] hover:text-[#c2410c]',
                )}
              >
                {i + 1}
                {isToday && !start && !last && <span className="absolute bottom-1 h-1 w-1 rounded-full bg-[#f97316]" aria-hidden="true" />}
              </button>
            </span>
          )
        })}
      </div>
      {/* Legend: the stay is painted from the landing day to the day you leave. */}
      <div className="mt-3 flex items-center justify-center gap-4 text-[11px] font-semibold text-[#6b7280]">
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#f97316]" />{st('Arrival')}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-5 rounded-full bg-[#fff1e6] ring-1 ring-[#fde0c8]" />{st('{n} nights', { n: nights })}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#1e2139]" />{st('Departure')}</span>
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
              draft === q.day ? 'bg-[#1e2139] text-white' : 'bg-[#fff1e6] text-[#c2410c]',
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
            <p className="text-[11px] text-[#6b7280]">{st('{n} nights', { n: nights })}</p>
          </>
        ) : (
          <p className="text-[13px] font-semibold text-[#6b7280]">{st('Choose a date')}</p>
        )}
      </div>
      <button
        type="button"
        disabled={!pickedValid}
        onClick={() => {
          onChange(draft)
          setOpen(false)
        }}
        className="h-11 shrink-0 rounded-full bg-gradient-to-b from-[#fb923c] to-[#ea580c] px-6 text-[13px] font-bold text-white shadow-[0_10px_20px_-12px_rgba(234,88,12,0.9)] transition-all active:scale-95 disabled:opacity-40"
      >
        {st('Confirm')}
      </button>
    </div>
  )

  return (
    <div ref={rootRef} className={cn('relative rounded-[18px] border bg-[#fffdfb] transition-colors', open ? 'border-[#f97316]' : 'border-[#f0e4da] hover:border-[#f7c7a4]')}>
      <button id={id} type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-14 w-full items-center gap-3 rounded-[18px] px-3 text-start">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f97316] text-white"><CalendarDays className="h-[18px] w-[18px]" aria-hidden="true" /></span>
        <span className="min-w-0 flex-1 py-2">
          <span className={cn('block text-[14px] font-bold', !valid && 'text-[#6b7280]')}>{valid ? format(value, { weekday: 'long', day: 'numeric', month: 'long' }) : st('Choose a date')}</span>
          {valid && <span className="block text-[12px] text-[#6b7280]">→ {format(end, { weekday: 'long', day: 'numeric', month: 'long' })}</span>}
        </span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-[#6b7280] transition-transform duration-300', open && 'rotate-180')} aria-hidden="true" />
      </button>

      {open && first && (phone && typeof document !== 'undefined' ? createPortal(
        <div className="vv-panel pp-backdrop fixed inset-0 z-[70] flex items-end justify-center bg-[#0f1424]/45 backdrop-blur-[2px]" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={st('Arrival day')}
            onClick={(event) => event.stopPropagation()}
            className="pp-sheet w-full max-w-md overflow-hidden rounded-t-[30px] bg-white pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-24px_50px_-24px_rgba(30,33,57,0.5)]"
          >
            <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-[#e7dcd3]" aria-hidden="true" />
            <div className="flex items-start justify-between px-4 pt-2">
              <div>
                <p className="font-serif text-[20px] font-bold leading-tight text-[#1e2139]">{st('Arrival day')}</p>
                <p className="text-[12px] text-[#6b7280]">{st('When does your trip start?')}</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label={st('Close')} className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f6f1ec] text-[#1e2139]">
                <X className="h-4 w-4" aria-hidden="true" />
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
          aria-label={st('Arrival day')}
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

const pad = (value: number) => String(value).padStart(2, '0')

/** Landing time on a 24-hour clock, in steps of five minutes. */
const DAYPARTS = [
  { label: 'Morning', clock: '09:00', Icon: Sunrise },
  { label: 'Afternoon', clock: '14:00', Icon: Sun },
  { label: 'Evening', clock: '19:00', Icon: Sunset },
  { label: 'Night', clock: '23:00', Icon: Moon },
] as const

function daypartOf(hour: number) {
  return hour < 6 ? DAYPARTS[3] : hour < 12 ? DAYPARTS[0] : hour < 18 ? DAYPARTS[1] : hour < 21 ? DAYPARTS[2] : DAYPARTS[3]
}

/** One scrolling column of values (hours or minutes), centred on the chosen one. */
function TimeColumn({ label, values, value, onPick }: { label: string; values: string[]; value: string; onPick: (v: string) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const box = ref.current
    const on = box?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (box && on) box.scrollTo({ top: on.offsetTop - box.clientHeight / 2 + on.offsetHeight / 2, behavior: 'smooth' })
  }, [value])
  return (
    <div className="min-w-0 flex-1">
      <p className="mb-1 text-center text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#9ca3af]">{label}</p>
      <div
        ref={ref}
        role="listbox"
        aria-label={label}
        className="relative h-[152px] snap-y snap-mandatory overflow-y-auto overscroll-contain rounded-[18px] bg-[#fff7f1] py-[56px] [mask-image:linear-gradient(transparent,#000_30%,#000_70%,transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {values.map((v) => {
          const on = v === value
          return (
            <button
              key={v}
              type="button"
              role="option"
              aria-selected={on}
              onClick={() => onPick(v)}
              className={cn(
                'mx-auto flex h-10 w-[72%] snap-center items-center justify-center rounded-xl text-[18px] font-bold tabular-nums transition-all duration-200',
                on ? 'scale-105 bg-[#f97316] text-white shadow-[0_10px_20px_-10px_rgba(234,88,12,0.9)]' : 'text-[#6b7280] hover:text-[#1e2139]',
              )}
            >
              {v}
            </button>
          )
        })}
      </div>
    </div>
  )
}

const HOURS = Array.from({ length: 24 }, (_, i) => pad(i))
const MINUTES = Array.from({ length: 12 }, (_, i) => pad(i * 5))

export function ArrivalTimeField({ value, onChange }: { value: string; onChange: (clock: string) => void }) {
  const st = useSt()
  const [open, setOpen] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  // Opening inside the scrolling sheet: bring the whole picker into view once it has grown.
  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => boxRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 320)
    return () => window.clearTimeout(timer)
  }, [open])
  const [hour, minute] = value.split(':') as [string, string]
  const part = daypartOf(Number(hour))
  const PartIcon = part.Icon
  return (
    <div ref={boxRef} className="rounded-[18px] border border-[#f0e4da] bg-[#fffdfb] transition-colors focus-within:border-[#f97316] data-[open=true]:border-[#f97316]" data-open={open}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`${st('When do you land?')} ${value}`}
        className="flex min-h-[56px] w-full items-center gap-3 px-3 text-start"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f97316] text-white">
          <Clock className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
        <span dir="ltr" className="text-[20px] font-extrabold tabular-nums tracking-tight text-[#1e2139]">{value}</span>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#fff1e6] px-2.5 py-1 text-[11.5px] font-bold text-[#c2410c]">
          <PartIcon className="h-3.5 w-3.5" aria-hidden="true" />
          {st(part.label)}
        </span>
        <ChevronDown className={cn('ms-auto h-4 w-4 shrink-0 text-[#6b7280] transition-transform duration-300', open && 'rotate-180')} aria-hidden="true" />
      </button>

      <div className={cn('grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]', open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
        <div className="overflow-hidden">
          <div className="border-t border-[#f3e7de] px-3 pb-3 pt-2.5">
            {/* Quick picks: most travellers only know roughly when they land. */}
            <div className="grid grid-cols-4 gap-1.5">
              {DAYPARTS.map(({ label, clock, Icon }) => {
                const on = part.label === label
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => onChange(clock)}
                    aria-pressed={on}
                    className={cn(
                      'flex flex-col items-center gap-0.5 rounded-[18px] py-2 text-[11px] font-bold transition-all',
                      on ? 'bg-[#1e2139] text-white' : 'bg-[#fff7f1] text-[#6b7280] hover:text-[#1e2139]',
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {st(label)}
                  </button>
                )
              })}
            </div>
            <div dir="ltr" className="mt-2.5 flex items-center gap-2">
              <TimeColumn label={st('Hour')} values={HOURS} value={hour} onPick={(h) => onChange(`${h}:${minute}`)} />
              <span className="mt-5 text-[22px] font-extrabold text-[#1e2139]" aria-hidden="true">:</span>
              <TimeColumn label={st('Minutes')} values={MINUTES} value={MINUTES.includes(minute) ? minute : '00'} onPick={(m) => onChange(`${hour}:${m}`)} />
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="mt-2.5 h-10 w-full rounded-full bg-gradient-to-b from-[#fb923c] to-[#ea580c] text-[13px] font-bold text-white shadow-[0_10px_20px_-12px_rgba(234,88,12,0.9)] active:scale-[0.98]"
            >
              {st('Done')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
