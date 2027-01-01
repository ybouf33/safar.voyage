'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { getCountries, getCountryCallingCode, AsYouType, type CountryCode } from 'libphonenumber-js'
import { ChevronDown, Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'

export type Country = { iso: CountryCode; code: string; name: string }

/** Small flag image: Windows has no flag emoji, so letters would show instead. */
/** Two small islands have no picture there. */
const NO_FLAG = ['AC', 'TA']
export function Flag({ iso }: { iso: string }) {
  if (NO_FLAG.includes(iso)) return <span className="h-4 w-[22px] shrink-0" aria-hidden="true" />
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`https://flagcdn.com/w40/${iso.toLowerCase()}.png`}
      alt=""
      width={22}
      height={16}
      loading="lazy"
      className="h-4 w-[22px] shrink-0 rounded-[3px] object-cover shadow-[0_0_0_1px_rgba(30,33,57,0.08)]"
    />
  )
}

export function buildCountries(locale: string): Country[] {
  let names: Intl.DisplayNames | null = null
  try {
    names = new Intl.DisplayNames([locale, 'en'], { type: 'region' })
  } catch {
    names = null
  }
  return getCountries()
    .map((iso) => ({ iso, code: getCountryCallingCode(iso), name: names?.of(iso) ?? iso }))
    .sort((a, b) => a.name.localeCompare(b.name, locale))
}

/** Countries that share a calling code: the one a traveller most likely means. */
const PREFERRED: Record<string, CountryCode> = { '1': 'US', '7': 'RU', '44': 'GB', '212': 'MA', '61': 'AU', '47': 'NO', '590': 'GP', '262': 'RE', '599': 'CW' }

/** Splits "+212 612…" into a country and the national digits. */
export function splitPhone(value: string, countries: Country[]): { iso: CountryCode | null; national: string } {
  const digits = value.replace(/^00/, '+').replace(/[^\d+]/g, '')
  if (!digits.startsWith('+')) return { iso: null, national: digits.replace(/\D/g, '') }
  const rest = digits.slice(1)
  for (let len = 4; len >= 1; len -= 1) {
    const code = rest.slice(0, len)
    const match = countries.filter((c) => c.code === code)
    if (match.length > 0) {
      const iso = PREFERRED[code] && match.some((c) => c.iso === PREFERRED[code]) ? PREFERRED[code] : match[0].iso
      return { iso, national: rest.slice(len) }
    }
  }
  return { iso: null, national: rest }
}

/**
 * WhatsApp number in two parts: a country code the traveller can pick from the
 * list or type (+33, "fra", "Maroc"), and the national number. The value handed
 * back is the full international number, e.g. "+212612345678".
 */
export function PhoneField({
  id,
  value,
  onChange,
  locale,
  defaultCountry = 'MA',
  searchLabel,
  noResults,
  inputClassName,
  look,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  locale: string
  defaultCountry?: CountryCode
  searchLabel: string
  noResults: string
  inputClassName?: string
  /** A class for the field and its list, which on phones is drawn outside the page. */
  look?: string
}) {
  const countries = useMemo(() => buildCountries(locale), [locale])
  const parsed = useMemo(() => splitPhone(value, countries), [value, countries])
  const [iso, setIso] = useState<CountryCode>(parsed.iso ?? defaultCountry)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const boxRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const numberRef = useRef<HTMLInputElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  // Phone: the list opens as its own tall sheet over the page instead of a dropdown
  // squeezed inside the step sheet.
  const [phone, setPhone] = useState(false)
  useEffect(() => {
    const query = window.matchMedia('(max-width: 639px)')
    const read = () => setPhone(query.matches)
    read()
    query.addEventListener('change', read)
    return () => query.removeEventListener('change', read)
  }, [])

  // A saved number (from the account) carries its own country.
  useEffect(() => {
    if (parsed.iso && parsed.iso !== iso) setIso(parsed.iso)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parsed.iso])

  const country = countries.find((c) => c.iso === iso) ?? countries[0]
  const national = parsed.iso ? parsed.national : parsed.national
  const shown = useMemo(() => new AsYouType(iso).input(national), [iso, national])

  const emit = (nextIso: CountryCode, nextNational: string) => {
    const digits = nextNational.replace(/\D/g, '').replace(/^0+/, '')
    onChange(digits ? `+${getCountryCallingCode(nextIso)}${digits}` : '')
  }

  const results = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^\+/, '').replace(/^00/, '')
    if (!q) return countries
    const isCode = /^\d+$/.test(q)
    return countries.filter((c) =>
      isCode ? c.code.startsWith(q) : c.name.toLowerCase().includes(q) || c.iso.toLowerCase() === q,
    ).sort((a, b) => (isCode ? a.code.length - b.code.length || (a.code === q ? -1 : 1) : 0))
  }, [countries, query])

  useEffect(() => {
    if (!open) return
    if (!phone) searchRef.current?.focus()
    const close = (event: MouseEvent) => {
      const target = event.target as Node
      if (!boxRef.current?.contains(target) && !panelRef.current?.contains(target)) setOpen(false)
    }
    // Escape closes this list first, wherever the focus is, and leaves the window around it open.
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
    }
    document.addEventListener('mousedown', close)
    window.addEventListener('keydown', escape, true)
    return () => {
      document.removeEventListener('mousedown', close)
      window.removeEventListener('keydown', escape, true)
    }
  }, [open, phone])

  const choose = (next: Country) => {
    setIso(next.iso)
    setOpen(false)
    setQuery('')
    emit(next.iso, national)
    window.setTimeout(() => numberRef.current?.focus(), 0)
  }

  return (
    <div ref={boxRef} className={cn('relative flex gap-2', look)}>
      {/* Country code: pick from the list or type a code / name to filter it. */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${country.name} +${country.code}`}
        className={cn(
          inputClassName,
          'flex w-auto shrink-0 items-center gap-1.5 px-3 text-[14px] font-semibold text-[#1e2139]',
          open && 'border-safar-orange',
        )}
      >
        <Flag iso={country.iso} />
        <span>+{country.code}</span>
        <ChevronDown className={cn('h-3.5 w-3.5 text-[#9ca3af] transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </button>

      {/* National number, formatted for the chosen country as it is typed. */}
      <input
        ref={numberRef}
        id={id}
        dir="ltr"
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        value={shown}
        placeholder="6 12 34 56 78"
        onChange={(event) => {
          const raw = event.target.value
          // Pasting a full international number also sets the country.
          if (/^\s*(\+|00)/.test(raw)) {
            const next = splitPhone(raw, countries)
            if (next.iso) setIso(next.iso)
            emit(next.iso ?? iso, next.national)
            return
          }
          emit(iso, raw)
        }}
        className={cn(inputClassName, 'min-w-0 flex-1 px-4')}
      />

      {open && !phone && (
        <div ref={panelRef} dir="ltr" className={cn('pf-list flex flex-col overflow-hidden bg-white', phone ? 'pp-sheet max-h-[82dvh] w-full rounded-t-[28px] pb-[env(safe-area-inset-bottom)] shadow-[0_-24px_60px_-20px_rgba(30,33,57,0.5)]' : 'tw-pop absolute inset-x-0 top-[calc(100%+6px)] z-50 rounded-[18px] border border-[#f0e4da] shadow-[0_24px_48px_-24px_rgba(30,33,57,0.55)]')}>
            {phone && (
              <div className="flex items-center justify-between px-5 pb-1 pt-3">
                <span aria-hidden="true" className="absolute left-1/2 top-2 h-1 w-10 -translate-x-1/2 rounded-full bg-[#e7dcd3]" />
                <span className="mt-2 text-[15px] font-bold text-[#1e2139]">{searchLabel}</span>
                <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="mt-2 flex h-11 w-11 items-center justify-center rounded-full bg-[#fdf3ea] text-[#5f6673]"><X className="h-4 w-4" aria-hidden="true" /></button>
              </div>
            )}
          <div className={cn('flex items-center gap-2 border-b border-[#f6ece4] px-3', phone && 'mx-4 mb-1 rounded-full border bg-[#fdf6f1] px-4')}>
            <Search className="h-4 w-4 shrink-0 text-[#9ca3af]" aria-hidden="true" />
            <input
              ref={searchRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  if (results[0]) choose(results[0])
                }
              }}
              placeholder={searchLabel}
              aria-label={searchLabel}
              className="h-11 min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-[#a1a5b3]"
            />
          </div>
          <ul role="listbox" className={cn('overflow-y-auto overscroll-contain py-1', phone ? 'min-h-0 flex-1' : 'max-h-60')}>
            {results.length === 0 && <li className="px-4 py-3 text-[13px] text-[#6b7280]">{noResults}</li>}
            {results.map((c) => (
              <li key={c.iso}>
                <button
                  type="button"
                  role="option"
                  aria-selected={c.iso === iso}
                  onClick={() => choose(c)}
                  className={cn(
                    'flex w-full items-center gap-3 px-4 py-2.5 text-start text-[13.5px] transition-colors hover:bg-[#fdf6f1]',
                    c.iso === iso && 'bg-[#fdf1e8] font-semibold',
                  )}
                >
                  <Flag iso={c.iso} />
                  <span className="min-w-0 flex-1 truncate text-[#1e2139]">{c.name}</span>
                  <span className="shrink-0 tabular-nums text-[#6b7280]">+{c.code}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {open && phone &&
        createPortal(
          <div
            className={cn('pp-backdrop fixed inset-0 z-[100] flex items-end bg-[#1e2139]/45', look)}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setOpen(false)
            }}
          >
        <div ref={panelRef} dir="ltr" className={cn('pf-list flex flex-col overflow-hidden bg-white', phone ? 'pp-sheet max-h-[82dvh] w-full rounded-t-[28px] pb-[env(safe-area-inset-bottom)] shadow-[0_-24px_60px_-20px_rgba(30,33,57,0.5)]' : 'tw-pop absolute inset-x-0 top-[calc(100%+6px)] z-50 rounded-[18px] border border-[#f0e4da] shadow-[0_24px_48px_-24px_rgba(30,33,57,0.55)]')}>
            {phone && (
              <div className="flex items-center justify-between px-5 pb-1 pt-3">
                <span aria-hidden="true" className="absolute left-1/2 top-2 h-1 w-10 -translate-x-1/2 rounded-full bg-[#e7dcd3]" />
                <span className="mt-2 text-[15px] font-bold text-[#1e2139]">{searchLabel}</span>
                <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="mt-2 flex h-11 w-11 items-center justify-center rounded-full bg-[#fdf3ea] text-[#5f6673]"><X className="h-4 w-4" aria-hidden="true" /></button>
              </div>
            )}
          <div className={cn('flex items-center gap-2 border-b border-[#f6ece4] px-3', phone && 'mx-4 mb-1 rounded-full border bg-[#fdf6f1] px-4')}>
            <Search className="h-4 w-4 shrink-0 text-[#9ca3af]" aria-hidden="true" />
            <input
              ref={searchRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  if (results[0]) choose(results[0])
                }
              }}
              placeholder={searchLabel}
              aria-label={searchLabel}
              className="h-11 min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-[#a1a5b3]"
            />
          </div>
          <ul role="listbox" className={cn('overflow-y-auto overscroll-contain py-1', phone ? 'min-h-0 flex-1' : 'max-h-60')}>
            {results.length === 0 && <li className="px-4 py-3 text-[13px] text-[#6b7280]">{noResults}</li>}
            {results.map((c) => (
              <li key={c.iso}>
                <button
                  type="button"
                  role="option"
                  aria-selected={c.iso === iso}
                  onClick={() => choose(c)}
                  className={cn(
                    'flex w-full items-center gap-3 px-4 py-2.5 text-start text-[13.5px] transition-colors hover:bg-[#fdf6f1]',
                    c.iso === iso && 'bg-[#fdf1e8] font-semibold',
                  )}
                >
                  <Flag iso={c.iso} />
                  <span className="min-w-0 flex-1 truncate text-[#1e2139]">{c.name}</span>
                  <span className="shrink-0 tabular-nums text-[#6b7280]">+{c.code}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
          </div>,
          // A window opened by the browser covers everything outside it.
          boxRef.current?.closest('dialog') ?? document.body,
        )}
    </div>
  )
}
