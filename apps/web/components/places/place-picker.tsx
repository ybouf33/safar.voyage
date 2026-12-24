'use client'

import dynamic from 'next/dynamic'
import { useEffect, useId, useRef, useState } from 'react'
import { LoaderCircle, Map as MapIcon, MapPin, Search, TriangleAlert, X } from 'lucide-react'
import { distanceKm } from '@safar/shared'
import type { Locale } from '@/components/landing/dictionary'
import { placeName } from '@/components/landing/home/names'
import { moduleSay } from '@/lib/module-words'
import { askAddress, askPlaces, useCityPoint, useSuggestions, type FoundPlace, type Spot } from './use-spots'
import './places.css'

const PickMap = dynamic(() => import('./pick-map').then((module) => module.PickMap), { ssr: false, loading: () => <div className="pk-map" /> })
/** Further than this from his city, one of the two is probably wrong. */
const FAR_KM = 60

export type PlaceChange = { address?: string; place?: Spot | null; /** The city around the point, when it was found on the map or in the search. */ city?: string }

/** Where a business is: written as an address, found by its name, or put down on the map. The three stay together. */
export function PlacePicker({ id, address, place, city, locale, inputClass, placeholder, folded = false, onChange }: { id: string; address: string; place: Spot | null | undefined; city: string; locale: Locale; inputClass: string; placeholder?: string; /** The map waits behind a button. */ folded?: boolean; onChange: (next: PlaceChange) => void }) {
  const say = moduleSay(locale)
  const listId = useId()
  const [map, setMap] = useState(!folded || Boolean(place))
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState(false)
  const [at, setAt] = useState(-1)
  const [reading, setReading] = useState(false)
  const [outside, setOutside] = useState(false)
  /** An address he wrote himself is never replaced by the one the map knows. */
  const byHand = useRef(address.trim().length > 0)
  const turn = useRef(0)
  const change = useRef(onChange)
  change.current = onChange

  const near = useCityPoint(city)
  const query = open && typed && address.trim().length > 2 ? address : null
  const found = useSuggestions<FoundPlace>(query, 280, (text) => askPlaces(text, near ?? null, locale))
  const rows = found.list ?? []
  useEffect(() => setAt(-1), [address])
  useEffect(() => () => void (turn.current += 1), [])

  const pick = (one: FoundPlace) => {
    turn.current += 1
    byHand.current = false
    setOpen(false)
    setTyped(false)
    setOutside(false)
    setMap(true)
    onChange({ address: [one.name, one.address].filter(Boolean).join(', ').slice(0, 200), place: { lat: one.lat, lon: one.lon }, city: one.city })
  }
  const drop = (spot: Spot) => {
    const mine = ++turn.current
    setOutside(false)
    onChange({ place: spot })
    setReading(true)
    askAddress(spot, locale)
      .then((read) => {
        if (mine !== turn.current) return
        change.current({ city: read.city || undefined, ...(read.address && !byHand.current ? { address: read.address.slice(0, 200) } : {}) })
      })
      .catch(() => undefined)
      .finally(() => mine === turn.current && setReading(false))
  }
  const far = place && near ? Math.round(distanceKm(place.lat, place.lon, near.lat, near.lon)) : 0

  return (
    <div className="pk">
      <div className="cf" data-open={(open && query !== null) || undefined}>
        <input
          id={id}
          className={inputClass}
          role="combobox"
          aria-expanded={open && rows.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={rows[at] ? `${listId}-${at}` : undefined}
          autoComplete="off"
          maxLength={200}
          placeholder={placeholder ?? say('Search a place or write the address')}
          value={address}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onChange={(event) => {
            byHand.current = event.target.value.trim().length > 0
            setTyped(true)
            setOpen(true)
            onChange({ address: event.target.value })
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              const one = rows[at] ?? (open ? rows[0] : undefined)
              if (one) pick(one)
            } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && rows.length > 0) {
              event.preventDefault()
              setOpen(true)
              setAt((now) => (now + (event.key === 'ArrowDown' ? 1 : now < 0 ? 0 : -1) + rows.length) % rows.length)
            } else if (event.key === 'Escape' && open) {
              event.stopPropagation()
              setOpen(false)
            }
          }}
        />
        {found.busy && query !== null ? <LoaderCircle className="cf-key animate-spin" size={19} aria-hidden="true" /> : <Search className="cf-key" size={19} aria-hidden="true" />}
        {open && query !== null && (found.list || found.failed) && (
          <div className="cf-drop" onPointerDown={(event) => event.preventDefault()}>
            {(found.failed || rows.length === 0) && <p role="status">{say('Not found. You can keep what you wrote and place the pin on the map.')}</p>}
            <ul id={listId} role="listbox" aria-label={say('Places found')}>
              {rows.map((one, index) => (
                <li key={one.id} id={`${listId}-${index}`} role="option" aria-selected={index === at} data-at={index === at || undefined} onPointerMove={() => setAt(index)} onClick={() => pick(one)}>
                  <MapPin size={17} aria-hidden="true" />
                  <span><b>{one.name}</b>{one.address && <small>{one.address}</small>}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {map ? (
        <PickMap spot={place ?? null} near={near ?? null} say={say} onSpot={drop} onOutside={() => setOutside(true)} />
      ) : (
        <button type="button" className="pk-open" onClick={() => setMap(true)}><MapIcon size={19} aria-hidden="true" />{say('Choose it on the map')}</button>
      )}

      {outside && <p className="pk-note" role="alert">{say('Choose a point in Morocco.')}</p>}
      {place && (
        <div className="pk-state" aria-live="polite">
          <MapPin size={18} aria-hidden="true" />
          <span>{reading ? say('Reading the address…') : say('Your pin is on the map. Drag it to your door.')}</span>
          <button type="button" aria-label={say('Remove the pin')} onClick={() => { turn.current += 1; setReading(false); onChange({ place: null }) }}><X size={17} aria-hidden="true" /></button>
        </div>
      )}
      {far > FAR_KM && (
        <p className="pk-note" data-warn role="status">
          <TriangleAlert size={17} aria-hidden="true" />
          {say('This point is {km} km from {city}. Check the city or the pin.', { km: far, city: placeName(city, locale) })}
        </p>
      )}
    </div>
  )
}
