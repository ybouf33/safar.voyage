'use client'

import dynamic from 'next/dynamic'
import { useEffect, useMemo, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { cleanServiceTitle, distanceKm, type Airport, type GeoRouteDto, type PlanItemDto, type PlanResponse, type ServiceDto, type TimelineSlot } from '@safar/shared'
import { apiFetch, apiPath } from '@/lib/api'
import { placeName } from '../home/names'
import { useLanguage } from '../language'
import type { Cover, Pin, Shot } from '../planner/map'
import { sharePlace, type PlaceSubject } from '../planner/place-page'
import type { LonLat, Road } from '../planner/road'
import { useDrive } from '../planner/when'
import { useSt } from '../start-i18n'
import { cleanText, isOff, type Day } from './model'

const PlannerMap = dynamic(() => import('../planner/map').then((module) => module.PlannerMap), { ssr: false })

const NARROW: Cover = { top: 66, right: 4, bottom: 42, left: 4 }
const WIDE: Cover = { top: 16, right: 16, bottom: 16, left: 16 }
/** Further than this from where he sleeps, a day trip would shrink the whole town to a dot. */
const NEAR_KM = 40

export function useWide() {
  return useSyncExternalStore(
    (tell) => {
      const query = window.matchMedia('(min-width: 1000px)')
      query.addEventListener('change', tell)
      return () => query.removeEventListener('change', tell)
    },
    () => window.matchMedia('(min-width: 1000px)').matches,
    () => false,
  )
}

type Spot = { service: ServiceDto; lat: number; lon: number }
export const spotOf = (item: PlanItemDto | undefined): Spot | null =>
  item?.service && item.service.type !== 'transport' && item.service.lat !== null && item.service.lon !== null ? { service: item.service, lat: item.service.lat, lon: item.service.lon } : null

/** What the page about a service starts from, before open sources add what they know. */
export function serviceSubject(service: ServiceDto, words: { type: string; facts: string[]; price: string }): PlaceSubject | null {
  if (service.lat === null || service.lon === null) return null
  return {
    kind: service.type === 'stay' ? 'stay' : 'activity',
    title: cleanServiceTitle(service.title),
    lat: service.lat,
    lon: service.lon,
    meta: service.location ?? undefined,
    type: words.type,
    facts: words.facts,
    price: words.price,
    text: cleanText(service.description) || undefined,
    imageUrl: service.imageUrl,
    phone: service.phone,
    website: service.website ?? service.sourceUrl,
  }
}

const known = new Map<string, GeoRouteDto | null>()
const asked = new Map<string, Promise<void>>()
const legKey = (from: LonLat, to: LonLat) => `from=${from[1]},${from[0]}&to=${to[1].toFixed(4)},${to[0].toFixed(4)}`

function ask(leg: string): Promise<void> {
  const running =
    asked.get(leg) ??
    apiFetch<{ route: GeoRouteDto | null }>(apiPath(`/geo/route?${leg}`))
      .then(
        ({ route }) => void known.set(leg, route),
        () => undefined,
      )
      .finally(() => asked.delete(leg))
  asked.set(leg, running)
  return running
}

/** The drive of every leg between these stops: undefined while it is looked up, null when there is none. */
export function useLegs(stops: LonLat[]): (GeoRouteDto | null | undefined)[] {
  const legs = stops.slice(1).map((stop, i) => legKey(stops[i]!, stop))
  const key = legs.join('|')
  const [, redraw] = useState(0)
  useEffect(() => {
    let gone = false
    const missing = key.split('|').filter((leg) => leg && !known.has(leg))
    if (missing.length === 0) return
    void Promise.all(missing.map(ask)).then(() => !gone && redraw((n) => n + 1))
    return () => {
      gone = true
    }
  }, [key])
  return legs.map((leg) => known.get(leg))
}

/** The drive through the stops of a day, one leg after another. Null until all of it is known. */
function useDriveThrough(stops: LonLat[]): GeoRouteDto | null {
  const found = useLegs(stops)
  if (found.length === 0 || found.some((one) => !one)) return null
  const all = found as GeoRouteDto[]
  return { line: all.flatMap((one) => one.line), seconds: all.reduce((sum, one) => sum + one.seconds, 0), meters: all.reduce((sum, one) => sum + one.meters, 0) }
}

/** The trip on the map: the whole of it, or one day with the drive between its places. */
export function TripMap({
  data,
  days,
  day,
  airport,
  focus,
  lit,
  slotLabel,
  words,
  changeable,
  onFocus,
  onChange,
  onDetails,
  onCopied,
  cover: own,
  calm,
}: {
  data: PlanResponse
  days: Day[]
  /** Null shows the whole trip. */
  day: number | null
  airport: Airport | undefined
  focus: string | null
  /** The row under the mouse. */
  lit: string | null
  slotLabel: Record<TimelineSlot, string>
  words: (item: PlanItemDto) => { type: string; facts: string[]; price: string }
  changeable: (item: PlanItemDto) => boolean
  onFocus: (id: string | null) => void
  onChange: (item: PlanItemDto) => void
  onDetails: (place: PlaceSubject, from: HTMLElement) => void
  onCopied: () => void
  /** What stands in front of the map, when it is not the trip page's own sheet. */
  cover?: Cover
  calm?: boolean
}) {
  const st = useSt()
  const { locale } = useLanguage()
  const { time, length } = useDrive()
  const wide = useWide()
  const cover = own ?? (wide ? WIDE : NARROW)
  const { items } = data

  const stay = items.find((item) => item.service?.type === 'stay' && !isOff(item) && spotOf(item))
  const bed = spotOf(stay)
  const shown = day === null ? undefined : days[day]
  const base: LonLat[] = bed ? [[bed.lon, bed.lat]] : []
  const field: LonLat[] = airport ? [[airport.lon, airport.lat]] : []
  const visits = useMemo(
    () =>
      days.flatMap((one, index) =>
        one.entries.flatMap(({ item, slot }) => {
          const spot = item.service?.type === 'activity' && !isOff(item) ? spotOf(item) : null
          return spot ? [{ item, slot, index, ...spot }] : []
        }),
      ),
    [days],
  )
  const today = visits.filter((visit) => visit.index === day).map(({ lon, lat }): LonLat => [lon, lat])

  // What he drives: in from the airport, round the places of the day, or back to the airport.
  const stops: LonLat[] = !shown || shown.kind === 'arrival' ? [...field, ...base, ...(shown ? today : [])] : shown.kind === 'return' ? [...base, ...today, ...field] : [...base, ...today]
  const drive = useDriveThrough(stops)
  const roadKey = stops.map((stop) => stop.join()).join('|')
  const road: Road | null =
    drive && stops.length > 1
      ? { id: roadKey, from: stops[0]!, to: stops[stops.length - 1]!, line: drive.line as LonLat[], label: `${time(drive.seconds)} · ${length(drive.meters / 1000)}` }
      : null

  const pins = useMemo<Pin[]>(() => {
    // One day at a time: the places of the other days would only be in its way.
    const list: Pin[] = visits.filter(({ index }) => day === null || index === day).map(({ item, slot, service, lat, lon }) => {
      const title = cleanServiceTitle(service.title)
      const said = words(item)
      return {
        id: item.id,
        kind: 'activity',
        lat,
        lon,
        label: '',
        name: title,
        note: st(slotLabel[slot]),
        title,
        active: focus === item.id,
        lit: lit === item.id,
        card: { title, price: said.price, meta: service.location ?? '', imageUrl: service.imageUrl, type: said.type, facts: said.facts, chooseLabel: changeable(item) ? st('Change') : undefined },
      }
    })
    if (stay && bed) {
      const title = cleanServiceTitle(bed.service.title)
      const said = words(stay)
      list.unshift({
        id: stay.id,
        kind: 'stay',
        lat: bed.lat,
        lon: bed.lon,
        label: '',
        name: title,
        note: st('Your stay'),
        title,
        chosen: true,
        active: focus === stay.id,
        lit: lit === stay.id,
        card: { title, price: said.price, meta: bed.service.location ?? '', imageUrl: bed.service.imageUrl, type: said.type, facts: said.facts, chooseLabel: changeable(stay) ? st('Change') : undefined },
      })
    }
    if (airport) {
      const name = placeName(airport.city, locale)
      list.push({
        id: airport.code,
        kind: 'airport',
        lat: airport.lat,
        lon: airport.lon,
        label: '',
        name,
        note: airport.code,
        title: `${name}, ${airport.name} (${airport.code})`,
        active: focus === airport.code,
        card: { title: st('{city} airport', { city: name }), price: '', meta: '', type: `${airport.name} (${airport.code})`, query: airport.name },
      })
    }
    return list
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `words` and `changeable` follow `data`
  }, [visits, stay?.id, bed?.lat, bed?.lon, airport?.code, focus, lit, day, locale, st, data])

  const seen: LonLat[] = shown
    ? [...stops, ...(road?.line ?? [])]
    : [...stops, ...(road?.line ?? []), ...visits.filter(({ lat, lon }) => !bed || distanceKm(lat, lon, bed.lat, bed.lon) < NEAR_KM).map(({ lon, lat }): LonLat => [lon, lat])]
  const only = seen.length === 1 ? seen[0]! : null
  // The landing is the only pin on a plan with nothing in it yet: show the city it lands in,
  // not the runway. A stay or an activity alone keeps the close camera.
  const onlyAirport = Boolean(only && airport && Math.abs(only[0] - airport.lon) < 1e-6 && Math.abs(only[1] - airport.lat) < 1e-6)
  const shot: Shot = only
    ? { kind: 'spot', lat: only[1], lon: only[0], zoom: onlyAirport ? 11.4 : 13.6, pitch: onlyAirport ? 0 : 30, bearing: 0 }
    : seen.length === 0
      ? { kind: 'all' }
      : { kind: 'way', id: `${day ?? 'all'}|${roadKey}|${road ? 'road' : ''}|${visits.length}|${Object.values(cover).join()}`, points: seen }

  const [works, setWorks] = useState<boolean | null>(null)
  if (works === false) return null
  const itemOf = (pin: Pin) => items.find((item) => item.id === pin.id)
  return (
    <div className="tp-map-in" data-ready={works || undefined} style={{ '--cover-t': `${cover.top}px`, '--cover-b': `${cover.bottom}px` } as CSSProperties}>
      <PlannerMap
        pins={pins}
        road={road}
        shot={shot}
        cover={cover}
        shown
        calm={calm}
        onPin={(pin) => onFocus(focus === pin.id ? null : pin.id)}
        onCard={(pin) => {
          const item = itemOf(pin)
          if (item) onChange(item)
        }}
        onDetails={(pin, card) => {
          const item = itemOf(pin)
          const own = item?.service ? serviceSubject(item.service, words(item)) : null
          onDetails(own ?? { kind: pin.kind, osm: pin.osm, title: pin.card?.title ?? pin.title, query: pin.card?.query, lat: pin.lat, lon: pin.lon, type: pin.card?.type }, card)
        }}
        onShare={(pin) => void sharePlace({ title: pin.card?.title ?? pin.title, meta: pin.card?.meta, lat: pin.lat, lon: pin.lon }).then((copied) => copied && onCopied())}
        onBlank={() => onFocus(null)}
        onReady={setWorks}
      />
    </div>
  )
}
