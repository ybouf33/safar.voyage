'use client'

import dynamic from 'next/dynamic'
import { useMemo, useState, type CSSProperties } from 'react'
import { Navigation } from 'lucide-react'
import type { GeoRouteDto, OrderStopDto } from '@safar/shared'
import { useKnownAirports } from '@/lib/airports'
import { placeName } from '@/components/landing/home/names'
import { LanguageProvider } from '@/components/landing/language'
import type { Cover, Pin, Shot } from '@/components/landing/planner/map'
import type { LonLat, Road } from '@/components/landing/planner/road'
import { useDrive } from '@/components/landing/planner/when'
import { useLegs } from '@/components/landing/trip/trip-map'
import { useDash } from '../i18n'
import { useW } from '../me/words'
import '@/components/landing/planner/planner.css'
import '@/components/landing/trip/trip.css'

const PlannerMap = dynamic(() => import('@/components/landing/planner/map').then((module) => module.PlannerMap), { ssr: false })
const COVER: Cover = { top: 26, right: 26, bottom: 30, left: 26 }
const nothing = () => undefined

/** The name of a stop in the language of the page. An airport is known by its city. */
export function useStopName() {
  const w = useW()
  const { locale } = useDash()
  const airports = useKnownAirports()
  return (stop: OrderStopDto) => {
    const airport = airports.find((one) => one.name === stop.name)
    return airport ? w('{city} airport', { city: placeName(airport.city, locale) }) : placeName(stop.name, locale)
  }
}
/** "Marrakech airport → Riad Dar Safar", or null for an order without a road. */
export function useRoadText() {
  const name = useStopName()
  return (road: OrderStopDto[] | null) => (road && road.length > 1 ? `${name(road[0]!)} → ${name(road[road.length - 1]!)}` : null)
}

/** The stops as pins and the drive through them, for any map of the dashboard. */
export function useRoad(stops: OrderStopDto[]) {
  const name = useStopName()
  const { locale } = useDash()
  const { time, length } = useDrive()
  const key = stops.map(({ lat, lon }) => `${lon},${lat}`).join('|')
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is the stops
  const points = useMemo(() => stops.map(({ lat, lon }): LonLat => [lon, lat]), [key])
  const legs = useLegs(points)
  const known = legs.length > 0 && legs.every(Boolean) ? (legs as GeoRouteDto[]) : null
  const line = useMemo(() => known?.flatMap((one) => one.line as LonLat[]) ?? null, [key, known !== null]) // eslint-disable-line react-hooks/exhaustive-deps
  const km = known ? known.reduce((sum, one) => sum + one.meters, 0) / 1000 : null
  const seconds = known ? known.reduce((sum, one) => sum + one.seconds, 0) : null
  const total = km !== null && seconds !== null ? { length: length(km), time: time(seconds) } : null
  const road: Road | null = line && total ? { id: key, from: points[0]!, to: points[points.length - 1]!, line, label: `${total.time} · ${total.length}` } : null
  const pins = useMemo(
    () =>
      stops.map((stop, index): Pin => {
        const title = name(stop)
        return { id: `stop-${index}`, kind: stop.kind === 'city' ? 'place' : stop.kind, lat: stop.lat, lon: stop.lon, label: '', name: title, title, chosen: index === stops.length - 1 }
      }),
    [key, locale], // eslint-disable-line react-hooks/exhaustive-deps -- the names follow the language
  )
  const shot: Shot = stops.length === 1 ? { kind: 'spot', lat: stops[0]!.lat, lon: stops[0]!.lon, zoom: 12 } : { kind: 'way', id: `${key}|${line ? 'road' : ''}`, points: [...points, ...(line ?? [])] }
  return { pins, road, shot, total, legs: legs.map((leg) => (leg ? `${time(leg.seconds)} · ${length(leg.meters / 1000)}` : null)) }
}

function OrderRoadIn({ stops, price }: { stops: OrderStopDto[]; price: string | null }) {
  const w = useW()
  const name = useStopName()
  const { pins, road, shot, total, legs } = useRoad(stops)
  const [works, setWorks] = useState<boolean | null>(null)
  const last = stops.length - 1
  /** Only one end of the ride is known. */
  const alone = last === 0
  const spot = ({ lat, lon }: OrderStopDto) => `${lat},${lon}`
  const between = stops.slice(1, last).map(spot).join('|')
  return (
    <section className="pro-road" aria-label={w('The road')}>
      {works !== false && (
        <div className="tp-map pro-road-map">
          <div className="tp-map-in" data-ready={works || undefined} style={{ '--cover-t': `${COVER.top}px`, '--cover-b': `${COVER.bottom}px` } as CSSProperties}>
            <PlannerMap pins={pins} road={road} shot={shot} cover={COVER} shown calm plain onPin={nothing} onDetails={nothing} onShare={nothing} onReady={setWorks} />
          </div>
        </div>
      )}
      <div className="pro-road-text">
        <ol>
          {stops.map((stop, index) => (
            <li key={index} data-end={index === last || undefined}>
              <small>{w(alone ? 'Known so far' : index === 0 ? 'Pick-up' : index === last ? 'Drop-off' : 'Stop')}</small>
              <b>{name(stop)}</b>
              {legs[index] && last > 1 && <span><bdi>{legs[index]}</bdi></span>}
            </li>
          ))}
          {alone && <li data-end><small>{w('The other end of this ride is not given yet.')}</small></li>}
        </ol>
        <div>
          {total && <p><b><bdi>{total.length}</bdi></b><span><bdi>{total.time}</bdi></span></p>}
          {price && <p><b><bdi>{price}</bdi></b><span>{w('for this road')}</span></p>}
          <a className="sd-soft" href={alone ? `https://www.google.com/maps/search/?api=1&query=${spot(stops[0]!)}` : `https://www.google.com/maps/dir/?api=1&origin=${spot(stops[0]!)}&destination=${spot(stops[last]!)}${between ? `&waypoints=${encodeURIComponent(between)}` : ''}`} target="_blank" rel="noreferrer"><Navigation size={16} aria-hidden="true" />{w(alone ? 'Open in Maps' : 'Open the route')}</a>
        </div>
      </div>
    </section>
  )
}

/** Where a transport order goes: from, to, how far, how long and for how much. */
export function OrderRoad(props: { stops: OrderStopDto[]; price: string | null }) {
  const { locale } = useDash()
  return (
    <LanguageProvider key={locale}>
      <OrderRoadIn {...props} />
    </LanguageProvider>
  )
}
