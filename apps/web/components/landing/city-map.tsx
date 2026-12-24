'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { Map as MlMap, Marker } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { Box, LocateFixed, Minus, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Destination } from './start-trip-page'
import { distanceKm, type Airport } from './airports'
import { addPlaces } from '@/components/places/map-places'
import { loadMapSettings, resolveMapStyle, type MapProvider } from './map-style'
import { useSt } from './start-i18n'

// The bundler does not ship MapLibre's module worker; it is served from /public.
// (Copied from node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs — recopy after upgrading.)
maplibregl.setWorkerUrl('/vendor/maplibre-gl-worker.mjs')

export type MapPoint = { id: string; title: string; price: string; lat: number; lon: number }
const NO_POINTS: MapPoint[] = []

/**
 * The route the source was last given, as the geometry itself. Every `setData` makes the map
 * render, and a render that ends is an `idle`, so pushing the same line again was a loop:
 * setData, idle, setData. Comparing the coordinates is what ends it.
 */
type RouteMap = MlMap & { safarRoute?: string }

/** Dashed line from the arrival airport to the city, under the labels. */
function drawRoute(map: MlMap, from: Airport | null, to: { lat: number; lon: number } | undefined) {
  if (!map.isStyleLoaded()) return
  const source = map.getSource('airport-route') as maplibregl.GeoJSONSource | undefined
  const key = from && to ? `${from.lon},${from.lat}|${to.lon},${to.lat}` : ''
  const holder = map as RouteMap
  // A source that is gone (the provider switched and the style reloaded) always redraws.
  if (source && holder.safarRoute === key) return
  const data: GeoJSON.Feature = {
    type: 'Feature',
    properties: {},
    geometry: { type: 'LineString', coordinates: from && to ? [[from.lon, from.lat], [to.lon, to.lat]] : [] },
  }
  if (source) {
    source.setData(data)
    holder.safarRoute = key
    return
  }
  map.addSource('airport-route', { type: 'geojson', data })
  map.addLayer({
    id: 'airport-route',
    type: 'line',
    source: 'airport-route',
    layout: { 'line-cap': 'round' },
    paint: { 'line-color': '#ea580c', 'line-width': 4, 'line-dasharray': [0.5, 2] },
  })
  // Only remembered once the source actually took it: a throw here must be retried, not skipped.
  holder.safarRoute = key
}

/**
 * Interactive destination map: every city from the catalogue is a photo pin,
 * the selected one grows into a card and the camera flies to it with a gentle
 * 3D tilt. Clicking a pin selects that city.
 */

/** Height of the pill's tail in pixels: the marker is pushed down by it so the tip is the anchor. */
const PILL_OFFSET: [number, number] = [0, 6]

const PILL_GLYPHS = {
  bed: '<path d="M3 18V7"/><path d="M3 12h11a4 4 0 0 1 4 4v2"/><path d="M3 18h18"/>',
  pin: '<path d="M12 21s7-5.4 7-11a7 7 0 1 0-14 0c0 5.6 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/>',
  plane: '<path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/>',
} as const

/** The icon square that sits at the left of every pill on the map. */
function pillIcon(kind: keyof typeof PILL_GLYPHS) {
  const span = document.createElement('span')
  span.className = 'cm-point__icon'
  span.setAttribute('aria-hidden', 'true')
  span.innerHTML = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${PILL_GLYPHS[kind]}</svg>`
  return span
}

/** A group of overlapping pills: one pill carrying the count, which zooms in on tap. */
function groupPill(count: number, kind: keyof typeof PILL_GLYPHS, label: string, open: () => void) {
  const el = document.createElement('div')
  el.className = 'cm-point cm-point--cluster'
  el.setAttribute('role', 'button')
  el.tabIndex = 0
  el.title = `${count} ${label}`
  const strong = document.createElement('strong')
  strong.textContent = String(count)
  const text = document.createElement('span')
  text.className = 'cm-point__title cm-point__title--cluster'
  text.textContent = label
  el.append(pillIcon(kind), strong, text)
  el.addEventListener('click', (event) => {
    event.stopPropagation()
    open()
  })
  el.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      open()
    }
  })
  return el
}

/**
 * One pill per spot, for every kind of marker: pills that would land on top of each other
 * collapse into a single count pill, and zooming in splits the group again.
 */
function placePills(
  map: MlMap,
  items: Array<{ el: HTMLElement; lat: number; lon: number }>,
  make: (count: number, lat: number, lon: number) => HTMLElement,
) {
  const created: Marker[] = []
  const run = () => {
    created.forEach((marker) => marker.remove())
    created.length = 0
    const groups: Array<{ x: number; y: number; lat: number; lon: number; items: Array<{ el: HTMLElement; lat: number; lon: number }> }> = []
    // A pill whose anchor is outside the canvas renders as a label cut off at the edge, which
    // reads as a broken map. Those are hidden until the camera brings them back in.
    const box = map.getContainer()
    const inside: typeof items = []
    for (const item of items) {
      const { x, y } = map.project([item.lon, item.lat])
      const shown = x >= 6 && y >= 6 && x <= box.clientWidth - 6 && y <= box.clientHeight - 6
      item.el.style.visibility = shown ? 'visible' : 'hidden'
      if (shown) inside.push(item)
    }
    for (const item of inside) {
      const { x, y } = map.project([item.lon, item.lat])
      // The vertical band is the tap target's height, so two pins that could share a tap are
      // grouped into one count pill instead of one of them stealing the other's tap.
      const near = groups.find((group) => Math.abs(group.x - x) < 52 && Math.abs(group.y - y) < 44)
      if (near) {
        near.items.push(item)
        near.x = near.items.reduce((sum, one) => sum + map.project([one.lon, one.lat]).x, 0) / near.items.length
        near.y = near.items.reduce((sum, one) => sum + map.project([one.lon, one.lat]).y, 0) / near.items.length
        near.lat = near.items.reduce((sum, one) => sum + one.lat, 0) / near.items.length
        near.lon = near.items.reduce((sum, one) => sum + one.lon, 0) / near.items.length
      } else {
        groups.push({ x, y, lat: item.lat, lon: item.lon, items: [item] })
      }
    }
    for (const group of groups) {
      if (group.items.length === 1) {
        group.items[0].el.style.visibility = 'visible'
        continue
      }
      group.items.forEach((item) => {
        item.el.style.visibility = 'hidden'
      })
      created.push(
        new maplibregl.Marker({ element: make(group.items.length, group.lat, group.lon), anchor: 'bottom', offset: PILL_OFFSET })
          .setLngLat([group.lon, group.lat])
          .addTo(map),
      )
    }
  }
  run()
  map.on('moveend', run)
  map.on('zoomend', run)
  return () => {
    map.off('moveend', run)
    map.off('zoomend', run)
    created.forEach((marker) => marker.remove())
  }
}

export function CityMap({
  destinations,
  activeKey,
  onSelect,
  airport = null,
  focusLat = null,
  focusLon = null,
  focusNonce = 0,
  points = NO_POINTS,
  bottomInset = 0,
  controlsInset,
  controlsHidden = false,
  onPointClick,
  onSearchArea,
  onReady,
  overview = false,
  noSelection = false,
  airports,
  onAirportSelect,
  openAirports,
  onBlocked,
  hideCities = false,
}: {
  /** Every airport as a plane pin (arrival step); the `airport` prop is the chosen one. */
  airports?: Airport[]
  onAirportSelect?: (code: string) => void
  /** Airport codes a traveller can actually land at today; the rest are shown dimmed. */
  openAirports?: string[]
  /** A tap on a city or airport we cannot plan yet: the caller says why, we never select it. */
  onBlocked?: (name: string) => void
  /** Hide the city photo pins, e.g. while the traveller picks an airport. */
  hideCities?: boolean
  /** Show the whole of Morocco with every city pulsing, instead of zooming on one. */
  overview?: boolean
  /** No city is chosen yet: no pin is highlighted. */
  noSelection?: boolean
  /** Called once the map has drawn (or failed), so the page can stage what comes after it. */
  onReady?: () => void
  destinations: Destination[]
  activeKey: string
  onSelect: (key: string) => void
  airport?: Airport | null
  /** Where the camera goes when the chosen city is not one of the catalogue's pins. */
  focusLat?: number | null
  focusLon?: number | null
  /** Bumped on every pick, so picking the same city again still moves the camera. */
  focusNonce?: number
  /** Places of the current step (stays or activities), shown with their price. */
  points?: MapPoint[]
  /** Phone: how many pixels of the map the step sheet covers at the bottom. */
  bottomInset?: number
  /** Where the phone's control cluster should sit; defaults to the sheet's height. */
  controlsInset?: number
  /** Fade the phone cluster out while a search list covers the map. */
  controlsHidden?: boolean
  /** A phone taps a pin to open its detail instead of hovering it. */
  onPointClick?: (point: { id: string; title: string; price: string; lat: number; lon: number }) => void
  /** Re-runs the caller's search for the area the map is showing now. */
  onSearchArea?: (area: { north: number; south: number; east: number; west: number }) => void
}) {
  const st = useSt()
  const boxRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MlMap | null>(null)
  const markersRef = useRef(new Map<string, Marker>())
  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect
  const [ready, setReady] = useState(false)
  const [mapReady, setMapReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [street, setStreet] = useState(false)
  // The "search this area" pill only shows once the camera has left the area it searched.
  const [areaMoved, setAreaMoved] = useState(false)
  const selectedPointRef = useRef<string | null>(null)
  // null until we know: a fit that runs before this is answered cannot know whether a sheet
  // is covering the map, and one fit with the wrong padding is worse than a fit a frame late.
  const [phoneView, setPhoneView] = useState<boolean | null>(null)
  useEffect(() => {
    const query = window.matchMedia('(max-width: 639px)')
    const sync = () => setPhoneView(query.matches)
    sync()
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [])

  const active = destinations.find((d) => d.key === activeKey) ?? destinations[0]
  // The camera follows the focus point when there is one, so an arrival city the catalogue
  // has no pin for still gets the map instead of another city's position.
  // Everything the map answers to is reduced to a primitive here. A parent that hands a
  // fresh array or object on every render is normal React; it must not read to the map as
  // new geography, because that rebuilt every pin and re-fitted the camera on every
  // keystroke, every sheet move and every validation message.
  const activeCityKey = active?.key ?? ''
  const anchorLat = focusLat != null ? focusLat : active?.lat ?? null
  const anchorLon = focusLon != null ? focusLon : active?.lon ?? null
  const anchor = useMemo(
    () => (anchorLat != null && anchorLon != null ? { lat: anchorLat, lon: anchorLon } : null),
    [anchorLat, anchorLon],
  )
  const destinationsKey = destinations.map((d) => `${d.key}:${d.lat}:${d.lon}:${d.comingSoon ? 1 : 0}`).join('|')
  const pointsKey = points.map((p) => `${p.id}:${p.lat}:${p.lon}:${p.title}`).join('|')
  const airportsKey = `${(airports ?? []).map((a) => `${a.code}:${a.lat}:${a.lon}`).join('|')}#${airport?.code ?? ''}#${
    openAirports ? openAirports.join(',') : '*'
  }`
  // Read through refs inside the effects, so a new array with the same contents is invisible
  // to them: the deps are the keys above.
  const destinationsRef = useRef(destinations)
  destinationsRef.current = destinations
  const pointsRef = useRef(points)
  pointsRef.current = points
  const airportsRef = useRef(airports)
  airportsRef.current = airports
  const airportRef = useRef(airport)
  airportRef.current = airport
  const openAirportsRef = useRef(openAirports)
  openAirportsRef.current = openAirports
  const anchorRef = useRef(anchor)
  anchorRef.current = anchor

  const onReadyRef = useRef(onReady)
  onReadyRef.current = onReady
  useEffect(() => {
    if (ready || failed) onReadyRef.current?.()
  }, [ready, failed])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    const onMove = () => setAreaMoved(true)
    map.on('moveend', onMove)
    return () => {
      map.off('moveend', onMove)
    }
  }, [mapReady])

  const routeRef = useRef<() => void>(() => undefined)
  routeRef.current = () => mapRef.current && drawRoute(mapRef.current, airport, anchor ?? undefined)

  // Create the map once, with the provider that answers.
  useEffect(() => {
    let cancelled = false
    let map: MlMap | null = null
    const markers = markersRef.current
    const start = async () => {
      const settings = await loadMapSettings()
      const found = await resolveMapStyle(settings)
      if (cancelled || !boxRef.current) return
      if (!found) return setFailed(true)
      let provider: MapProvider = found.provider
      let switched = false
      map = new maplibregl.Map({
      container: boxRef.current,
      style: found.style,
      center: anchor ? [anchor.lon, anchor.lat] : [-7.1, 31.8],
      zoom: 6.2,
      pitch: 40,
      bearing: -8,
      attributionControl: { compact: true },
      dragRotate: true,
      cooperativeGestures: false,
    })
      const live = map
      live.scrollZoom.setWheelZoomRate(1 / 300)
      live.on('load', () => {
        setReady(true)
        // Once the style is in, the route is drawn from the data, not from the map going idle.
        routeRef.current()
      })
      // A provider switch reloads the style and takes the source with it: draw it again once.
      live.on('style.load', () => {
        addPlaces(live)
        routeRef.current()
      })
      // Quota reached or key revoked while browsing: move to the other provider once.
      live.on('error', (event) => {
        const status = (event.error as { status?: number } | undefined)?.status
        if (switched || !status || ![401, 403, 429].includes(status)) return
        switched = true
        void resolveMapStyle(settings, provider).then((next) => {
          if (cancelled || !next) return
          provider = next.provider
          live.setStyle(next.style, { diff: false })
        })
      })
      mapRef.current = live
      setMapReady(true)
    }
    void start()
    return () => {
      cancelled = true
      markers.forEach((m) => m.remove())
      markers.clear()
      map?.remove()
      mapRef.current = null
      setMapReady(false)
      setReady(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Photo pins for every destination (rebuilt when the list changes).
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const markers = markersRef.current
    markers.forEach((m) => m.remove())
    markers.clear()
    const items: Array<{ el: HTMLElement; lat: number; lon: number }> = []
    destinationsRef.current.forEach((dest, index) => {
      const el = document.createElement('button')
      el.type = 'button'
      el.className = dest.comingSoon ? 'cm-pin is-soon' : 'cm-pin'
      el.style.animationDelay = `${index * 70}ms`
      el.setAttribute('aria-label', dest.comingSoon ? `${dest.name} — coming soon` : dest.name)
      if (dest.comingSoon) el.setAttribute('aria-disabled', 'true')
      // The pill's contents sit in their own wrapper: MapLibre writes an inline opacity on the
      // marker element itself, which would override any dimming applied to it directly.
      const body = document.createElement('span')
      body.className = 'cm-pin__body'
      body.append(pillIcon('pin'))
      const name = document.createElement('span')
      name.className = 'cm-pin__name'
      name.textContent = dest.name
      body.append(name)
      if (dest.comingSoon) {
        const meta = document.createElement('span')
        meta.className = 'cm-pin__meta'
        meta.textContent = st('Soon')
        body.append(meta)
      }
      el.append(body)
      el.addEventListener('click', (event) => {
        event.stopPropagation()
        // A city we cannot plan yet explains itself rather than swallowing the tap.
        if (dest.comingSoon) {
          onBlockedRef.current?.(dest.name)
          return
        }
        onSelectRef.current(dest.key)
      })
      const marker = new maplibregl.Marker({ element: el, anchor: 'bottom', offset: PILL_OFFSET }).setLngLat([dest.lon, dest.lat]).addTo(map)
      markers.set(dest.key, marker)
      items.push({ el, lat: dest.lat, lon: dest.lon })
    })
    const cleanupGroups = placePills(map, items, (count, lat, lon) =>
      groupPill(count, 'pin', st('cities'), () => map.easeTo({ center: [lon, lat], zoom: Math.min(map.getZoom() + 2, 13), duration: 700 })),
    )
    return () => {
      cleanupGroups()
    }
  }, [destinationsKey, mapReady, st])

  // Plane pins: every airport on the arrival step (or just the chosen one), each one
  // selectable; the chosen one grows into a label with its name.
  const airportMarkersRef = useRef<Marker[]>([])
  const onAirportSelectRef = useRef(onAirportSelect)
  onAirportSelectRef.current = onAirportSelect
  const onBlockedRef = useRef(onBlocked)
  onBlockedRef.current = onBlocked
  useEffect(() => {
    const map = mapRef.current
    airportMarkersRef.current.forEach((marker) => marker.remove())
    airportMarkersRef.current = []
    if (!map) return
    const list = airportsRef.current ?? (airportRef.current ? [airportRef.current] : [])
    const items: Array<{ el: HTMLElement; lat: number; lon: number }> = []
    airportMarkersRef.current = list.map((item) => {
      const el = document.createElement('button')
      el.type = 'button'
      const chosen = item.code === airportRef.current?.code
      // An airport whose city we cannot plan yet stays on the map so the country reads
      // honestly, but it is dimmed and a tap explains itself instead of moving the arrival.
      const open = openAirportsRef.current === undefined || openAirportsRef.current.includes(item.code)
      el.className = chosen ? 'cm-airport is-active' : 'cm-airport'
      if (!open) {
        el.style.opacity = '0.55'
        el.style.filter = 'grayscale(0.7)'
      }
      el.append(pillIcon('plane'))
      const code = document.createElement('span')
      code.className = 'cm-airport__code'
      code.textContent = item.code
      const name = document.createElement('span')
      name.className = 'cm-airport__name'
      name.textContent = item.city
      el.append(code, name)
      el.title = open ? item.name : `${item.name} — ${st('Coming soon')}`
      el.setAttribute('aria-label', open ? item.name : `${item.name} — ${st('Coming soon')}`)
      if (!open) el.setAttribute('aria-disabled', 'true')
      el.addEventListener('click', (event) => {
        event.stopPropagation()
        if (!open) {
          onBlockedRef.current?.(item.city)
          return
        }
        onAirportSelectRef.current?.(item.code)
      })
      if (chosen) el.style.zIndex = '6'
      items.push({ el, lat: item.lat, lon: item.lon })
      return new maplibregl.Marker({ element: el, anchor: 'bottom', offset: PILL_OFFSET }).setLngLat([item.lon, item.lat]).addTo(map)
    })
    const cleanupGroups = placePills(map, items, (count, lat, lon) =>
      groupPill(count, 'plane', st('airports'), () => map.easeTo({ center: [lon, lat], zoom: Math.min(map.getZoom() + 2, 12), duration: 700 })),
    )
    return () => {
      cleanupGroups()
      airportMarkersRef.current.forEach((marker) => marker.remove())
      airportMarkersRef.current = []
    }
  }, [airportsKey, mapReady, st])

  // The canvas has to follow its box: it changes size with the phone sheet, and on a phone
  // the map is hidden entirely on the steps that do not need it.
  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const observer = new ResizeObserver(() => mapRef.current?.resize())
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const elements: Array<{ el: HTMLDivElement; lat: number; lon: number }> = []
    const markers = pointsRef.current.map((point) => {
      const isSelected = selectedPointRef.current === point.id
      const el = document.createElement('div')
      // A place found by the search is not a stay price: it gets its own look.
      el.className = (point as { kind?: string }).kind === 'place' ? 'cm-point cm-point--place' : 'cm-point'
      // The sheet re-renders on a pick, which rebuilds these pins: keep the chosen one marked.
      if (isSelected) el.classList.add('is-selected')
      el.title = point.title
      const isPlace = (point as { kind?: string }).kind === 'place'
      // A stay pin is a price pill: a small icon in a rounded square, then the price. The
      // name stays on the element for screen readers and for the desktop hover.
      if (!isPlace) {
        const icon = document.createElement('span')
        icon.className = 'cm-point__icon'
        icon.setAttribute('aria-hidden', 'true')
        icon.innerHTML =
          '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18V7"/><path d="M3 12h11a4 4 0 0 1 4 4v2"/><path d="M3 18h18"/></svg>'
        el.append(icon)
      }
      const title = document.createElement('span')
      title.className = 'cm-point__title'
      title.textContent = point.title
      const price = document.createElement('strong')
      price.textContent = point.price
      el.append(price, title)
      if (isSelected) el.style.zIndex = '8'
      el.addEventListener('click', (event) => {
        event.stopPropagation()
        selectedPointRef.current = point.id
        elements.forEach((other) => other.el.classList.toggle('is-selected', other.el === el))
        el.style.zIndex = '8'
        onPointClick?.(point)
      })
      elements.push({ el, lat: point.lat, lon: point.lon })
      return new maplibregl.Marker({ element: el, anchor: 'bottom', offset: PILL_OFFSET }).setLngLat([point.lon, point.lat]).addTo(map)
    })

    // Prices in a medina sit on top of each other: the shared pill layout groups them.
    const cleanupGroups = placePills(map, elements, (count, lat, lon) =>
      groupPill(count, 'bed', st('stays'), () => map.easeTo({ center: [lon, lat], zoom: Math.min(map.getZoom() + 2, 15.5), duration: 700 })),
    )
    return () => {
      cleanupGroups()
      markers.forEach((marker) => marker.remove())
    }
  }, [pointsKey, mapReady, st])

  // The sheet's height is read when a flight starts and again when it settles, never as a
  // dependency of the flight itself: while the sheet opens its height changes several times,
  // and re-running the flight on each change restarted the animation, so on a slow phone the
  // camera never reached the city that was just picked.
  const insetRef = useRef(bottomInset)
  insetRef.current = bottomInset
  // Only the fact that the sheet has been measured, never its value: a sheet that changes
  // height must not refit, and a sheet that is measured for the first time must.
  const hasInset = bottomInset > 0

  // Highlight + fly to the selected city.
  useEffect(() => {
    const map = mapRef.current
    const anchor = anchorRef.current
    const airport = airportRef.current
    if (!map || !anchor || !activeCityKey) return
    if (phoneView === null) return
    // The sheet is not measured yet: fitting now would fit for a map that is not there.
    if (phoneView && insetRef.current <= 0) return
    const selectedKey = noSelection ? null : activeCityKey
    markersRef.current.forEach((marker, key) => {
      const el = marker.getElement()
      el.classList.toggle('is-active', key === selectedKey)
      el.classList.toggle('is-overview', overview)
      el.style.zIndex = key === selectedKey ? '5' : '1'
      el.style.display = hideCities ? 'none' : ''
    })
    // Idempotent: it returns immediately unless the airport or the city actually moved.
    routeRef.current()

    const fly = (duration: number) => {
      // The resting sheet's height, as the page measures it: it is a layout height, so
      // collapsing the sheet does not change it. It used to be capped at 40% of the map,
      // which under-reserved a sheet that really covers 62% and left the city behind it.
      // The floor now only stops the strip disappearing entirely.
      const height = map.getContainer().clientHeight || 844
      const inset = Math.max(0, Math.min(insetRef.current, height - 140))
      // Room to leave around the camera: the whole map, or only the strip above the sheet.
      // The selected pin is a wide card, so it keeps clear of the right edge on a phone.
      const pad = inset <= 0 ? { top: 120, bottom: 130, left: 70, right: 90 } : { top: 64, bottom: Math.round(inset) + 32, left: 56, right: 128 }
      // A pick that arrives mid-flight must win: stop the running animation first.
      map.stop()
      if (hideCities && airport) {
        // Arrival step: centre on the chosen airport.
        map.fitBounds(
          [
            [airport.lon - 0.6, airport.lat - 0.6],
            [airport.lon + 0.6, airport.lat + 0.6],
          ],
          { padding: pad, maxZoom: 8.6, pitch: 30, bearing: 0, duration },
        )
        return
      }
      if (overview) {
        // The pins the map is actually showing, not a country-sized box: fitting Morocco's
        // full outline framed the Atlantic and the Sahara and left the pins clustered in the
        // middle of the screen, which read as places nowhere in particular.
        const pins = new maplibregl.LngLatBounds()
        markersRef.current.forEach((marker) => {
          const point = marker.getLngLat()
          pins.extend([point.lng, point.lat])
        })
        // One pin cannot make a box, and a single city should still read as a place.
        if (markersRef.current.size < 2) {
          const only = anchor
          if (!only) return
          pins.extend([only.lon - 1.2, only.lat - 1.2])
          pins.extend([only.lon + 1.2, only.lat + 1.2])
        }
        // Every pill is centred on its coordinate and grows upward from its tail, so the fit
        // has to reserve half the widest pill on each side and a full pill on top: fitting the
        // coordinates alone left the outermost pills hanging off the edge of the map.
        const markers = Array.from(markersRef.current.values())
        const halfPill = markers.reduce((widest, marker) => Math.max(widest, Math.ceil((marker.getElement().offsetWidth || 0) / 2)), 0)
        const pillHeight = markers.reduce((tallest, marker) => Math.max(tallest, marker.getElement().offsetHeight || 0), 0)
        const side = Math.max(28, halfPill + 14)
        const top = Math.max(60, pillHeight + 16)
        map.fitBounds(pins, {
          padding: inset > 0 ? { top: Math.max(top, 96), bottom: Math.round(inset) + 70, left: side, right: side } : { top, bottom: 60, left: side, right: side },
          maxZoom: 6.4,
          pitch: 0,
          bearing: 0,
          duration,
        })
        return
      }
      if (street) {
        map.flyTo({
          center: [anchor.lon, anchor.lat],
          zoom: 15.6,
          pitch: 62,
          bearing: -20,
          speed: 1.1,
          offset: [0, -Math.round(inset / 2)],
        })
        return
      }
      const bounds = new maplibregl.LngLatBounds([anchor.lon, anchor.lat], [anchor.lon, anchor.lat])
      // A wrong or distant airport would zoom the camera out to the whole country, which is
      // what made the map look like it never went to the chosen city. Only a nearby one counts.
      if (airport && distanceKm(airport.lat, airport.lon, anchor.lat, anchor.lon) < 250) {
        bounds.extend([airport.lon, airport.lat])
      }
      // Far day trips stay off screen so the pins in town remain readable.
      pointsRef.current.filter((p) => distanceKm(p.lat, p.lon, anchor.lat, anchor.lon) < 12).forEach((p) => bounds.extend([p.lon, p.lat]))
      if (inset > 0) {
        // The whole frame goes in the strip, not just the city: the airport at the other end
        // of the dashed route is a pill of its own, and centring on the city alone pushed it
        // off the left edge. The zoom is what fits both ends in the strip, and the frame's
        // middle is then placed at the strip's middle, so neither end can leave the screen.
        const pills = [...Array.from(markersRef.current.values()), ...airportMarkersRef.current]
        const halfPill = pills.reduce((widest, marker) => Math.max(widest, Math.ceil((marker.getElement().offsetWidth || 0) / 2)), 0)
        const pillHeight = pills.reduce((tallest, marker) => Math.max(tallest, marker.getElement().offsetHeight || 0), 0)
        const side = Math.max(56, halfPill + 14)
        const top = Math.max(56, pillHeight + 16)
        const room = map.cameraForBounds(bounds, {
          // The sheet is reserved here because this is what decides the zoom.
          padding: { top, bottom: Math.round(inset) + 16, left: side, right: side },
          maxZoom: 12.4,
          pitch: 45,
          bearing: -12,
        })
        const mid = bounds.getCenter()
        const strip = Math.max(0, height - inset)
        map.easeTo({
          center: [mid.lng, mid.lat],
          zoom: room?.zoom ?? map.getZoom(),
          pitch: 45,
          bearing: -12,
          // The frame's middle sits at the middle of the strip, which is where the padding
          // above already assumed the map ends.
          offset: [0, Math.round(strip / 2) - Math.round(height / 2)],
          duration,
        })
        return
      }
      map.fitBounds(bounds, {
        // Desktop has no sheet over the map: the padded fit is unchanged.
        padding: pad,
        maxZoom: 12.4,
        pitch: 45,
        bearing: -12,
        duration,
      })
    }
    fly(1600)
    // Geography only. Nothing here changes when the sheet moves, a field is edited or a
    // message appears, so none of those can move the camera or ask for new tiles.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchorLat, anchorLon, activeCityKey, focusNonce, airport?.code, street, overview, noSelection, hideCities, mapReady, pointsKey, destinationsKey, phoneView, hasInset])

  function fitAll() {
    const map = mapRef.current
    if (!map || destinations.length === 0) return
    const bounds = new maplibregl.LngLatBounds()
    destinations.forEach((d) => bounds.extend([d.lon, d.lat]))
    const inset = insetRef.current
    map.fitBounds(bounds, {
      padding: inset > 0 ? { top: 72, bottom: Math.round(inset) + 24, left: 32, right: 32 } : { top: 90, bottom: 110, left: 40, right: 40 },
      pitch: 30,
      duration: 1200,
    })
  }

  return (
    <div className={cn('cm-root absolute inset-0', points.length > 0 && 'has-points')}>
      <div ref={boxRef} className="cm-canvas" />
      {onSearchArea && areaMoved && points.length > 0 && (
        <button
          type="button"
          onClick={() => {
            const bounds = mapRef.current?.getBounds()
            if (!bounds) return
            onSearchArea({ north: bounds.getNorth(), south: bounds.getSouth(), east: bounds.getEast(), west: bounds.getWest() })
            setAreaMoved(false)
          }}
          className="absolute left-1/2 top-3 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-white px-4 py-2 text-[13px] font-semibold text-[#1e2139] shadow-[0_10px_24px_-12px_rgba(30,33,57,0.6)] ring-1 ring-black/5 max-sm:top-24"
        >
          {st('Search this area')}
        </button>
      )}
      {!ready && !failed && <div className="cm-loading absolute inset-0" aria-hidden="true" />}
      {failed && <p className="absolute inset-0 flex items-center justify-center p-8 text-center text-sm font-semibold text-[#4b5563]">{st('The map is not available right now. You can still plan your trip.')}</p>}

      {/* Phone: the cluster sits at the bottom right, above the sheet's edge, where the thumb
          reaches it, and moves up with the sheet because the inset is the sheet's height.
          Desktop keeps its vertical pill at the top right. */}
      <div
        className={cn('absolute end-4 z-10 hidden flex-col items-end gap-2 transition-[bottom,opacity] duration-200 max-sm:flex', controlsHidden && 'max-sm:pointer-events-none max-sm:opacity-0')}
        style={{ bottom: Math.round(controlsInset ?? bottomInset) + 16 }}
      >
        <div className="flex flex-col items-center overflow-hidden rounded-2xl bg-white/95 shadow-[0_14px_28px_-16px_rgba(30,33,57,0.55)] ring-1 ring-black/5 backdrop-blur">
          <button type="button" aria-label={st('Zoom in')} onClick={() => mapRef.current?.zoomIn()} className="cm-btn">
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="mx-auto h-px w-6 bg-[#f0ece8]" aria-hidden="true" />
          <button type="button" aria-label={st('Zoom out')} onClick={() => mapRef.current?.zoomOut()} className="cm-btn">
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="mx-auto h-px w-6 bg-[#f0ece8]" aria-hidden="true" />
          <button
            type="button"
            aria-label={st('3D street view')}
            title={st('3D street view')}
            aria-pressed={street}
            onClick={() => setStreet((v) => !v)}
            className={cn('cm-btn', street && 'text-safar-orangeInk')}
          >
            <Box className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <button
          type="button"
          onClick={fitAll}
          aria-label={st('Show all destinations')}
          className="cm-btn rounded-full bg-white/95 shadow-[0_14px_28px_-16px_rgba(30,33,57,0.55)] ring-1 ring-black/5 backdrop-blur"
        >
          <LocateFixed className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="absolute right-3 top-3 z-10 flex flex-col overflow-hidden rounded-2xl bg-white/90 shadow-[0_14px_28px_-16px_rgba(30,33,57,0.55)] ring-1 ring-black/5 backdrop-blur max-sm:hidden">
        <button type="button" aria-label={st('Zoom in')} onClick={() => mapRef.current?.zoomIn()} className="cm-btn">
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
        <span className="mx-2 h-px bg-[#f0ece8]" aria-hidden="true" />
        <button type="button" aria-label={st('Zoom out')} onClick={() => mapRef.current?.zoomOut()} className="cm-btn">
          <Minus className="h-4 w-4" aria-hidden="true" />
        </button>
        <span className="mx-2 h-px bg-[#f0ece8]" aria-hidden="true" />
        <button
          type="button"
          aria-label={st('3D street view')}
          title={st('3D street view')}
          aria-pressed={street}
          onClick={() => setStreet((v) => !v)}
          className={cn('cm-btn', street && 'text-safar-orangeInk')}
        >
          <Box className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <button
        type="button"
        onClick={fitAll}
        aria-label={st('Show all destinations')}
        className="cm-btn absolute right-3 top-[9.75rem] z-10 rounded-2xl bg-white/90 shadow-[0_14px_28px_-16px_rgba(30,33,57,0.55)] ring-1 ring-black/5 backdrop-blur max-sm:hidden"
      >
        <LocateFixed className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  )
}
