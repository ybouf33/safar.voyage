'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Check, ChevronDown, LoaderCircle, MapPin, Plane } from 'lucide-react'
import type { Airport, MoroccoPlaceDto } from '@safar/shared'
import { placeName } from '@/components/landing/home/names'
import type { Locale } from '@/components/landing/dictionary'
import { moduleSay } from '@/lib/module-words'
import { askCities, useSuggestions } from './use-spots'
import './places.css'

const KIND = { city: 'City', town: 'Town', village: 'Village', airport: 'Airport' } as const
/** A city, or the airport of one. */
export type Stop = Omit<MoroccoPlaceDto, 'kind'> & { kind: keyof typeof KIND; /** Of an airport: the city it belongs to. */ city?: string }
const NONE: Stop[] = []
/** The airports, for a field where a road can start or end. */
export const airportStops = (locale: Locale, airports: Airport[]): Stop[] => airports.map(({ name, city, code, lat, lon }) => ({ name, label: `${moduleSay(locale)('{city} airport', { city: placeName(city, locale) })} (${code})`, lat, lon, kind: 'airport', city }))

const flat = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

/** One of Morocco's cities: a tap shows them, typing finds the rest. Only a city from the list is kept. */
export function CityField({ id, value, onChange, locale, inputClass, placeholder, disabled, airports = NONE }: { id: string; value: string; onChange: (name: string, place: Stop) => void; locale: Locale; inputClass: string; placeholder?: string; disabled?: boolean; /** Shown before the cities. */ airports?: Stop[] }) {
  const say = moduleSay(locale)
  const listId = useId()
  const box = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const [open, setOpen] = useState(false)
  /** What he is typing. Null shows the city he has. */
  const [typed, setTyped] = useState<string | null>(null)
  const [at, setAt] = useState(0)
  /** The name of the last choice in his language, until the city changes elsewhere. */
  const [label, setLabel] = useState<{ name: string; text: string } | null>(null)
  const found = useSuggestions(open ? (typed ?? '') : null, typed ? 140 : 0, (query) => askCities(query, locale))
  const wanted = flat(typed ?? '')
  const rows: Stop[] = [...airports.filter((one) => flat(`${one.label} ${one.name}`).includes(wanted)), ...(found.list ?? [])]
  const shown = typed ?? (label?.name === value ? label.text : (airports.find((one) => one.name === value)?.label ?? placeName(value, locale)))

  useEffect(() => setAt(typed ? 0 : -1), [typed, open])
  useEffect(() => {
    list.current?.querySelector('[data-at]')?.scrollIntoView({ block: 'nearest' })
  }, [at])

  const close = () => {
    setOpen(false)
    setTyped(null)
  }
  const pick = (place: Stop) => {
    setLabel({ name: place.name, text: place.label })
    onChange(place.name, place)
    close()
  }
  const keys = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) setOpen(true)
      else if (rows.length > 0) setAt((now) => (now + (event.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length)
    } else if (event.key === 'Enter' && open) {
      event.preventDefault()
      const place = rows[at]
      if (place) pick(place)
    } else if (event.key === 'Escape' && open) {
      event.preventDefault()
      event.stopPropagation()
      close()
    }
  }

  return (
    <div className="cf" data-open={open || undefined}>
      <input
        ref={box}
        id={id}
        className={inputClass}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && rows[at] ? `${listId}-${at}` : undefined}
        autoComplete="off"
        spellCheck={false}
        disabled={disabled}
        placeholder={placeholder ?? say('Tap and choose your city')}
        value={shown}
        onFocus={(event) => {
          setOpen(true)
          event.target.select()
        }}
        onClick={() => setOpen(true)}
        onChange={(event) => {
          setOpen(true)
          setTyped(event.target.value)
        }}
        onKeyDown={keys}
        onBlur={() => {
          // A name written out in full is a choice too.
          const same = typed ? rows.find((one) => flat(one.label) === flat(typed) || flat(one.name) === flat(typed)) : undefined
          if (same) pick(same)
          else close()
        }}
      />
      {found.busy && open ? <LoaderCircle className="cf-key animate-spin" size={19} aria-hidden="true" /> : <ChevronDown className="cf-key" size={20} aria-hidden="true" />}
      {open && (
        <div className="cf-drop" onPointerDown={(event) => event.preventDefault()}>
          {found.failed && rows.length === 0 ? (
            <p role="alert">{say('The list could not be loaded. Check your connection and try again.')}</p>
          ) : found.list && rows.length === 0 ? (
            <p role="status">{say('No city with this name. Check the spelling.')}</p>
          ) : null}
          <ul ref={list} id={listId} role="listbox" aria-label={say('Cities of Morocco')}>
            {rows.map((place, index) => (
              <li key={`${place.name}-${place.lat}`} id={`${listId}-${index}`} role="option" aria-selected={place.name === value} data-at={index === at || undefined} onPointerMove={() => setAt(index)} onClick={() => pick(place)}>
                {place.kind === 'airport' ? <Plane size={17} aria-hidden="true" /> : <MapPin size={17} aria-hidden="true" />}
                <b>{place.label}</b>
                {place.name === value ? <Check size={17} strokeWidth={2.6} aria-hidden="true" /> : typed ? <small>{say(KIND[place.kind])}</small> : null}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
