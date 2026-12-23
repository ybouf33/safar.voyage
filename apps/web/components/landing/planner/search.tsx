'use client'

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { ArrowLeft, BedDouble, Check, LoaderCircle, MapPin, PencilLine, Search, X } from 'lucide-react'
import { AIRPORTS, airportsByDistance, airportsForCity, cleanServiceTitle, type Airport } from '@safar/shared'
import { cn } from '@/lib/utils'
import { placeKey, placeName, placeTagline } from '../home/names'
import { useLanguage } from '../language'
import { useSt } from '../start-i18n'
import { useStage } from './stage'
import { usePlan } from './use-planner'
import { shortAddress } from './address'

/** Airports in the order that helps: the chosen city's own first, then by distance from it. */
export function useAirports(): Airport[] {
  const { city } = usePlan()
  return useMemo(() => (city ? airportsByDistance(city.lat, city.lon) : AIRPORTS), [city])
}

const SEARCH_ID = 'pl-place-search'
/** Has to run inside the tap itself, or phones keep the keyboard closed. */
export const focusSearch = () => document.getElementById(SEARCH_ID)?.focus()

type Row = { id: string; mark: ReactNode; title: string; sub: string; end?: string; on?: boolean; soon?: boolean; pick: () => void }

const PLACEHOLDER = { arrival: 'City or airport code', city: 'Search for a destination...', stay: 'Riad, hotel or address' } as const
export type SearchStep = keyof typeof PLACEHOLDER
export const searchStep = (step: string, booked: boolean): SearchStep | null => (step === 'arrival' || step === 'city' ? step : step === 'stay' && booked ? 'stay' : null)

function useRows(step: SearchStep): Row[] {
  const plan = usePlan()
  const st = useSt()
  const { locale } = useLanguage()
  const airports = useAirports()
  const wanted = placeKey(plan.query)
  const has = (...texts: string[]) => texts.some((text) => placeKey(text).includes(wanted))

  if (step === 'arrival') {
    if (!wanted) return []
    const found = airports
      .filter((one) => !wanted || has(one.code, one.city, one.name, placeName(one.city, locale)))
      .map((one) => ({
        id: one.code,
        mark: <b className="pl-code">{one.code}</b>,
        title: placeName(one.city, locale),
        sub: one.name,
        on: one.code === plan.draft.airport,
        pick: () => plan.pickAirport(one.code),
      }))
    // A city with no airport of its own still answers: it offers the airport you would fly into.
    const cities =
      wanted.length < 2
        ? []
        : plan.destinations
            .filter((one) => has(one.name, placeName(one.name, locale)))
            .map((one) => ({ one, near: airportsForCity(one.name, one.lat, one.lon).airports[0] ?? null }))
            // the airport list above may already answer this city: never list the same thing twice
            .filter(({ near }) => !near || !found.some((row) => row.id === near.code))
            .slice(0, 3)
            .map(({ one, near }) => {
              return {
                id: `city-${one.key}`,
                mark: <b className="pl-code">{near?.code ?? '?'}</b>,
                title: placeName(one.name, locale),
                sub: near ? near.name : st('No airport nearby'),
                end: one.comingSoon ? st('Coming soon') : undefined,
                soon: one.comingSoon,
                on: Boolean(near) && near!.code === plan.draft.airport,
                pick: () => near && plan.pickAirport(near.code),
              }
            })
    return [...found, ...cities]
  }

  if (step === 'city') {
    if (!wanted) return []
    return [...plan.destinations]
      .sort((a, b) => Number(Boolean(a.comingSoon)) - Number(Boolean(b.comingSoon)))
      .filter((one) => !wanted || has(one.name, one.tagline, placeName(one.name, locale), placeTagline(one.tagline, locale)))
      .map((one) => ({
        id: one.key,
        // eslint-disable-next-line @next/next/no-img-element
        mark: <img src={one.image} alt="" style={{ objectPosition: one.focus }} />,
        title: placeName(one.name, locale),
        sub: placeTagline(one.tagline, locale),
        end: one.comingSoon ? st('Coming soon') : undefined,
        soon: one.comingSoon,
        on: one.key === plan.draft.city,
        pick: () => plan.pickCity(one.key),
      }))
  }

  if (wanted.length < 2) return []
  const own = plan.allStays
    .filter((one) => has(cleanServiceTitle(one.title), one.location ?? ''))
    .slice(0, 3)
    .map((one) => ({
      id: one.id,
      mark: <BedDouble size={18} aria-hidden="true" />,
      title: cleanServiceTitle(one.title),
      sub: one.location ?? plan.cityName,
      pick: () =>
        plan.set({
          stayName: cleanServiceTitle(one.title),
          stayPlace: one.lat !== null && one.lon !== null ? { id: one.id, name: cleanServiceTitle(one.title), address: one.location ?? '', lat: one.lat, lon: one.lon } : null,
        }),
    }))
  const known = new Set(own.map((row) => placeKey(row.title)))
  const found = plan.places
    .filter((one) => !known.has(placeKey(one.name)))
    .slice(0, 6)
    .map((one) => {
      const rate = plan.rates[one.id]
      return {
        id: one.id,
        mark: <MapPin size={18} aria-hidden="true" />,
        title: one.name,
        sub: shortAddress(one.address, one.name) || one.address,
        end: rate ? `${new Intl.NumberFormat(locale, { style: 'currency', currency: rate.currency, maximumFractionDigits: 0 }).format(rate.amount)} ${st('per night')}` : undefined,
        pick: () => plan.set({ stayName: one.name, stayPlace: { id: one.id, name: one.name, address: one.address, lat: one.lat, lon: one.lon } }),
      }
    })
  const typed = plan.query.trim()
  return [
    ...own,
    ...found,
    // What was typed is always a valid answer: not every riad is on a map.
    {
      id: 'typed',
      mark: <PencilLine size={18} aria-hidden="true" />,
      title: st('Use “{text}”', { text: typed }),
      sub: st('We confirm the address with you on WhatsApp.'),
      pick: () => plan.set({ stayName: typed, stayPlace: null }),
    },
  ]
}

/**
 * One search for the three map steps. On phones it floats over the map and opens to the full
 * screen, above the keyboard; beside the map it is a field in the step with its results under it.
 */
export function PlaceSearch({ step, floating, children }: { step: SearchStep; floating?: boolean; children?: ReactNode }) {
  const plan = usePlan()
  const st = useSt()
  const { mode } = useStage()
  const rows = useRows(step)
  const root = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const open = floating ? plan.layer === 'search' : plan.query.trim() !== ''
  // On the booked stay the search is the whole step: draw the eye to it as it arrives.
  const [attention, setAttention] = useState(false)
  const asked = useRef(false)
  useEffect(() => {
    if (step !== 'stay' || !open || asked.current) return
    asked.current = true
    setAttention(true)
    const off = window.setTimeout(() => setAttention(false), 1900)
    return () => window.clearTimeout(off)
  }, [step, open])

  // The bar travels from above the sheet to the top of the screen instead of jumping there.
  const bar = useRef<HTMLDivElement>(null)
  const last = useRef<{ open: boolean; top: number } | null>(null)
  useEffect(() => {
    const node = bar.current
    if (!floating || !node) return
    const top = node.getBoundingClientRect().top
    const before = last.current
    last.current = { open, top }
    if (!before || before.open === open || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    node.animate([{ transform: `translateY(${before.top - top}px)` }, { transform: 'none' }], { duration: 460, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' })
  }, [open, floating])
  useEffect(() => {
    if (floating && !open) input.current?.blur()
  }, [floating, open])

  const done = (row: Row) => {
    row.pick()
    if (row.soon) return
    plan.setQuery('')
    input.current?.blur()
    if (floating) plan.closeLayer()
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      event.stopPropagation()
      plan.setQuery('')
      if (floating) plan.closeLayer()
      return
    }
    if (event.key === 'Enter' && event.target === input.current) {
      // Enter chooses the first answer; it must not send the whole step.
      event.preventDefault()
      if (rows[0] && plan.query.trim()) done(rows[0])
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const stops = [input.current, ...(root.current?.querySelectorAll<HTMLElement>('.pl-found button') ?? [])]
    const at = stops.indexOf(document.activeElement as HTMLElement)
    const to = stops[at + (event.key === 'ArrowDown' ? 1 : -1)]
    if (at < 0 || !to) return
    event.preventDefault()
    to.focus()
  }

  const typed = plan.query.trim().length >= 2
  const showRows = open && typed
  // Closed on the map: the search is one round glass button, and pressing it opens the field.
  if (floating && !open) {
    return (
      <button
        type="button"
        className="pl-search-fab"
        aria-label={st('Search')}
        onClick={() => {
          plan.openLayer('search')
          window.setTimeout(() => input.current?.focus(), 30)
        }}
      >
        <Search size={18} strokeWidth={2.2} aria-hidden="true" />
      </button>
    )
  }
  return (
    <div ref={root} className={cn('pl-search', floating && 'pl-search--float')} data-open={open || undefined} data-mode={mode} onKeyDown={onKeyDown}>
      <div ref={bar} className="pl-search-bar" data-attn={attention || undefined}>
        {floating && open ? (
          <button type="button" className="pl-search-key" aria-label={st('Close')} onClick={() => plan.closeLayer()}>
            <ArrowLeft size={20} className="pl-flip" aria-hidden="true" />
          </button>
        ) : (
          <Search size={19} aria-hidden="true" />
        )}
        <input
          ref={input}
          id={SEARCH_ID}
          data-field={floating ? undefined : step === 'arrival' ? 'airport' : step}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={plan.query}
          placeholder={st(PLACEHOLDER[step])}
          aria-label={st(PLACEHOLDER[step])}
          onFocus={() => floating && plan.layer !== 'search' && plan.openLayer('search')}
          onChange={(event) => plan.setQuery(event.target.value)}
        />
        {plan.searching && <LoaderCircle size={18} className="pl-spin" aria-hidden="true" />}
        {plan.query && (
          <button
            type="button"
            className="pl-search-key"
            aria-label={st('Clear search')}
            onClick={() => {
              plan.setQuery('')
              input.current?.focus()
            }}
          >
            <X size={18} aria-hidden="true" />
          </button>
        )}
      </div>
      {showRows ? (
        <ul className="pl-found">
          {rows.map((row) => (
            <li key={row.id}>
              <button type="button" aria-pressed={Boolean(row.on)} data-soon={row.soon || undefined} onClick={() => done(row)}>
                <span className="pl-found-mark">{row.mark}</span>
                <span className="pl-found-text">
                  <b dir="auto">{row.title}</b>
                  <small dir="auto">{row.sub}</small>
                </span>
                {row.end && <em>{row.end}</em>}
                {row.on && <Check size={18} aria-hidden="true" />}
              </button>
            </li>
          ))}
          {rows.length === 0 && <li className="pl-empty">{step === 'city' ? st('No destinations found') : st('No airport found. Try a city or a code such as RAK.')}</li>}
        </ul>
      ) : floating && open ? (
        <p className="pl-search-hint">
          {step === 'arrival'
            ? st('Type a city or an airport code.')
            : step === 'city'
              ? st('Type the name of a city.')
              : st('Search the hotel or riad you booked.')}
        </p>
      ) : (
        children
      )}
    </div>
  )
}
