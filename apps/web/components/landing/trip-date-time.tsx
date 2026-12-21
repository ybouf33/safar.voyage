'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Clock, Moon, Sun, Sunrise, Sunset } from 'lucide-react'
import { addDaysIso } from '@safar/shared'
import { cn } from '@/lib/utils'
import { useSt } from './start-i18n'
import { useVisualViewport } from './use-visual-viewport'

const isoOf = (year: number, month: number, day: number) => new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10)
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
  useEffect(() => {
    if (!phone && !valid) setOpen(true)
  }, [phone, valid])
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
  const arrow = 'flex h-10 w-10 items-center justify-center rounded-full text-[#ea580c] transition-colors hover:bg-[#fff1e6] disabled:pointer-events-none disabled:opacity-30'

  const grid = (
    <div className={cn('tw-step p-3 sm:px-4', !phone && 'border-t border-[#f3e7de]')}>
        <div className="flex items-center justify-between">
          <button type="button" className={arrow} disabled={!canGoBack} aria-label={st('Previous month')} onClick={() => setMonth(isoOf(year, monthIndex - 1, 1))}>
            <ChevronLeft className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
          </button>
          <p aria-live="polite" className="font-serif text-[17px] font-bold capitalize">{format(month, { month: 'long', year: 'numeric' })}</p>
          <button type="button" className={arrow} aria-label={st('Next month')} onClick={() => setMonth(isoOf(year, monthIndex + 1, 1))}>
            <ChevronRight className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
          </button>
        </div>
        <div className="mt-2 grid grid-cols-7 gap-y-1 text-center">
          {/* 1 January 2024 is a Monday */}
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i} className="pb-1 text-[11.5px] font-semibold text-[#6b7280]" aria-hidden="true">{format(isoOf(2024, 0, 1 + i), { weekday: 'short' })}</span>
          ))}
          {Array.from({ length: total }, (_, i) => {
            const day = isoOf(year, monthIndex, i + 1)
            const edge = valid && (day === value || day === end)
            const inside = valid && day >= value && day <= end
            return (
              <span
                key={day}
                style={i === 0 ? { gridColumnStart: blanks + 1 } : undefined}
                className={cn(inside && 'bg-[#ffe9d9]', valid && day === value && 'rounded-s-full', valid && day === end && 'rounded-e-full')}
              >
                <button
                  type="button"
                  disabled={min !== '' && day < min}
                  aria-pressed={day === value}
                  aria-label={format(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                  onClick={() => {
                    onChange(day)
                    setOpen(false)
                  }}
                  className={cn(
                    'mx-auto flex h-10 w-10 items-center justify-center rounded-full text-[14px] font-semibold tabular-nums transition-colors disabled:cursor-not-allowed disabled:text-[#c3c6d0]',
                    edge ? 'bg-[#ea580c] text-white' : inside ? 'text-[#9a3412] hover:bg-white' : 'enabled:hover:bg-[#fff1e6] enabled:hover:text-[#c2410c]',
                  )}
                >
                  {i + 1}
                </button>
              </span>
            )
          })}
        </div>
    </div>
  )

  return (
    <div className={cn('rounded-2xl border bg-[#fffdfb] transition-colors', open ? 'border-[#f97316]' : 'border-[#f0e4da] hover:border-[#f7c7a4]')}>
      <button id={id} type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-14 w-full items-center gap-3 rounded-2xl px-3 text-start">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f97316] text-white"><CalendarDays className="h-[18px] w-[18px]" aria-hidden="true" /></span>
        <span className="min-w-0 flex-1 py-2">
          <span className={cn('block text-[14px] font-bold', !valid && 'text-[#6b7280]')}>{valid ? format(value, { weekday: 'long', day: 'numeric', month: 'long' }) : st('Choose a date')}</span>
          {valid && <span className="block text-[12px] text-[#6b7280]">→ {format(end, { weekday: 'long', day: 'numeric', month: 'long' })}</span>}
        </span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-[#6b7280] transition-transform duration-300', open && 'rotate-180')} aria-hidden="true" />
      </button>

      {open && first && (phone && typeof document !== 'undefined' ? createPortal(
        <div className="vv-panel fixed inset-0 z-[70] flex items-end justify-center bg-[#1e2139]/50 p-3 backdrop-blur-sm" onClick={() => setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label={st('Start date')} onClick={(event) => event.stopPropagation()} className="w-full max-w-md overflow-hidden rounded-[28px] bg-white pb-1 shadow-[0_24px_50px_-24px_rgba(30,33,57,0.45)]">
            {grid}
          </div>
        </div>,
        document.body,
      ) : grid)}
    </div>
  )
}

const pad = (value: number) => String(value).padStart(2, '0')

/** Landing time on a 24-hour clock, in steps of five minutes. */
export function ArrivalTimeField({ value, onChange }: { value: string; onChange: (clock: string) => void }) {
  const st = useSt()
  const [hour, minute] = value.split(':') as [string, string]
  const h = Number(hour)
  const { label, Icon } =
    h < 6 ? { label: 'Night', Icon: Moon } : h < 12 ? { label: 'Morning', Icon: Sunrise } : h < 18 ? { label: 'Afternoon', Icon: Sun } : { label: 'Evening', Icon: Sunset }
  const select =
    'h-11 cursor-pointer appearance-none rounded-xl bg-[#fff1e6] px-4 text-center text-[20px] font-extrabold tabular-nums text-[#1e2139] outline-none transition-colors hover:bg-[#ffe4d1] focus-visible:ring-2 focus-visible:ring-[#f97316]'
  return (
    <div role="group" aria-label={st('When do you land?')} className="flex min-h-[60px] items-center gap-3 rounded-2xl border border-[#f0e4da] bg-[#fffdfb] px-3 transition-colors focus-within:border-[#f97316]">
      <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f97316] text-white min-[400px]:flex"><Clock className="h-[18px] w-[18px]" aria-hidden="true" /></span>
      <div dir="ltr" className="flex items-center gap-1.5">
        <select aria-label={st('Hour')} value={hour} onChange={(event) => onChange(`${event.target.value}:${minute}`)} className={select}>
          {Array.from({ length: 24 }, (_, i) => <option key={i} value={pad(i)}>{pad(i)}</option>)}
        </select>
        <span className="text-[20px] font-extrabold" aria-hidden="true">:</span>
        <select aria-label={st('Minutes')} value={minute} onChange={(event) => onChange(`${hour}:${event.target.value}`)} className={select}>
          {Array.from({ length: 12 }, (_, i) => <option key={i} value={pad(i * 5)}>{pad(i * 5)}</option>)}
        </select>
      </div>
      <span className="ms-auto inline-flex items-center gap-1.5 text-[13px] font-bold text-[#9a3412]"><Icon className="h-4 w-4" aria-hidden="true" />{st(label)}</span>
    </div>
  )
}
