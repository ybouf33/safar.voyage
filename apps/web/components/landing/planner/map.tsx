'use client'

import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { Map as MlMap, Marker } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { LocateFixed, Minus, Moon, Plus, Sun } from 'lucide-react'
import { distanceKm } from '@safar/shared'
import { loadMapSettings, PLANNER_DARK_STYLE_URL, PLANNER_STYLE_URL, resolveMapStyle, resolvePlannerStyle, type MapProvider } from '../map-style'
import { useSt } from '../start-i18n'

// The bundler does not ship MapLibre's module worker; it is served from /public.
maplibregl.setWorkerUrl('/vendor/maplibre-gl-worker.mjs')

export type PinKind = 'airport' | 'city' | 'stay' | 'place' | 'activity'
export type Pin = {
  id: string
  kind: PinKind
  lat: number
  lon: number
  /** Short text on the pin: a code, a name or a price. */
  label: string
  /** The whole name, for screen readers and on hover. */
  title: string
  note?: string
  active?: boolean
  /** The place he pressed Choose on: it keeps a colour of its own with the card closed. */
  chosen?: boolean
  soon?: boolean
  /** What the selected pin shows in its callout card. */
  card?: {
    title: string
    price: string
    meta: string
    imageUrl?: string | null
    detailsUrl?: string | null
    phone?: string | null
    website?: string | null
    type?: string
    /** The card speaks for a city: معلومات opens the city sheet, not a place's call buttons. */
    about?: boolean
    detailsLabel: string
    chooseLabel: string
  }
  /** Carries a price: the prominent pin. Unpriced places stay small markers. */
  priced?: boolean
}
/** Pixels of the map hidden behind the panel and the bars. */
export type Cover = { top: number; right: number; bottom: number; left: number }
/** What the camera shows: every pin, the pins around a point, or one spot. */
export type Shot = { kind: 'all' } | { kind: 'around' | 'spot'; lat: number; lon: number; zoom?: number; pitch?: number; bearing?: number }

const GLYPHS: Record<PinKind, string> = {
  airport: '<path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z" fill="currentColor" stroke="none"/>',
  city: '<path d="M12 21s7-5.4 7-11a7 7 0 1 0-14 0c0 5.6 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/>',
  stay: '<path d="M3 18V7"/><path d="M3 12h11a4 4 0 0 1 4 4v2"/><path d="M3 18h18"/>',
  place: '<path d="M12 21s7-5.4 7-11a7 7 0 1 0-14 0c0 5.6 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/>',
  activity: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
}

type Live = { pin: Pin; el: HTMLDivElement; body: HTMLElement; marker: Marker; width: number }

/** Light, dark, or follow the device. A hand choice is remembered; otherwise the system decides. */
type MapMode = 'auto' | 'light' | 'dark'
const MODE_KEY = 'safar-map-mode'

function readMode(): MapMode {
  try {
    const saved = localStorage.getItem(MODE_KEY)
    return saved === 'light' || saved === 'dark' ? saved : 'auto'
  } catch {
    return 'auto'
  }
}

export function PlannerMap({
  pins,
  shot,
  cover,
  shown,
  onPin,
  onCard,
  onBlank,
  onReady,
  onTone,
}: {
  pins: Pin[]
  shot: Shot
  cover: Cover
  /** False while another scene covers the map. */
  shown: boolean
  onPin: (pin: Pin) => void
  /** What the card's own button does, when it is more than picking the pin again. */
  onCard?: (pin: Pin) => void
  /** A tap on the map itself, away from any pin. */
  onBlank?: () => void
  /** Called once: true when the map has drawn, false when it could not. */
  onReady: (works: boolean) => void
  /** What sits behind the wordmark: sea and photos keep it white, pale ground turns it navy. */
  onTone?: (tone: 'light' | 'dark') => void
}) {
  const st = useSt()
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<MlMap | null>(null)
  const live = useRef(new Map<string, Live>())
  const framedIds = useRef('')
  const [made, setMade] = useState(false)
  // The airports belong on a map that is already drawn: they wait for the map's own load.
  const [loaded, setLoaded] = useState(false)
  const [moved, setMoved] = useState(false)
  const [mode, setMode] = useState<MapMode>('auto')
  const [systemDark, setSystemDark] = useState(false)
  const dark = mode === 'auto' ? systemDark : mode === 'dark'
  const latest = useRef({ pins, shot, cover, onPin, onCard, onBlank, onReady, onTone, dark })
  latest.current = { pins, shot, cover, onPin, onCard, onBlank, onReady, onTone, dark }

  const darkRef = useRef(dark)
  darkRef.current = dark
  // What the map is actually drawing, so the system flipping does not reload the same style.
  const applied = useRef<boolean | null>(null)

  // Follow the device live, without a reload.
  useEffect(() => {
    setMode(readMode())
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    setSystemDark(query.matches)
    const onSystem = (event: MediaQueryListEvent) => setSystemDark(event.matches)
    query.addEventListener('change', onSystem)
    return () => query.removeEventListener('change', onSystem)
  }, [])

  // A hand choice, or the device flipping: swap the style under the same camera, dissolving
  // one map into the other instead of cutting. The camera, the pins and the open step never move:
  // only the drawn map fades, and the pins stay above the snapshot the whole time.
  useEffect(() => {
    const on = map.current
    if (!on || applied.current === null || applied.current === dark) return
    applied.current = dark
    const url = dark ? PLANNER_DARK_STYLE_URL : PLANNER_STYLE_URL
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const source = on.getCanvas()
    const host = source.parentElement
    if (still || !host) {
      on.setStyle(url, { diff: false })
      return
    }
    let gone = false
    const snap = document.createElement('canvas')
    snap.width = source.width
    snap.height = source.height
    snap.className = 'pl-map-snap'
    snap.setAttribute('aria-hidden', 'true')
    const context = snap.getContext('2d')
    host.append(snap)
    const swap = () => {
      if (gone) return
      try {
        context?.drawImage(source, 0, 0)
      } catch {
        // No readable buffer: the swap still happens, just without the dissolve.
      }
      on.setStyle(url, { diff: false })
      requestAnimationFrame(() => {
        snap.dataset.gone = ''
      })
      window.setTimeout(() => snap.remove(), 200)
    }
    // The frame has to be drawn before it can be copied, and it has to be the old style.
    on.once('render', swap)
    on.triggerRepaint()
    return () => {
      gone = true
      snap.remove()
    }
  }, [dark, made])

  useEffect(() => {
    let gone = false
    let mine: MlMap | null = null
    let answered = false
    const pinsNow = live.current
    const answer = (works: boolean) => {
      if (answered || gone) return
      answered = true
      latest.current.onReady(works)
    }
    const start = async () => {
      const settings = await loadMapSettings()
      // the planner has its own style, fixed; the admin setting only drives the fallback below
      const found = await resolvePlannerStyle(darkRef.current)
      if (gone || !box.current) return
      if (!found) return answer(false)
      let provider: MapProvider = found.provider
      let switched = false
      try {
        mine = new maplibregl.Map({
          container: box.current,
          style: found.style,
          center: [-7.1, 31.4],
          zoom: 4.8,
          minZoom: 3.6,
          attributionControl: { compact: true },
          renderWorldCopies: false,
        })
      } catch {
        // No WebGL on this device.
        return answer(false)
      }
      const made = mine
      applied.current = darkRef.current
      map.current = made
      made.scrollZoom.setWheelZoomRate(1 / 300)
      made.on('load', () => {
        answer(true)
        setLoaded(true)
        // The credit is read once, then folds into its "i" so it does not cover a small map.
        window.setTimeout(() => {
          const credit = box.current?.querySelector('.maplibregl-ctrl-attrib')
          credit?.classList.remove('maplibregl-compact-show')
          credit?.removeAttribute('open')
        }, 5000)
      })
      // Quota reached or key revoked while browsing: move to the other provider once.
      made.on('error', (event) => {
        const status = (event.error as { status?: number } | undefined)?.status
        if (switched || !status || ![401, 403, 429].includes(status)) return
        switched = true
        void resolveMapStyle(settings, provider).then((next) => {
          if (gone || !next) return
          provider = next.provider
          made.setStyle(next.style, { diff: false })
        })
      })
      // Only a hand on the map counts as moving it, not our own flights.
      // The wordmark is white on the sea and on a photo, navy over pale ground. Read it off the map
      // itself: a few points across the mark, sea under half of them keeps it white.
      let tone: 'light' | 'dark' = 'dark'
      const tell = (next: 'light' | 'dark') => {
        if (next === tone) return
        tone = next
        latest.current.onTone?.(next)
      }
      let seaLayers: string[] = []
      made.on('styledata', () => {
        seaLayers = []
      })
      const readTone = () => {
        const logo = document.querySelector<HTMLElement>('.pl-top .pl-logo')
        const host = box.current
        if (!logo || !host || !made.loaded()) return
        // A dark map takes the white mark everywhere.
        if (latest.current.dark) return tell('dark')
        if (!seaLayers.length) seaLayers = made.getStyle().layers.filter((one) => one.type === 'fill' && /water/i.test(one.id)).map((one) => one.id)
        if (!seaLayers.length) return
        const mark = logo.getBoundingClientRect()
        const frame = host.getBoundingClientRect()
        if (!mark.width || !mark.height || !frame.width) return
        const mid = { x: mark.left + mark.width / 2, y: mark.top + mark.height / 2 }
        // A sheet tall enough to reach the mark: it stands on the card, not the map.
        const card = document.querySelector<HTMLElement>('.pl-panel')?.getBoundingClientRect()
        if (card && mid.x >= card.left && mid.x <= card.right && mid.y >= card.top && mid.y <= card.bottom) return tell('light')
        let sea = 0
        let seen = 0
        for (let i = 0; i < 5; i++) {
          const point = { x: mark.left - frame.left + mark.width * (0.1 + i * 0.2), y: mid.y - frame.top }
          if (point.x < 0 || point.y < 0 || point.x > frame.width || point.y > frame.height) continue
          seen++
          try {
            if (made.queryRenderedFeatures(new maplibregl.Point(point.x, point.y), { layers: seaLayers }).length) sea++
          } catch {
            // A fallback style without those layers: leave the mark as it is.
          }
        }
        if (!seen) return
        tell(sea * 2 > seen ? 'dark' : 'light')
      }
      // A tap on the map itself, not on a pin, clears the selection.
      made.on('click', () => latest.current.onBlank?.())
      made.on('idle', readTone)
      made.on('moveend', readTone)
      made.on('movestart', (event) => {
        if ((event as { originalEvent?: Event }).originalEvent) setMoved(true)
      })
      made.on('moveend', () => settlePins(made, pinsNow, latest.current.cover))
      setMade(true)
    }
    void start()
    return () => {
      gone = true
      pinsNow.forEach((one) => one.marker.remove())
      pinsNow.clear()
      mine?.remove()
      map.current = null
      setMade(false)
    }
  }, [])

  // The canvas follows its box: a turned phone, a resized window.
  useEffect(() => {
    if (!box.current) return
    const observer = new ResizeObserver(() => map.current?.resize())
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [])

  // Pins are kept and updated rather than rebuilt, so choosing one can animate.
  const pinsKey = JSON.stringify(pins)
  useEffect(() => {
    const on = map.current
    if (!on || !made || !loaded) return
    const now = live.current
    const wanted = new Map(latest.current.pins.map((pin) => [`${pin.kind}:${pin.id}`, pin]))
    now.forEach((one, key) => {
      if (wanted.has(key)) return
      one.marker.remove()
      now.delete(key)
    })
    let fresh = 0
    wanted.forEach((pin, key) => {
      let one = now.get(key)
      if (!one) {
        // A div, not a button: the selected pin holds its own buttons and a link, and nesting
        // interactive elements inside a button is invalid.
        const el = document.createElement('div')
        el.className = 'pl-pin'
        el.setAttribute('role', 'button')
        el.tabIndex = 0
        el.dataset.kind = pin.kind
        el.style.setProperty('--i', String(Math.min(fresh++, 14)))
        // The body is an inline SVG, not a CSS shape: a clipped div cannot carry a border, and
        // the outline has to follow the tail. The map positions this div, so it stays free of
        // any CSS rotate or transform of its own.
        const shape = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
        shape.setAttribute('class', 'pl-pin-shape')
        shape.setAttribute('viewBox', '0 0 24 30')
        shape.setAttribute('width', '24')
        shape.setAttribute('height', '30')
        shape.setAttribute('aria-hidden', 'true')
        const drop = document.createElementNS('http://www.w3.org/2000/svg', 'path')
        drop.setAttribute('class', 'pl-pin-path')
        drop.setAttribute('d', 'M12 29.4 C12 29.4 22.4 17.6 22.4 11.4 A10.4 10.4 0 1 0 1.6 11.4 C1.6 17.6 12 29.4 12 29.4 Z')
        const pip = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
        pip.setAttribute('class', 'pl-pin-dot')
        pip.setAttribute('cx', '12')
        pip.setAttribute('cy', '11.4')
        pip.setAttribute('r', '3.6')
        shape.append(drop, pip)
        el.append(shape)
        const body = document.createElement('span')
        body.className = 'pl-pin-body'
        el.append(body)
        const marker = new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([pin.lon, pin.lat]).addTo(on)
        const made: Live = { pin, el, body, marker, width: 0 }
        one = made
        const mine = made
        el.addEventListener('click', (event) => {
          event.stopPropagation()
          latest.current.onPin(mine.pin)
        })
        el.addEventListener('keydown', (event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return
          event.preventDefault()
          latest.current.onPin(mine.pin)
        })
        now.set(key, one)
      }
      const changed =
        one.width === 0 ||
        one.pin.label !== pin.label ||
        one.pin.note !== pin.note ||
        Boolean(one.pin.active) !== Boolean(pin.active) ||
        // A card can arrive without the pin changing: the map flies to a city and its card opens.
        Boolean(one.pin.card) !== Boolean(pin.card)
      one.pin = pin
      one.marker.setLngLat([pin.lon, pin.lat])
      one.el.title = pin.title
      one.el.setAttribute('aria-label', pin.title)
      one.el.setAttribute('aria-pressed', String(Boolean(pin.active)))
      one.el.toggleAttribute('data-active', Boolean(pin.active))
      one.el.toggleAttribute('data-priced', Boolean(pin.priced))
      one.el.toggleAttribute('data-chosen', Boolean(pin.chosen))
      one.el.toggleAttribute('data-card', Boolean(pin.active && pin.card))
      one.el.toggleAttribute('data-soon', Boolean(pin.soon))
      if (changed) {
        const place = pin.kind === 'city' || pin.kind === 'airport'
        const carded = Boolean(pin.active && pin.card)
        const amber = Boolean(pin.active && place)
        one.body.replaceChildren()
        if (carded) {
          try {
            one.body.append(buildCallout(pin, () => (latest.current.onCard ?? latest.current.onPin)(pin)))
          } catch (caught) {
            // A callout that cannot build must never take the map down with it.
            console.warn('callout failed', caught)
            one.body.textContent = pin.card!.title
          }
        }
        if (amber) {
          // The chosen city: a white badge holding the pin, then its name, in the accent glass.
          const pill = document.createElement('span')
          pill.className = 'pl-pin-pill'
          const badge = document.createElement('span')
          badge.className = 'pl-pin-badge'
          badge.innerHTML = `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GLYPHS[pin.kind]}</svg>`
          const label = document.createElement('b')
          label.textContent = pin.label
          pill.append(badge, label)
          one.body.append(pill)
        }
        if (!carded && !amber) {
          // An open place is a plain pill: the name, then its code, and nothing else.
          if (!place) one.body.innerHTML = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GLYPHS[pin.kind]}</svg>`
          const label = document.createElement('b')
          label.textContent = pin.label
          one.body.append(label)
          if (pin.note) {
            const note = document.createElement('small')
            note.textContent = pin.note
            one.body.append(note)
          }
        }
        one.width = one.body.offsetWidth || 60
        one.el.dataset.size = 'full'
      }
      // The ring on the spot itself, under the tail, only for the city he is going to.
      let ring = one.el.querySelector(':scope > .pl-pin-ring')
      if (pin.active && (pin.kind === 'city' || pin.kind === 'airport')) {
        if (!ring) {
          ring = document.createElement('span')
          ring.className = 'pl-pin-ring'
          one.el.append(ring)
        }
      } else if (ring) {
        ring.remove()
      }
    })
    settlePins(on, now, latest.current.cover)
    // A step changes its pins and its shot at nearly the same moment: frame again once the real
    // pins are on the map, so the camera fits what is actually drawn.
    const ids = pins.map((pin) => pin.id).join()
    if (ids !== framedIds.current) {
      framedIds.current = ids
      if (latest.current.shot.kind !== 'spot') window.setTimeout(() => frameNow.current(true), 30)
    }
  }, [pinsKey, made, loaded])

  /* ---------- Camera ---------- */

  const frame = (quick = false) => {
    const on = map.current
    if (!on) return
    const { pins, shot, cover } = latest.current
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const duration = still ? 0 : quick ? 700 : 1500
    const { clientWidth: w, clientHeight: h } = on.getContainer()
    if (!w || !h) return
    // Room for the pins themselves: they stand up to 46px above their point and spread sideways.
    const free = { w: w - cover.left - cover.right, h: h - cover.top - cover.bottom }
    const side = Math.min(52, free.w * 0.16)
    const padding = { top: cover.top + Math.min(54, free.h * 0.24), bottom: cover.bottom + Math.min(24, free.h * 0.1), left: cover.left + side, right: cover.right + side }
    // The middle of the part you can see, measured from the middle of the map.
    const offset: [number, number] = [(cover.left - cover.right) / 2, (cover.top - cover.bottom) / 2 + 14]
    on.stop()
    if (shot.kind === 'spot') {
      on.flyTo({ center: [shot.lon, shot.lat], zoom: shot.zoom ?? 14.6, pitch: shot.pitch ?? 48, bearing: shot.bearing ?? -14, offset, duration, essential: true })
      return
    }
    const bounds = new maplibregl.LngLatBounds()
    // Around a city, far day trips stay off screen so the pins in town can be read.
    const inView = shot.kind === 'around' ? pins.filter((pin) => distanceKm(pin.lat, pin.lon, shot.lat, shot.lon) < 14) : pins
    inView.forEach((pin) => bounds.extend([pin.lon, pin.lat]))
    if (shot.kind === 'around' && inView.length === 0) {
      bounds.extend([shot.lon - 0.012, shot.lat - 0.01])
      bounds.extend([shot.lon + 0.012, shot.lat + 0.01])
    }
    if (bounds.isEmpty()) return
    if (shot.kind === 'all') {
      on.fitBounds(bounds, { padding, maxZoom: 7, pitch: 0, bearing: 0, duration, essential: true })
      return
    }
    // The tilt is part of the fit: with pitch the visible area shifts, so a camera solved
    // flat and then tilted leaves the pins below the middle of the band. Solve for the
    // tilted camera and use the centre it returns.
    const camera = on.cameraForBounds(bounds, { padding, maxZoom: 14, pitch: 40, bearing: -10 })
    const middle = camera?.center ? maplibregl.LngLat.convert(camera.center) : bounds.getCenter()
    // Under the tilt the fit still lands the pins low in the band, so the camera takes the
    // leftover up: the sheet covers the bottom of the screen and the pins stay clear of it.
    on.flyTo({ center: [middle.lng, middle.lat], zoom: camera?.zoom ?? 12, pitch: 40, bearing: -10, offset: [0, -48], duration, essential: true })
  }
  const frameNow = useRef(frame)
  frameNow.current = frame

  // A new subject always wins over where the traveller had moved the map to.
  const shotKey = `${JSON.stringify(shot)}|${shot.kind === 'spot' ? '' : pins.map((pin) => pin.id).join()}`
  // Dismissing a callout goes back from the place to the area: that must not re-frame the map.
  const lastShot = useRef({ kind: shot.kind, ids: '' })
  const firstShot = useRef(true)
  useEffect(() => {
    if (!made || !shown || cover.bottom + cover.left + cover.right + cover.top === 0) return
    setMoved(false)
    const quick = firstShot.current
    firstShot.current = false
    // Dismissing a callout returns from the place to its area: the map must not move for that.
    const ids = pins.map((pin) => pin.id).join()
    const was = lastShot.current
    lastShot.current = { kind: shot.kind, ids }
    if (was.kind === 'spot' && shot.kind !== 'spot' && was.ids === ids) return
    const timer = window.setTimeout(() => frameNow.current(quick), 40)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shotKey, made, shown, cover.bottom + cover.left + cover.right + cover.top === 0])

  // The panel moved: use the room it left, unless the traveller is looking around on their own.
  const movedNow = useRef(moved)
  movedNow.current = moved
  const coverKey = `${Math.round(cover.top / 12)}|${Math.round(cover.bottom / 12)}|${Math.round(cover.left / 12)}|${Math.round(cover.right / 12)}`
  const lastCover = useRef('')
  useEffect(() => {
    if (!made || !shown) return
    const before = lastCover.current
    lastCover.current = coverKey
    if (!before || before === coverKey || movedNow.current) return
    const timer = window.setTimeout(() => frameNow.current(true), 90)
    return () => window.clearTimeout(timer)
  }, [coverKey, made, shown])

  return (
    <div className="pl-map" data-moved={moved || undefined} data-theme={dark ? 'dark' : 'light'}>
      <div ref={box} className="pl-map-box" />
      <div className="pl-map-keys">
        <button type="button" className="pl-mapkey pl-mapkey--zoom" aria-label={st('Zoom in')} onClick={() => map.current?.zoomIn()}>
          <Plus size={18} aria-hidden="true" />
        </button>
        <button type="button" className="pl-mapkey pl-mapkey--zoom" aria-label={st('Zoom out')} onClick={() => map.current?.zoomOut()}>
          <Minus size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="pl-mapkey pl-mapkey--theme"
          data-mode={mode}
          aria-label={dark ? st('Light map') : st('Dark map')}
          aria-pressed={mode !== 'auto'}
          title={mode === 'auto' ? st('Following the device') : undefined}
          onClick={() => {
            const next: MapMode = mode === 'auto' ? (systemDark ? 'light' : 'dark') : mode === 'dark' ? 'light' : 'auto'
            setMode(next)
            try {
              if (next === 'auto') localStorage.removeItem(MODE_KEY)
              else localStorage.setItem(MODE_KEY, next)
            } catch {
              // Private mode: the choice holds for this visit only.
            }
          }}
        >
          {dark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
        </button>
        <button
          type="button"
          className="pl-mapkey pl-mapkey--frame"
          aria-label={st('Show everything again')}
          tabIndex={moved ? undefined : -1}
          onClick={() => {
            setMoved(false)
            frame(true)
          }}
        >
          <LocateFixed size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

/**
 * Pins that would cover each other give way: the ones that matter most keep their label, the
 * others shrink to their icon, then to a dot. Zooming in brings the labels back.
 */

const ICON_CAL =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 11h18"/></svg>'
const ICON_PIN =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-5.4 7-11a7 7 0 1 0-14 0c0 5.6 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/></svg>'

/** The selected pin: a floating card with a thumbnail, the name, two facts and two actions. */
function buildCallout(pin: Pin, onChoose: () => void): HTMLElement {
  const card = document.createElement('span')
  card.className = 'pl-callout'
  const main = document.createElement('span')
  main.className = 'pl-callout-main'
  const thumb = document.createElement('span')
  thumb.className = 'pl-callout-thumb'
  const src = pin.card?.imageUrl
  if (src) {
    const img = document.createElement('img')
    img.src = src
    img.alt = ''
    img.loading = 'lazy'
    thumb.append(img)
  } else {
    // No photo on the row: a warm block in its place keeps the card's shape.
    thumb.toggleAttribute('data-empty', true)
  }
  const text = document.createElement('span')
  text.className = 'pl-callout-text'
  const head = document.createElement('span')
  head.className = 'pl-callout-title'
  const title = document.createElement('b')
  title.textContent = pin.card?.title ?? pin.title
  head.append(title)
  if (pin.card?.type) {
    const kind = document.createElement('em')
    kind.className = 'pl-callout-type'
    kind.textContent = pin.card.type
    head.append(kind)
  }
  const row1 = document.createElement('small')
  row1.className = 'pl-callout-row'
  row1.innerHTML = ICON_CAL
  const price = document.createElement('span')
  price.textContent = pin.card?.price ?? ''
  row1.append(price)
  const row2 = document.createElement('small')
  row2.className = 'pl-callout-row'
  row2.innerHTML = ICON_PIN
  const meta = document.createElement('span')
  meta.textContent = pin.card?.meta ?? ''
  row2.append(meta)
  text.append(head, row1, row2)
  main.append(thumb, text)

  const actions = document.createElement('span')
  actions.className = 'pl-callout-actions'
  // معلومات opens the place sheet; the sheet carries the website, so no link is needed here.
  const details = document.createElement('button')
  details.type = 'button'
  details.className = 'pl-callout-btn'
  details.textContent = pin.card?.detailsLabel ?? 'Details'
  details.addEventListener('click', (event) => {
    event.stopPropagation()
    // A city's card opens the city itself, not a place's call buttons.
    if (pin.card?.about) return window.dispatchEvent(new CustomEvent('safar:city-about'))
    window.dispatchEvent(
      new CustomEvent('safar:place-info', {
        detail: {
          title: pin.card?.title ?? pin.title,
          meta: pin.card?.meta ?? '',
          price: pin.card?.price ?? '',
          url: pin.card?.website ?? pin.card?.detailsUrl ?? null,
          phone: pin.card?.phone ?? null,
          type: pin.card?.type ?? '',
        },
      }),
    )
  })
  const choose = document.createElement('button')
  choose.type = 'button'
  choose.className = 'pl-callout-btn pl-callout-btn--primary'
  choose.textContent = pin.card?.chooseLabel ?? 'Choose'
  choose.addEventListener('click', (event) => {
    event.stopPropagation()
    onChoose()
  })
  actions.append(details, choose)
  card.append(main, actions)
  return card
}

function settlePins(map: MlMap, pins: Map<string, Live>, cover: Cover) {
  const { clientWidth: w } = map.getContainer()
  const taken: { l: number; r: number; t: number; b: number }[] = []
  // The chosen pin is settled before anything else, so its neighbours give way instead of piling on it.
  const rank = (one: Live) => (one.pin.active ? 100 : 0) + (one.pin.chosen ? 50 : 0) + (one.pin.soon ? 0 : 10)
  const list = [...pins.values()].sort((a, b) => rank(b) - rank(a))
  let dots = 0
  for (const one of list) {
    const at = map.project([one.pin.lon, one.pin.lat])
    const box = (width: number, height: number) => ({ l: at.x - width / 2 - 3, r: at.x + width / 2 + 3, t: at.y - height - 12, b: at.y + 4 })
    const free = (area: { l: number; r: number; t: number; b: number }) =>
      area.l > cover.left && area.r < w - cover.right && !taken.some((other) => area.l < other.r && area.r > other.l && area.t < other.b && area.b > other.t)
    const full = box(one.width, one.el.offsetHeight || 34)
    const icon = box(34, 34)
    const dot = box(11, 11)
    // The place he chose is the biggest marker at every zoom: it never folds into a dot.
    // A city or an airport reads as a pill: when its label would collide with a neighbour it steps
    // aside instead of shrinking into a dot, so no two labels ever overlap.
    const pill = one.pin.kind === 'city' || one.pin.kind === 'airport'
    const size = one.pin.active || one.pin.chosen || free(full) ? 'full' : pill ? 'gone' : free(icon) ? 'icon' : dots < 90 ? 'dot' : 'gone'
    // Small markers are allowed to sit close: a dense quarter reads as dense instead of vanishing.
    if (size === 'dot') dots += 1
    // The selected pin becomes a callout anchored on the coordinate: above the point, or below it
    // when the top edge would cut the card off. The offset keeps it on the point while panning.
    if (one.pin.active && one.pin.card) {
      // The card is placed by its own CSS from the marker's point, and drops below the point when
      // the top edge of the map would cut it off.
      one.marker.setOffset([0, 0])
      one.el.toggleAttribute('data-below', at.y - 170 < 0)
    } else if (one.pin.kind === 'city' || one.pin.kind === 'airport') {
      // A city is a pill with a tail: the pill sits above the point, the tail on it. The chosen one
      // keeps its halo, so no other pill may touch it.
      one.marker.setOffset([0, Math.round((one.el.offsetHeight || 26) / 2) + 6])
      if (one.el.hasAttribute('data-below')) one.el.removeAttribute('data-below')
      if (size !== 'gone') taken.push(one.pin.chosen || one.pin.active ? { l: full.l - 7, r: full.r + 7, t: full.t - 7, b: full.b + 7 } : full)
    } else if (one.pin.active) {
      const h = one.el.offsetHeight || 52
      const below = at.y - h - 18 < 0
      // The card sits above its pin, so it is lifted by the pin's height and the tip lands on the point.
      one.marker.setOffset([0, below ? h / 2 + 51 : -h / 2 - 51])
      one.el.toggleAttribute('data-below', below)
    } else {
      // The teardrop's tail is on the point: its box is 30 tall with the tip at the bottom,
      // so the marker shifts down by half of it. The price pill stays centred.
      one.marker.setOffset([0, size === 'full' ? 0 : size === 'dot' ? 11 : 21])
      if (one.el.hasAttribute('data-below')) one.el.removeAttribute('data-below')
      if (size !== 'gone') {
        // The chosen pin keeps a halo, so no other marker is allowed to touch it.
        const area = size === 'full' ? full : icon
        taken.push(one.pin.chosen ? { l: area.l - 7, r: area.r + 7, t: area.t - 7, b: area.b + 7 } : area)
      }
    }
    if (one.el.dataset.size !== size) one.el.dataset.size = size
    one.el.style.zIndex = one.pin.active ? '9' : one.pin.chosen ? '7' : size === 'dot' ? '1' : size === 'icon' ? '3' : '5'
  }
}
