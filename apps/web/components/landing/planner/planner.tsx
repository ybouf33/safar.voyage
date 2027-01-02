'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { ArrowLeft, ArrowRight, LoaderCircle, X } from 'lucide-react'
import { DEFAULT_AIRPORTS, cleanServiceTitle, distanceKm, type Airport, type GeoRouteDto, type HeroSlideDto, type ServiceDto } from '@safar/shared'
import { Logo, LogoMark } from '@/components/brand/logo'
import type { InterestDto } from '@safar/shared'
import type { Destination } from '../destinations-data'
import { placeKey, placeName, placeTagline } from '../home/names'
import { useLanguage } from '../language'
import { LanguageDropdown } from '../language-switch'
import { useSt } from '../start-i18n'
import { cleanText } from '../trip/model'
import { useVisualViewport } from '../use-visual-viewport'
import type { Cover, Pin, Shot } from './map'
import { STEP_INFO, order, type TripPrefill } from './model'
import { Problem } from './parts'
import { Pop } from './pop'
import { Dots, Rail } from './rail'
import { PhotoScene } from './scene'
import { PlaceSearch, searchStep } from './search'
import { airportPhoto } from './airport-photo'
import { shortAddress } from './address'
import { PlacePage, sharePlace, type PlaceSubject } from './place-page'
import { StageContext, type Stage } from './stage'
import { useWayLines } from '../trip/ways'
import { JOURNEY_INFO, waySeconds } from './journeys'
import { useStepPush } from './step-motion'
import { LEVEL_LABEL, StepInfoBody, StepInfoButton, StepView } from './steps'
import { middleOf, type LonLat, type Road } from './road'
import { cityArea, type CityArea } from './city-areas'
import { PlannerContext, usePlan, usePlanner, type Way } from './use-planner'
import { KeyboardMirror } from './keyboard-mirror'
import { stayPhotos } from './stay-suggestions'
import { CalendarPop, useCarsAvailable, useDrive, useGuestsCap } from './when'
import '../home/home.css'
import './planner.css'

// The map library is large and needs a browser: it loads next to the page, not inside it.
const PlannerMap = dynamic(() => import('./map').then((module) => module.PlannerMap), { ssr: false })

export type HeroPhoto = Pick<HeroSlideDto, 'title' | 'backdropUrl' | 'cardFocusX'>

const useLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect
const NO_COVER: Cover = { top: 0, right: 0, bottom: 0, left: 0 }

/**
 * The trip planner: the map behind every step, showing what the step is about, and one panel in
 * front of it. On phones and upright tablets the panel is a glass sheet floating at the bottom;
 * with room beside the map it stands next to it. The city's photo only stands in for a map that
 * cannot load.
 */
export function TripPlanner({ destinations, prefill, photos = [], interests = [], airports = [], embedded = false }: { destinations: Destination[]; prefill: TripPrefill; photos?: HeroPhoto[]; interests?: InterestDto[]; airports?: Airport[]; embedded?: boolean }) {
  const plan = usePlanner({ destinations, prefill, interests, airports: airports.length > 0 ? airports : DEFAULT_AIRPORTS, embedded })
  return (
    <PlannerContext.Provider value={plan}>
      <PlannerScreen photos={photos} />
    </PlannerContext.Provider>
  )
}

/** Cards only float over the map where the page is tall enough for map, cards and sheet together. */
function useTallPage() {
  return useSyncExternalStore(
    (tell) => {
      const query = window.matchMedia('(min-height: 600px)')
      query.addEventListener('change', tell)
      return () => query.removeEventListener('change', tell)
    },
    () => window.matchMedia('(min-height: 600px)').matches,
    () => true,
  )
}

/** What a pin's page starts from, before open sources add what they know. */
function subjectOf(plan: ReturnType<typeof usePlan>, pin: Pin, st: ReturnType<typeof useSt>): PlaceSubject {
  const { card } = pin
  // A choice is made here; when it is made already there is nothing left to press.
  const run = () => {
    pressCard(plan, pin)
    plan.closeLayer()
  }
  const action = card?.chooseLabel && (!pin.chosen || pin.kind === 'city') ? { label: card.chooseLabel, run } : undefined
  return { kind: pin.kind, osm: pin.osm, title: card?.title ?? pin.title, query: card?.query, lat: pin.lat, lon: pin.lon, meta: card?.meta, type: card?.type, facts: card?.facts, price: card?.price, text: card?.text, imageUrl: card?.imageUrl, phone: card?.phone, website: card?.website, action }
}

function PlannerScreen({ photos }: { photos: HeroPhoto[] }) {
  const plan = usePlan()
  const st = useSt()
  const { locale, dir } = useLanguage()
  useVisualViewport()
  const root = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLFormElement>(null)
  const [node, setNode] = useState<HTMLDivElement | null>(null)
  const [mode, setMode] = useState<Stage['mode']>('sheet')
  const [deck, setDeck] = useState<HTMLDivElement | null>(null)
  const tall = useTallPage()
  // The page of one place. It is a layer of its own, so the phone's Back closes it.
  const [spot, setSpot] = useState<{ place: PlaceSubject; from: DOMRect | null } | null>(null)
  const openPlace = useRef(plan.openLayer)
  openPlace.current = plan.openLayer
  const showPlace = useCallback((place: PlaceSubject, from?: HTMLElement | null) => {
    setSpot({ place, from: from?.getBoundingClientRect() ?? null })
    openPlace.current('place')
  }, [])
  const [under, setCover] = useState<Cover>(NO_COVER)
  // The sheet of a journey takes its own part of the map: the road is framed in what it leaves.
  const [ahead, setAhead] = useState<Partial<Cover> | null>(null)
  const riding = plan.layer === 'ride' || plan.layer === 'spot'
  useEffect(() => {
    const card = riding ? node?.querySelector<HTMLElement>(':scope > .pl-pop[data-open] .pl-pop-card') : null
    if (!node || !card) return setAhead(null)
    const read = () => setAhead(mode === 'sheet' ? { bottom: node.clientHeight - card.offsetTop } : dir === 'rtl' ? { right: node.clientWidth - card.offsetLeft } : { left: card.offsetLeft + card.offsetWidth })
    read()
    const watch = new ResizeObserver(read)
    watch.observe(card)
    watch.observe(node)
    return () => watch.disconnect()
  }, [riding, node, mode, dir])
  const cover = useMemo(() => (ahead ? { ...under, ...ahead } : under), [under, ahead])
  const stage = useMemo(() => ({ node, mode, deck: tall ? deck : null, showPlace }), [node, mode, deck, tall, showPlace])

  /* ---------- Scene ---------- */

  const [mapState, setMapState] = useState<'waiting' | 'works' | 'failed'>('waiting')
  const onMapReady = useCallback((works: boolean) => setMapState(works ? 'works' : 'failed'), [])
  // What the wordmark stands on, told by the map: the sea keeps it white, pale ground turns it navy.
  const [mapTone, setMapTone] = useState<'light' | 'dark'>('dark')
  const onMapTone = useCallback((tone: 'light' | 'dark') => setMapTone(tone), [])
  const { setNotice } = plan
  useEffect(() => {
    if (mapState === 'failed') setNotice(st('The map is not available right now. You can still plan your trip.'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapState])
  const scene = mapState === 'failed' ? 'photo' : 'map'

  const place = plan.city ?? plan.destinations.find((one) => !one.comingSoon) ?? plan.destinations[0]
  const slide = place && photos.find((one) => placeKey(one.title) === placeKey(place.name))
  const focus = slide ? slide.cardFocusX / 100 : (parseFloat(place?.focus ?? '50') || 50) / 100

  const pins = usePins()
  const road = useRoad()
  const area = useArea()
  const shot = useShot(road)
  const searching = searchStep(plan.step, plan.draft.stayMode === 'booked')

  /* ---------- Entrance: the scene first, then the steps, then the sheet ---------- */

  const [late, setLate] = useState(false)
  useEffect(() => {
    const timer = window.setTimeout(() => setLate(true), 1000)
    return () => window.clearTimeout(timer)
  }, [])
  const enter = plan.ready && (scene === 'photo' || mapState !== 'waiting' || late)

  // The page itself never scrolls or bounces behind the planner.
  useEffect(() => {
    if (plan.embedded) return
    const page = document.documentElement
    const before = page.style.overscrollBehavior
    page.style.overscrollBehavior = 'none'
    return () => {
      page.style.overscrollBehavior = before
    }
  }, [plan.embedded])

  // The search is a light layer over the map: the steps and the sheet under it stay usable.
  const layered = plan.layer !== null && plan.layer !== 'search'
  /* The map keys need room between the top bar and the sheet. When a tall step leaves
     only a sliver of map, drop the zoom pair; when there is nothing left, step out. */
  const freeBand = (node?.clientHeight ?? 2000) - cover.top - cover.bottom
  // The stack needs 144px of free map; a shorter band takes the same buttons in one row.
  const keysFit = freeBand >= 144 ? 'full' : freeBand >= 46 ? 'row' : 'none'
  return (
    <StageContext.Provider value={stage}>
      <div ref={root} className="hm pl" data-embedded={plan.embedded || undefined} dir={dir} lang={locale}>
        <div
          ref={setNode}
          className="pl-stage"
          data-scene={scene}
          data-keys={keysFit}
          data-no-card={(mode === 'sheet' && plan.step === 'city' && freeBand < 170) || undefined}
          data-enter={enter || undefined}
          data-low={plan.low || undefined}
          data-search={(plan.layer === 'search' && mode === 'sheet') || undefined}
          data-picking={((plan.layer === 'calendar' || plan.layer === 'clock' || plan.layer === 'leave' || plan.layer === 'cars' || plan.layer === 'stay') && mode === 'sheet') || undefined}
          data-full={(mode === 'sheet' && plan.step === 'review') || undefined}
          data-stay-sheet={(mode === 'sheet' && plan.step === 'stay' && plan.draft.stayMode === 'recommend') || undefined}
          data-stay-recommend={(mode === 'sheet' && plan.step === 'stay' && plan.draft.stayMode === 'recommend') || undefined}
          style={{ '--cover-t': `${cover.top}px`, '--cover-b': `${cover.bottom}px`, '--cover-l': `${cover.left}px`, '--cover-r': `${cover.right}px` } as CSSProperties}
        >
          <div className="pl-scene">
            <PlannerMap pins={pins} road={road} area={area} shot={shot} cover={cover} shown={scene === 'map' && plan.ready} onPin={(pin) => pressPin(plan, pin)} onCard={(pin) => pressCard(plan, pin)} onDetails={(pin, card) => (pin.kind === 'stay' && plan.step === 'stay' && plan.draft.stayMode === 'recommend' ? plan.openStayDetail(pin.id) : showPlace(subjectOf(plan, pin, st), card))} onShare={(pin) => void sharePlace({ title: pin.title, meta: pin.card?.type, lat: pin.lat, lon: pin.lon }).then((copied) => copied && plan.setNotice(st('Link copied')))} onBlank={() => plan.setFocus(null)} onReady={onMapReady} onTone={onMapTone} />
            {place && mapState === 'failed' && <PhotoScene photo={slide?.backdropUrl ?? place.image} focus={focus} name={placeName(place.name, locale)} clock={plan.draft.clock} arabic={locale === 'ar'} shown />}
          </div>

          <header className="pl-top" inert={layered} data-logo={scene === 'photo' ? 'dark' : mapTone}>
            <Link href={plan.embedded ? '/me' : '/'} className="pl-logo" aria-label={st(plan.embedded ? 'Back to Safar' : 'Back to the Safar home page')}>
              <LogoMark label="" />
              <Logo label="" />
            </Link>
            <div className="pl-rail-box" inert={layered}>
              <Rail />
            </div>
            <LanguageDropdown tone="onGlass" className="pl-lang" />
          </header>

          {/* The stay has its own field in the sheet: nothing floats over its map. */}
          {searching && searching !== 'stay' && mode === 'sheet' && <PlaceSearch key={searching} step={searching} floating />}
          <div ref={setDeck} className="pl-deck" inert={layered} />
          <Panel root={root} panel={panel} mode={mode} onLayout={(nextMode, nextCover) => {
            setMode(nextMode)
            setCover((now) => (now.top === nextCover.top && now.bottom === nextCover.bottom && now.left === nextCover.left && now.right === nextCover.right ? now : nextCover))
          }} />

          <p className="pl-toast" role="status" data-shown={plan.notice ? true : undefined}>
            {plan.notice}
          </p>
          <PlacePage place={spot?.place ?? null} from={spot?.from} open={plan.layer === 'place'} side={mode === 'side'} onClose={plan.closeLayer} onCopied={() => plan.setNotice(st('Link copied'))} />
        </div>

        <KeyboardMirror />

        <CalendarPop
          open={plan.layer === 'calendar'}
          value={plan.draft.startDate}
          nights={plan.draft.nights}
          onClose={plan.closeLayer}
          onConfirm={(startDate, rangeNights) => {
            plan.closeLayer()
            // Only the flights he has not answered yet are asked, in order;
            // both answered goes straight to the cities step.
            plan.confirmDates(startDate, rangeNights)
          }}
        />
      </div>
    </StageContext.Provider>
  )
}

/* ---------- The panel ---------- */

function Panel({
  root,
  panel,
  mode,
  onLayout,
}: {
  root: React.RefObject<HTMLDivElement | null>
  panel: React.RefObject<HTMLFormElement | null>
  mode: Stage['mode']
  onLayout: (mode: Stage['mode'], cover: Cover) => void
}) {
  const plan = usePlan()
  const st = useSt()
  const { dir } = useLanguage()
  const body = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const headBox = useRef<HTMLDivElement>(null)
  const viewKey = plan.step
  /** The part of the stay step under its switches: another city or another way to book changes only that. */
  const partKey = plan.step === 'stay' ? `${plan.draft.stayMode}:${plan.stayIndex}` : ''
  useStepPush(headBox, viewKey, plan.way, body)
  useStepPush(inner, viewKey, plan.way, body)
  /** Height of the sheet's one scrolling surface (head and step together); null until measured. */
  const [height, setHeight] = useState<number | null>(null)
  /** The head's own height: lowered, the sheet peeks at exactly this much of the surface. */
  const [peek, setPeek] = useState(0)
  const peekNow = useRef(0)
  const applyPeek = useCallback((next: number) => {
    if (peekNow.current === next) return
    peekNow.current = next
    setPeek(next)
  }, [])
  /** How much of the screen the on-screen keyboard covers; while it is up the sheet itself never moves. */
  const keyboard = useRef(0)
  const [kbOpen, setKbOpen] = useState(false)
  useEffect(() => {
    const viewport = window.visualViewport
    const read = () => {
      const covered = viewport ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) : 0
      setKbOpen((now) => (now === covered > 120 ? now : covered > 120))
    }
    read()
    viewport?.addEventListener('resize', read)
    viewport?.addEventListener('scroll', read)
    return () => { viewport?.removeEventListener('resize', read); viewport?.removeEventListener('scroll', read) }
  }, [])
  /** True while the sheet's top edge sits at the top of the page, so its top corners read as part of the page. */
  const [flush, setFlush] = useState(false)
  /** Re-reads where the sheet's top edge sits; run after every render so it tracks a drag frame by frame. */
  const flushCheck = useRef<() => void>(() => {})
  /** The panel's height as last laid out, kept in a ref so tracking it never renders. */
  const panelH = useRef(0)
  useEffect(() => {
    const el = panel.current
    if (!el) return
    let was = false
    const check = () => {
      const next = el.getBoundingClientRect().top <= 1
      if (next !== was) {
        was = next
        setFlush(next)
      }
    }
    flushCheck.current = check
    check()
    const ro = new ResizeObserver((entries) => {
      panelH.current = entries[0]?.contentRect.height ?? panelH.current
      check()
    })
    ro.observe(el)
    window.addEventListener('resize', check)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', check)
    }
  }, [])
  useEffect(() => {
    flushCheck.current()
  })

  const room = useRef(0)
  /** Scrolled, the sheet grows up to the steps; `grow` is the height it reaches, `room` the one it rests at. */
  const grow = useRef(0)
  const [tallStep, setTallStep] = useState('')
  const tall = tallStep === viewKey && mode === 'sheet' && !plan.low
  const setTall = useCallback((next: boolean) => setTallStep(next ? viewKey : ''), [viewKey])
  useEffect(() => setTallStep(''), [viewKey])
  const { title: stepHeading, hint: stepHint, label } = STEP_INFO[plan.step]
  const staySuggestions = plan.step === 'stay' && plan.draft.stayMode === 'recommend'
  const flightMode = plan.step === 'arrival' && plan.draft.flightEntry === 'number'
  const heading = stepHeading
  const hint =
    plan.step === 'city' && plan.arrivalKey && plan.draft.cities.includes(plan.arrivalKey)
      ? 'Choose your cities and nights.'
    : plan.step !== 'stay'
      ? stepHint
      : staySuggestions
        ? 'Best fits first, based on your choices. Tap a stay for photos and details.'
        : stepHint
  const layout = useRef(onLayout)
  layout.current = onLayout
  const low = plan.low && mode === 'sheet'

  // The last inputs measure() acted on: identical inputs mean the sheet is already right,
  // so observers firing mid-transition do not force another layout pass or render.
  const measured = useRef('')
  const heightNow = useRef<number | null>(null)
  const applyHeight = useCallback((next: number | null) => {
    if (heightNow.current === next) return
    heightNow.current = next
    setHeight(next)
  }, [])

  // Everything the scene has to know about the panel is worked out here, in one place.
  const measure = useCallback(() => {
    const screen = root.current
    const stage = screen?.firstElementChild as HTMLElement | null
    const form = panel.current
    if (!screen || !stage || !form || !body.current || !inner.current || !headBox.current) return
    const style = getComputedStyle(stage)
    const nextMode = style.getPropertyValue('--mode').trim() === 'side' ? 'side' : 'sheet'
    applyPeek(headBox.current.offsetHeight)
    // The keyboard overlays the sheet; it never resizes it. Whatever changed while it
    // was up is measured again when it closes (see the keyboard effect below).
    if (keyboard.current !== 0 && nextMode === 'sheet' && !flightMode) return
    const px = (name: string) => parseFloat(style.getPropertyValue(name)) || 0
    const all = screen.getBoundingClientRect()
    const rail = screen.querySelector('.pl-rail-box')?.getBoundingClientRect()
    const cards = stage.querySelector<HTMLElement>('.pl-deck')?.offsetHeight ?? 0
    const baseNow = form.offsetHeight - body.current.offsetHeight
    const naturalNow = headBox.current.offsetHeight + Math.max(inner.current.offsetHeight, inner.current.scrollHeight)
    const sig = [viewKey, partKey, nextMode, staySuggestions, flightMode, kbOpen, low, tall, Math.round(all.width), Math.round(all.height), cards, baseNow, naturalNow, px('--bars'), px('--float'), px('--gap'), style.getPropertyValue('--full').trim()].join('|')
    if (sig === measured.current) return
    measured.current = sig
    const setBand = (value: string) => {
      if (stage.style.getPropertyValue('--band') !== value) stage.style.setProperty('--band', value)
    }
    if (nextMode === 'side') {
      const taken = px('--gap') + form.offsetWidth + 10
      applyHeight(null)
      // The panel may still be sliding in, so its place comes from the layout, not the screen.
      layout.current('side', { top: rail ? Math.round(rail.height + px('--gap')) : 20, bottom: cards ? cards + 12 : 0, left: document.documentElement.dir === 'rtl' ? 0 : taken, right: document.documentElement.dir === 'rtl' ? taken : 0 })
      return
    }
    // Stay suggestions are their own full-height bottom sheet: header, categories and the
    // scrollable options all live inside it, and the map is covered until it is lowered or
    // the traveller goes back to preferences.
    if (staySuggestions) {
      const base = form.offsetHeight - body.current.offsetHeight
      room.current = Math.max(240, Math.round(all.height - base))
      grow.current = room.current
      applyHeight(room.current)
      if (low) {
        const band = Math.max(0, Math.round(all.height - form.offsetHeight))
        setBand(`${band}px`)
        layout.current('sheet', { top: rail ? Math.round(px('--bars')) : 0, bottom: Math.round(form.offsetHeight), left: 0, right: 0 })
      } else {
        setBand('10px')
        layout.current('sheet', { top: 0, bottom: Math.round(all.height), left: 0, right: 0 })
      }
      return
    }
    // A phone gives the sheet the whole screen: the map and its buttons stay behind its glass,
    // the top bar stays in front of it, and the step scrolls inside the sheet between the two.
    if (style.getPropertyValue('--full').trim() === '1') {
      // The content begins directly under the step rail: no blank band inside the sheet.
      const pad = Math.round(px('--bars') + 10)
      applyHeight(null)
      setBand(`${pad}px`)
      // The map keeps its own city framing: no cover padding, so it stays zoomed on Marrakech
      // instead of pulling back to the whole country behind the glass.
      layout.current('sheet', { top: 0, bottom: 0, left: 0, right: 0 })
      return
    }
    // Cards floating above the sheet take their part of the map too.
    const railTop = rail && rail.height > 0 ? Math.round(px('--bars')) : 0
    // The chrome around the scrolling surface: the handle and the action bar. The head
    // scrolls with the step, so its height is part of what the surface has to hold and
    // the sheet's size and the map band at rest are exactly what they were.
    const base = form.offsetHeight - body.current.offsetHeight
    // Measured on the head and the inner element, so the number does not follow the
    // surface's height (that would chase itself), and the scroll height counts the
    // margins the offset height leaves out.
    const natural = headBox.current.offsetHeight + Math.max(inner.current.offsetHeight, inner.current.scrollHeight)
    const float = px('--float')
    // The interests step is a grid of tiles, not a question with a hint: it keeps only a strip of
    // map, so every interest in the list is on screen at once instead of the last row hiding below.
    const stepId = screen.querySelector('[data-step]')?.getAttribute('data-step')
    const listStep = stepId === 'interests'
    // Steps that are read on the map (airports, cities, stays, the drive, interests) keep a
    // clearly visible band of it at the top, even on a short phone: the sheet gives way and
    // its step scrolls instead of the map shrinking to a sliver under the rail.
    const mapStep = stepId === 'arrival' || stepId === 'city' || stepId === 'stay' || stepId === 'transport'
    // Once he shares his nights between cities the whole list is on screen: the map, still there
    // behind the cards and whole again when the sheet is lowered, gives up its band for it.
    const nightsList = stepId === 'city' && inner.current.querySelector('.pl-city-nights') !== null
    const mapBand = mapStep && !nightsList ? Math.min(300, Math.round(all.height * 0.36)) : 0
    // The map keeps whatever the sheet leaves it, and never less than a strip under the rail.
    const strip = nightsList ? 4 : Math.max(listStep ? 88 : 56, railTop + 8, mapBand)
    // The sheet is its content, and the action bar under it is always on screen: the step is the
    // only thing that gives way, so a phone too short to hold a step scrolls that step inside the
    // sheet, with the bar pinned below it, rather than hiding the way forward under the fold.
    // The budget step shows everything at once: its sheet grows up to just under the
    // rail instead of reserving a map strip and scrolling the last level away.
    const space =
      stepId === 'level' || flightMode
        ? Math.max(140, Math.floor(all.height - base - float - cards - railTop - 8))
        : Math.max(140, Math.floor(all.height - railTop - base - float - cards - strip))
    // Flight-number mode: the sheet fits its content normally and grows to the
    // full height under the rail only while the keyboard is up, then settles back.
    const shown = flightMode && kbOpen && !low ? space : Math.min(Math.ceil(natural) + 2, space)
    // Grown, it stops under the steps, or where its content ends. The map and the cards stay as
    // they were behind it, so nothing moves there and coming back down is just as calm.
    room.current = shown
    grow.current = Math.max(shown, Math.min(Math.ceil(natural) + 2, Math.floor(all.height - base - float - railTop - 8)))
    applyHeight(tall ? grow.current : shown)
    // Where the sheet's top edge sits: the cards floating above it hang from this line.
    const band = Math.max(strip, Math.floor(all.height - base - shown - float))
    setBand(`${band}px`)
    // What the map keeps clear at its foot: the sheet, the cards floating above it and the gap.
    const clear = Math.min(Math.round(all.height), Math.round(all.height - band + cards))
    layout.current('sheet', { top: railTop, bottom: clear, left: 0, right: 0 })
  }, [root, panel, staySuggestions, flightMode, kbOpen, low, tall, viewKey, partKey, applyHeight, applyPeek])

  // Content that arrives after the step is drawn (a hint, a price line, a list) still has to fit:
  // the sheet is measured again whenever the step's own contents change.
  useEffect(() => {
    const el = body.current
    if (!el) return
    let queued = 0
    const look = () => {
      // Coalesce a burst of mutations into one measure on the next frame: no artificial
      // delay before the sheet starts moving to its new height.
      if (queued) return
      queued = window.requestAnimationFrame(() => {
        queued = 0
        measure()
      })
    }
    const mo = new MutationObserver(look)
    mo.observe(el, { childList: true, subtree: true, characterData: true })
    return () => {
      mo.disconnect()
      if (queued) window.cancelAnimationFrame(queued)
    }
  }, [measure])

  useLayout(() => {
    measure()
    // Not the body or the panel: they resize on every frame of the sheet's own height
    // transition, and measuring then only forces layout. Content (inner), chrome
    // (head/actions), the deck and the screen itself are the real inputs.
    let queued = 0
    const observer = new ResizeObserver(() => {
      if (queued) return
      queued = window.requestAnimationFrame(() => {
        queued = 0
        measure()
      })
    })
    for (const one of [root.current, inner.current, panel.current?.querySelector('.pl-actions'), panel.current?.querySelector('.pl-head-box'), root.current?.querySelector('.pl-deck')]) if (one) observer.observe(one)
    return () => observer.disconnect()
  }, [measure, root, panel])
  useLayout(measure, [measure, viewKey, partKey, low, tall, mode, dir])

  // Opening the full-height suggestions sheet: its height is 100dvh in CSS, which cannot
  // transition from the preferences sheet's auto height, so it used to jump. Pin the old
  // height for one frame, then let the panel's height transition carry it to full screen.
  // Closing already animates through the body's own height transition.
  useLayout(() => {
    const form = panel.current
    if (!form || !staySuggestions || mode !== 'sheet' || low) return
    const target = form.offsetHeight
    const prev = panelH.current
    if (!prev || Math.abs(prev - target) < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // Pin the old height with transitions off for one frame first: setting it with the
    // transition live would start a reverse transition from full height instead.
    form.style.transition = 'none'
    form.style.height = `${prev}px`
    void form.offsetHeight
    const frame = window.requestAnimationFrame(() => {
      form.style.transition = ''
      form.style.height = `${target}px`
    })
    const timer = window.setTimeout(() => {
      form.style.height = ''
    }, 480)
    return () => {
      window.cancelAnimationFrame(frame)
      window.clearTimeout(timer)
      form.style.transition = ''
      form.style.height = ''
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staySuggestions])

  // The fade under the action bar only says "there is more": a step that fits is not faded.
  useEffect(() => {
    const el = body.current
    if (!el) return
    const look = () => {
      // A few pixels are a collapsed margin, not something to scroll to: only real overflow fades.
      // Lowered to the head, the peek is read whole: nothing under it fades its last line.
      if (!el.closest('.pl-panel')?.hasAttribute('data-low') && el.scrollHeight > el.clientHeight + 12) el.dataset.more = ''
      else delete el.dataset.more
    }
    const ro = new ResizeObserver(look)
    ro.observe(el)
    el.addEventListener('scroll', look, { passive: true })
    look()
    return () => {
      ro.disconnect()
      el.removeEventListener('scroll', look)
    }
  }, [])

  // A new step starts at its top, and is announced.
  const first = useRef(true)
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0
    if (first.current) {
      first.current = false
      return
    }
    title.current?.focus({ preventScroll: true })
  }, [viewKey])
  // The next city is read from its top, under switches that stay where they are.
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0
  }, [partKey])

  const [infoOpen, setInfoOpen] = useState(false)
  useEffect(() => setInfoOpen(false), [viewKey])

  const bar = useRef<HTMLButtonElement | null>(null)
  const peekShown = height !== null ? Math.min(peek, height) : peek
  const drag = useSheetDrag({ body, bar, low, setLow: plan.setLow, tall, setTall, room, grow, enabled: mode === 'sheet' && plan.step !== 'review', height, peek: peekShown })
  useKeyboardHold({ panel, keyboard, measure })

  // Signed in, the plan itself is the last step; otherwise it is where to send it.
  const last = plan.index === plan.steps.length - 1
  const stayNeedsChoice = plan.step === 'stay' && plan.draft.stayMode === 'recommend' && !plan.draft.stayId
  const action = plan.opening ? st('Opening your itinerary…') : plan.busy ? st('Building your itinerary…') : plan.editing && !stayNeedsChoice ? st('Done') : !last ? st('Continue') : plan.step === 'review' ? st('Send my request') : st('Send my request')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    // Lowered to look at the map: the step comes back up first, so its answer is on screen.
    if (low) return plan.setLow(false)
    plan.next()
  }
  const layered = plan.layer !== null && plan.layer !== 'search'

  return (
    <form ref={panel} className="pl-panel" data-flush={flush || undefined} data-low={low || undefined} data-tall={tall || undefined} data-dragging={drag.dragging || undefined} data-stay-suggestions={staySuggestions || undefined} data-flight-full={flightMode || undefined} noValidate onSubmit={submit} inert={layered}>
      <button type="button" className="pl-handle" ref={bar} aria-expanded={!low} aria-label={low ? st('Show the form') : st('Show more of the map')} {...drag.handle}>
        <span />
      </button>
      <Link href={plan.embedded ? '/me' : '/'} className="pl-logo pl-logo--panel" aria-label={st(plan.embedded ? 'Back to Safar' : 'Back to the Safar home page')}>
        <Logo label="" />
      </Link>
      <div ref={body} className="pl-scroll" style={mode === 'sheet' && (height !== null || low) ? { height: low ? peekShown : (height ?? undefined) } : undefined} inert={low} {...drag.body}>
        <div ref={headBox} className="pl-head-box">
          <div className="pl-head" key={`head-${viewKey}`} data-step={plan.step}>
            <p className="pl-count">
              <b>
                {plan.index + 1}/{plan.steps.length}
              </b>{' '}
              {st(label)}
            </p>
            <h2 ref={title} tabIndex={-1}>
              {st(heading)}
            </h2>
            <StepInfoButton onOpen={() => setInfoOpen(true)} />
            <p className="pl-head-hint">{st(hint)}</p>
          </div>
        </div>
        <div ref={inner} className="pl-step-box">
          <div className="pl-step" key={viewKey} data-step={plan.step}>
            <StepView step={plan.step} />
          </div>
        </div>
      </div>
      <Actions action={action} last={last} />
      <Pop open={infoOpen} title={st('Good to know')} onClose={() => setInfoOpen(false)}>
        <StepInfoBody />
      </Pop>
    </form>
  )
}

function Actions({ action, last }: { action: string; last: boolean }) {
  const plan = usePlan()
  const st = useSt()
  const { index, total, showTotal } = plan
  // Until his plan is drawn, a budget of his own is the only amount that is his: an estimate next to it would contradict it.
  const ownBudget = plan.draft.budgetMode === 'set' && !plan.preview && plan.budgetCents > 0
  const priced = showTotal
  const money = <b data-wait={(!ownBudget && plan.pricing) || undefined}>{priced ? plan.money(ownBudget ? plan.budgetCents : total) : ''}</b>
  return (
    <div className="pl-actions">
      <Problem>{plan.error}</Problem>
      <div className="pl-actions-row" data-last={last || undefined}>
        <button type="button" className="pl-round pl-back" aria-label={st('Back')} disabled={(index === 0 && !plan.editing) || plan.busy} onClick={plan.back}>
          <ArrowLeft size={20} className="pl-flip" aria-hidden="true" />
        </button>
        <div className="pl-mid">
          {!priced && <Dots />}
          {priced && (
            <p className="pl-sum">
              <small>{st(ownBudget ? 'Your budget' : 'Estimated total')}</small>
              {money}
              {!ownBudget && plan.draft.budgetMode === 'set' && Number(plan.draft.budget) > 0 && total > Number(plan.draft.budget) * 100 && (
                <small className="pl-over">{st('{amount} over your budget', { amount: plan.money(total - Number(plan.draft.budget) * 100) })}</small>
              )}
            </p>
          )}
        </div>
        <button type="submit" className="pl-cta" disabled={plan.busy} aria-busy={plan.busy}>
          <span>{action}</span>
          <i aria-hidden="true">{plan.busy ? <LoaderCircle size={19} className="pl-spin" /> : <ArrowRight size={19} className="pl-flip" />}</i>
        </button>
      </div>
      {last && (
        <>
          <p className="pl-trust">
            {st('Free to send · No payment now · No obligation')}
            <br />
            <Link href="/privacy" target="_blank">{st('Privacy')}</Link> · <Link href="/terms" target="_blank">{st('Terms')}</Link>
          </p>
        </>
      )}
    </div>
  )
}

/* ---------- The sheet is not measured while the keyboard is up ---------- */

/**
 * The keyboard is drawn over the page (interactive-widget=resizes-visual) and the sheet stands on
 * it while he types (see keyboard-mirror.tsx). Its own size is left alone until the keys are gone.
 */
function useKeyboardHold({ panel, keyboard, measure }: { panel: React.RefObject<HTMLFormElement | null>; keyboard: { current: number }; measure: () => void }) {
  const measureNow = useRef(measure)
  measureNow.current = measure
  useEffect(() => {
    const look = () => {
      const held = panel.current?.closest('.pl')?.hasAttribute('data-kb-held') ? 1 : 0
      const was = keyboard.current
      keyboard.current = held
      if (was && !held) measureNow.current()
    }
    const root = panel.current?.closest('.pl')
    if (!root) return
    const watch = new MutationObserver(look)
    watch.observe(root, { attributes: true, attributeFilter: ['data-kb-held'] })
    return () => {
      watch.disconnect()
      keyboard.current = 0
    }
  }, [panel, keyboard])
}

/* ---------- Dragging the sheet ---------- */

/**
 * The sheet follows a finger on its handle, or one pulling down a list that is already at its
 * top. It never changes the step: only the buttons do that.
 */
function useSheetDrag({ body, bar, low, setLow, tall, setTall, room, grow, enabled, height, peek }: { body: React.RefObject<HTMLDivElement | null>; bar: React.RefObject<HTMLButtonElement | null>; low: boolean; setLow: (low: boolean) => void; tall: boolean; setTall: (tall: boolean) => void; room: React.RefObject<number>; grow: React.RefObject<number>; enabled: boolean; height: number | null; peek: number }) {
  const [dragging, setDragging] = useState(false)
  const from = useRef<{ y: number; x: number; h: number; t: number; on: boolean } | null>(null)
  const samples = useRef<{ y: number; t: number }[]>([])
  const frame = useRef(0)
  const pending = useRef<number | null>(null)
  const fullNow = useRef(0)
  fullNow.current = Math.max(peek, height ?? 0)
  const peekNow = useRef(peek)
  peekNow.current = peek
  const lowNow = useRef(low)
  lowNow.current = low
  const tallNow = useRef(tall)
  tallNow.current = tall
  /** Where the sheet can rest, from the bottom up: its head, its step, and the whole screen when the step has more to show. */
  const canGrow = () => grow.current > room.current + 12
  const rests = () => [peekNow.current, Math.max(peekNow.current, room.current || fullNow.current), ...(canGrow() ? [grow.current] : [])]

  const start = (x: number, y: number, on: boolean) => {
    from.current = { x, y, h: lowNow.current ? peekNow.current : fullNow.current, t: performance.now(), on }
    samples.current = [{ y, t: performance.now() }]
  }
  // The finger writes the body's height straight to the DOM, once per frame: no React
  // render per move, so the sheet tracks 1:1 even while the map is busy behind it.
  const follow = (y: number) => {
    if (!from.current) return
    const now = performance.now()
    samples.current = [...samples.current.filter((one) => now - one.t < 120), { y, t: now }]
    const wanted = from.current.h - (y - from.current.y)
    // Past the top it resists, like the edge of a phone list; below, the head stays in view.
    const most = rests().at(-1)!
    pending.current = Math.max(peekNow.current, wanted > most ? most + (wanted - most) * 0.18 : wanted)
    if (frame.current) return
    frame.current = window.requestAnimationFrame(() => {
      frame.current = 0
      const node = body.current
      if (!node || pending.current === null) return
      setDragging((was) => was || true)
      node.style.height = `${pending.current}px`
      // The cards above the sheet hang from its top edge, also under a finger.
      const stage = node.closest<HTMLElement>('.pl-stage')
      const panel = node.parentElement
      // Above its resting height the sheet slides over them instead.
      if (stage && panel && pending.current <= room.current) stage.style.setProperty('--band', `${Math.round(panel.getBoundingClientRect().top)}px`)
    })
  }
  const settleGen = useRef(0)
  /** 0 is lowered to its head, 1 its step, 2 grown to the top. */
  const settle = (rest: number) => {
    settleGen.current += 1
    const gen = settleGen.current
    setDragging(false)
    setLow(rest === 0)
    setTall(rest === 2)
    // Hand the height back to the transition: write the resting height once the
    // dragging attribute (which disables transitions) is gone.
    const target = rests()[rest] ?? fullNow.current
    window.requestAnimationFrame(() =>
      window.requestAnimationFrame(() => {
        if (body.current && settleGen.current === gen) body.current.style.height = `${target}px`
      }),
    )
  }
  const restNow = () => (lowNow.current ? 0 : tallNow.current ? 2 : 1)
  const release = (y: number) => {
    const begin = from.current
    from.current = null
    if (frame.current) window.cancelAnimationFrame(frame.current)
    frame.current = 0
    pending.current = null
    if (!begin?.on) return
    const moved = y - begin.y
    if (Math.abs(moved) < 6) return settle(restNow())
    // Velocity from the last moments of the gesture, not the whole drag: a flick
    // at the end decides, a slow pull that stops does not.
    const recent = samples.current
    const first = recent[0]
    const speed = first && recent.length > 1 ? (y - first.y) / Math.max(1, performance.now() - first.t) : moved / Math.max(1, performance.now() - begin.t)
    const at = begin.h - moved
    const all = rests()
    const under = all.findLastIndex((one) => one < at)
    const over = all.findIndex((one) => one > at)
    // A flick goes to the next place on its way; a slow pull to the nearest one.
    if (speed > 0.45) return settle(Math.max(0, under))
    if (speed < -0.45) return settle(over < 0 ? all.length - 1 : over)
    settle(all.reduce((best, one, index) => (Math.abs(one - at) < Math.abs(all[best]! - at) ? index : best), 0))
  }
  const cancel = () => {
    const begin = from.current
    from.current = null
    if (frame.current) window.cancelAnimationFrame(frame.current)
    frame.current = 0
    pending.current = null
    if (begin?.on) settle(restNow())
  }

  const wasDrag = useRef(false)
  const handle = {
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
      if (!enabled) return
      wasDrag.current = false
      event.currentTarget.setPointerCapture(event.pointerId)
      start(event.clientX, event.clientY, true)
    },
    onPointerMove: (event: ReactPointerEvent<HTMLElement>) => {
      if (!from.current) return
      if (Math.abs(event.clientY - from.current.y) > 5) wasDrag.current = true
      if (wasDrag.current) follow(event.clientY)
    },
    onPointerUp: (event: ReactPointerEvent<HTMLElement>) => release(event.clientY),
    onPointerCancel: () => cancel(),
    onClick: () => {
      settleGen.current += 1
      if (!wasDrag.current) {
        if (tall) setTall(false)
        else setLow(!low)
      }
      wasDrag.current = false
    },
  }

  // Touch events rather than pointer events here: the list must keep its own scrolling.
  const barNow = useRef(false)
  const latest = useRef({ start, follow, release, cancel, canGrow, setTall })
  latest.current = { start, follow, release, cancel, canGrow, setTall }
  useEffect(() => {
    const node = body.current
    if (!node || !enabled) return
    // The bar takes the gesture in either direction, in either state: a collapsed sheet comes
    // back up from it, and an open one goes down.
    const onBarStart = (event: TouchEvent) => {
      const touch = event.touches[0]!
      if (event.touches.length > 1) return
      from.current = null
      latest.current.start(touch.clientX, touch.clientY, false)
      barNow.current = true
    }
    const onStart = (event: TouchEvent) => {
      const touch = event.touches[0]!
      const target = event.target as HTMLElement
      from.current = null
      if (event.touches.length > 1 || (node.scrollTop > 0 && tallNow.current) || target.closest('input, .pl-daysky')) return
      latest.current.start(touch.clientX, touch.clientY, false)
    }
    const onMove = (event: TouchEvent) => {
      const begin = from.current
      const touch = event.touches[0]!
      if (!begin) return
      const down = touch.clientY - begin.y
      if (!begin.on) {
        const side = Math.abs(touch.clientX - begin.x)
        // Down pulls the sheet away; up brings a collapsed sheet back. While the sheet is up an
        // upward swipe first grows it to show more, then belongs to the list; on the bar it is
        // always the sheet.
        if (down < 0 && !lowNow.current && !barNow.current && (tallNow.current || !latest.current.canGrow())) return void (from.current = null)
        // A list already scrolled comes back to its top before the sheet goes down.
        if (down > 0 && node.scrollTop > 0 && !barNow.current) return void (from.current = null)
        if (side > Math.max(8, Math.abs(down))) return void (from.current = null)
        if (Math.abs(down) < 10) return
        begin.on = true
        begin.y = touch.clientY
        begin.t = performance.now()
      }
      event.preventDefault()
      latest.current.follow(touch.clientY)
    }
    const onEnd = (event: TouchEvent) => {
      if (!from.current) return
      latest.current.release(event.changedTouches[0]!.clientY)
      barNow.current = false
    }
    const onCancel = () => {
      latest.current.cancel()
      barNow.current = false
    }
    // The same with a wheel: down shows more of the sheet, up from the top of the list gives the map back.
    let wheelAt = 0
    let wheelTop = true
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX) || lowNow.current) return
      if (event.timeStamp - wheelAt > 250) wheelTop = node.scrollTop <= 0
      wheelAt = event.timeStamp
      if (event.deltaY > 0 && !tallNow.current && latest.current.canGrow()) latest.current.setTall(true)
      else if (event.deltaY < 0 && tallNow.current && wheelTop && node.scrollTop <= 0) latest.current.setTall(false)
    }
    node.addEventListener('wheel', onWheel, { passive: true })
    const rail = bar.current
    node.addEventListener('touchstart', onStart, { passive: true })
    node.addEventListener('touchmove', onMove, { passive: false })
    node.addEventListener('touchend', onEnd)
    node.addEventListener('touchcancel', onCancel)
    rail?.addEventListener('touchstart', onBarStart, { passive: true })
    rail?.addEventListener('touchmove', onMove, { passive: false })
    rail?.addEventListener('touchend', onEnd)
    rail?.addEventListener('touchcancel', onCancel)
    return () => {
      node.removeEventListener('wheel', onWheel)
      node.removeEventListener('touchstart', onStart)
      node.removeEventListener('touchmove', onMove)
      node.removeEventListener('touchend', onEnd)
      node.removeEventListener('touchcancel', onCancel)
      rail?.removeEventListener('touchstart', onBarStart)
      rail?.removeEventListener('touchmove', onMove)
      rail?.removeEventListener('touchend', onEnd)
      rail?.removeEventListener('touchcancel', onCancel)
    }
  }, [body, enabled])

  return { dragging, handle, body: {} }
}

/* ---------- What the map shows on each step ---------- */

const KIND_LABEL = { riad: 'Riad', hotel: 'Hotel', villa: 'Villa' } as const

function usePins(): Pin[] {
  const plan = usePlan()
  const st = useSt()
  const guestsCap = useGuestsCap()
  const carsAvailable = useCarsAvailable()
  const { locale } = useLanguage()
  const { step, draft, city, cities, airport, focus, peek } = plan
  const ride = step === 'transport' && plan.layer === 'ride' ? plan.ways.find((way) => way.id === plan.rideId) : undefined
  const rideKey = ride ? `${ride.id}:${ride.from}:${ride.to}` : ''
  return useMemo(() => {
    const added = new Set(plan.outings.map((one) => one.id))
    const landing = (one: Airport, chosen: boolean): Pin => {
      const name = placeName(one.city, locale)
      return {
        id: one.code,
        kind: 'airport',
        lat: one.lat,
        lon: one.lon,
        label: '',
        name,
        note: one.code,
        title: `${name}, ${one.name} (${one.code})`,
        chosen,
        active: focus === one.code && !(step === 'stay' && draft.stayMode === 'recommend'),
        card: { title: st('{city} airport', { city: name }), price: '', meta: '', imageUrl: airportPhoto(one.code), type: `${one.name} (${one.code})`, query: one.name, chooseLabel: step !== 'arrival' ? undefined : chosen ? st('Continue') : st('Choose') },
      }
    }
    if (step === 'arrival')
      return plan.airports.map((one) => ({
        ...landing(one, one.code === (plan.legOpen === 'return' ? (draft.home ?? draft.airport) : draft.airport)),
        plain: true,
        // The cities he chose for his two flights wear the orange, pin and name alike.
        picked: one.code === draft.airport || one.code === draft.home,
      }))

    if (step === 'city') {
      return plan.destinations.map((one) => {
        const name = placeName(one.name, locale)
        return {
          id: one.key,
          kind: 'city' as const,
          lat: one.lat,
          lon: one.lon,
          label: '',
          name,
          note: one.comingSoon ? st('Soon') : undefined,
          title: one.comingSoon ? `${name}, ${st('Coming soon')}` : name,
          chosen: cities.some((dest) => dest.key === one.key),
          lit: one.key === peek,
          soon: one.comingSoon,
          active: one.key === focus,
          card: {
            title: name,
            price: '',
            meta: '',
            type: one.comingSoon ? st('Coming soon') : placeTagline(one.tagline, locale),
            query: one.name,
            text: one.description,
            imageUrl: one.image,
            chooseLabel: one.comingSoon ? undefined : cities.some((dest) => dest.key === one.key) ? st('Selected') : st('Choose'),
          },
        }
      })
    }

    const chosenBed = draft.stayMode === 'booked' ? draft.stayPlace?.id : draft.stayId
    const service = (one: ServiceDto): Pin => {
      const chosen = one.id === chosenBed || added.has(one.id)
      const price = priceOf(plan.nightly(one))
      const title = cleanServiceTitle(one.title)
      const kind = one.stayKind ? st(KIND_LABEL[one.stayKind]) : undefined
      const fit = capOf(one.capacity)
      return {
        id: one.id,
        kind: one.type === 'stay' ? 'stay' : 'activity',
        lat: one.lat!,
        lon: one.lon!,
        label: price !== null ? plan.money(price) : '',
        name: title,
        note: price === null || !chosen ? kind : undefined,
        title: price !== null ? `${title}, ${plan.money(price)}` : title,
        active: one.id === focus && !(step === 'stay' && draft.stayMode === 'recommend' && one.type === 'stay'),
        chosen,
        lit: one.id === peek && !chosen,
        // Once he has chosen, the others step back so the road and his stay lead.
        // A kind he did not ask for also steps back, without disappearing from the suggestions.
        // On the comfort step the places of the level he looks at stand out.
        quiet:
          (step === 'stay' && Boolean(chosenBed) && !chosen && one.id !== peek) ||
          (step === 'stay' && draft.stayKind !== null && one.type === 'stay' && one.stayKind !== null && one.stayKind !== draft.stayKind && one.id !== peek) ||
          (step === 'level' && one.level !== null && one.level !== plan.level),
        card: {
          title,
          price: price !== null ? plan.money(price) : st('Price on request'),
          // The kind stands on its own line; this one is the short address.
          meta: /[\p{L}]/u.test(one.location ?? '') ? one.location! : plan.cityName,
          imageUrl: one.type === 'stay' ? (stayPhotos(one)[0] ?? null) : one.imageUrl,
          phone: one.phone,
          website: one.website ?? one.sourceUrl,
          text: cleanText(one.description) || undefined,
          type: kind,
          facts: [one.level ? st(LEVEL_LABEL[one.level]) : '', fit !== null ? guestsCap(fit) : ''].filter(Boolean),
          chooseLabel:
            step === 'interests' && one.type === 'activity'
              ? st(chosen ? 'Remove' : 'Add to my trip')
              : one.type !== 'stay' || step !== 'stay'
                ? undefined
                : !chosen
                  ? st('Choose')
                  : plan.editing
                    ? st('Done')
                    : st('Continue'),
        },
      }
    }
    const placed = (list: ServiceDto[]) => list.filter((one) => one.lat !== null && one.lon !== null).map(service)

    // Where he sleeps, on every step from here on: our recommendation, or the place he booked himself.
    const own = draft.stayPlace
    const bed: Pin[] =
      draft.stayMode === 'booked'
        ? own
          ? [
              {
                id: own.id,
                kind: 'place',
                lat: own.lat,
                lon: own.lon,
                label: '',
                name: own.name,
                title: own.name,
                active: focus === own.id,
                chosen: true,
                card: { title: own.name, price: '', meta: shortAddress(own.address, own.name) || plan.cityName },
              },
            ]
          : []
        : plan.stay
          ? placed([plan.stay])
          : []
    const start = airport && !(step === 'stay' && plan.stayIndex > 0) ? [landing(airport, false), ...(plan.leavesFrom && plan.leavesFrom !== airport && WHOLE_TRIP.includes(step) ? [landing(plan.leavesFrom, false)] : [])] : []

    if (step === 'stay') {
      // One stay is looked at: its pin alone.
      if (plan.layer === 'spot' && plan.stayDetail) return placed([plan.stayDetail.service]).map((pin) => ({ ...pin, lit: !pin.chosen, quiet: false }))
      if (draft.stayMode === 'recommend') return [...placed(plan.staySuggestions.map((one) => one.service)), ...(bed.length ? start : [])]
      const found = plan.query.trim().length > 2 ? plan.places.slice(0, 6) : []
      return [
        ...bed,
        ...(bed.length ? start : []),
        ...found
          .filter((one) => one.id !== own?.id)
          .map((one) => ({ id: one.id, kind: 'place' as const, lat: one.lat, lon: one.lon, label: '', name: one.name, title: one.name, active: focus === one.id, card: { title: one.name, price: '', meta: shortAddress(one.address, one.name) || one.address, chooseLabel: st('Choose') } })),
      ]
    }
    if (step === 'interests') {
      // What he added stays on the map, whatever he filters by.
      const shown = [...plan.matching, ...plan.activities.filter((one) => added.has(one.id) && !plan.matching.includes(one))]
      return [...placed(shown), ...bed]
    }
    if (step === 'level') return placed(plan.allStays)
    /** The next cities of the trip, where the road goes on. */
    const others = [...plan.legs.slice(1), ...plan.trips].map(({ dest }): Pin => ({ id: dest.key, kind: 'city', lat: dest.lat, lon: dest.lon, label: '', name: placeName(dest.name, locale), title: placeName(dest.name, locale), chosen: true }))
    // One journey is open: only where it starts and where it ends.
    if (ride) {
      const end = (spot: LonLat, name: string, side: string): Pin => {
        const same = [...start, ...bed].find((pin) => near([pin.lon, pin.lat], spot))
        return same ?? { id: `end:${side}`, kind: 'city', lat: spot[1], lon: spot[0], label: '', name: placeName(name, locale), title: placeName(name, locale), chosen: true }
      }
      return [end(ride.from, ride.fromCity, 'from'), end(ride.to, ride.toCity, 'to')]
    }
    if (step === 'transport' && plan.rideTab === 'car' && draft.transportMode === 'rental' && plan.agencies.length > 0) {
      const mine = plan.car?.partnerId ?? draft.agencyId
      const desks = plan.agencies.flatMap((one): Pin[] =>
        one.place
          ? [{ id: `agency:${one.id}`, kind: 'agency', lat: one.place.lat, lon: one.place.lon, label: plan.money(one.from), name: cleanServiceTitle(one.terms?.name ?? ''), title: cleanServiceTitle(one.terms?.name ?? ''), active: focus === `agency:${one.id}`, chosen: one.id === mine, card: { title: cleanServiceTitle(one.terms?.name ?? ''), price: st('from {price} a day', { price: plan.money(one.from) }), meta: one.terms?.address ?? plan.cityName, type: carsAvailable(one.fleet.length), chooseLabel: st('See the cars') } }]
          : [],
      )
      return [...start, ...bed, ...others, ...desks]
    }
    // The plan is drawn: every place he goes to, from the airport on.
    if (plan.preview && (step === 'review' || step === 'details')) {
      const visits = new Map(plan.preview.items.flatMap(({ service: one }) => (one && one.type !== 'transport' && one.id !== plan.stay?.id ? [[one.id, one] as const] : [])))
      return [...start, ...bed, ...others, ...placed([...visits.values()])]
    }
    // The other steps are about the whole trip: where he lands, and where he stays.
    const town: Pin[] = city ? [{ id: city.key, kind: 'city', lat: city.lat, lon: city.lon, label: '', name: plan.cityName, title: plan.cityName, chosen: true }] : []
    return [...start, ...(step !== 'guests' && bed.length ? bed : town), ...(step === 'transport' ? others : [])]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, draft.airport, draft.home, draft.stayMode, draft.stayPlace, draft.stayId, draft.stayKind, city, cities, plan.stay, plan.preview, plan.editing, focus, peek, plan.destinations, plan.staySuggestions, plan.allStays, plan.matching, plan.activities, plan.outings, plan.agencies, plan.car, draft.agencyId, draft.transportMode, draft.level, plan.places, plan.query, plan.legOpen, rideKey, plan.rideTab, plan.layer === 'spot' ? plan.stayDetail : null, draft.startDate, draft.nights, locale, st])
}

const WHOLE_TRIP = ['transport', 'review', 'details']
const NO_WAYS: Way[] = []
const NOWHERE: LonLat[] = []
const near = (a: LonLat, b: LonLat) => distanceKm(a[1], a[0], b[1], b[0]) < 0.1
/** The ways drawn on the steps about the whole trip: all of them, each road once, or only the one he taps. */
function useShownWays(): Way[] {
  const { step, ways, layer, rideId, chosenCities } = usePlan()
  // Choosing cities: the real road between each chosen city and the next, in trip order.
  if (step === 'city') {
    return chosenCities.slice(1).flatMap((to, i) => {
      const from = chosenCities[i]!
      const way: Way = { id: `city:${from.key}>${to.key}`, kind: 'road', day: i, mode: 'driver', fromCity: from.name, toCity: to.name, from: [from.lon, from.lat], to: [to.lon, to.lat] }
      return near(way.from, way.to) ? [] : [way]
    })
  }
  if (!WHOLE_TRIP.includes(step)) return NO_WAYS
  const one = step === 'transport' && layer === 'ride' ? ways.find((way) => way.id === rideId) : undefined
  if (one) return [one]
  // There and back over the same road is one line.
  return ways.filter((way, i) => !near(way.from, way.to) && !ways.slice(0, i).some((other) => near(other.from, way.to) && near(other.to, way.from)))
}

/** The drive from the airport to where he sleeps, from the moment he has chosen it; on the steps about the whole trip, every way he makes. */
function useRoad(): Road | null {
  const shown = useShownWays()
  const lines = useWayLines(shown.map(({ from, to, fromCity, toCity, mode }) => ({ from, to, fromCity, toCity, train: mode === 'train' })))
  const st = useSt()
  const { time, length } = useDrive()
  const { step, airport, roadEnd, roadKm, road, roadKey } = usePlan()
  if (shown.length > 0) {
    if (lines.some((line) => line === undefined)) return null
    const ends = { from: shown[0]!.from, to: shown[shown.length - 1]!.to }
    const id = `ways|${shown.map((way) => `${way.id}:${way.mode}:${way.from}:${way.to}`).join('|')}`
    const prefix = step !== 'city' && shown.length === 1 ? `${st(JOURNEY_INFO[shown[0]!.mode].label)} · ` : ''
    const badgesOf = (found: (GeoRouteDto | null | undefined)[]) => shown.map((way, i) => middleOf({ from: way.from, to: way.to, line: found[i] ? (found[i]!.line as LonLat[]) : null, id: way.id, label: '' }))
    // No road was found for one of them: on the whole-trip steps a straight line would
    // be a guess; while choosing cities the leg still shows, straight, until the road answers.
    if (lines.some((line) => !line)) {
      if (step !== 'city') return shown.length === 1 ? { id, ...ends, line: null, label: prefix + st('About {km} km', { km: Math.max(1, Math.round(distanceKm(ends.from[1], ends.from[0], ends.to[1], ends.to[0]))) }) } : null
      const km = shown.reduce((sum, way, i) => sum + (lines[i] ? lines[i]!.meters / 1000 : distanceKm(way.from[1], way.from[0], way.to[1], way.to[0])), 0)
      return { id, ...ends, line: shown.flatMap((way, i) => (lines[i] ? (lines[i]!.line as LonLat[]) : [way.from, way.to])), label: st('About {km} km', { km: Math.max(1, Math.round(km)) }), badges: badgesOf(lines) }
    }
    const found = lines as GeoRouteDto[]
    const seconds = found.reduce((sum, line, i) => sum + waySeconds(shown[i]!, line), 0)
    return { id, ...ends, line: found.flatMap((line) => line.line as LonLat[]), label: `${prefix}${time(seconds)} · ${length(found.reduce((sum, line) => sum + line.meters, 0) / 1000)}`, badges: badgesOf(found) }
  }
  if (!airport || !roadEnd || roadKm === null || road === undefined || order(step) < order('stay') || step === 'interests') return null
  return {
    id: roadKey,
    from: [airport.lon, airport.lat],
    to: [roadEnd.lon, roadEnd.lat],
    line: road ? (road.line as LonLat[]) : null,
    label: road ? `${time(road.seconds)} · ${length(road.meters / 1000)}` : st('About {km} km', { km: Math.max(1, Math.round(roadKm)) }),
  }
}

/** The edge of the city he looks at or has chosen, on every step that happens inside it. */
function useArea(): CityArea | null {
  const { step, city: first, stayCity, peek, focus, destinations } = usePlan()
  const city = step === 'stay' ? stayCity : first
  return useMemo(() => {
    if (step === 'city') return cityArea(destinations.find((one) => one.key === (peek ?? focus)) ?? city)
    return ['guests', 'level', 'stay', 'transport', 'interests'].includes(step) ? cityArea(city) : null
  }, [step, city, peek, focus, destinations])
}

/** The whole country while choosing where; closer once one place is meant, from its pin or its card. */
function useShot(drawn: Road | null): Shot {
  const { step, draft, city: first, stayCity, stayIndex, airport: field, focus, peek, bed, roadEnd, road, roadKey, staySuggestions, destinations, airports, agencies, layer, stayDetail, chosenCities } = usePlan()
  const spot = layer === 'spot' ? stayDetail?.service : undefined
  // The stay of a later city is looked at in that city, without the road from the airport.
  const city = step === 'stay' ? stayCity : first
  const airport = step === 'stay' && stayIndex > 0 ? null : field
  const ways = useShownWays()
  const wayId = ways.map((way) => `${way.id}:${way.from}:${way.to}`).join('|')
  const drawnId = ways.length > 0 && drawn?.line ? drawn.id : ''
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stops = useMemo<LonLat[]>(() => (wayId ? [...ways.flatMap((way) => [way.from, way.to]), ...(drawnId ? drawn!.line! : [])] : NOWHERE), [wayId, drawnId])
  return useMemo<Shot>(() => {
    if (step === 'arrival') {
      const one = airports.find((other) => other.code === focus)
      // An airport is shown with the city it serves, not only its runways.
      return one ? { kind: 'spot', lat: one.lat, lon: one.lon, zoom: 9.6, pitch: 30, bearing: -8 } : { kind: 'all' }
    }
    if (step === 'city') {
      // Two cities or more: frame their whole route, unless he is looking at a city
      // he has not chosen (its card is open) or swiping the side cards.
      const looking = peek ?? (focus && !chosenCities.some((one) => one.key === focus) ? focus : null)
      if (!looking && stops.length > 1) return { kind: 'way', id: `${step}|${wayId}|${drawnId}`, points: stops }
      const one = destinations.find((other) => other.key === (peek ?? focus))
      return one ? { kind: 'spot', lat: one.lat, lon: one.lon, zoom: peek ? 7.6 : 9.4, pitch: 20, bearing: 0 } : { kind: 'all' }
    }
    if (!city) return { kind: 'all' }
    const near = { lat: city.lat, lon: city.lon }
    if (step === 'transport' && draft.transportMode === 'rental') {
      const desk = agencies.find((one) => focus === `agency:${one.id}`)?.place
      if (desk) return { kind: 'spot', lat: desk.lat, lon: desk.lon, zoom: 14.2 }
    }
    if (step === 'guests' || step === 'level' || step === 'interests') return { kind: 'around', ...near }
    if (step === 'stay') {
      if (spot && spot.lat !== null && spot.lon !== null) return { kind: 'spot', lat: spot.lat, lon: spot.lon, zoom: 15.2 }
      const seen = draft.stayMode === 'recommend' && peek && peek !== draft.stayId ? staySuggestions.find((one) => one.service.id === peek)?.service : undefined
      if (seen && seen.lat !== null && seen.lon !== null) return { kind: 'spot', lat: seen.lat, lon: seen.lon, zoom: 14.8 }
      if (!bed || !airport) return { kind: 'around', ...near }
    }
    if (stops.length > 1) return { kind: 'way', id: `${step}|${wayId}|${drawnId}`, points: stops }
    const end: LonLat = bed ? [bed.lon, bed.lat] : [city.lon, city.lat]
    const start: LonLat[] = airport ? [[airport.lon, airport.lat]] : []
    return { kind: 'way', id: `${step}|` + (bed ? `${roadKey}|${road ? 'road' : ''}` : `trip|${airport?.code}|${city.key}|${road ? 'road' : ''}`), points: roadEnd && road ? [...start, ...(road.line as LonLat[]), end] : [...start, end] }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, city, airport, stops, spot, focus, peek, roadEnd, roadKey, road, draft.stayMode, draft.stayId, draft.transportMode, staySuggestions, destinations, agencies, chosenCities, wayId, drawnId])
}

/** The card's own button: it makes the choice, or carries on when the choice is already made. */
function pressCard(plan: ReturnType<typeof usePlan>, pin: Pin) {
  if (pin.id.startsWith('agency:')) {
    const id = pin.id.slice(7)
    // Another agency: the car picked at the first one goes with it.
    plan.set({ agencyId: id, ...(plan.car && plan.car.partnerId !== id ? { carId: null } : {}) })
    plan.setFocus(null)
    // Beside the map the cars are cards on it; on a phone they have their own sheet.
    if (!window.matchMedia('(min-width: 1000px)').matches) plan.openLayer('cars')
    return
  }
  if (pin.kind === 'activity') {
    const one = plan.activities.find((other) => other.id === pin.id)
    return one && plan.step === 'interests' ? plan.toggleOuting(one) : undefined
  }
  if (pin.kind === 'place' && !pin.chosen) return pressPin(plan, pin)
  if (pin.kind === 'stay' && !pin.chosen) return plan.pickStay(pin.id)
  if (pin.kind === 'airport' && !pin.chosen) return plan.pickAirport(pin.id)
  // The city info card toggles: Choisir selects, Sélectionné deselects, never advances.
  if (pin.kind === 'city') return plan.pickCity(pin.id)
  // The same way on as the button in the sheet, so a change made from the review returns there.
  plan.next()
}

/** Airports are chosen by their pin. A city pin only opens its info card: the
 *  card's Choose/Selected button makes or undoes the choice, never the pin tap. */
function pressPin(plan: ReturnType<typeof usePlan>, pin: Pin) {
  // Step 5 has no cards over the map: a stay pin only lights up; the options are in the sheet.
  if (pin.kind === 'stay' && plan.step === 'stay' && plan.draft.stayMode === 'recommend') {
    plan.setFocus(null)
    return plan.setPeek(plan.peek === pin.id ? null : pin.id)
  }
  // On the transport step a place opens the journey that goes there.
  if (plan.step === 'transport' && (pin.kind === 'airport' || pin.kind === 'city')) {
    const name = plan.destinations.find((one) => one.key === pin.id)?.name
    const way = pin.kind === 'city' ? plan.ways.find((one) => one.toCity === name) : (plan.ways.find((one) => one.kind === 'in' && plan.airport?.code === pin.id) ?? plan.ways.find((one) => one.kind === 'out'))
    return way && plan.openRide(way.id)
  }
  if (pin.kind === 'airport') return plan.step === 'arrival' ? (plan.legOpen === 'return' ? plan.pickHome(pin.id) : plan.pickAirport(pin.id)) : undefined
  if (pin.kind === 'city') return plan.step === 'city' ? plan.lookCity(pin.id) : undefined
  if (pin.kind === 'stay' || pin.kind === 'activity' || pin.id.startsWith('agency:') || pin.chosen) return plan.setFocus(pin.active ? null : pin.id)
  const found = plan.places.find((one) => one.id === pin.id)
  if (!found) return
  plan.pickPlace(found.name, { id: found.id, name: found.name, address: found.address, lat: found.lat, lon: found.lon })
  plan.setQuery('')
  if (plan.layer === 'search') plan.closeLayer()
}

const priceOf = (v: unknown): number | null => (typeof v === 'number' && v > 0 ? v : null)
const capOf = (v: unknown): number | null => (typeof v === 'number' && v > 0 ? v : null)
