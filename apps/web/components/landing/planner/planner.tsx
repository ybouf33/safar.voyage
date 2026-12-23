'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react'
import dynamic from 'next/dynamic'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowLeft, ArrowRight, LoaderCircle } from 'lucide-react'
import { AIRPORTS, cleanServiceTitle, type HeroSlideDto } from '@safar/shared'
import type { Destination } from '../destinations-data'
import { placeKey, placeName, placeTagline } from '../home/names'
import { useLanguage } from '../language'
import { LanguageDropdown } from '../language-switch'
import { useSt } from '../start-i18n'
import { useVisualViewport } from '../use-visual-viewport'
import type { Cover, Pin, Shot } from './map'
import { STEP_INFO, airportFor, type TripPrefill } from './model'
import { Problem } from './parts'
import { Pop } from './pop'
import { Dots, Rail } from './rail'
import { PhotoScene } from './scene'
import { PlaceSearch, searchStep } from './search'
import { shortAddress } from './address'
import { PlaceInfoSheet, type InfoPlace } from './info'
import { StageContext, type Stage } from './stage'
import { CityAbout, StepView } from './steps'
import { PlannerContext, usePlan, usePlanner } from './use-planner'
import { CalendarPop } from './when'
import '../home/home.css'
import './planner.css'

// The map library is large and needs a browser: it loads next to the page, not inside it.
const PlannerMap = dynamic(() => import('./map').then((module) => module.PlannerMap), { ssr: false })

export type HeroPhoto = Pick<HeroSlideDto, 'title' | 'backdropUrl' | 'cardFocusX'>

const useLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect
const NO_COVER: Cover = { top: 0, right: 0, bottom: 0, left: 0 }

/**
 * The trip planner: one living scene behind (the map while choosing a place, the city itself
 * for the rest) and one panel in front of it. On phones and upright tablets the panel is a glass
 * sheet at the bottom; with room beside the scene it stands next to it.
 */
export function TripPlanner({ destinations, prefill, photos = [], embedded = false }: { destinations: Destination[]; prefill: TripPrefill; photos?: HeroPhoto[]; embedded?: boolean }) {
  const plan = usePlanner({ destinations, prefill, embedded })
  return (
    <PlannerContext.Provider value={plan}>
      <PlannerScreen photos={photos} />
    </PlannerContext.Provider>
  )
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
  // The place sheet the map's معلومات button opens.
  const [info, setInfo] = useState<InfoPlace | null>(null)
  useEffect(() => {
    const onInfo = (event: Event) => setInfo((event as CustomEvent).detail as InfoPlace)
    window.addEventListener('safar:place-info', onInfo)
    return () => window.removeEventListener('safar:place-info', onInfo)
  }, [])
  // معلومات on a city's card opens the same sheet the Info button on its row opens.
  const openAbout = useRef(plan.openLayer)
  openAbout.current = plan.openLayer
  useEffect(() => {
    const onAbout = () => openAbout.current('city')
    window.addEventListener('safar:city-about', onAbout)
    return () => window.removeEventListener('safar:city-about', onAbout)
  }, [])
  const [cover, setCover] = useState<Cover>(NO_COVER)
  const stage = useMemo(() => ({ node, mode }), [node, mode])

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
  const scene = mapState === 'failed' ? 'photo' : STEP_INFO[plan.step].scene

  const place = plan.city ?? plan.destinations.find((one) => !one.comingSoon) ?? plan.destinations[0]
  const slide = place && photos.find((one) => placeKey(one.title) === placeKey(place.name))
  const focus = slide ? slide.cardFocusX / 100 : (parseFloat(place?.focus ?? '50') || 50) / 100

  // A city picked on the map flies the map into it: the country view is too tight to hold its
  // card, and the same tap on step 1 lands you on the city there too.
  const [zoomCity, setZoomCity] = useState<string | null>(null)
  // The opening card is open; a tap on the bare map puts it away.
  const [cardOff, setCardOff] = useState(false)
  useEffect(() => {
    setZoomCity(null)
    setCardOff(false)
  }, [plan.step])
  const pins = usePins(zoomCity, cardOff)
  const shot = useShot(zoomCity)
  const searching = searchStep(plan.step, plan.draft.stayMode === 'booked')

  /* ---------- Entrance: the scene first, then the steps, then the sheet ---------- */

  const [late, setLate] = useState(false)
  useEffect(() => {
    const timer = window.setTimeout(() => setLate(true), 2200)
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

  const layered = plan.layer !== null
  /* The map keys need room between the top bar and the sheet. When a tall step leaves
     only a sliver of map, drop the zoom pair; when there is nothing left, step out. */
  const freeBand = (typeof window === 'undefined' ? 2000 : window.innerHeight) - cover.top - cover.bottom
  const keysFit = freeBand >= 158 ? 'full' : freeBand >= 44 ? 'compact' : 'none'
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
          style={{ '--cover-t': `${cover.top}px`, '--cover-b': `${cover.bottom}px`, '--cover-l': `${cover.left}px`, '--cover-r': `${cover.right}px` } as CSSProperties}
        >
          <div className="pl-scene">
            <PlannerMap pins={pins} shot={shot} cover={cover} shown={scene === 'map' && plan.ready} onPin={(pin) => {
              // A city that is open is chosen and flown to; a closed one only answers.
              if (pin.kind === 'city' && !pin.soon) setZoomCity(pin.id)
              if (pin.kind === 'airport') setCardOff(false)
              pressPin(plan, pin)
            }} onCard={(pin) => pressCard(plan, pin)} onBlank={() => {
              // A tap on the bare map puts the card away and leaves the marker on its spot.
              setCardOff(true)
              setZoomCity(null)
              plan.pickStay(null)
            }} onReady={onMapReady} onTone={onMapTone} />
            {place && <PhotoScene photo={slide?.backdropUrl ?? place.image} focus={focus} name={placeName(place.name, locale)} clock={plan.draft.clock} arabic={locale === 'ar'} shown={scene === 'photo'} />}
          </div>
          <div className="pl-topshade" aria-hidden="true" />

          {!plan.embedded && (
            <header className="pl-top" inert={layered} data-logo={scene === 'photo' ? 'dark' : mapTone}>
              <Link href="/" className="pl-logo" aria-label={st('Back to safar.voyage')}>
                <Image src="/logo-safar-trim.png" alt="Safar" width={222} height={100} priority />
              </Link>
              <div className="pl-rail-box" inert={layered}>
                <Rail />
              </div>
              <LanguageDropdown tone="onGlass" className="pl-lang" />
            </header>
          )}

          {searching && mode === 'sheet' && <PlaceSearch key={searching} step={searching} floating />}
          {info ? <PlaceInfoSheet place={info} onClose={() => setInfo(null)} /> : null}
          <Panel root={root} panel={panel} mode={mode} onLayout={(nextMode, nextCover) => {
            setMode(nextMode)
            setCover((now) => (now.top === nextCover.top && now.bottom === nextCover.bottom && now.left === nextCover.left && now.right === nextCover.right ? now : nextCover))
          }} />

          <p className="pl-toast" role="status" data-shown={plan.notice ? true : undefined}>
            {plan.notice}
          </p>
        </div>

        <CalendarPop
          open={plan.layer === 'calendar'}
          value={plan.draft.startDate}
          nights={plan.draft.nights}
          onClose={plan.closeLayer}
          onConfirm={(startDate) => {
            plan.set({ startDate })
            plan.closeLayer()
          }}
        />
        <Pop open={plan.layer === 'city'} title={plan.cityName} onClose={plan.closeLayer}>
          <CityAbout />
        </Pop>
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
  /** Height of the step's own part of the sheet, in pixels; null until it has been measured. */
  const [height, setHeight] = useState<number | null>(null)
  /** True while the sheet has grown to the whole page because the step needs the room. */
  const [full, setFull] = useState(false)
  /** True while the sheet's top edge sits at the top of the page, so its top corners read as part of the page. */
  const [flush, setFlush] = useState(false)
  const isFull = useRef(false)
  /** Re-reads where the sheet's top edge sits; run after every render so it tracks a drag frame by frame. */
  const flushCheck = useRef<() => void>(() => {})
  useEffect(() => {
    const el = panel.current
    if (!el) return
    const check = () => {
      const top = el.getBoundingClientRect().top
      setFlush(top <= 1)
      // The free band above the sheet, so the city name in the scene fits it whatever the step.
      el.parentElement?.style.setProperty('--band', `${Math.round(top)}px`)
    }
    flushCheck.current = check
    check()
    const ro = new ResizeObserver(check)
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

  /** Room the floating step rail needs above the head of a full-height sheet. */
  const RAIL_ROOM = 38
  const room = useRef(0)
  /** The step the measurement belongs to, read inside measure without re-creating it. */
  const at = useRef(plan.step)
  at.current = plan.step
  const { title: heading, hint, label } = STEP_INFO[plan.step]
  const layout = useRef(onLayout)
  layout.current = onLayout
  const low = plan.low && mode === 'sheet'

  // Everything the scene has to know about the panel is worked out here, in one place.
  const measure = useCallback(() => {
    const screen = root.current
    const stage = screen?.firstElementChild as HTMLElement | null
    const form = panel.current
    if (!screen || !stage || !form || !body.current || !inner.current) return
    const style = getComputedStyle(stage)
    const nextMode = style.getPropertyValue('--mode').trim() === 'side' ? 'side' : 'sheet'
    const px = (name: string) => parseFloat(style.getPropertyValue(name)) || 0
    const all = screen.getBoundingClientRect()
    const rail = screen.querySelector('.pl-rail-box')?.getBoundingClientRect()
    if (nextMode === 'side') {
      const box = form.getBoundingClientRect()
      const taken = px('--gap') + form.offsetWidth
      setHeight(null)
      // The panel may still be sliding in, so its place comes from the layout, not the screen.
      layout.current('side', { top: rail ? Math.round(rail.height + px('--gap')) : 20, bottom: 0, left: document.documentElement.dir === 'rtl' ? 0 : taken, right: document.documentElement.dir === 'rtl' ? taken : 0 })
      return void box
    }
    // The last step is one answer in one place: its sheet runs to the very top, under the rail.
    const railTop = rail && rail.height > 0 ? Math.round(px('--bars')) : 0
    // The chrome around the step (handle, head, action bar), without the rail room a full sheet adds.
    const base = form.offsetHeight - body.current.offsetHeight - (isFull.current ? RAIL_ROOM : 0)
    const natural = inner.current.offsetHeight
    // How tall the sheet can be while it still starts under the rail.
    const underRail = Math.max(120, all.height - railTop - px('--strip') - base - px('--under'))
    // A step that does not fit there takes the whole page: nothing scrolls unless the page itself is too short.
    const needsFull = at.current === 'review' || natural > underRail
    if (needsFull !== isFull.current) {
      isFull.current = needsFull
      setFull(needsFull)
    }
    const whole = Math.max(120, all.height - base - RAIL_ROOM)
    room.current = needsFull ? whole : underRail
    // a couple of pixels of slack: the content's own rounding must never leave a 2px scroll behind
    const shown = needsFull ? whole : Math.min(Math.ceil(natural) + 2, room.current)
    setHeight(shown)
    const tall = base + (needsFull ? RAIL_ROOM : 0) + (form.dataset.low ? 0 : shown)
    layout.current('sheet', { top: needsFull ? 0 : railTop, bottom: Math.round(tall), left: 0, right: 0 })
  }, [root, panel])

  useLayout(() => {
    measure()
    const observer = new ResizeObserver(measure)
    for (const one of [root.current, inner.current, panel.current?.querySelector('.pl-actions'), panel.current?.querySelector('.pl-head')]) if (one) observer.observe(one)
    return () => observer.disconnect()
  }, [measure, root, panel])
  useLayout(measure, [measure, plan.step, low, mode, dir])

  // A new step starts at its top, and is announced.
  const first = useRef(true)
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0
    if (first.current) {
      first.current = false
      return
    }
    title.current?.focus({ preventScroll: true })
  }, [plan.step])

  const drag = useSheetDrag({ body, low, setLow: plan.setLow, room, enabled: mode === 'sheet', height })

  const last = plan.step === 'review'
  const action = plan.busy ? st('Building your plan…') : last ? st('Create my plan') : plan.editing ? st('Done') : st('Continue')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    // Lowered to look at the map: the step comes back up first, so its answer is on screen.
    if (low) return plan.setLow(false)
    plan.next()
  }
  // The stay search is a light layer over the map: the sheet stays usable, so the mode toggle still answers.
  const layered = plan.layer !== null && !(plan.layer === 'search' && plan.step === 'stay')

  return (
    <form ref={panel} className="pl-panel" data-flush={flush || undefined} data-full={full || undefined} data-review={last || undefined} data-low={low || undefined} data-dragging={drag.dragging || undefined} noValidate onSubmit={submit} inert={layered}>
      <button type="button" className="pl-handle" aria-expanded={!low} aria-label={low ? st('Show the form') : st('Show more of the map')} {...drag.handle}>
        <span />
      </button>
      {!plan.embedded && (
        <Link href="/" className="pl-logo pl-logo--panel" aria-label={st('Back to safar.voyage')}>
          <Image src="/logo-safar-trim.png" alt="Safar" width={222} height={100} priority />
        </Link>
      )}
      <div className="pl-head" key={`head-${plan.step}`} data-way={plan.way}>
        <p className="pl-count">
          <b>
            {plan.index + 1}/{plan.steps.length}
          </b>{' '}
          {st(label)}
        </p>
        <h2 ref={title} tabIndex={-1}>
          {st(heading)}
        </h2>
        <p className="pl-head-hint">{st(hint)}</p>
      </div>
      <div ref={body} className="pl-body" style={mode === 'sheet' && (height !== null || low) ? { height: low ? 0 : (drag.height ?? height ?? undefined) } : undefined} inert={low} {...drag.body}>
        <div ref={inner}>
          <div className="pl-step" key={plan.step} data-way={plan.way}>
            <StepView step={plan.step} />
          </div>
        </div>
      </div>
      <Actions action={action} />
    </form>
  )
}

function Actions({ action }: { action: string }) {
  const plan = usePlan()
  const st = useSt()
  const { index, steps, embedded, total, step } = plan
  const priced = total > 0 && step !== 'review'
  const money = <b data-wait={plan.pricing || undefined}>{priced ? plan.money(total) : ''}</b>
  return (
    <div className="pl-actions">
      <Problem>{plan.error}</Problem>
      <div className="pl-actions-row">
        <button type="button" className="pl-round pl-back" aria-label={st('Back')} disabled={(index === 0 && !plan.editing) || plan.busy} onClick={plan.back}>
          <ArrowLeft size={20} className="pl-flip" aria-hidden="true" />
        </button>
        <div className="pl-mid">
          {embedded && <Dots />}
          {priced ? (
            <p>
              <small>{st('Estimated total')}</small>
              {money}
            </p>
          ) : (
            <p>
              <small>
                {index + 1}/{steps.length} · {st(STEP_INFO[step].label)}
              </small>
            </p>
          )}
        </div>
        <button type="submit" className="pl-cta" disabled={plan.busy} aria-busy={plan.busy}>
          <span>{action}</span>
          <i aria-hidden="true">{plan.busy ? <LoaderCircle size={19} className="pl-spin" /> : <ArrowRight size={19} className="pl-flip" />}</i>
        </button>
      </div>
    </div>
  )
}

/* ---------- Dragging the sheet ---------- */

/**
 * The sheet follows a finger on its handle, or one pulling down a list that is already at its
 * top. It never changes the step: only the buttons do that.
 */
function useSheetDrag({ body, low, setLow, room, enabled, height }: { body: React.RefObject<HTMLDivElement | null>; low: boolean; setLow: (low: boolean) => void; room: React.RefObject<number>; enabled: boolean; height: number | null }) {
  const [live, setLive] = useState<number | null>(null)
  const from = useRef<{ y: number; x: number; h: number; t: number; on: boolean } | null>(null)
  const full = Math.min(height ?? 0, room.current || Infinity)

  const start = (x: number, y: number, on: boolean) => {
    from.current = { x, y, h: low ? 0 : full, t: performance.now(), on }
  }
  const follow = (y: number) => {
    if (!from.current) return
    const wanted = from.current.h - (y - from.current.y)
    // Past the top it resists, like the edge of a phone list.
    setLive(Math.max(0, wanted > full ? full + (wanted - full) * 0.18 : wanted))
  }
  const release = (y: number) => {
    const begin = from.current
    from.current = null
    setLive(null)
    if (!begin?.on) return
    const moved = y - begin.y
    const speed = moved / Math.max(1, performance.now() - begin.t)
    if (Math.abs(moved) < 6) return
    setLow(speed > 0.5 ? true : speed < -0.5 ? false : begin.h - moved < full * 0.55)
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
    onPointerCancel: () => {
      from.current = null
      setLive(null)
    },
    onClick: () => {
      if (!wasDrag.current) setLow(!low)
      wasDrag.current = false
    },
  }

  // Touch events rather than pointer events here: the list must keep its own scrolling.
  const latest = useRef({ start, follow, release })
  latest.current = { start, follow, release }
  useEffect(() => {
    const node = body.current
    if (!node || !enabled) return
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
        if (down < -4 || side > Math.max(8, down)) return void (from.current = null)
        if (down < 10) return
        begin.on = true
        begin.y = touch.clientY
        begin.t = performance.now()
      }
      event.preventDefault()
      latest.current.follow(touch.clientY)
    }
    const onEnd = (event: TouchEvent) => from.current && latest.current.release(event.changedTouches[0]!.clientY)
    node.addEventListener('touchstart', onStart, { passive: true })
    node.addEventListener('touchmove', onMove, { passive: false })
    node.addEventListener('touchend', onEnd)
    node.addEventListener('touchcancel', onEnd)
    return () => {
      node.removeEventListener('touchstart', onStart)
      node.removeEventListener('touchmove', onMove)
      node.removeEventListener('touchend', onEnd)
      node.removeEventListener('touchcancel', onEnd)
    }
  }, [body, enabled])

  return { height: live, dragging: live !== null, handle, body: {} }
}

/* ---------- What the map shows on each step ---------- */

function usePins(zoomCity: string | null, cardOff = false): Pin[] {
  const plan = usePlan()
  const st = useSt()
  const { locale } = useLanguage()
  const { step, draft, city } = plan
  return useMemo(() => {
    if (step === 'arrival') {
      const count = plan.services?.length ?? null
      const services = count === null ? null : st('{n} partner services', { n: count })
      return AIRPORTS.map((one) => {
        const active = one.code === draft.airport
        const name = placeName(one.city, locale)
        // The city this airport lands him in: its photo, and its count once it is the chosen one.
        const dest = plan.destinations.find((city) => placeKey(city.name) === placeKey(one.city)) ?? null
        const mine = Boolean(dest && plan.city && dest.key === plan.city.key)
        const line = mine && services ? services : dest ? placeTagline(dest.tagline, locale) || st('Morocco') : st('Morocco')
        // The arrival step wears the same white pill: the city name, then its airport code.
        return {
          id: one.code,
          kind: 'airport' as const,
          lat: one.lat,
          lon: one.lon,
          label: name,
          title: `${name}, ${one.name} (${one.code})`,
          note: one.code,
          priced: true,
          active,
          chosen: active,
          // The airport he lands at opens the city's own card, the one a marker opens: what the
          // catalogue has there, and the way on. It is already open on the first screen.
          card: active && !cardOff
            ? {
                title: name,
                price: line,
                meta: one.name,
                imageUrl: dest?.image ?? null,
                type: one.code,
                about: mine,
                detailsLabel: st('Details'),
                chooseLabel: st('Continue'),
              }
            : undefined,
        }
      })
    }
    if (step === 'city') {
      const count = plan.services?.length ?? null
      return plan.destinations.map((one) => {
        const name = placeName(one.name, locale)
        // A city reads as the same white pill as a stay: the name, then its airport code.
        const code = airportFor(one)?.code
        const note = [code, one.comingSoon ? st('Soon') : null].filter(Boolean).join(' · ')
        const on = one.key === city?.key
        // The chosen city carries its card on the map too, so tapping a marker and tapping its
        // row in the strip do the same thing.
        return {
          id: one.key,
          kind: 'city' as const,
          lat: one.lat,
          lon: one.lon,
          label: name,
          title: one.comingSoon ? `${name}, ${st('Coming soon')}` : name,
          note: note || undefined,
          priced: true,
          active: on,
          chosen: on,
          soon: one.comingSoon,
          // The card opens once the map has flown into the city: on the country view the markers
          // sit near the map's edges and the card would be cut off.
          card:
            on && zoomCity === one.key
              ? {
                  title: name,
                  price: count === null ? placeTagline(one.tagline, locale) || st('Morocco') : st('{n} partner services', { n: count }),
                  meta: note || st('Morocco'),
                  imageUrl: one.image,
                  type: code,
                  about: true,
                  detailsLabel: st('Details'),
                  chooseLabel: st('Choose'),
                }
              : undefined,
        }
      })
    }
    if (step === 'stay' && draft.stayMode === 'booked') {
      // The chosen place opens the same card as tapping its pin. Without the card the map drew a
      // bare marker and no callout, which is what a place picked from search used to look like.
      const picked = draft.stayPlace ? plan.stays.find((one) => one.id === draft.stayPlace?.id) : undefined
      const pickedPrice = picked ? priceOf(picked.priceCents) : null
      const chosen = draft.stayPlace
        ? [
            {
              id: draft.stayPlace.id,
              kind: 'place' as const,
              lat: draft.stayPlace.lat,
              lon: draft.stayPlace.lon,
              label: draft.stayPlace.name,
              title: draft.stayPlace.name,
              active: true,
              chosen: true,
              card: {
                title: draft.stayPlace.name,
                price: pickedPrice !== null ? plan.money(pickedPrice) : st('Price on request'),
                meta: shortAddress(draft.stayPlace.address, draft.stayPlace.name) || st('Stay'),
                imageUrl: (picked as unknown as { imageUrl?: string | null } | undefined)?.imageUrl ?? null,
                detailsUrl: (picked as unknown as { sourceUrl?: string | null } | undefined)?.sourceUrl ?? null,
                phone: (picked as unknown as { phone?: string | null } | undefined)?.phone ?? null,
                website: (picked as unknown as { website?: string | null } | undefined)?.website ?? null,
                detailsLabel: st('Details'),
                chooseLabel: st('Choose'),
              },
            },
          ]
        : []
      const found = plan.query.trim().length > 2 ? plan.places.slice(0, 6) : []
      return [...chosen, ...found.filter((one) => one.id !== draft.stayPlace?.id).map((one) => ({ id: one.id, kind: 'place' as const, lat: one.lat, lon: one.lon, label: one.name, title: one.name }))]
    }
    const list = step === 'stay' ? plan.stays : step === 'interests' ? plan.matching : []
    return list
      .filter((one) => one.lat !== null && one.lon !== null)
      .map((one) => {
        const on = one.id === draft.stayId
        const price = priceOf(one.priceCents)
        return {
          id: one.id,
          kind: one.type === 'stay' ? ('stay' as const) : ('activity' as const),
          lat: one.lat!,
          lon: one.lon!,
          // A pin carries its price, never its name; the name appears only once it is chosen.
          label: on ? cleanServiceTitle(one.title) : price !== null ? plan.money(price) : '',
          card: on
            ? {
                title: cleanServiceTitle(one.title),
                price: price !== null ? plan.money(price) : st('Price on request'),
                // The kind rides next to the name as a chip; this line is the short address.
                meta: /[\p{L}]/u.test(one.location ?? '')
                  ? one.location!
                  : one.stayKind === 'riad'
                    ? st('Riad')
                    : one.stayKind === 'hotel'
                      ? st('Hotel')
                      : one.stayKind === 'villa'
                        ? st('Villa')
                        : st('Stay'),
                imageUrl: (one as unknown as { imageUrl?: string | null }).imageUrl ?? null,
                detailsUrl: (one as unknown as { sourceUrl?: string | null }).sourceUrl ?? null,
                phone: (one as unknown as { phone?: string | null }).phone ?? null,
                website: (one as unknown as { website?: string | null }).website ?? null,
                type:
                  one.stayKind === 'riad' ? st('Riad') : one.stayKind === 'hotel' ? st('Hotel') : one.stayKind === 'villa' ? st('Villa') : undefined,
                detailsLabel: st('Details'),
                chooseLabel: st('Choose'),
              }
            : undefined,
          priced: !on && price !== null,
          title: price !== null ? `${cleanServiceTitle(one.title)}, ${plan.money(price)}` : cleanServiceTitle(one.title),
          active: on,
          chosen: on || one.id === (draft.stayChosen ?? null),
        }
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, draft.airport, draft.stayMode, draft.stayPlace, draft.stayId, draft.stayChosen, city, plan.city, plan.services, zoomCity, cardOff, plan.destinations, plan.stays, plan.matching, plan.places, plan.query, locale, st])
}

function useShot(zoomCity: string | null): Shot {
  const { step, draft, city, stay, airport } = usePlan()
  // The city the map was flown into from its marker on the choose-a-city step.
  const flown = step === 'city' && city && zoomCity === city.key ? city : null
  const spot = step === 'stay' ? (draft.stayMode === 'booked' ? draft.stayPlace : stay) : null
  const lat = spot?.lat ?? city?.lat
  const lon = spot?.lon ?? city?.lon
  const inTown = step === 'stay' || step === 'interests'
  // The first step opens on the city the strip has already picked, at street level, and follows
  // the strip from there: the whole country was the old opening view and it hid the place.
  const cityView = step === 'arrival'
  return useMemo<Shot>(() => {
    if (lat === undefined || lon === undefined || lat === null || lon === null) return { kind: 'all' }
    // Centred on the airport itself, not the city's middle: the marker that is lit is the airport's.
    if (cityView) return { kind: 'spot', lat: airport?.lat ?? lat, lon: airport?.lon ?? lon, zoom: 11.6, pitch: 30, bearing: -8 }
    if (flown) return { kind: 'spot', lat: flown.lat, lon: flown.lon, zoom: 12.6, pitch: 30, bearing: -8 }
    if (!inTown) return { kind: 'all' }
    return { kind: spot ? 'spot' : 'around', lat, lon }
  }, [inTown, cityView, flown, lat, lon, spot, airport])
}

/** The card's own action: confirming a city from its card carries the plan on to the next step. */
function pressCard(plan: ReturnType<typeof usePlan>, pin: Pin) {
  // A city that is not open yet says so instead of moving on.
  if (pin.kind === 'airport' || (pin.kind === 'city' && !pin.soon)) {
    if (pin.kind === 'airport') plan.pickAirport(pin.id)
    else plan.pickCity(pin.id)
    const next = plan.steps[plan.index + 1]
    if (next) plan.go(next)
    return
  }
  pressPin(plan, pin)
}

/** A pin means the same as the card for the same place. */
function pressPin(plan: ReturnType<typeof usePlan>, pin: Pin) {
  if (pin.kind === 'airport') return plan.pickAirport(pin.id)
  if (pin.kind === 'city') return plan.pickCity(pin.id)
  if (pin.kind === 'stay') return plan.pickStay(pin.id)
  if (pin.kind === 'activity') return plan.setNotice(pin.title)
  const found = plan.places.find((one) => one.id === pin.id)
  if (!found) return
  plan.set({ stayName: found.name, stayPlace: { id: found.id, name: found.name, address: found.address, lat: found.lat, lon: found.lon } })
  plan.setQuery('')
  if (plan.layer === 'search') plan.closeLayer()
}

const priceOf = (v: unknown): number | null => (typeof v === 'number' && v > 0 ? v : null)
const capOf = (v: unknown): number | null => (typeof v === 'number' && v > 0 ? v : null)
