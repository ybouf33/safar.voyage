'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { ArrowLeft, ArrowRight, LoaderCircle, X } from 'lucide-react'
import { DEFAULT_AIRPORTS, cleanServiceTitle, type Airport, type HeroSlideDto, type ServiceDto } from '@safar/shared'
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
import { useDriveThrough } from '../trip/trip-map'
import { useStepPush } from './step-motion'
import { LEVEL_LABEL, StepInfoBody, StepInfoButton, StepView } from './steps'
import type { LonLat, Road } from './road'
import { cityArea, type CityArea } from './city-areas'
import { PlannerContext, usePlan, usePlanner } from './use-planner'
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
  const [cover, setCover] = useState<Cover>(NO_COVER)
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
  const shot = useShot()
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

          {!plan.embedded && (
            <header className="pl-top" inert={layered} data-logo={scene === 'photo' ? 'dark' : mapTone}>
              <Link href="/" className="pl-logo" aria-label={st('Back to the Safar home page')}>
                <LogoMark label="" />
                <Logo label="" />
              </Link>
              <div className="pl-rail-box" inert={layered}>
                <Rail />
              </div>
              <LanguageDropdown tone="onGlass" className="pl-lang" />
            </header>
          )}

          {searching && mode === 'sheet' && <PlaceSearch key={searching} step={searching} floating />}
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
            plan.pickDates(startDate, rangeNights)
            plan.closeLayer()
            // Straight into the Arrival sheet: city and hour next, no extra tap.
            if (plan.step === 'arrival' && plan.draft.flightEntry === 'manual') plan.setLegOpen('arrival')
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
    const sig = [viewKey, partKey, nextMode, staySuggestions, flightMode, kbOpen, low, Math.round(all.width), Math.round(all.height), cards, baseNow, naturalNow, px('--bars'), px('--float'), px('--gap'), style.getPropertyValue('--full').trim()].join('|')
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
    const mapBand = mapStep ? Math.min(300, Math.round(all.height * 0.36)) : 0
    // The map keeps whatever the sheet leaves it, and never less than a strip under the rail.
    const strip = Math.max(listStep ? 88 : 56, railTop + 8, mapBand)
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
    applyHeight(shown)
    room.current = shown
    // Where the sheet's top edge sits: the cards floating above it hang from this line.
    const band = Math.max(strip, Math.floor(all.height - base - shown - float))
    setBand(`${band}px`)
    // What the map keeps clear at its foot: the sheet, the cards floating above it and the gap.
    const clear = Math.min(Math.round(all.height), Math.round(all.height - band + cards))
    layout.current('sheet', { top: railTop, bottom: clear, left: 0, right: 0 })
  }, [root, panel, staySuggestions, flightMode, kbOpen, low, viewKey, partKey, applyHeight, applyPeek])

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
  useLayout(measure, [measure, viewKey, partKey, low, mode, dir])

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
  const drag = useSheetDrag({ body, bar, low, setLow: plan.setLow, room, enabled: mode === 'sheet' && plan.step !== 'review', height, peek: peekShown })
  useKeyboardScroll({ body, panel, keyboard, measure })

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
    <form ref={panel} className="pl-panel" data-flush={flush || undefined} data-low={low || undefined} data-dragging={drag.dragging || undefined} data-stay-suggestions={staySuggestions || undefined} data-flight-full={flightMode || undefined} noValidate onSubmit={submit} inert={layered}>
      <button type="button" className="pl-handle" ref={bar} aria-expanded={!low} aria-label={low ? st('Show the form') : st('Show more of the map')} {...drag.handle}>
        <span />
      </button>
      {!plan.embedded && (
        <Link href="/" className="pl-logo pl-logo--panel" aria-label={st('Back to the Safar home page')}>
          <Logo label="" />
        </Link>
      )}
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
  const { index, embedded, total, showTotal } = plan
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
          {(embedded || !priced) && <Dots />}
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

/* ---------- The keyboard overlays the sheet; only the field moves ---------- */

/**
 * On a phone the keyboard is drawn over the sheet (interactive-widget=overlays-content),
 * so the sheet keeps its place and size. What gives way is the scroll surface: it gains
 * end padding the height of the keyboard (--kb) and scrolls just enough that the field
 * being typed in sits above the keys. Every input in the sheet gets this — the flight
 * number, the search, the budget, the contact fields.
 */
function useKeyboardScroll({ body, panel, keyboard, measure }: { body: React.RefObject<HTMLDivElement | null>; panel: React.RefObject<HTMLFormElement | null>; keyboard: { current: number }; measure: () => void }) {
  const measureNow = useRef(measure)
  measureNow.current = measure
  useEffect(() => {
    const scroller = body.current
    const form = panel.current
    if (!scroller || !form) return
    const viewport = window.visualViewport
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let focused: HTMLElement | null = null
    let focusedAt = 0
    let frame = 0
    let timers: number[] = []
    const typing = (node: EventTarget | null): HTMLElement | null => {
      if (!(node instanceof HTMLElement) || node.closest('.pl-pop') || node.closest('[data-kb-mirror]')) return null
      if (node instanceof HTMLTextAreaElement) return node
      return node instanceof HTMLInputElement && ['', 'text', 'search', 'tel', 'email', 'number', 'password', 'url'].includes(node.type) ? node : null
    }
    const clearTimers = () => {
      timers.forEach((timer) => window.clearTimeout(timer))
      timers = []
    }
    // One pass: read the keyboard off the visual viewport, pad the surface by that much,
    // and lift the field to 16px above the keys. Instant, pass after pass, so the field
    // rides the keyboard's own animation instead of chasing it.
    const pass = () => {
      frame = 0
      const height = viewport ? viewport.height : window.innerHeight
      const top = viewport ? viewport.offsetTop : 0
      const covered = Math.max(0, Math.round(window.innerHeight - height - top))
      const was = keyboard.current
      if (covered > 0) {
        keyboard.current = covered
        scroller.style.setProperty('--kb', `${covered}px`)
        if (focused && document.activeElement === focused) {
          const overlap = focused.getBoundingClientRect().bottom - (top + height - 16)
          if (overlap > 0) scroller.scrollTop += overlap
        }
        return
      }
      scroller.style.removeProperty('--kb')
      // The keys are gone: the padding goes with them, nothing is scrolled back, and
      // whatever changed under the keyboard is measured now the sheet may move again.
      // A keyboard that never arrived (a hardware one) releases the sheet the same way.
      if (was > 0 || (was < 0 && (!focused || performance.now() - focusedAt > 400))) {
        keyboard.current = 0
        measureNow.current()
      }
    }
    const queue = () => {
      if (!frame) frame = window.requestAnimationFrame(pass)
    }
    const onFocusIn = (event: FocusEvent) => {
      const field = typing(event.target)
      if (!field) return
      focused = field
      focusedAt = performance.now()
      // Hold the sheet still from the tap itself, before the keyboard is reported:
      // a browser that shrinks the layout first must not move it either. -1 is the
      // keyboard on its way; a pass replaces it with its real height.
      if (keyboard.current === 0 && window.matchMedia('(pointer: coarse)').matches) keyboard.current = -1
      clearTimers()
      queue()
      // The keyboard takes about 300ms to arrive and the visual viewport reports it in
      // steps; keep passing until it has settled.
      timers = [60, 140, 220, 300, 450].map((at) => window.setTimeout(queue, at))
      // Still hidden once it has settled: bring the field to the middle of what is visible.
      timers.push(
        window.setTimeout(() => {
          if (!focused || document.activeElement !== focused || keyboard.current === 0) return
          const height = viewport ? viewport.height : window.innerHeight
          const top = viewport ? viewport.offsetTop : 0
          if (focused.getBoundingClientRect().bottom > top + height - 16) focused.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' })
        }, 350),
      )
    }
    const onFocusOut = (event: FocusEvent) => {
      if (typing(event.relatedTarget)) return
      focused = null
      clearTimers()
      // The keyboard closing is a visual-viewport resize and passes on its own; this
      // covers the blur that closes nothing (a desktop, an already-hidden keyboard).
      timers = [320].map((at) => window.setTimeout(queue, at))
    }
    form.addEventListener('focusin', onFocusIn)
    form.addEventListener('focusout', onFocusOut)
    viewport?.addEventListener('resize', queue)
    viewport?.addEventListener('scroll', queue)
    return () => {
      form.removeEventListener('focusin', onFocusIn)
      form.removeEventListener('focusout', onFocusOut)
      viewport?.removeEventListener('resize', queue)
      viewport?.removeEventListener('scroll', queue)
      if (frame) window.cancelAnimationFrame(frame)
      clearTimers()
      keyboard.current = 0
      scroller.style.removeProperty('--kb')
    }
  }, [body, panel, keyboard])
}

/* ---------- Dragging the sheet ---------- */

/**
 * The sheet follows a finger on its handle, or one pulling down a list that is already at its
 * top. It never changes the step: only the buttons do that.
 */
function useSheetDrag({ body, bar, low, setLow, room, enabled, height, peek }: { body: React.RefObject<HTMLDivElement | null>; bar: React.RefObject<HTMLButtonElement | null>; low: boolean; setLow: (low: boolean) => void; room: React.RefObject<number>; enabled: boolean; height: number | null; peek: number }) {
  const [dragging, setDragging] = useState(false)
  const from = useRef<{ y: number; x: number; h: number; t: number; on: boolean } | null>(null)
  const samples = useRef<{ y: number; t: number }[]>([])
  const frame = useRef(0)
  const pending = useRef<number | null>(null)
  const full = Math.max(peek, Math.min(height ?? 0, room.current || Infinity))
  const fullNow = useRef(full)
  fullNow.current = full
  const peekNow = useRef(peek)
  peekNow.current = peek
  const lowNow = useRef(low)
  lowNow.current = low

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
    pending.current = Math.max(peekNow.current, wanted > fullNow.current ? fullNow.current + (wanted - fullNow.current) * 0.18 : wanted)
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
      if (stage && panel) stage.style.setProperty('--band', `${Math.round(panel.getBoundingClientRect().top)}px`)
    })
  }
  const settleGen = useRef(0)
  const settle = (nextLow: boolean) => {
    settleGen.current += 1
    const gen = settleGen.current
    setDragging(false)
    setLow(nextLow)
    // Hand the height back to the transition: write the resting height once the
    // dragging attribute (which disables transitions) is gone.
    const target = nextLow ? peekNow.current : fullNow.current
    window.requestAnimationFrame(() =>
      window.requestAnimationFrame(() => {
        if (body.current && settleGen.current === gen) body.current.style.height = `${target}px`
      }),
    )
  }
  const release = (y: number) => {
    const begin = from.current
    from.current = null
    if (frame.current) window.cancelAnimationFrame(frame.current)
    frame.current = 0
    pending.current = null
    if (!begin?.on) return
    const moved = y - begin.y
    if (Math.abs(moved) < 6) return settle(lowNow.current)
    // Velocity from the last moments of the gesture, not the whole drag: a flick
    // at the end decides, a slow pull that stops does not.
    const recent = samples.current
    const first = recent[0]
    const speed = first && recent.length > 1 ? (y - first.y) / Math.max(1, performance.now() - first.t) : moved / Math.max(1, performance.now() - begin.t)
    settle(speed > 0.45 ? true : speed < -0.45 ? false : begin.h - moved - peekNow.current < (fullNow.current - peekNow.current) * 0.55)
  }
  const cancel = () => {
    const begin = from.current
    from.current = null
    if (frame.current) window.cancelAnimationFrame(frame.current)
    frame.current = 0
    pending.current = null
    if (begin?.on) settle(lowNow.current)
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
      if (!wasDrag.current) setLow(!low)
      wasDrag.current = false
    },
  }

  // Touch events rather than pointer events here: the list must keep its own scrolling.
  const barNow = useRef(false)
  const latest = useRef({ start, follow, release, cancel })
  latest.current = { start, follow, release, cancel }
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
      if (event.touches.length > 1 || node.scrollTop > 0 || target.closest('input, .pl-daysky')) return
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
        // upward swipe on the list belongs to the list, so it is left to scroll; on the bar it
        // is always the sheet.
        if (down < 0 && !lowNow.current && !barNow.current) return void (from.current = null)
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
    if (step === 'arrival') return plan.airports.map((one) => landing(one, one.code === (plan.legOpen === 'return' ? (draft.home ?? draft.airport) : draft.airport)))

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
    const others = plan.legs.slice(1).map(({ dest }): Pin => ({ id: dest.key, kind: 'city', lat: dest.lat, lon: dest.lon, label: '', name: placeName(dest.name, locale), title: placeName(dest.name, locale), chosen: true }))
    if (step === 'transport' && draft.transportMode === 'rental' && plan.agencies.length > 0) {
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
  }, [step, draft.airport, draft.home, draft.stayMode, draft.stayPlace, draft.stayId, draft.stayKind, city, cities, plan.stay, plan.preview, plan.editing, focus, peek, plan.destinations, plan.staySuggestions, plan.allStays, plan.matching, plan.activities, plan.outings, plan.agencies, plan.car, draft.agencyId, draft.transportMode, draft.level, plan.places, plan.query, plan.legOpen, draft.startDate, draft.nights, locale, st])
}

const WHOLE_TRIP = ['transport', 'review', 'details']
const NOWHERE: LonLat[] = []
/** The way through all his cities, on the steps about the whole trip. Empty when he stays in one. */
function useStops(): LonLat[] {
  const { step, airport, leavesFrom: home, legs } = usePlan()
  const back = home && home !== airport ? home : null
  return useMemo(() => ((legs.length < 2 && !back) || !WHOLE_TRIP.includes(step) ? NOWHERE : [...(airport ? [[airport.lon, airport.lat] as LonLat] : []), ...legs.map(({ dest }): LonLat => [dest.lon, dest.lat]), ...(back ? [[back.lon, back.lat] as LonLat] : [])]), [step, airport, back, legs])
}

/** The drive from the airport to where he sleeps, from the moment he has chosen it; with several cities, the road through them all. */
function useRoad(): Road | null {
  const stops = useStops()
  const through = useDriveThrough(stops)
  const st = useSt()
  const { time, length } = useDrive()
  const { step, airport, roadEnd, roadKm, road, roadKey } = usePlan()
  if (stops.length > 1)
    return through && { id: `trip|${stops.join('|')}`, from: stops[0]!, to: stops[stops.length - 1]!, line: through.line as LonLat[], label: `${time(through.seconds)} · ${length(through.meters / 1000)}` }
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
function useShot(): Shot {
  const { step, draft, city: first, stayCity, stayIndex, airport: field, focus, peek, bed, roadEnd, road, roadKey, staySuggestions, destinations, airports, agencies } = usePlan()
  // The stay of a later city is looked at in that city, without the road from the airport.
  const city = step === 'stay' ? stayCity : first
  const airport = step === 'stay' && stayIndex > 0 ? null : field
  const stops = useStops()
  return useMemo<Shot>(() => {
    if (step === 'arrival') {
      const one = airports.find((other) => other.code === focus)
      // An airport is shown with the city it serves, not only its runways.
      return one ? { kind: 'spot', lat: one.lat, lon: one.lon, zoom: 9.6, pitch: 30, bearing: -8 } : { kind: 'all' }
    }
    if (step === 'city') {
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
      const seen = draft.stayMode === 'recommend' && peek && peek !== draft.stayId ? staySuggestions.find((one) => one.service.id === peek)?.service : undefined
      if (seen && seen.lat !== null && seen.lon !== null) return { kind: 'spot', lat: seen.lat, lon: seen.lon, zoom: 14.8 }
      if (!bed || !airport) return { kind: 'around', ...near }
    }
    if (stops.length > 1) return { kind: 'way', id: `${step}|trip|${stops.join('|')}`, points: stops }
    const end: LonLat = bed ? [bed.lon, bed.lat] : [city.lon, city.lat]
    const start: LonLat[] = airport ? [[airport.lon, airport.lat]] : []
    return { kind: 'way', id: `${step}|` + (bed ? `${roadKey}|${road ? 'road' : ''}` : `trip|${airport?.code}|${city.key}|${road ? 'road' : ''}`), points: roadEnd && road ? [...start, ...(road.line as LonLat[]), end] : [...start, end] }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, city, airport, stops, focus, peek, roadEnd, roadKey, road, draft.stayMode, draft.stayId, draft.transportMode, staySuggestions, destinations, agencies])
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

/** Airports and cities are chosen by their pin, as by their card. A stay only opens its card. */
function pressPin(plan: ReturnType<typeof usePlan>, pin: Pin) {
  // Step 5 has no cards over the map: a stay pin only lights up; the options are in the sheet.
  if (pin.kind === 'stay' && plan.step === 'stay' && plan.draft.stayMode === 'recommend') {
    plan.setFocus(null)
    return plan.setPeek(plan.peek === pin.id ? null : pin.id)
  }
  if (pin.kind === 'airport') return plan.step === 'arrival' ? (plan.legOpen === 'return' ? plan.pickHome(pin.id) : plan.pickAirport(pin.id)) : undefined
  if (pin.kind === 'city') return plan.step === 'city' ? plan.pickCity(pin.id) : undefined
  if (pin.kind === 'stay' || pin.kind === 'activity' || pin.id.startsWith('agency:') || pin.chosen) return plan.setFocus(pin.active ? null : pin.id)
  const found = plan.places.find((one) => one.id === pin.id)
  if (!found) return
  plan.pickPlace(found.name, { id: found.id, name: found.name, address: found.address, lat: found.lat, lon: found.lon })
  plan.setQuery('')
  if (plan.layer === 'search') plan.closeLayer()
}

const priceOf = (v: unknown): number | null => (typeof v === 'number' && v > 0 ? v : null)
const capOf = (v: unknown): number | null => (typeof v === 'number' && v > 0 ? v : null)
