'use client'

import { useEffect, useState } from 'react'
import type { GeoPlaceDto, MoroccoPlaceDto } from '@safar/shared'
import { apiFetch, apiPath } from '@/lib/api'

export type Spot = { lat: number; lon: number }
export type FoundPlace = GeoPlaceDto & { city: string }

const kept = new Map<string, Promise<unknown>>()
/** The same question is asked once; one that failed may be asked again. */
function ask<T>(path: string): Promise<T> {
  let answer = kept.get(path) as Promise<T> | undefined
  if (!answer) {
    answer = apiFetch<T>(apiPath(path))
    answer.catch(() => kept.delete(path))
    kept.set(path, answer)
    if (kept.size > 200) kept.delete(kept.keys().next().value!)
  }
  return answer
}

export const askCities = (query: string, locale: string) => ask<{ cities: MoroccoPlaceDto[] }>(`/geo/cities?lang=${locale}&q=${encodeURIComponent(query.trim())}`).then(({ cities }) => cities)
export const askPlaces = (query: string, near: Spot | null, locale: string) =>
  ask<{ places: FoundPlace[] }>(`/geo/find?lang=${locale}&q=${encodeURIComponent(query.trim())}${near ? `&at=${near.lat.toFixed(2)},${near.lon.toFixed(2)}` : ''}`).then(({ places }) => places)
export const askAddress = ({ lat, lon }: Spot, locale: string) => ask<{ address: string; city: string }>(`/geo/address?lang=${locale}&at=${lat.toFixed(5)},${lon.toFixed(5)}`)

/** What a search finds while he types. Null before the first answer; `failed` when there is none to expect. */
export function useSuggestions<T>(query: string | null, wait: number, find: (query: string) => Promise<T[]>) {
  const [state, setState] = useState<{ list: T[] | null; busy: boolean; failed: boolean }>({ list: null, busy: false, failed: false })
  useEffect(() => {
    if (query === null) {
      setState({ list: null, busy: false, failed: false })
      return
    }
    let gone = false
    setState((now) => ({ ...now, busy: true, failed: false }))
    const timer = window.setTimeout(() => {
      find(query).then(
        (list) => !gone && setState({ list, busy: false, failed: false }),
        () => !gone && setState({ list: null, busy: false, failed: true }),
      )
    }, wait)
    return () => {
      gone = true
      window.clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `find` only depends on what is already in the query or stays the same
  }, [query, wait])
  return state
}

/** Where a stored city is. Undefined while it is looked up, null when nobody knows. */
export function useCityPoint(city: string): Spot | null | undefined {
  const [point, setPoint] = useState<Spot | null | undefined>(undefined)
  useEffect(() => {
    if (!city.trim()) {
      setPoint(null)
      return
    }
    let gone = false
    askCities(city, 'en').then(
      (list) => !gone && setPoint(list.find((one) => one.name === city) ?? null),
      () => !gone && setPoint(null),
    )
    return () => {
      gone = true
    }
  }, [city])
  return point
}
