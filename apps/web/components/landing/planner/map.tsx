'use client'

import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { Map as MlMap, Marker } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { LocateFixed, Minus, Plus } from 'lucide-react'
import { distanceKm } from '@safar/shared'
import { loadMapSettings, resolveMapStyle, type MapProvider } from '../map-style'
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
  soon?: boolean
}
/** Pixels of the map hidden behind the panel and the bars. */
export type Cover = { top: number; right: number; bottom: number; left: number }
/** What the camera shows: every pin, the pins around a point, or one spot. */
export type Shot = { kind: 'all' } | { kind: 'around' | 'spot'; lat: number; lon: number }

const GLYPHS: Record<PinKind, string> = {
  airport: '<path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z" fill="currentColor" stroke="none"/>',
  city: '<path d="M12 21s7-5.4 7-11a7 7 0 1 0-14 0c0 5.6 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/>',
  stay: '<path d="M3 18V7"/><path d="M3 12h11a4 4 0 0 1 4 4v2"/><path d="M3 18h18"/>',
  place: '<path d="M12 21s7-5.4 7-11a7 7 0 1 0-14 0c0 5.6 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/>',
  activity: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
}

type Live = { pin: Pin; el: HTMLButtonElement; body: HTMLElement; marker: Marker; width: number }

export function PlannerMap({
  pins,
  shot,
  cover,
  shown,
  onPin,
  onReady,
}: {
  pins: Pin[]
  shot: Shot
  cover: Cover
  /** False while another scene covers the map. */
  shown: boolean
  onPin: (pin: Pin) => void
  /** Called once: true when the map has drawn, false when it could not. */
  onReady: (works: boolean) => void
}) {
  const st = useSt()
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<MlMap | null>(null)
  const live = useRef(new Map<string, Live>())
  const [made, setMade] = useState(false)
  const [moved, setMoved] = useState(false)
  const latest = useRef({ pins, shot, cover, onPin, onReady })
  latest.current = { pins, shot, cover, onPin, onReady }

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
      const found = await resolveMapStyle(settings)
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
      map.current = made
      made.scrollZoom.setWheelZoomRate(1 / 300)
      made.on('load', () => {
        answer(true)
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
    if (!on || !made) return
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
        const el = document.createElement('button')
        el.type = 'button'
        el.className = 'pl-pin'
        el.dataset.kind = pin.kind
        el.style.setProperty('--i', String(Math.min(fresh++, 14)))
        const body = document.createElement('span')
        body.className = 'pl-pin-body'
        el.append(body)
        const marker = new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([pin.lon, pin.lat]).addTo(on)
        one = { pin, el, body, marker, width: 0 }
        const mine = one
        el.addEventListener('click', (event) => {
          event.stopPropagation()
          latest.current.onPin(mine.pin)
        })
        now.set(key, one)
      }
      const changed = one.width === 0 || one.pin.label !== pin.label || one.pin.note !== pin.note || Boolean(one.pin.active) !== Boolean(pin.active)
      one.pin = pin
      one.marker.setLngLat([pin.lon, pin.lat])
      one.el.title = pin.title
      one.el.setAttribute('aria-label', pin.title)
      one.el.setAttribute('aria-pressed', String(Boolean(pin.active)))
      one.el.toggleAttribute('data-active', Boolean(pin.active))
      one.el.toggleAttribute('data-soon', Boolean(pin.soon))
      if (changed) {
        one.body.innerHTML = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GLYPHS[pin.kind]}</svg>`
        const label = document.createElement('b')
        label.textContent = pin.label
        one.body.append(label)
        if (pin.note) {
          const note = document.createElement('small')
          note.textContent = pin.note
          one.body.append(note)
        }
        one.el.dataset.size = 'full'
        one.width = one.body.offsetWidth || 60
      }
    })
    settlePins(on, now, latest.current.cover)
  }, [pinsKey, made])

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
      on.flyTo({ center: [shot.lon, shot.lat], zoom: 14.6, pitch: 48, bearing: -14, offset, duration, essential: true })
      return
    }
    const bounds = new maplibregl.LngLatBounds()
    // Around a city, far day trips stay off screen so the pins in town can be read.
    const inView = shot.kind === 'around' ? pins.filter((pin) => distanceKm(pin.lat, pin.lon, shot.lat, shot.lon) < 14) : pins
    inView.forEach((pin) => bounds.extend([pin.lon, pin.lat]))
    if (shot.kind === 'around') {
      bounds.extend([shot.lon - 0.012, shot.lat - 0.01])
      bounds.extend([shot.lon + 0.012, shot.lat + 0.01])
    }
    if (bounds.isEmpty()) return
    if (shot.kind === 'all') {
      on.fitBounds(bounds, { padding, maxZoom: 7, pitch: 0, bearing: 0, duration, essential: true })
      return
    }
    const camera = on.cameraForBounds(bounds, { padding, maxZoom: 14 })
    const middle = bounds.getCenter()
    on.flyTo({ center: [middle.lng, middle.lat], zoom: camera?.zoom ?? 12, pitch: 40, bearing: -10, offset, duration, essential: true })
  }
  const frameNow = useRef(frame)
  frameNow.current = frame

  // A new subject always wins over where the traveller had moved the map to.
  const shotKey = `${JSON.stringify(shot)}|${shot.kind === 'spot' ? '' : pins.map((pin) => pin.id).join()}`
  const firstShot = useRef(true)
  useEffect(() => {
    if (!made || !shown || cover.bottom + cover.left + cover.right + cover.top === 0) return
    setMoved(false)
    const quick = firstShot.current
    firstShot.current = false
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
    <div className="pl-map" data-moved={moved || undefined}>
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
function settlePins(map: MlMap, pins: Map<string, Live>, cover: Cover) {
  const { clientWidth: w } = map.getContainer()
  const taken: { l: number; r: number; t: number; b: number }[] = []
  const rank = (one: Live) => (one.pin.active ? 100 : 0) + (one.pin.soon ? 0 : 10)
  const list = [...pins.values()].sort((a, b) => rank(b) - rank(a))
  for (const one of list) {
    const at = map.project([one.pin.lon, one.pin.lat])
    const box = (width: number, height: number) => ({ l: at.x - width / 2 - 3, r: at.x + width / 2 + 3, t: at.y - height - 12, b: at.y + 4 })
    const free = (area: { l: number; r: number; t: number; b: number }) =>
      area.l > cover.left && area.r < w - cover.right && !taken.some((other) => area.l < other.r && area.r > other.l && area.t < other.b && area.b > other.t)
    const full = box(one.width, 34)
    const icon = box(34, 34)
    const size = one.pin.active || free(full) ? 'full' : free(icon) ? 'icon' : 'dot'
    if (size !== 'dot') taken.push(size === 'full' ? full : icon)
    if (one.el.dataset.size !== size) one.el.dataset.size = size
    one.el.style.zIndex = one.pin.active ? '9' : size === 'dot' ? '1' : size === 'icon' ? '3' : '5'
  }
}
