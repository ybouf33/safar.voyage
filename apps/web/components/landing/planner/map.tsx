'use client'

import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { Map as MlMap, Marker, StyleSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { Layers, LocateFixed, Map as MapIcon, Moon, Mountain, Satellite, Sun } from 'lucide-react'
import { distanceKm, type GeoPlaceInfoDto } from '@safar/shared'
import { apiFetch, apiPath } from '@/lib/api'
import { addPlaces, placeAt } from '@/components/places/map-places'
import { googlePlace, photosWord, placeWord } from '@/components/places/place-words'
import { useLanguage } from '../language'
import { loadMapSettings, MAP_VIEWS, resolveMapStyle, resolvePlannerStyle, VIEW_SOURCES, type MapProvider, type MapView } from '../map-style'
import { useSt } from '../start-i18n'
import { cardShift, closeCard, createPin, openCard, placeCard, settlePins, updatePin, type Box, type MapPin } from './pins'
import { clearRoad, drawRoad, middleOf, type LonLat, type Road } from './road'
import { directionsLink, placeInfoPath } from './place-page'
import type { CityArea } from './city-areas'

// The bundler does not ship MapLibre's module worker; it is served from /public.
maplibregl.setWorkerUrl('/vendor/maplibre-gl-worker.mjs')

export type PinKind = 'airport' | 'city' | 'stay' | 'place' | 'activity' | 'agency' | 'spot'
export type Pin = {
  id: string
  kind: PinKind
  lat: number
  lon: number
  /** The price on the pin; without one it is a round sign. */
  label: string
  /** Stands beside the pin where there is room, with the note under it. */
  name?: string
  note?: string
  /** The whole name, for screen readers. */
  title: string
  /** Its card is open. */
  active?: boolean
  /** His choice: the large drop. */
  chosen?: boolean
  /** Step 1 airports: every pin the same small sign, chosen or not; the sheet shows the choice. */
  plain?: boolean
  /** A flight city he chose on step 1: same small sign, but orange, name pill included. */
  picked?: boolean
  /** The card he swiped to in the panel. */
  lit?: boolean
  soon?: boolean
  /** Stays small: something else is the subject now. */
  quiet?: boolean
  /** What opens over the pin. */
  /** Its number on OpenStreetMap, for a place of the map itself. */
  osm?: string
  card?: {
    title: string
    price: string
    meta: string
    imageUrl?: string | null
    phone?: string | null
    website?: string | null
    type?: string
    /** Our own words about it, for its page. */
    text?: string
    /** Left out when the card only informs. */
    chooseLabel?: string
    /** Short facts next to the type: the level, how many it takes. */
    facts?: string[]
    /** The name open sources know it by, when the title is translated. */
    query?: string
    /** Where to see photos of it, when there is none to show here. */
    photos?: { label: string; title: string; href: string }
  }
}
/** Pixels of the map hidden behind the panel and the bars. */
export type Cover = { top: number; right: number; bottom: number; left: number }
/** What the camera shows: every pin, the pins around a point, one spot, or a whole way. */
export type Shot = { kind: 'all' } | { kind: 'way'; id: string; points: LonLat[] } | { kind: 'around' | 'spot'; lat: number; lon: number; zoom?: number; pitch?: number; bearing?: number }

type Live = { pin: Pin; el: HTMLDivElement; marker: Marker; mark: MapPin }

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

const VIEW_KEY = 'safar-map-view'
/** What he sees until he picks another view himself. */
const DEFAULT_VIEW: MapView = 'satellite'
const VIEW_INFO = { map: { label: 'Map', Icon: MapIcon }, satellite: { label: 'Satellite', Icon: Satellite }, terrain: { label: 'Terrain', Icon: Mountain } }

function readView(): MapView {
  try {
    return MAP_VIEWS.find((one) => one === localStorage.getItem(VIEW_KEY)) ?? DEFAULT_VIEW
  } catch {
    return DEFAULT_VIEW
  }
}

export function PlannerMap({
  pins,
  road,
  area,
  shot,
  cover,
  shown,
  onPin,
  onCard,
  onDetails,
  onShare,
  onBlank,
  onReady,
  onTone,
  calm = false,
  plain = false,
  me = null,
}: {
  pins: Pin[]
  /** The drive from the airport to where he sleeps. */
  road: Road | null
  /** The edge of the city whose stays he is choosing between, with its name on the map. */
  area?: CityArea | null
  shot: Shot
  cover: Cover
  /** False while another scene covers the map. */
  shown: boolean
  onPin: (pin: Pin) => void
  /** What the card's own button does, when it is more than picking the pin again. */
  onCard?: (pin: Pin) => void
  /** Opens the page of a place, growing out of its card. */
  onDetails: (pin: Pin, card: HTMLElement) => void
  onShare: (pin: Pin) => void
  /** A tap on the map itself, away from any pin. */
  onBlank?: () => void
  /** Called once: true when the map has drawn, false when it could not. */
  onReady: (works: boolean) => void
  /** What sits behind the wordmark: sea and photos keep it white, pale ground turns it navy. */
  onTone?: (tone: 'light' | 'dark') => void
  /** On a page that scrolls: one finger and the wheel move the page, two fingers move the map. */
  calm?: boolean
  /** Where the traveller is right now. */
  me?: LonLat | null
  /** Only shows something: the places of the map itself do not open. */
  plain?: boolean
}) {
  const st = useSt()
  const { locale } = useLanguage()
  /** A place of the map itself he tapped, a shop or a museum: it gets a card like one of ours. */
  const [tapped, setTapped] = useState<Pin | null>(null)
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
  const [view, setView] = useState<MapView>(DEFAULT_VIEW)
  const [viewsOpen, setViewsOpen] = useState(false)
  const views = useRef<HTMLDivElement>(null)
  // Names and pins on a photo are white, whatever the device prefers.
  const dark = view === 'satellite' || (mode === 'auto' ? systemDark : mode === 'dark')
  const now = { pins, road, area, shot, cover, onPin, onCard, onDetails, onShare, onBlank, onReady, onTone, dark, st, locale, plain, tapped }
  const latest = useRef(now)
  latest.current = now
  /** Counts the styles drawn so far: a new one comes without the road, which is then drawn again. */
  const [styles, setStyles] = useState(0)
  const roadTag = useRef<Marker | null>(null)
  const roadCars = useRef<Marker[]>([])
  const settle = useRef(() => undefined as void)
  settle.current = () => map.current && settleAll(map.current, live.current, latest.current.cover, roadTag.current)

  /* ---------- Cards of the pins: under the mouse, or the one he tapped ---------- */

  const hovered = useRef<string | null>(null)
  const hoverTimer = useRef(0)
  const shownCard = useRef<string | null>(null)
  const syncCards = useRef(() => undefined as void)
  syncCards.current = () => {
    const on = map.current
    if (!on) return
    const open = [...live.current].filter(([, one]) => one.pin.active && one.pin.card)
    const pinned = (open.find(([, one]) => one.pin.kind === 'spot') ?? open[0])?.[0] ?? null
    const over = hovered.current && live.current.get(hovered.current)?.pin.card ? hovered.current : null
    const key = over ?? pinned
    live.current.forEach((one, id) => {
      if (id !== key) closeCard(one.mark)
    })
    const one = key ? live.current.get(key) : undefined
    const fresh = shownCard.current !== key
    shownCard.current = key
    if (one) {
      const { st } = latest.current
      openCard(one.mark, one.pin, {
        choose: () => {
          if (one.pin.kind === 'spot') window.open(directionsLink(one.pin), '_blank', 'noopener,noreferrer')
          else (latest.current.onCard ?? latest.current.onPin)(one.pin)
        },
        // Its page finds the photo again, with the name of who took it, and the address in full.
        details: (card) => latest.current.onDetails(one.pin.kind === 'spot' ? { ...one.pin, card: { ...one.pin.card!, facts: [], imageUrl: null, chooseLabel: undefined } } : one.pin, card),
        share: () => latest.current.onShare(one.pin),
        // The X only puts the card away: nothing is picked and the step does not move.
        close: () => {
          hovered.current = null
          if (one.pin.kind === 'spot') setTapped(null)
          latest.current.onBlank?.()
        },
        words: { details: st('Details'), share: st('Share'), close: st('Close') },
      })
    }
    settle.current()
    if (!one || !fresh || over || (latest.current.shot.kind === 'spot' && one.pin.kind !== 'spot')) return
    // Tapped where its card would be cut off: the map gives way just enough, without zooming.
    const at = on.project([one.pin.lon, one.pin.lat])
    const screen = screenOf(on, latest.current.cover)
    if (placeCard(one.mark, at.x, at.y, screen)) return
    const [x, y] = cardShift(one.mark, at.x, at.y, screen)
    setMoved(true)
    on.panBy([-x, -y], { duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 450 })
  }
  const hover = (key: string | null, wait: number) => {
    window.clearTimeout(hoverTimer.current)
    hoverTimer.current = window.setTimeout(() => {
      if (hovered.current === key) return
      hovered.current = key
      syncCards.current()
    }, wait)
  }
  useEffect(() => () => window.clearTimeout(hoverTimer.current), [])

  const look = `${view}|${dark}`
  const lookRef = useRef({ look, view, dark })
  lookRef.current = { look, view, dark }
  // What the map is actually drawing, so the system flipping does not reload the same style.
  const applied = useRef<string | null>(null)

  // Follow the device live, without a reload.
  useEffect(() => {
    setMode(readMode())
    setView(readView())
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
    if (!on || applied.current === null || applied.current === look) return
    const before = applied.current
    applied.current = look
    const found = resolvePlannerStyle(dark, view)
    let gone = false
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const source = on.getCanvas()
    const host = source.parentElement
    if (still || !host) {
      void found.then((next) => {
        if (gone) return
        if (next) on.setStyle(next.style, { diff: false })
        else applied.current = before
      })
      return () => {
        gone = true
      }
    }
    const snap = document.createElement('canvas')
    snap.width = source.width
    snap.height = source.height
    snap.className = 'pl-map-snap'
    snap.setAttribute('aria-hidden', 'true')
    const context = snap.getContext('2d')
    host.append(snap)
    const swap = (style: StyleSpecification) => {
      if (gone) return
      try {
        context?.drawImage(source, 0, 0)
      } catch {
        // No readable buffer: the swap still happens, just without the dissolve.
      }
      on.setStyle(style, { diff: false })
      requestAnimationFrame(() => {
        snap.dataset.gone = ''
      })
      window.setTimeout(() => snap.remove(), 200)
    }
    // The frame has to be drawn before it can be copied, and it has to be the old style.
    void found.then((next) => {
      if (gone) return
      if (!next) {
        applied.current = before
        snap.remove()
        return
      }
      on.once('render', () => swap(next.style))
      on.triggerRepaint()
    })
    return () => {
      gone = true
      snap.remove()
    }
  }, [look, made]) // eslint-disable-line react-hooks/exhaustive-deps -- `look` is `view` and `dark`

  // The choice of views closes when he taps anywhere else.
  useEffect(() => {
    if (!viewsOpen) return
    const away = (event: Event) => {
      if (!(event.target instanceof Node && views.current?.contains(event.target))) setViewsOpen(false)
    }
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setViewsOpen(false)
    }
    document.addEventListener('pointerdown', away, true)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', away, true)
      document.removeEventListener('keydown', key)
    }
  }, [viewsOpen])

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
      const drawn = lookRef.current
      const found = await resolvePlannerStyle(drawn.dark, drawn.view)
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
          // We resize manually below, skipping while typing so the keyboard
          // never reframes the map.
          trackResize: false,
          cooperativeGestures: calm,
          locale: {
            'CooperativeGesturesHandler.WindowsHelpText': latest.current.st('Hold Ctrl and scroll to zoom the map'),
            'CooperativeGesturesHandler.MacHelpText': latest.current.st('Hold ⌘ and scroll to zoom the map'),
            'CooperativeGesturesHandler.MobileHelpText': latest.current.st('Use two fingers to move the map'),
          },
        })
      } catch {
        // No WebGL on this device.
        return answer(false)
      }
      const made = mine
      applied.current = drawn.look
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
        if (!status || ![401, 403, 429].includes(status)) return
        // The photos or the mountains refuse us: back to the drawn map, for this visit.
        if (VIEW_SOURCES.includes((event as { sourceId?: string }).sourceId ?? '')) return setView('map')
        if (switched) return
        switched = true
        void resolveMapStyle(settings, provider).then((next) => {
          if (gone || !next) return
          provider = next.provider
          made.setStyle(next.style, { diff: false })
        })
      })
      // Only a hand on the map counts as moving it, not our own flights.
      let tone: 'light' | 'dark' = 'dark'
      const tell = (next: 'light' | 'dark') => {
        if (next === tone) return
        tone = next
        latest.current.onTone?.(next)
      }
      // Land and sea are both pale on the day map: only the night one takes the white mark.
      const readTone = () => tell(latest.current.dark ? 'dark' : 'light')
      // A tap on the map itself, not on a pin, clears the selection.
      made.on('click', (event) => {
        const now = latest.current
        now.onBlank?.()
        const place = now.plain ? null : placeAt(made, event.point)
        if (!place) return setTapped(null)
        const [lon, lat] = place.at
        const type = placeWord(place.group, now.locale)
        const [label, words] = photosWord(now.locale)
        const photos = { label: label!, title: words!, href: googlePlace({ name: place.known, lat, lon }) }
        setTapped({ id: `spot:${lon},${lat}`, kind: 'spot', lat, lon, osm: place.osm, label: '', title: place.name, active: true, card: { title: place.name, query: place.known, photos, price: '', meta: type, type, chooseLabel: now.st('Directions') } })
      })
      // With a mouse, a place that opens shows the hand.
      let looking = 0
      made.on('mousemove', (event) => {
        if (latest.current.plain || event.originalEvent.buttons || performance.now() - looking < 60) return
        looking = performance.now()
        made.getCanvas().style.cursor = placeAt(made, event.point) ? 'pointer' : ''
      })
      made.on('idle', readTone)
      made.on('moveend', readTone)
      made.on('movestart', (event) => {
        if ((event as { originalEvent?: Event }).originalEvent) setMoved(true)
      })
      // An open card stays correctly anchored while the camera flies: re-place it on
      // every move frame, not only when the movement ends, so it never sits offset
      // from its pin and then jumps into place.
      made.on('move', () => {
        const screen = screenOf(made, latest.current.cover)
        live.current.forEach((one) => {
          if (!one.mark.card) return
          const at = made.project([one.pin.lon, one.pin.lat])
          placeCard(one.mark, at.x, at.y, screen)
        })
      })
      made.on('moveend', () => settle.current())
      made.on('style.load', () => {
        hideTownNames(made)
        addPlaces(made, latest.current.dark)
        setStyles((n) => n + 1)
      })
      setMade(true)
    }
    void start()
    return () => {
      gone = true
      pinsNow.forEach((one) => one.marker.remove())
      pinsNow.clear()
      roadTag.current = null
      mine?.remove()
      map.current = null
      setMade(false)
    }
  }, [])

  // The canvas follows its box: a turned phone, a resized window.
  useEffect(() => {
    if (!box.current) return
    const observer = new ResizeObserver(() => {
      // While typing, the keyboard must not move the map: some browsers shrink
      // the viewport, and resizing the canvas then reframes/zooms the map.
      if (document.querySelector('.pl:is([data-kb-typing], [data-kb-held])')) return
      map.current?.resize()
    })
    observer.observe(box.current)
    const catchUp = () => map.current?.resize()
    window.addEventListener('pl-kb-done', catchUp)
    return () => { observer.disconnect(); window.removeEventListener('pl-kb-done', catchUp) }
  }, [])

  // Pins are kept and updated rather than rebuilt, so choosing one can animate.
  const pinsKey = JSON.stringify(tapped ? [...pins, tapped] : pins)
  useEffect(() => {
    const on = map.current
    if (!on || !made || !loaded) return
    const now = live.current
    const { pins: ours, tapped } = latest.current
    const wanted = new Map((tapped ? [...ours, tapped] : ours).map((pin) => [`${pin.kind}:${pin.id}`, pin]))
    now.forEach((one, key) => {
      if (wanted.has(key)) return
      one.marker.remove()
      now.delete(key)
    })
    let fresh = 0
    wanted.forEach((pin, key) => {
      const had = now.get(key)
      if (had) {
        const same = JSON.stringify(had.pin) === JSON.stringify(pin)
        const moved = had.pin.lat !== pin.lat || had.pin.lon !== pin.lon
        had.pin = pin
        if (moved) had.marker.setLngLat([pin.lon, pin.lat])
        if (!same) updatePin(had.mark, pin)
        return
      }
      // The marker is a bare point on the coordinate; everything drawn hangs from it.
      const el = document.createElement('div')
      const marker = new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([pin.lon, pin.lat]).addTo(on)
      const mine: Live = { pin, el, marker, mark: createPin(el, pin.kind, () => {
        setTapped(null)
        if (mine.pin.kind !== 'spot') latest.current.onPin(mine.pin)
      }) }
      el.style.setProperty('--i', String(Math.min(fresh++, 14)))
      // A mouse only has to pass over it; leaving waits a moment, so the card can be reached.
      el.addEventListener('pointerenter', (event) => {
        if (event.pointerType === 'mouse' && event.buttons === 0) hover(key, hovered.current && hovered.current !== key ? 160 : 110)
      })
      el.addEventListener('pointerleave', (event) => {
        if (event.pointerType === 'mouse') hover(null, 240)
      })
      el.addEventListener('focusin', () => {
        if (el.querySelector(':focus-visible')) hover(key, 0)
      })
      el.addEventListener('focusout', (event) => {
        // A click on the card's text takes the focus away, but the mouse is still on it.
        if (!el.contains(event.relatedTarget as Node | null) && !el.matches(':hover')) hover(null, 60)
      })
      el.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && hovered.current === key) hover(null, 0)
      })
      updatePin(mine.mark, pin)
      now.set(key, mine)
    })
    if (hovered.current && !now.has(hovered.current)) hovered.current = null
    syncCards.current()
    // A step changes its pins and its shot at nearly the same moment: frame again once the real
    // pins are on the map, so the camera fits what is actually drawn.
    const ids = pins.map((pin) => pin.id).join()
    if (ids !== framedIds.current) {
      // Another step, another set of pins: the place he was reading about is behind him.
      if (framedIds.current) setTapped(null)
      framedIds.current = ids
      const { kind } = latest.current.shot
      if (kind === 'all' || kind === 'around') window.setTimeout(() => frameNow.current(true), 30)
    }
  }, [pinsKey, made, loaded])

  // The card opens at once with the name; the photo, the hours and the street follow.
  const tappedId = tapped?.id
  useEffect(() => {
    const spot = latest.current.tapped
    if (!tappedId || !spot) return
    let gone = false
    apiFetch<{ place: GeoPlaceInfoDto | null }>(apiPath(placeInfoPath({ ...spot, name: spot.card?.query ?? spot.title }, locale))).then(
      ({ place: info }) => {
        if (gone || !info) return
        const facts = [info.hours, info.address].filter((one): one is string => Boolean(one))
        setTapped((now) => (now?.id === tappedId && now.card ? { ...now, card: { ...now.card, facts, imageUrl: info.photo?.exact ? info.photo.url : null } } : now))
      },
      () => undefined,
    )
    return () => {
      gone = true
    }
  }, [tappedId, locale])

  /* ---------- The road to where he sleeps ---------- */

  const roadId = road ? `${road.id}|${road.line ? 'road' : 'none'}` : ''
  const drawnRoad = useRef('')
  useEffect(() => {
    const on = map.current
    if (!on || !loaded) return
    const now = latest.current.road
    roadTag.current?.remove()
    roadTag.current = null
    roadCars.current.forEach((one) => one.remove())
    roadCars.current = []
    try {
      if (!now) {
        drawnRoad.current = ''
        clearRoad(on)
        return settle.current()
      }
      const animate = drawnRoad.current !== roadId && !now.live && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
      drawnRoad.current = roadId
      const stop = drawRoad(on, now, latest.current.dark, animate)
      const tag = document.createElement('div')
      tag.className = 'pl-road'
      tag.toggleAttribute('data-late', animate)
      const text = document.createElement('b')
      text.textContent = now.label
      tag.append(text)
      // A short phone has no room to spare: the chip rides the first stretch of the road, clear of
      // the cluster of labels at the end of it, and floats a little above the line.
      const narrow = on.getContainer().clientWidth < 640
      tag.toggleAttribute('data-narrow', narrow)
      roadTag.current = new maplibregl.Marker({ element: tag, anchor: 'center', offset: narrow ? [0, -10] : [0, 0] })
        .setLngLat(middleOf(now, narrow ? 0.22 : 0.5))
        .addTo(on)
      // A car badge midway on each leg, like the route reference.
      for (const at of now.badges ?? []) {
        const badge = document.createElement('div')
        badge.className = 'pl-road-car'
        badge.innerHTML = '<i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.9 6c-.2-.6-.8-1-1.4-1h-11c-.7 0-1.2.4-1.4 1L3 12v8c0 .6.5 1 1 1h1c.6 0 1-.4 1-1v-1h12v1c0 .6.5 1 1 1h1c.6 0 1-.4 1-1v-8l-2.1-6zM6.5 16a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm11 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zM5 11l1.5-4.5h11L19 11H5z"/></svg></i>'
        roadCars.current.push(new maplibregl.Marker({ element: badge, anchor: 'center' }).setLngLat(at).addTo(on))
      }
      settle.current()
      return stop
    } catch {
      // The style is still loading: the road is drawn when it arrives.
    }
  }, [roadId, road?.label, loaded, styles])

  /* ---------- Where he is ---------- */

  const meMark = useRef<Marker | null>(null)
  const meKey = me ? me.join() : ''
  useEffect(() => {
    const on = map.current
    if (!on || !loaded || !me) {
      meMark.current?.remove()
      meMark.current = null
      return
    }
    if (meMark.current) return void meMark.current.setLngLat(me)
    const dot = document.createElement('div')
    dot.className = 'pl-me'
    dot.setAttribute('role', 'img')
    dot.setAttribute('aria-label', latest.current.st('Your location'))
    meMark.current = new maplibregl.Marker({ element: dot, anchor: 'center' }).setLngLat(me).addTo(on)
  }, [meKey, loaded]) // eslint-disable-line react-hooks/exhaustive-deps -- `meKey` is `me`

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
    // The sheet can measure taller than the map while it grows: never let the free band collapse,
    // because a fit with no room left zooms the country off the screen.
    const free = { w: Math.max(160, w - cover.left - cover.right), h: Math.max(180, h - cover.top - cover.bottom) }
    const bottomRoom = Math.max(0, Math.min(cover.bottom, h - cover.top - 180))
    const side = Math.min(52, free.w * 0.16)
    // On the whole country the pins also stay clear of the map's own buttons.
    const keys = shot.kind === 'all' ? Math.min(28, free.w * 0.08) : 0
    const mirrored = getComputedStyle(on.getContainer()).direction === 'rtl'
    const padding = {
      top: cover.top + Math.min(54, free.h * 0.24),
      bottom: bottomRoom + Math.min(24, free.h * 0.1),
      left: cover.left + side + (mirrored ? keys : 0),
      right: cover.right + side + (mirrored ? 0 : keys),
    }
    // The middle of the part you can see, measured from the middle of the map.
    // Under an open card the point moves down, so that card and point together are in the middle.
    const card = [...live.current.values()].find((one) => one.mark.card)?.mark.card
    const drop = card ? Math.max(14, Math.min((card.offsetHeight + 16) / 2, free.h / 2 - 16)) : 14
    const offset: [number, number] = [(cover.left - cover.right) / 2, (cover.top - cover.bottom) / 2 + drop]
    on.stop()
    if (shot.kind === 'spot') {
      on.flyTo({ center: [shot.lon, shot.lat], zoom: shot.zoom ?? 14.6, pitch: shot.pitch ?? 48, bearing: shot.bearing ?? -14, offset, duration, essential: true })
      return
    }
    const bounds = new maplibregl.LngLatBounds()
    if (shot.kind === 'way') {
      shot.points.forEach((point) => bounds.extend(point))
      // On a phone the route takes the strip the sheet leaves, so a long way there zooms out to
      // fit above the panel instead of running behind it. Its ends stay clear of the map's buttons.
      const edge = w < 640
        ? { top: cover.top + 10, bottom: bottomRoom + 10, left: mirrored ? 62 : 26, right: mirrored ? 26 : 62 }
        // The drop at its end stands 52px above its point.
        : { ...padding, top: cover.top + Math.min(72, free.h * 0.3) }
      on.fitBounds(bounds, { padding: edge, maxZoom: 15.2, pitch: 0, bearing: 0, duration, essential: true })
      return
    }
    // Around a city, far day trips stay off screen so the pins in town can be read.
    const inView = shot.kind === 'around' ? pins.filter((pin) => distanceKm(pin.lat, pin.lon, shot.lat, shot.lon) < 14) : pins
    inView.forEach((pin) => bounds.extend([pin.lon, pin.lat]))
    // The city's own edge is what he is choosing in: all of it stays on screen.
    const edge = shot.kind === 'around' ? latest.current.area : null
    if (edge) edge.ring.forEach((point) => bounds.extend(point))
    if (shot.kind === 'around' && inView.length === 0 && !edge) {
      bounds.extend([shot.lon - 0.012, shot.lat - 0.01])
      bounds.extend([shot.lon + 0.012, shot.lat + 0.01])
    }
    if (bounds.isEmpty()) return
    if (shot.kind === 'all') {
      // On a phone the sheet leaves a short strip of map: frame the country itself there, so the
      // whole of Morocco sits above the sheet instead of a fit around pins that reach the Sahara.
      const narrow = w < 640
      const box = narrow ? new maplibregl.LngLatBounds([-13.35, 27.4], [-0.85, 36.0]) : bounds
      // The country should fill the strip the sheet leaves, so it takes the strip's own edges
      // instead of the pin padding, which reserves room for markers that do not need it here.
      const edge = narrow ? { top: cover.top + 10, bottom: bottomRoom + 10, left: 10, right: 10 } : padding
      on.fitBounds(box, { padding: edge, maxZoom: 7, pitch: 0, bearing: 0, duration, essential: true })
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
  const shotKey = shot.kind === 'way' ? shot.id : `${JSON.stringify(shot)}|${shot.kind === 'spot' ? '' : pins.map((pin) => pin.id).join()}`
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
    if (was.kind === 'spot' && shot.kind === 'around' && was.ids === ids) return setMoved(true) // and offers the way back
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
    <div className="pl-map" data-moved={moved || undefined} data-view={view} data-theme={dark ? 'dark' : 'light'}>
      <div ref={box} className="pl-map-box" />
      <div className="pl-map-keys">
        <div ref={views} className="pl-views">
          <button type="button" className="pl-mapkey" aria-label={st('Map view')} aria-expanded={viewsOpen} onClick={() => setViewsOpen((was) => !was)}>
            <Layers size={18} aria-hidden="true" />
          </button>
          {viewsOpen && (
            <div className="pl-views-list" role="group" aria-label={st('Map view')}>
              {MAP_VIEWS.map((one) => {
                const { label, Icon } = VIEW_INFO[one]
                return (
                  <button
                    key={one}
                    type="button"
                    aria-pressed={view === one}
                    onClick={() => {
                      setView(one)
                      setViewsOpen(false)
                      try {
                        localStorage.setItem(VIEW_KEY, one)
                      } catch {
                        // Private mode: the choice holds for this visit only.
                      }
                    }}
                  >
                    <Icon size={18} aria-hidden="true" />
                    {st(label)}
                  </button>
                )
              })}
            </div>
          )}
        </div>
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

const screenOf = (map: MlMap, cover: Cover) => {
  const { clientWidth: w, clientHeight: h } = map.getContainer()
  const keys = getComputedStyle(map.getContainer()).direction === 'rtl' ? ('left' as const) : ('right' as const)
  return { w, h, cover, keys }
}

function settleAll(map: MlMap, pins: Map<string, Live>, cover: Cover, tag: Marker | null) {
  const screen = screenOf(map, cover)
  const list = [...pins.values()].map(({ pin, mark }) => ({ pin, mark, ...xy(map.project([pin.lon, pin.lat])) }))
  // The time of the drive comes first: prices keep clear of it.
  const blocked: Box[] = []
  if (tag) {
    const at = map.project(tag.getLngLat())
    const node = tag.getElement()
    blocked.push({ l: at.x - node.offsetWidth / 2, r: at.x + node.offsetWidth / 2, t: at.y - node.offsetHeight / 2, b: at.y + node.offsetHeight / 2 })
  }
  settlePins(list, screen, blocked)
  list.forEach((one) => placeCard(one.mark, one.x, one.y, screen))
}

/** Our own pins name the cities and airports; the map keeps to countries, districts and streets. */
function hideTownNames(map: MlMap) {
  for (const layer of map.getStyle().layers) {
    if (layer.type !== 'symbol' || layer['source-layer'] !== 'place') continue
    const what = JSON.stringify(layer.filter ?? '')
    if (/"(city|town|state)"/.test(what) && !/"(country|suburb|village)"/.test(what)) map.setLayoutProperty(layer.id, 'visibility', 'none')
  }
}

const xy = ({ x, y }: { x: number; y: number }) => ({ x, y })
