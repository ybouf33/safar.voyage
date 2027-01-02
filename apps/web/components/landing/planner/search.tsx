'use client'

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { ArrowLeft, BedDouble, Check, LoaderCircle, MapPin, PencilLine, Search, X } from 'lucide-react'
import { airportsForCity, cleanServiceTitle } from '@safar/shared'
import { cn } from '@/lib/utils'
import { placeKey, placeName, placeTagline } from '../home/names'
import { useLanguage } from '../language'
import { useSt } from '../start-i18n'
import { useStage } from './stage'
import { usePlan } from './use-planner'
import { shortAddress } from './address'

const useIsoLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect

/** A spring from 0 to 1 at time t (seconds): lower damping swings further past the end. */
const spring = (t: number, damping: number, speed: number) => {
  const swing = speed * Math.sqrt(1 - damping * damping)
  return 1 - Math.exp(-damping * speed * t) * (Math.cos(swing * t) + ((damping * speed) / swing) * Math.sin(swing * t))
}

function stretch(node: HTMLElement, a: DOMRect, b: DOMRect, opening: boolean) {
  const seconds = 0.85
  // Which edge stays put when the element changes width: it differs by layout and by direction.
  node.style.width = `${b.width + 20}px`
  const fromRight = Math.abs(node.getBoundingClientRect().left - b.left) > 10
  node.style.width = ''
  const mix = (x: number, y: number, k: number) => x + (y - x) * k
  const frames = Array.from({ length: 35 }, (_, i) => {
    const t = (i / 34) * seconds
    const wide = i === 34 ? 1 : spring(t, 0.72, 13)
    const jelly = i === 34 ? 1 : spring(t, 0.42, 15)
    const left = mix(a.left, b.left, wide)
    const width = Math.max(40, mix(a.right, b.right, wide) - left)
    const x = left - (fromRight ? b.right - width : b.left)
    return { width: `${width}px`, transform: `translate(${x}px, ${mix(a.top - b.top, 0, wide)}px) scaleY(${mix(opening ? 0.78 : 1.12, 1, jelly)})` }
  })
  node.animate(frames, { duration: seconds * 1000, easing: 'linear' })
}

const SEARCH_ID = 'pl-place-search'
/** Has to run inside the tap itself, or phones keep the keyboard closed. */
export const focusSearch = () => document.getElementById(SEARCH_ID)?.focus()

type Row = { id: string; mark: ReactNode; title: string; sub: string; end?: string; on?: boolean; soon?: boolean; pick: () => void }

const PLACEHOLDER = { arrival: 'City or airport code', city: 'Search destinations', stay: 'Riad, hotel or address in {city}' } as const
export type SearchStep = keyof typeof PLACEHOLDER
export const searchStep = (step: string, booked: boolean): SearchStep | null => (step === 'arrival' || step === 'city' ? step : step === 'stay' && booked ? 'stay' : null)

function useRows(step: SearchStep): Row[] {
  const plan = usePlan()
  const st = useSt()
  const { locale } = useLanguage()
  const wanted = placeKey(plan.query)
  const has = (...texts: string[]) => texts.some((text) => placeKey(text).includes(wanted))

  if (step === 'arrival') {
    if (!wanted) return []
    const found = plan.airports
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
            .map((one) => ({ one, near: airportsForCity(one.name, one.lat, one.lon, plan.airports).airports[0] ?? null }))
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
      sub: one.location ?? plan.stayCityName,
      pick: () =>
        plan.pickPlace(
          cleanServiceTitle(one.title),
          one.lat !== null && one.lon !== null ? { id: one.id, name: cleanServiceTitle(one.title), address: one.location ?? '', lat: one.lat, lon: one.lon } : null,
        ),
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
        end: rate ? st('{price} per night', { price: plan.money(Math.round(rate.amount * 100)) }) : undefined,
        pick: () => plan.pickPlace(one.name, { id: one.id, name: one.name, address: one.address, lat: one.lat, lon: one.lon }),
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
      pick: () => plan.pickPlace(typed, null),
    },
  ]
}

/**
 * One search for the three map steps. On phones it floats over the map at the top and is typed
 * in where it stands — no second field over the keyboard; beside the map it is a field in the
 * step with its results under it. A tap outside the open floating search folds it back into
 * its round button.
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

  // The round button and the field are one drop of glass: it stretches open from the button and
  // pulls itself back into it, a little past its size each way before it settles.
  const bar = useRef<HTMLDivElement>(null)
  const fab = useRef<HTMLButtonElement>(null)
  const from = useRef<{ open: boolean; box: DOMRect } | null>(null)
  useIsoLayout(() => {
    const node = floating ? (open ? bar.current : fab.current) : null
    if (!node) return
    const before = from.current
    const box = node.getBoundingClientRect()
    if (before && before.open !== open && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) stretch(node, before.box, box, open)
    const keep = () => {
      from.current = { open, box: node.getBoundingClientRect() }
    }
    from.current = { open, box }
    // The place it leaves from is where it stands when it is pressed, not where it was drawn first.
    node.addEventListener('pointerdown', keep)
    return () => node.removeEventListener('pointerdown', keep)
  }, [open, floating])
  useEffect(() => {
    if (floating && !open) input.current?.blur()
  }, [floating, open])
  const refocus = useRef(false)
  useEffect(() => {
    if (floating && !open && refocus.current) {
      refocus.current = false
      fab.current?.focus({ preventScroll: true })
    }
  }, [floating, open])
  const collapse = (clear: boolean, refocusFab = true) => {
    if (clear) plan.setQuery('')
    refocus.current = refocusFab
    input.current?.blur()
    plan.closeLayer()
  }
  // Open on the map, a tap anywhere outside the search folds it back into its round
  // button and puts the keyboard away; the query stays, as with the back arrow.
  // The tap itself is left to land where it was aimed (a pin, the sheet, a button).
  useEffect(() => {
    if (!floating || !open) return
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && root.current?.contains(event.target)) return
      collapse(false, false)
    }
    document.addEventListener('pointerdown', outside, true)
    return () => document.removeEventListener('pointerdown', outside, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [floating, open])

  // Something was picked in the sheet or on the map meanwhile: its card takes the search's place.
  const { focus } = plan
  useEffect(() => {
    if (!floating || !open || !focus) return
    plan.setQuery('')
    plan.closeLayer()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus])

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
      if (floating) collapse(true)
      else plan.setQuery('')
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
        ref={fab}
        type="button"
        className="pl-search-fab pl-liquid"
        aria-expanded={false}
        aria-label={st(PLACEHOLDER[step], { city: plan.stayCityName })}
        onClick={() => {
          // An open card would sit under the results.
          plan.setFocus(null)
          plan.openLayer('search')
          window.setTimeout(() => input.current?.focus(), 30)
        }}
      >
        <Search size={18} strokeWidth={2.2} aria-hidden="true" />
        {plan.query.trim() !== '' && <span className="pl-search-dot" aria-hidden="true" />}
      </button>
    )
  }
  return (
    <div
      ref={root}
      className={cn('pl-search', floating && 'pl-search--float')}
      data-open={open || undefined}
      data-mode={mode}
      onKeyDown={onKeyDown}
      onBlur={(event) => {
        if (!floating || !open || plan.query.trim() !== '') return
        if (event.relatedTarget instanceof Node && root.current?.contains(event.relatedTarget)) return
        plan.closeLayer()
      }}
    >
      <div ref={bar} className={cn('pl-search-bar', floating && 'pl-liquid')} data-attn={attention || undefined}>
        {floating && open ? (
          <button type="button" className="pl-search-key" aria-expanded={true} aria-label={st('Close')} onClick={() => collapse(false)}>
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
          placeholder={st(PLACEHOLDER[step], { city: plan.stayCityName })}
          aria-label={st(PLACEHOLDER[step], { city: plan.stayCityName })}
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
              if (floating) return collapse(true)
              plan.setQuery('')
              input.current?.focus()
            }}
          >
            <X size={18} aria-hidden="true" />
          </button>
        )}
      </div>
      {showRows ? (
        <ul className={cn('pl-found', floating && 'pl-liquid')}>
          {rows.map((row, i) => (
            <li key={row.id} style={{ '--i': Math.min(i, 8) } as CSSProperties}>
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
        <p className="pl-search-hint pl-liquid">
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
