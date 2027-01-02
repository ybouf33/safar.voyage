'use client'

import { useWayLines, type WayEnds } from './ways'
import dynamic from 'next/dynamic'
import { useEffect, useMemo, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { cleanServiceTitle, distanceKm, fareOf, legOn, tripLegs, type TripLeg, type Airport, type GeoRouteDto, type PlanItemDto, type PlanResponse, type ServiceDto, type TimelineSlot } from '@safar/shared'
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
/** With the bar of the day at the foot of the map. */
const WIDE_DAY: Cover = { ...WIDE, bottom: 88 }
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
export const useLegs = (stops: LonLat[]) => useRoutes(stops.slice(1).map((stop, i) => [stops[i]!, stop]))

/** The drive of each pair of places; null asks for none. */
export function useRoutes(pairs: ([LonLat, LonLat] | null)[]): (GeoRouteDto | null | undefined)[] {
  const legs = pairs.map((pair) => (pair ? legKey(pair[0], pair[1]) : ''))
  const key = legs.join('|')
  const [, redraw] = useState(0)
  useEffect(() => {
    let gone = false
    const missing = [...new Set(key.split('|'))].filter((leg) => leg && !known.has(leg))
    if (missing.length === 0) return
    // A few at a time: the service looks up no more than six roads at once.
    void (async () => {
      for (let i = 0; i < missing.length && !gone; i += 3) {
        await Promise.all(missing.slice(i, i + 3).map(ask))
        if (!gone) redraw((n) => n + 1)
      }
    })()
    return () => {
      gone = true
    }
  }, [key])
  return legs.map((leg) => (leg ? known.get(leg) : null))
}

/** A place of the day, in the order he reaches it. `n` is the number of a visit, in the list and on its pin. */
export type Stop = { id: string; kind: 'airport' | 'stay' | 'city' | 'activity'; at: LonLat; name: string; n?: number }
/** The pin of the city itself, when nobody has said yet where he sleeps. */
export const CENTRE = 'centre'
type Centre = { lat: number; lon: number }
/** The middle of each city of the trip, by its name. */
export type Centres = Record<string, Centre>
const centreId = (legs: TripLeg[], leg: TripLeg) => (leg === legs[0] ? CENTRE : `${CENTRE}:${leg.city}`)
/** The stay of one city of the trip that has a place on the map. */
export const stayIn = (items: PlanItemDto[], legs: TripLeg[], leg: TripLeg) =>
  items.find((item) => item.service?.type === 'stay' && !isOff(item) && spotOf(item) && (legs.length === 1 || item.dayIndex === leg.from))

/** In from the airport, round the places of the day from where he sleeps, or back to the airport. */
export function stopsOf({ items, plan }: Pick<PlanResponse, 'items' | 'plan'>, shown: Day | undefined, airport: Airport | undefined, centres: Centres = {}, home: Airport | undefined = airport): Stop[] {
  const legs = tripLegs(plan)
  const baseOf = (leg: TripLeg): Stop[] => {
    const stay = stayIn(items, legs, leg)
    const bed = spotOf(stay)
    const centre = centres[leg.city]
    if (bed) return [{ id: stay!.id, kind: 'stay', at: [bed.lon, bed.lat], name: cleanServiceTitle(bed.service.title) }]
    return centre ? [{ id: centreId(legs, leg), kind: 'city', at: [centre.lon, centre.lat], name: '' }] : []
  }
  const leg = legOn(legs, shown?.dayIndex ?? 0)
  // The day he changes city starts where he slept.
  const base = [...(shown && leg.from > 0 && shown.dayIndex === leg.from ? baseOf(legOn(legs, leg.from - 1)) : []), ...baseOf(leg)]
  const field = (one: Airport | undefined): Stop[] => (one ? [{ id: one.code, kind: 'airport', at: [one.lon, one.lat], name: one.code }] : [])
  const visits = (shown?.entries ?? [])
    .flatMap(({ item }) => {
      const spot = item.service?.type === 'activity' && !isOff(item) ? spotOf(item) : null
      return spot ? [{ item, spot }] : []
    })
    .map(({ item, spot }, at): Stop => ({ id: item.id, kind: 'activity', at: [spot.lon, spot.lat], name: cleanServiceTitle(spot.service.title), n: at + 1 }))
  if (!shown || shown.kind === 'arrival') return [...field(airport), ...base, ...visits]
  return shown.kind === 'return' ? [...base, ...visits, ...field(home)] : [...base, ...visits]
}

/** The drive through the stops of a day, one leg after another. Null until all of it is known. */
export function useDriveThrough(stops: LonLat[], first?: GeoRouteDto): GeoRouteDto | null {
  const roads = useLegs(stops)
  const found = first ? [first, ...roads.slice(1)] : roads
  if (found.length === 0 || found.some((one) => one === undefined)) return null
  // Two places next to each other have no road between them: the rest of the day is still drawn.
  const all = found.filter((one): one is GeoRouteDto => Boolean(one))
  const missing = found.some((one, i) => !one && distanceKm(stops[i]![1], stops[i]![0], stops[i + 1]![1], stops[i + 1]![0]) > 0.2)
  if (all.length === 0 || missing) return null
  return { line: all.flatMap((one) => one.line), seconds: all.reduce((sum, one) => sum + one.seconds, 0), meters: all.reduce((sum, one) => sum + one.meters, 0) }
}

const NO_CENTRES: Centres = {}
const NO_WAYS: WayEnds[] = []

/** The trip on the map: the whole of it, or one day with the drive between its places. */
export function TripMap({
  data,
  days,
  day,
  airport,
  home: leavesFrom = airport,
  centres = NO_CENTRES,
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
  live,
}: {
  data: PlanResponse
  days: Day[]
  /** Null shows the whole trip. */
  day: number | null
  airport: Airport | undefined
  /** Where he flies home from, when it is another one. */
  home?: Airport
  /** The middle of the city: stands in for a stay whose address is not known. */
  centres?: Centres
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
  /** Where he is, and the road to his next place, which takes the place of the day's own. */
  live?: { at: LonLat; to: LonLat | null; toId: string; road: GeoRouteDto | null } | null
}) {
  const st = useSt()
  const { locale } = useLanguage()
  const { time, length } = useDrive()
  const wide = useWide()
  const cover = own ?? (!wide ? NARROW : day === null ? WIDE : WIDE_DAY)
  const { items } = data

  const shown = day === null ? undefined : days[day]
  /** Where he sleeps: in every city, or only in the ones of the day on show. */
  const homes = useMemo(() => {
    const legs = tripLegs(data.plan)
    const there = day === null ? legs : legs.filter((leg) => leg === legOn(legs, day) || (day > 0 && leg === legOn(legs, day - 1)))
    return there.map((leg) => {
      const stay = stayIn(items, legs, leg)
      return { city: leg.city, id: centreId(legs, leg), stay, bed: spotOf(stay), centre: centres[leg.city] }
    })
  }, [data.plan, items, day, centres])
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
  const landsAt = airport
  const stops = stopsOf(data, shown, airport, centres, leavesFrom).map((stop) => stop.at)
  // The day he takes the train to the next city is drawn over the tracks.
  const train = shown && data.plan.journeys?.find((one) => one.day === shown.dayIndex && one.mode === 'train' && tripLegs(data.plan).some((leg) => leg.from > 0 && leg.from === one.day && leg.city === one.to))
  const [rail] = useWayLines(train && stops.length > 1 ? [{ from: stops[0]!, to: stops[1]!, fromCity: train.from, toCity: train.to, train: true }] : NO_WAYS)
  const drive = useDriveThrough(stops, train && rail?.seconds === 0 ? { ...rail, seconds: (fareOf(train)?.minutes ?? 0) * 60 } : undefined)
  const roadKey = `${stops.map((stop) => stop.join()).join('|')}${train ? '|train' : ''}`
  const ahead = live?.to && live.road ? live.road : null
  const road: Road | null = ahead
    ? { id: `live|${live!.toId}|${ahead.line[0]?.join()}|${ahead.meters}`, from: live!.at, to: live!.to!, line: ahead.line as LonLat[], label: `${time(ahead.seconds)} · ${length(ahead.meters / 1000)}`, live: true }
    : live
      ? null
      : drive && stops.length > 1
      ? { id: roadKey, from: stops[0]!, to: stops[stops.length - 1]!, line: drive.line as LonLat[], label: `${time(drive.seconds)} · ${length(drive.meters / 1000)}` }
      : null

  const pins = useMemo<Pin[]>(() => {
    // One day at a time: the places of the other days would only be in its way.
    const list: Pin[] = visits.filter(({ index }) => day === null || index === day).map(({ item, slot, service, lat, lon }, at) => {
      const title = cleanServiceTitle(service.title)
      const said = words(item)
      return {
        id: item.id,
        kind: 'activity',
        lat,
        lon,
        // Its turn in the day, the same number as in the list.
        label: day === null ? '' : String(at + 1),
        name: title,
        note: st(slotLabel[slot]),
        title,
        active: focus === item.id,
        lit: lit === item.id,
        card: { title, price: said.price, meta: service.location ?? '', imageUrl: service.imageUrl, type: said.type, facts: said.facts, chooseLabel: changeable(item) ? st('Change') : undefined },
      }
    })
    for (const { city, id, stay, bed, centre } of [...homes].reverse()) {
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
        note: st('Accommodation'),
        title,
        chosen: true,
        active: focus === stay.id,
        lit: lit === stay.id,
        card: { title, price: said.price, meta: bed.service.location ?? '', imageUrl: bed.service.imageUrl, type: said.type, facts: said.facts, chooseLabel: changeable(stay) ? st('Change') : undefined },
      })
    }
    if (!bed && centre) {
      const name = placeName(city, locale)
      list.unshift({
        id,
        kind: 'city',
        lat: centre.lat,
        lon: centre.lon,
        label: '',
        name,
        note: st('City centre'),
        title: `${name}, ${st('City centre')}`,
        active: focus === id,
        lit: lit === id,
        card: { title: name, price: '', meta: st('The route uses the city centre until your accommodation address is known.'), type: st('City centre'), query: city },
      })
    }
    }
    for (const airport of new Set([landsAt, leavesFrom])) {
      if (!airport) continue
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
        lit: lit === airport.code,
        card: { title: st('{city} airport', { city: name }), price: '', meta: '', type: `${airport.name} (${airport.code})`, query: airport.name },
      })
    }
    return list
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `words` and `changeable` follow `data`
  }, [visits, homes, airport?.code, leavesFrom?.code, focus, lit, day, locale, st, data])

  const home = homes.map((one) => one.bed ?? one.centre).find(Boolean)
  const seen: LonLat[] = shown
    ? [...stops, ...(road?.line ?? [])]
    : [...stops, ...(road?.line ?? []), ...visits.filter(({ lat, lon }) => !home || distanceKm(lat, lon, home.lat, home.lon) < NEAR_KM).map(({ lon, lat }): LonLat => [lon, lat])]
  const only = seen.length === 1 ? seen[0]! : null
  // The landing is the only pin on a plan with nothing in it yet: show the city it lands in,
  // not the runway. A stay or an activity alone keeps the close camera.
  const onlyAirport = Boolean(only && airport && Math.abs(only[0] - airport.lon) < 1e-6 && Math.abs(only[1] - airport.lat) < 1e-6)
  // Framed again only for another place: between two, he moves the map as he likes.
  const shot: Shot = live?.to
    ? { kind: 'way', id: `live|${live.toId}|${ahead ? 'road' : ''}|${Object.values(cover).join()}`, points: [live.at, live.to, ...((ahead?.line ?? []) as LonLat[])] }
    : only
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
        me={live?.at ?? null}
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
