'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { AsYouType, getCountryCallingCode, type CountryCode } from 'libphonenumber-js'
import { Check, ChevronDown, Search } from 'lucide-react'
import { useLanguage } from '../language'
import { buildCountries, Flag, splitPhone, type Country } from '../phone-field'
import { useSt } from '../start-i18n'
import { Pop } from './pop'

/** Where a reader of each language most likely lives. */
const HOME: Record<string, CountryCode> = { en: 'GB', fr: 'FR', ar: 'MA', es: 'ES' }

/**
 * WhatsApp number in two parts: the country code, picked from a list or typed, and the number
 * itself, spaced the way that country writes it. Hands back the whole number, "+212612345678".
 */
export function PhoneInput({
  value,
  onChange,
  open,
  onOpen,
  onClose,
  invalid,
  describedBy,
}: {
  value: string
  onChange: (value: string) => void
  open: boolean
  onOpen: () => void
  onClose: () => void
  invalid: boolean
  describedBy?: string
}) {
  const { locale } = useLanguage()
  const st = useSt()
  const countries = useMemo(() => buildCountries(locale), [locale])
  const parsed = useMemo(() => splitPhone(value, countries), [value, countries])
  const [iso, setIso] = useState<CountryCode>(parsed.iso ?? HOME[locale] ?? 'GB')
  // His own country first: the region of his browser, or else the one of the language he reads.
  useEffect(() => {
    if (parsed.iso) return
    const region = navigator.languages.map((one) => /-([A-Z]{2})\b/.exec(one)?.[1]).find((one) => countries.some((other) => other.iso === one))
    if (region) setIso(region as CountryCode)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // A saved number brings its own country.
  useEffect(() => {
    if (parsed.iso) setIso(parsed.iso)
  }, [parsed.iso])
  const country = countries.find((one) => one.iso === iso) ?? countries[0]!
  const shown = useMemo(() => new AsYouType(iso).input(parsed.national), [iso, parsed.national])

  const emit = (nextIso: CountryCode, national: string) => {
    const digits = national.replace(/\D/g, '').replace(/^0+/, '')
    onChange(digits ? `+${getCountryCallingCode(nextIso)}${digits}` : '')
  }

  return (
    <div className="pl-phone">
      <button type="button" className="pl-input pl-phone-code" aria-haspopup="dialog" aria-expanded={open} aria-label={`${st('Country code')}: ${country.name} +${country.code}`} onClick={onOpen}>
        <Flag iso={country.iso} />
        <span>+{country.code}</span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      <input
        id="pl-whatsapp"
        data-field="whatsapp"
        dir="ltr"
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        className="pl-input"
        value={shown}
        placeholder={st('Your number')}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={(event) => {
          const raw = event.target.value
          // Pasting a full international number also sets the country.
          if (/^\s*(\+|00)/.test(raw)) {
            const next = splitPhone(raw, countries)
            if (next.iso) setIso(next.iso)
            return emit(next.iso ?? iso, next.national)
          }
          emit(iso, raw)
        }}
      />
      <CountryPop
        open={open}
        countries={countries}
        iso={iso}
        onClose={onClose}
        onPick={(next) => {
          setIso(next.iso)
          emit(next.iso, parsed.national)
          onClose()
        }}
      />
    </div>
  )
}

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

function CountryPop({ open, countries, iso, onClose, onPick }: { open: boolean; countries: Country[]; iso: CountryCode; onClose: () => void; onPick: (country: Country) => void }) {
  const st = useSt()
  const { dir } = useLanguage()
  const [query, setQuery] = useState('')
  const list = useRef<HTMLUListElement>(null)
  useEffect(() => {
    if (!open) return
    setQuery('')
    const row = list.current?.querySelector<HTMLElement>('[aria-pressed="true"]')
    const box = list.current?.parentElement
    if (row && box) box.scrollTop = Math.max(0, row.offsetTop - 120)
  }, [open])

  const results = useMemo(() => {
    const wanted = plain(query.trim()).replace(/^(\+|00)/, '')
    if (!wanted) return countries
    if (/^\d+$/.test(wanted)) return countries.filter((one) => one.code.startsWith(wanted)).sort((a, b) => a.code.length - b.code.length)
    return countries.filter((one) => plain(one.name).includes(wanted) || one.iso.toLowerCase() === wanted)
  }, [countries, query])

  return (
    <Pop open={open} title={st('Country code')} onClose={onClose} tall>
      <div dir={dir}>
        <label className="pl-find">
          <Search size={18} aria-hidden="true" />
          <input
            type="text"
            autoComplete="off"
            data-first-focus
            value={query}
            placeholder={st('Search a country or code')}
            aria-label={st('Search a country or code')}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return
              event.preventDefault()
              if (results[0]) onPick(results[0])
            }}
          />
        </label>
        <ul ref={list} className="pl-countries">
          {results.length === 0 && <li className="pl-empty">{st('No country found')}</li>}
          {results.map((one) => (
            <li key={one.iso}>
              <button type="button" aria-pressed={one.iso === iso} onClick={() => onPick(one)}>
                <Flag iso={one.iso} />
                <span>{one.name}</span>
                <bdi dir="ltr">+{one.code}</bdi>
                {one.iso === iso && <Check size={16} aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Pop>
  )
}
