'use client'

import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { Map as MlMap, Marker } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { LocateFixed, Minus, Plus } from 'lucide-react'
import { addPlaces } from './map-places'
import { loadMapSettings, resolveMapStyle, resolvePlannerStyle } from '@/components/landing/map-style'
import type { Spot } from './use-spots'

// The bundler does not ship MapLibre's module worker; it is served from /public.
maplibregl.setWorkerUrl('/vendor/maplibre-gl-worker.mjs')

const MOROCCO: [[number, number], [number, number]] = [[-13.6, 27.4], [-0.9, 36.1]]
const inMorocco = ({ lat, lon }: Spot) => lat > 20.5 && lat < 36.3 && lon > -17.6 && lon < -0.8
const PIN = '<svg viewBox="0 0 34 44" width="38" height="49" aria-hidden="true"><path d="M17 43S32 27.5 32 16.5a15 15 0 0 0-30 0C2 27.5 17 43 17 43Z" fill="#ea4335" stroke="#fff" stroke-width="2"/><circle cx="17" cy="16.5" r="5.6" fill="#fff"/></svg>'

/** A real map with one pin he puts down with a tap and drags to the door. Always the light map. */
export function PickMap({ spot, near, say, onSpot, onOutside }: { spot: Spot | null; near: Spot | null; say: (text: string) => string; onSpot: (spot: Spot) => void; onOutside: () => void }) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<MlMap | null>(null)
  const marker = useRef<Marker | null>(null)
  /** The last point this map gave away: the camera stays still when it comes back. */
  const own = useRef<string | null>(null)
  const [state, setState] = useState<'wait' | 'ready' | 'none'>('wait')
  const [seeking, setSeeking] = useState(false)
  const [refused, setRefused] = useState(false)
  const latest = useRef({ say, onSpot, onOutside, spot, near })
  latest.current = { say, onSpot, onOutside, spot, near }

  const give = useRef((to: Spot) => {
    if (!inMorocco(to)) {
      latest.current.onOutside()
      const back = latest.current.spot
      if (back) marker.current?.setLngLat([back.lon, back.lat])
      return
    }
    const next = { lat: Number(to.lat.toFixed(6)), lon: Number(to.lon.toFixed(6)) }
    own.current = `${next.lat},${next.lon}`
    latest.current.onSpot(next)
  })

  useEffect(() => {
    let gone = false
    void (async () => {
      const found = (await resolvePlannerStyle()) ?? (await resolveMapStyle(await loadMapSettings()))
      if (gone || !box.current) return
      if (!found) return setState('none')
      const { say, spot, near } = latest.current
      const start = spot ?? near
      try {
        const made = new maplibregl.Map({
          container: box.current,
          style: found.style,
          ...(start ? { center: [start.lon, start.lat] as [number, number], zoom: spot ? 16 : 11.5 } : { bounds: MOROCCO, fitBoundsOptions: { padding: 12 } }),
          attributionControl: { compact: true },
          dragRotate: false,
          pitchWithRotate: false,
          // The page still scrolls over the map: two fingers, or Ctrl and the wheel, move it.
          cooperativeGestures: true,
          locale: {
            'CooperativeGesturesHandler.WindowsHelpText': say('Hold Ctrl and scroll to zoom the map'),
            'CooperativeGesturesHandler.MacHelpText': say('Hold ⌘ and scroll to zoom the map'),
            'CooperativeGesturesHandler.MobileHelpText': say('Move the map with two fingers'),
          },
        })
        made.touchZoomRotate.disableRotation()
        made.on('style.load', () => addPlaces(made))
        made.on('click', (event) => give.current({ lat: event.lngLat.lat, lon: event.lngLat.lng }))
        made.once('load', () => !gone && setState('ready'))
        map.current = made
      } catch {
        // No WebGL: the address alone still works.
        setState('none')
      }
    })()
    return () => {
      gone = true
      map.current?.remove()
      map.current = null
      marker.current = null
    }
  }, [])

  const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const key = spot ? `${spot.lat},${spot.lon}` : ''
  useEffect(() => {
    const on = map.current
    if (state !== 'ready' || !on) return
    if (!spot) {
      marker.current?.remove()
      marker.current = null
      return
    }
    if (!marker.current) {
      const el = document.createElement('div')
      el.className = 'pk-pin'
      el.innerHTML = PIN
      const made = new maplibregl.Marker({ element: el, anchor: 'bottom', draggable: true }).setLngLat([spot.lon, spot.lat]).addTo(on)
      made.on('dragend', () => {
        const { lat, lng } = made.getLngLat()
        give.current({ lat, lon: lng })
      })
      marker.current = made
    } else marker.current.setLngLat([spot.lon, spot.lat])
    if (own.current !== key) on.flyTo({ center: [spot.lon, spot.lat], zoom: Math.max(on.getZoom(), 16), duration: calm() ? 0 : 1100 })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is the spot
  }, [key, state])

  // Another city: the map goes there as long as nothing is pinned.
  const around = near ? `${near.lat},${near.lon}` : ''
  useEffect(() => {
    if (state === 'ready' && near && !latest.current.spot) map.current?.flyTo({ center: [near.lon, near.lat], zoom: 11.5, duration: calm() ? 0 : 900 })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `around` is the city
  }, [around, state])

  const locate = () => {
    if (!navigator.geolocation) return setRefused(true)
    setSeeking(true)
    setRefused(false)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setSeeking(false)
        const here = { lat: coords.latitude, lon: coords.longitude }
        give.current(here)
        if (inMorocco(here)) map.current?.flyTo({ center: [here.lon, here.lat], zoom: 17, duration: calm() ? 0 : 1100 })
      },
      () => {
        setSeeking(false)
        setRefused(true)
      },
      { enableHighAccuracy: true, timeout: 12_000 },
    )
  }

  if (state === 'none') return <p className="pk-note">{say('The map could not be opened here. Your address is enough for now.')}</p>
  return (
    <>
      <div className="pk-map" data-ready={state === 'ready' || undefined}>
        <div ref={box} role="application" aria-label={say('Map: tap to place your pin')} />
        {state === 'ready' && (
          <div className="pk-keys">
            <button type="button" aria-label={say('Use where I am now')} data-busy={seeking || undefined} onClick={locate}><LocateFixed size={19} aria-hidden="true" /></button>
            <button type="button" aria-label={say('Zoom in')} onClick={() => map.current?.zoomIn()}><Plus size={19} aria-hidden="true" /></button>
            <button type="button" aria-label={say('Zoom out')} onClick={() => map.current?.zoomOut()}><Minus size={19} aria-hidden="true" /></button>
          </div>
        )}
        {state === 'ready' && !spot && <p className="pk-tip">{say('Tap the map to place your pin')}</p>}
      </div>
      {refused && <p className="pk-note" role="alert">{say('Your position is not shared with this page. Tap the map instead.')}</p>}
    </>
  )
}
