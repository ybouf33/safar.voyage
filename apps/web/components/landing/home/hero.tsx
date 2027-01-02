'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { getImageProps } from 'next/image'
import { ArrowDown, ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import type { HeroCopyDto, HeroSlideDto } from '@safar/shared'
import { heroCropImageStyle } from '@/lib/hero-crop'
import { fill } from '../format'
import { useLanguage } from '../language'
import { RoleLink } from '../role-link'
import type { CityRow } from '../types'
import { useCopy } from './copy'
import { clamp, glide, mix, seg, usePainter, useScene, useStill } from './motion'
import { placeKey, placeName, placeTagline } from './names'
import './hero.css'

/** One change of place, scene and cards together. */
const PAN_MS = 950
const PAN = 'cubic-bezier(0.6, 0.02, 0.1, 1)'
const LEAVE = 'cubic-bezier(0.7, 0, 0.5, 1)'
const useSafeLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect
/** Where in the hero's own scroll the scene starts closing into the phone, and where it has closed. The story stands still by then (home.css). */
const DOCK = 0.17
const DOCKED = 0.92
/** The share of the hero's scroll all of that takes; for the rest it only stays with the story's stage. */
const SHUT = 0.8
/** The phone screen of the next section, inside a stage of W by H. */
type Screen = { W: number; H: number; x: number; y: number; w: number; h: number; r: number; rim: number }

/** Read from the layout, not from the screen, so the phone's own lean and travel do not count. */
function findPhone(): Screen | null {
  const screen = document.querySelector<HTMLElement>('[data-app-screen]')
  const stage = screen?.closest<HTMLElement>('.hm-pin')
  if (!screen || !stage) return null
  let x = 0
  let y = 0
  for (let node: HTMLElement | null = screen; node && node !== stage; node = node.offsetParent as HTMLElement | null) {
    x += node.offsetLeft + (node === screen ? 0 : node.clientLeft)
    y += node.offsetTop + (node === screen ? 0 : node.clientTop)
  }
  return { W: stage.offsetWidth, H: stage.offsetHeight, x, y, w: screen.offsetWidth, h: screen.offsetHeight, r: parseFloat(getComputedStyle(screen).borderRadius) || 0, rim: (parseFloat(getComputedStyle(screen).top) || 0) * 0.8 }
}

const wrap = (position: number, count: number) => (count ? ((position % count) + count) % count : 0)

export type Place = {
  id: string
  /** As stored, for matching. */
  title: string
  name: string
  tagline: string
  photo: string
  card: string
  focusX: number
  focusY: number
  crop: number
  open: boolean
}

export function toPlaces(slides: HeroSlideDto[], cities: CityRow[], locale: ReturnType<typeof useLanguage>['locale']): Place[] {
  const open = new Set(cities.filter((city) => !city.comingSoon && city.serviceCount > 0).map((city) => placeKey(city.city)))
  return slides.map((slide) => ({
    id: slide.id,
    title: slide.title,
    name: placeName(slide.title, locale),
    tagline: placeTagline(slide.description, locale),
    photo: slide.backdropUrl,
    card: slide.cardUrl || slide.backdropUrl,
    focusX: slide.cardFocusX,
    focusY: slide.cardFocusY,
    crop: slide.cardCropSize,
    open: open.has(placeKey(slide.title)),
  }))
}

const cardImage = (src: string) => {
  const { props } = getImageProps({ src, alt: '', width: 640, height: 427 })
  return { src: props.src, srcSet: props.srcSet }
}
/** The photo covers the stage, so on a tall phone its height decides how many pixels it needs. */
const stageImage = (src: string) => {
  const { props } = getImageProps({ src, alt: '', width: 2400, height: 1600, sizes: 'max(100vw, 150vh)' })
  return { src: props.src, srcSet: props.srcSet, sizes: props.sizes }
}

/** Resolves when every picture in the node can be painted, or when we have waited long enough. */
function painted(node: HTMLElement, limit: number): Promise<void> {
  const jobs = [...node.querySelectorAll('img')].map((img) =>
    img.complete ? img.decode().catch(() => undefined) : new Promise<void>((done) => {
      img.addEventListener('load', () => img.decode().then(() => done(), () => done()), { once: true })
      img.addEventListener('error', () => done(), { once: true })
    }),
  )
  return Promise.race([Promise.all(jobs).then(() => undefined), new Promise<void>((done) => window.setTimeout(done, limit))])
}

/**
 * The first screen, built like a step of /start: the place fills the screen, its name stands on it,
 * the next places wait on a line of cards along the road, and the sheet holds the one thing to
 * press. To change place the camera pans behind a soft edge, the road runs on under the orange dot,
 * and the card that has had its turn slides into the start of the line and dissolves. Scrolling
 * puts the whole scene away into the phone of the next section, where the trip begins.
 */
export function Hero({ slides, heroCopy, cities }: { slides: HeroSlideDto[]; heroCopy: HeroCopyDto[]; cities: CityRow[] }) {
  const { t, locale } = useLanguage()
  const copy = useCopy()
  const still = useStill()
  const places = useMemo(() => toPlaces(slides, cities, locale), [slides, cities, locale])
  const count = places.length
  const rtl = locale === 'ar'

  /** The place on stage, counted on without wrapping round, so the cards keep one direction. */
  const [turn, setTurn] = useState(0)
  /** Scenes on stage, bottom first. Two while the camera pans. */
  const [stage, setStage] = useState<number[]>([0])
  /** How many cards the line is travelling: ahead if positive, back if negative. */
  const [travel, setTravel] = useState(0)
  /** The place whose name is on its way out, and which way the names roll: 1 up to the next, -1 back down. */
  const [{ was, way }, setSwap] = useState<{ was: number | null; way: number }>({ was: null, way: 1 })
  const [paused, setPaused] = useState(false)
  const [away, setAway] = useState(false)
  const [loading, setLoading] = useState<number | null>(null)

  const section = useRef<HTMLElement>(null)
  const pin = useRef<HTMLDivElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const lens = useRef<HTMLDivElement>(null)
  const view = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const phone = useRef<Screen | null>(null)
  const nodes = useRef(new Map<number, HTMLDivElement>())
  const queued = useRef<number | null>(null)
  const paint = usePainter(pin)
  const at = (position: number) => places[wrap(position, count)]

  useScene(section, pin, (scrolled) => {
    const p = clamp(scrolled / SHUT)
    const leave = seg(p, 0, 0.3)
    paint({ '--s': seg(p, 0, DOCKED), '--leave': leave, '--calm': glide(seg(p, 0.06, 0.4)) })
    pin.current?.toggleAttribute('data-left', leave >= 1)
    setAway(p > 0.05)
    dock(glide(seg(p, DOCK, DOCKED)), glide(seg(p, DOCKED, 1)))
  })

  /** Closes the scene into the phone screen of the next section, the way an app closes on iOS. */
  const dock = (d: number, fade: number) => {
    const box = view.current
    const glass = lens.current
    const rim = frame.current
    if (!box || !glass || !rim) return
    if (d > 0) phone.current ??= findPhone()
    const to = phone.current
    if (d <= 0 || !to) {
      box.style.clipPath = box.style.opacity = box.style.visibility = glass.style.transform = rim.style.clipPath = rim.style.visibility = ''
      return
    }
    const { W, H, x, y, w, h } = to
    const mark = ((at(turn)?.focusX ?? 50) / 100) * W
    const zoom = Math.max(h / H, w / W) * 1.04
    const left = clamp(x + w / 2 - mark * zoom, x + w - W * zoom, x)
    const top = clamp(y + h / 2 - (H / 2) * zoom, y + h - H * zoom, y)
    // An even margin on the way, so the scene lifts off every edge at once wherever the phone stands.
    const air = 4 * d * (1 - d) * Math.min(28, W * 0.03)
    const sides = [y * d + air, (W - x - w) * d + air, (H - y - h) * d + air, x * d + air]
    const round = to.r * Math.min(1, d * 6)
    const shape = (out: number) => `inset(${sides.map((side) => `${side - out}px`).join(' ')} round ${round + out}px)`
    box.style.clipPath = shape(0)
    // The phone's own rim grows round the scene, and hands over to the real one.
    rim.style.clipPath = shape(to.rim * Math.min(1, d * 3))
    rim.style.visibility = fade > 0 ? 'hidden' : 'visible'
    glass.style.transform = `translate3d(${left * d}px, ${top * d}px, 0) scale(${mix(1, zoom, d)})`
    box.style.opacity = String(1 - fade)
    box.style.visibility = fade >= 1 ? 'hidden' : ''
  }

  // The phone moves with the size of the window and the direction of the text.
  useEffect(() => {
    const forget = () => (phone.current = null)
    forget()
    window.addEventListener('resize', forget)
    return () => window.removeEventListener('resize', forget)
  }, [locale])

  const fetchPhoto = useCallback(
    (position: number) => {
      const place = places[wrap(position, count)]
      if (place) Object.assign(new Image(), stageImage(place.photo))
    },
    [places, count],
  )

  const go = useCallback(
    (target: number) => {
      if (count < 2 || target === turn) return
      // A tap during a pan is kept and served right after it.
      if (stage.length > 1) {
        queued.current = target
        return
      }
      setLoading(target)
      setStage([turn, target])
    },
    [count, stage.length, turn],
  )

  // A second scene has been put on stage: wait for its pictures, then pan to it.
  useSafeLayoutEffect(() => {
    if (stage.length < 2) return
    const [from, target] = stage as [number, number]
    const node = nodes.current.get(target)
    const old = nodes.current.get(from)
    const box = pin.current
    if (!node || !box) return
    let cancelled = false
    painted(node, 2600).then(() => {
      if (cancelled) return
      setLoading(null)
      setTurn(target)
      setTravel(still ? 0 : target - from)
      setSwap({ was: still ? null : from, way: target > from ? 1 : -1 })
      node.style.visibility = 'visible'
      const done = () => {
        if (cancelled) return
        setStage([target])
        setSwap((now) => ({ ...now, was: null }))
      }
      if (still) {
        node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' }).finished.then(done, () => undefined)
        return
      }

      /** 1 when the new scene comes in from the right. */
      const side = (target > from ? 1 : -1) * (rtl ? -1 : 1)
      const width = box.clientWidth
      const path = node.offsetWidth * side
      const sweep = { duration: PAN_MS, easing: PAN, fill: 'backwards' } as const

      // The window slides across while its content stays put: a soft-edged wipe made of moves alone.
      const sheet = node.animate([{ transform: `translateX(${path}px)` }, { transform: 'none' }], sweep)
      node.firstElementChild!.animate([{ transform: `translateX(${-path}px)` }, { transform: 'none' }], sweep)

      /** A plate drawn `zoom` times larger and `want` of the width aside, never so far that its edge shows. */
      const lean = (plate: HTMLElement, position: number, zoom: number, want: number, way: number): Keyframe => {
        const w = plate.offsetWidth
        const x = plate.offsetLeft
        const mark = (at(position)?.focusX ?? 50) / 100
        const room = way > 0 ? (zoom - 1) * mark * w - x : (zoom - 1) * (1 - mark) * w + x + w - width
        const shift = Math.max(0, Math.min(want * width, room)) * way
        return { translate: `${shift - (zoom - 1) * mark * w}px ${-(zoom - 1) * plate.offsetHeight}px`, scale: String(zoom) }
      }
      const rest = { translate: '0px 0px', scale: '1' }
      const plates = (scene: HTMLElement | undefined) => [...(scene?.querySelectorAll<HTMLElement>('[data-plate]') ?? [])]
      plates(node).forEach((plate, i) => plate.animate([lean(plate, target, i ? 1.2 : 1.08, i ? 0.17 : 0.07, side), rest], sweep))
      plates(old).forEach((plate, i) => plate.animate([rest, lean(plate, from, i ? 1.12 : 1.05, i ? 0.1 : 0.04, -side)], { duration: PAN_MS, easing: LEAVE, fill: 'both' }))
      sheet.finished.then(done, () => undefined)
    })
    return () => {
      cancelled = true
    }
  }, [stage]) // eslint-disable-line react-hooks/exhaustive-deps

  // Whatever was asked for during the pan comes next.
  useEffect(() => {
    if (stage.length > 1 || queued.current === null) return
    const target = queued.current
    queued.current = null
    go(target)
  }, [stage, go])

  // The line of cards moves as one piece. Cards on their way out are kept until it stops.
  useSafeLayoutEffect(() => {
    const line = strip.current
    const belt = line?.firstElementChild as HTMLElement | null | undefined
    if (!line || !belt || travel === 0) return
    const sign = rtl ? -1 : 1
    const card = belt.querySelector<HTMLElement>('[data-place]')
    const pace = card ? card.offsetWidth + parseFloat(getComputedStyle(line).getPropertyValue('--gap')) : 0
    const scrolled = Math.abs(line.scrollLeft)
    line.scrollLeft = 0
    const slide = belt.animate([{ transform: `translateX(${sign * (travel * pace - scrolled)}px)` }, { transform: 'none' }], { duration: PAN_MS, easing: PAN })
    belt.querySelectorAll('[data-gone]').forEach((gone) => gone.animate([{ opacity: 1 }, { opacity: 0 }], { duration: PAN_MS * 0.62, easing: 'ease-in', fill: 'forwards' }))
    slide.finished.then(
      () => {
        // Whoever pressed a card with the keyboard goes on from the first card, not from the top of the page.
        if (document.activeElement?.hasAttribute('data-gone')) belt.querySelector<HTMLElement>('[data-place]:not([data-gone])')?.focus({ preventScroll: true })
        setTravel(0)
      },
      () => undefined,
    )
  }, [turn]) // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch the next destination's photo while this one is being looked at.
  useEffect(() => {
    if (count < 2) return
    const timer = window.setTimeout(() => fetchPhoto(turn + 1), 900)
    return () => window.clearTimeout(timer)
  }, [turn, count, fetchPhoto])

  // The photo leans a little with the pointer. Mouse only, and only while the hero is in view.
  useEffect(() => {
    const node = pin.current
    if (!node || still || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return
    let frame = 0
    let x = 0
    let y = 0
    let tx = 0
    let ty = 0
    const run = () => {
      x += (tx - x) * 0.07
      y += (ty - y) * 0.07
      paint({ '--mx': x, '--my': y })
      frame = Math.abs(tx - x) + Math.abs(ty - y) > 0.002 ? requestAnimationFrame(run) : 0
    }
    const move = (event: PointerEvent) => {
      tx = (event.clientX / window.innerWidth) * 2 - 1
      ty = (event.clientY / window.innerHeight) * 2 - 1
      if (!frame) frame = requestAnimationFrame(run)
    }
    node.addEventListener('pointermove', move)
    return () => {
      node.removeEventListener('pointermove', move)
      cancelAnimationFrame(frame)
    }
  }, [paint, still])

  const localized = heroCopy.find((item) => item.locale === locale)
  const title = localized?.title || t.hero.title
  const subtitle = localized?.subtitle || t.hero.promise
  const current = at(turn)
  const gone = was === null ? undefined : at(was)
  const first = turn + 1 - Math.max(0, travel)
  const cards = Array.from({ length: Math.max(0, count - 1 + Math.abs(travel)) }, (_, i) => first + i)
  const running = !paused && !away && !still && loading === null && stage.length === 1

  return (
    <section ref={section} id="top" className="hm-hero" data-tone="photo">
      <div ref={pin} className="hm-pin hm-stage">
        <div ref={frame} className="hh-rim" aria-hidden="true" />
        <div ref={view} className="hh-view">
        <div ref={lens} className="hh-lens">
          {count === 0 ? <div className="hh-scene" /> : null}
          {stage.map((position, i) => {
            const place = at(position)
            if (!place) return null
            const entering = i > 0
            const side = entering && !still ? (position > stage[0]! ? 1 : -1) * (rtl ? -1 : 1) : undefined
            return (
              <div
                key={position}
                ref={(node) => {
                  if (node) nodes.current.set(position, node)
                  else nodes.current.delete(position)
                }}
                className="hm-wipe"
                data-side={side}
                style={{ visibility: entering ? 'hidden' : undefined }}
              >
                <div className="hm-wipe-in">
                  <div className="hh-scene" data-first={position === 0 || undefined} style={{ '--fx': `${place.focusX}%`, '--fy': `${place.focusY}%` } as CSSProperties}>
                    <div className="hh-plate" data-plate>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img {...stageImage(place.photo)} alt="" draggable={false} fetchPriority={position === 0 ? 'high' : 'auto'} />
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
        <div className="hh-shade" aria-hidden="true" />
        </div>

        <div className="hm-safe hh-ui">
          {count > 1 && current ? (
            <div className="hh-places" role="group" aria-label={t.hero.destinationsLabel}>
              <p className="hh-place" aria-live={paused ? 'polite' : 'off'}>
                <span className="hh-swap">
                  {gone ? <PlaceName key={was!} name={gone.name} whole={rtl} way={way} leaving /> : null}
                  <PlaceName key={turn} name={current.name} whole={rtl} way={way} />
                </span>
                <span className="hh-swap">
                  {gone ? <PlaceTag key={was!} place={gone} live={copy.journey.live} way={way} leaving /> : null}
                  <PlaceTag key={turn} place={current} live={copy.journey.live} way={way} />
                </span>
              </p>
              <div className="hh-road">
                <div ref={strip} className="hm-strip">
                  <div className="hm-belt" style={{ '--n': count - 1 } as CSSProperties}>
                    {cards.map((position) => {
                      const place = at(position)!
                      const slot = position - turn - 1
                      const gone = slot < 0 || slot > count - 2
                      return (
                        <button
                          key={position}
                          type="button"
                          data-place={position}
                          data-gone={gone || undefined}
                          data-loading={loading === position || undefined}
                          className="hh-card"
                          style={{ '--slot': slot } as CSSProperties}
                          tabIndex={gone ? -1 : undefined}
                          aria-hidden={gone || undefined}
                          onPointerEnter={() => fetchPhoto(position)}
                          onClick={() => go(position)}
                          aria-label={fill(copy.hero.show, { city: place.name })}
                        >
                          <span className="hh-card-photo">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img {...cardImage(place.card)} alt="" draggable={false} loading={slot < 6 ? 'eager' : 'lazy'} style={heroCropImageStyle(place.focusX, place.focusY, place.crop)} />
                          </span>
                          <b>{place.name}</b>
                          <small>{place.tagline}</small>
                        </button>
                      )
                    })}
                  </div>
                </div>
                <span className="hh-now" aria-hidden="true">
                  <i key={turn} data-running={running || undefined} data-still={still || undefined} onAnimationEnd={() => go(turn + 1)} />
                  <u key={`dot-${turn}`} />
                </span>
                <div className="hh-keys">
                  <button type="button" className="hm-key hm-key--step" onClick={() => go(turn - 1)} aria-label={copy.hero.prev}>
                    <ChevronLeft className="h-5 w-5 rtl:-scale-x-100" aria-hidden="true" />
                  </button>
                  <button type="button" className="hm-key" onClick={() => setPaused((v) => !v)} aria-label={paused ? copy.hero.play : copy.hero.pause}>
                    {paused ? <Play className="h-[18px] w-[18px]" aria-hidden="true" /> : <Pause className="h-[18px] w-[18px]" aria-hidden="true" />}
                  </button>
                  <button type="button" className="hm-key hm-key--step" onClick={() => go(turn + 1)} aria-label={copy.hero.next}>
                    <ChevronRight className="h-5 w-5 rtl:-scale-x-100" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          <div className="hh-sheet">
            <h1>{title}</h1>
            <p>{subtitle}</p>
            <div className="hh-acts">
              <Link href={current?.open ? `/start?city=${encodeURIComponent(current.title)}` : '/start'} className="hh-go">
                <span>{copy.hero.start}</span>
                <i aria-hidden="true">
                  <ArrowRight size={20} className="rtl:-scale-x-100" />
                </i>
              </Link>
              <RoleLink role="traveller" className="hh-in">
                {copy.hero.loginBtn}
              </RoleLink>
              <a href="#how" className="hh-how" title={copy.hero.how}>
                <span>{copy.hero.how}</span>
                <i aria-hidden="true">
                  <ArrowDown size={20} />
                </i>
              </a>
            </div>
            <div className="hh-login" role="group" aria-label={copy.hero.login}>
              <span>{copy.hero.login}</span>
              <div>
                <RoleLink role="traveller">{copy.hero.traveller}</RoleLink>
                <Link href="/partners">{copy.hero.partner}</Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

/** A place's name, letter by letter. One name rolls out of the line while the next rolls in behind it. Arabic letters join, so there the word moves whole. */
function PlaceName({ name, whole, way, leaving }: { name: string; whole: boolean; way: number; leaving?: boolean }) {
  const letters = whole ? [name] : [...name]
  return (
    <span className="hh-name" data-leaving={leaving} aria-hidden={leaving} style={{ '--em': nameWidth(name, whole).toFixed(2), '--way': way } as CSSProperties}>
      {leaving ? null : <span className="sr-only">{name}</span>}
      <span aria-hidden="true" className="hh-letters">
        {letters.map((letter, i) => (
          <span key={i}>
            <i style={{ '--i': way > 0 ? i : letters.length - 1 - i } as CSSProperties}>{letter === ' ' ? '\u00a0' : letter}</i>
          </span>
        ))}
      </span>
    </span>
  )
}

function PlaceTag({ place, live, way, leaving }: { place: Place; live: string; way: number; leaving?: boolean }) {
  return (
    <span className="hh-tag" data-leaving={leaving} aria-hidden={leaving} style={{ '--way': way } as CSSProperties}>
      {place.tagline}
      {place.open ? (
        <em>
          <i aria-hidden="true" />
          {live}
        </em>
      ) : null}
    </span>
  )
}

/** Roughly how wide a name sets, in em, so a long one can stand on the same line as a short one. */
const nameWidth = (name: string, arabic: boolean) => Math.max(3.4, arabic ? name.length * 0.52 : [...name].reduce((sum, letter) => sum + (/[iljtfr ]/.test(letter) ? 0.34 : /[mwMW]/.test(letter) ? 0.88 : /[A-Z]/.test(letter) ? 0.68 : 0.55), 0))
