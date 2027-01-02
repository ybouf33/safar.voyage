'use client'

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, Plane } from 'lucide-react'
import { fill } from '../format'
import { useLanguage } from '../language'
import type { CityRow } from '../types'
import { useCopy } from './copy'
import { COAST, MAP_HEIGHT, MAP_WIDTH, OUTLINE, isInside, project, type LonLat } from './morocco'
import { ease, mix, seg, useAutoScroll, useScene, useStill } from './motion'
import { placeKey, placeName, placeTagline } from './names'

/** Closest the camera gets. The map is laid out at this size and scaled down, so it stays sharp. */
const CLOSEST = 2.5
const START = 0.1
const END = 0.9

/** Used only when a city was saved with another city's position. */
const KNOWN: Record<string, LonLat> = { zagora: [-5.84, 30.33], ouarzazate: [-6.9, 30.92], fes: [-5.0, 34.03] }

type Stop = { city: CityRow; x: number; y: number; photo: string | null; live: boolean }

/** Round the country and home: the other cities clockwise from the north, the open one last. */
function plan(cities: CityRow[]): Stop[] {
  const spots = new Set<string>()
  const photos = new Set<string>()
  const stops = [...cities]
    .sort((a, b) => Number(placeKey(a.city) in KNOWN) - Number(placeKey(b.city) in KNOWN))
    .flatMap((city): Stop[] => {
      if (typeof city.lat !== 'number' || typeof city.lon !== 'number') return []
      const known = KNOWN[placeKey(city.city)]
      const spot = `${city.lat},${city.lon}`
      const [lon, lat] = spots.has(spot) && known ? known : [city.lon, city.lat]
      spots.add(spot)
      const [x, y] = project(lon, lat)
      const photo = city.image && !photos.has(city.image) ? city.image : null
      if (city.image) photos.add(city.image)
      return [{ city, x, y, photo, live: !city.comingSoon && city.serviceCount > 0 }]
    })
  const home = stops.find((stop) => stop.live) ?? stops[stops.length - 1]
  if (!home) return []
  const turn = (stop: Stop) => (Math.atan2(stop.x - home.x, home.y - stop.y) + Math.PI * 2) % (Math.PI * 2)
  return [...stops.filter((stop) => stop !== home).sort((a, b) => turn(a) - turn(b)), home]
}

type Leg = { x0: number; y0: number; cx: number; cy: number; x1: number; y1: number }

const legsOf = (stops: Stop[]): Leg[] =>
  stops.slice(1).map((to, i) => {
    const from = stops[i]!
    const dx = to.x - from.x
    const dy = to.y - from.y
    // Bows outwards, away from the middle of the loop.
    return { x0: from.x, y0: from.y, x1: to.x, y1: to.y, cx: from.x + dx / 2 + dy * 0.24, cy: from.y + dy / 2 - dx * 0.24 }
  })

const along = (leg: Leg, t: number) => {
  const u = 1 - t
  return {
    x: u * u * leg.x0 + 2 * u * t * leg.cx + t * t * leg.x1,
    y: u * u * leg.y0 + 2 * u * t * leg.cy + t * t * leg.y1,
    turn: (Math.atan2(2 * u * (leg.cy - leg.y0) + 2 * t * (leg.y1 - leg.cy), 2 * u * (leg.cx - leg.x0) + 2 * t * (leg.x1 - leg.cx)) * 180) / Math.PI,
  }
}

function dotPath(): string {
  const ring = OUTLINE.map(([lon, lat]) => project(lon, lat))
  let path = ''
  for (let row = 0, y = 6; y < MAP_HEIGHT; row++, y += 11.5) {
    for (let x = row % 2 ? 6 : 12.6; x < MAP_WIDTH; x += 13.2) if (isInside(x, y, ring)) path += `M${x.toFixed(1)} ${y.toFixed(1)}h0`
  }
  return path
}

const line = (points: LonLat[]) => points.map(([lon, lat], i) => `${i ? 'L' : 'M'}${project(lon, lat).map((n) => n.toFixed(1)).join(' ')}`).join('')

/** A night flight over Morocco. Each city lights up as the plane reaches it; the last one is open. */
export function Journey({ cities }: { cities: CityRow[] }) {
  const { t, locale } = useLanguage()
  const copy = useCopy()
  const still = useStill()
  const stops = useMemo(() => plan(cities), [cities])
  const legs = useMemo(() => legsOf(stops), [stops])
  const last = stops.length - 1
  const [now, setNow] = useState(last)
  const [dots, setDots] = useState('')
  const section = useRef<HTMLElement>(null)
  const pin = useRef<HTMLDivElement>(null)
  const map = useRef<HTMLDivElement>(null)
  const jet = useRef<HTMLDivElement>(null)
  const head = useRef<HTMLDivElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const trail = useRef<SVGSVGElement>(null)
  const shown = useRef(last)

  useEffect(() => setDots(dotPath()), [])
  // The flight plays by itself: about two seconds from one city to the next.
  useAutoScroll(section, pin, last > 0 ? last * 2 + 2 : 0)

  useScene(section, pin, (p) => {
    const stage = pin.current
    const sheet = map.current
    if (!stage || !sheet || !jet.current || last < 0) return
    const wide = stage.clientWidth >= 1024
    const w = stage.clientWidth
    const h = Math.min(stage.clientHeight, window.innerHeight)
    const rtl = getComputedStyle(stage).direction === 'rtl'

    const u = seg(p, START, END) * last
    const leg = Math.min(legs.length - 1, Math.floor(u))
    const t01 = legs.length ? ease(seg(u - leg, 0.14, 0.86)) : 1
    const at = legs.length ? along(legs[leg]!, t01) : { x: stops[0]!.x, y: stops[0]!.y, turn: -30 }
    const home = stops[last]!
    const dive = ease(seg(p, 0, START + 0.04))
    const landed = ease(seg(p, 0.86, 1))

    // Camera: the whole country first, then beside the plane, then down over the open city.
    const unit = sheet.offsetWidth / MAP_WIDTH / CLOSEST
    const zoom = mix(mix(1, 1.72, dive), 2.35, landed)
    // On a phone the plane keeps to the middle of the room left between the title and the card.
    const under = (head.current?.offsetTop ?? 0) + (head.current?.offsetHeight ?? 0)
    const above = card.current?.offsetTop ?? h
    const ax = wide ? w * (rtl ? 0.34 : 0.66) : w * 0.5
    const ay = wide ? h * 0.54 : (under + above + mix(70, 20, landed)) / 2
    const lean = wide ? 0.3 : 0.06
    const wholeY = wide ? MAP_HEIGHT * 0.47 : (ay - under - 34) / unit
    const cx = mix(mix(MAP_WIDTH * (wide ? 0.52 : 0.6), mix(at.x, home.x, lean), dive), home.x, landed)
    const cy = mix(mix(wholeY, mix(at.y, home.y, lean), dive), home.y, landed)
    const scale = zoom / CLOSEST
    sheet.style.transform = `translate3d(${(ax - cx * unit * zoom).toFixed(2)}px, ${(ay - cy * unit * zoom).toFixed(2)}px, 0) scale(${scale.toFixed(4)})`
    sheet.style.setProperty('--fix', (1 / scale).toFixed(4))
    sheet.style.setProperty('--names', wide ? '1' : seg(dive, 0.55, 1).toFixed(3))
    jet.current.style.transform = `translate3d(${(at.x * unit * CLOSEST).toFixed(2)}px, ${(at.y * unit * CLOSEST).toFixed(2)}px, 0) rotate(${(at.turn + 45).toFixed(2)}deg) scale(${(1 / scale).toFixed(4)})`
    jet.current.style.opacity = String(1 - seg(p, 0.93, 0.99))
    trail.current?.querySelectorAll('path').forEach((path, i) => {
      path.style.strokeDashoffset = String(i < leg ? 0 : i > leg ? 1 : 1 - t01)
    })

    const reached = p < START * 0.6 ? 0 : Math.min(last, leg + (t01 > 0.62 ? 1 : 0))
    if (reached !== shown.current) {
      shown.current = reached
      setNow(reached)
    }
  })

  if (stops.length === 0) return null
  const fly = (index: number) => {
    const node = section.current
    if (!node || !pin.current || still) return setNow(index)
    const p = last ? START + (index / last) * (END - START) : 1
    window.scrollTo({ top: node.getBoundingClientRect().top + window.scrollY + (index === last ? 1 : p) * (node.offsetHeight - pin.current.offsetHeight), behavior: 'smooth' })
  }
  const home = stops[last]!
  const live = placeName(home.city.city, locale)

  return (
    <section ref={section} id="destinations" className="hm-journey" data-tone="dark">
      <i className="hm-lip" aria-hidden="true" />
      <div ref={pin} className="hm-pin hm-journey-pin">
        <div ref={map} className="hm-map" role="group" aria-label={copy.journey.route} style={{ '--zoom': CLOSEST, aspectRatio: `${MAP_WIDTH} / ${MAP_HEIGHT}` } as CSSProperties}>
          <svg viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} aria-hidden="true">
            <path d={`${line(OUTLINE)}Z`} className="hm-map-land" />
            <path d={dots} className="hm-map-dots" />
            <path d={line(COAST)} className="hm-map-shore hm-map-shore--glow" />
            <path d={line(COAST)} className="hm-map-shore" />
          </svg>
          <svg ref={trail} viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`} aria-hidden="true">
            {legs.map((leg, i) => (
              <path key={i} d={`M${leg.x0} ${leg.y0}Q${leg.cx} ${leg.cy} ${leg.x1} ${leg.y1}`} pathLength={1} className="hm-map-trail" />
            ))}
          </svg>
          {stops.map((stop, i) => (
            <button
              key={stop.city.city}
              type="button"
              className="hm-spot"
              data-live={stop.live || undefined}
              data-on={i <= now || undefined}
              data-now={i === now || undefined}
              data-west={stops.some((other) => other.x > stop.x && other.x - stop.x < MAP_WIDTH * 0.2 && Math.abs(other.y - stop.y) < MAP_HEIGHT * 0.05) || undefined}
              style={{ left: `${(stop.x / MAP_WIDTH) * 100}%`, top: `${(stop.y / MAP_HEIGHT) * 100}%` }}
              onClick={() => fly(i)}
              aria-label={`${placeName(stop.city.city, locale)}. ${stop.live ? copy.journey.live : copy.journey.soon}`}
            >
              <i aria-hidden="true" />
              <span aria-hidden="true">{placeName(stop.city.city, locale)}</span>
            </button>
          ))}
          <div ref={jet} className="hm-jet" aria-hidden="true">
            <Plane />
          </div>
        </div>
        <div className="hm-journey-veil" aria-hidden="true" />

        <div className="hm-safe hm-journey-ui">
          <div ref={head} className="hm-journey-head">
            <h2>{copy.journey.title}</h2>
            <p>{fill(copy.journey.body, { live })}</p>
          </div>
          <div ref={card} className="hm-city" aria-live="polite">
            {stops.map((stop, i) => {
              const name = placeName(stop.city.city, locale)
              return (
                <article key={stop.city.city} className="hm-city-card" data-on={i === now || undefined} inert={i !== now}>
                  <div className="hm-city-photo">
                    {stop.photo ? <Image src={stop.photo} alt="" fill sizes="(min-width: 1024px) 420px, 130px" style={{ objectPosition: stop.city.focus ?? undefined }} /> : null}
                  </div>
                  <div className="hm-city-text">
                    <p className="hm-city-state" data-live={stop.live || undefined}>
                      <i aria-hidden="true" />
                      {stop.live ? copy.journey.live : copy.journey.soon}
                    </p>
                    <h3>{name}</h3>
                    <p>{stop.live ? fill(copy.journey.services, { n: stop.city.serviceCount }) : placeTagline(stop.city.tagline ?? '', locale)}</p>
                  </div>
                  {stop.live ? (
                    <Link href={`/start?city=${encodeURIComponent(stop.city.city)}`} className="hm-btn hm-btn--white">
                      {fill(copy.journey.cta, { city: name })}
                      <span className="hm-btn-dot" aria-hidden="true">
                        <ArrowRight className="h-[18px] w-[18px] rtl:-scale-x-100" />
                      </span>
                    </Link>
                  ) : null}
                </article>
              )
            })}
          </div>
          <a className="hm-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            © OpenStreetMap contributors
          </a>
        </div>
      </div>
      <p className="sr-only">{t.destinations.intro}</p>
    </section>
  )
}
