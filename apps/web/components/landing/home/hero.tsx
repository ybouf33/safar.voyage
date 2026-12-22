'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { getImageProps } from 'next/image'
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'
import type { HeroCopyDto, HeroSlideDto } from '@safar/shared'
import { heroCropImageStyle } from '@/lib/hero-crop'
import { fill } from '../format'
import { useLanguage } from '../language'
import type { CityRow } from '../types'
import { useCopy } from './copy'
import { ease, seg, usePainter, useScene, useStill } from './motion'
import { fitName, placeKey, placeName, placeTagline } from './names'
import { Layers, canSplit, layerUrl } from './layers'

/** One change of place, scene and cards together. */
const PAN_MS = 950
const PAN = 'cubic-bezier(0.6, 0.02, 0.1, 1)'
const LEAVE = 'cubic-bezier(0.7, 0, 0.5, 1)'
const RISE = 'cubic-bezier(0.16, 1, 0.3, 1)'
const useSafeLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect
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
  const { props } = getImageProps({ src, alt: '', width: 640, height: 360 })
  return { src: props.src, srcSet: props.srcSet }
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
 * The first screen: a destination from the admin's slides, its name standing between the sky and
 * the skyline. To change place the camera pans: the next scene is swept in behind a soft edge, its
 * planes moving at different speeds, while the line of cards travels the same way and the card
 * that has had its turn dissolves at the start of the line.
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
  const [paused, setPaused] = useState(false)
  const [away, setAway] = useState(false)
  const [loading, setLoading] = useState<number | null>(null)

  const section = useRef<HTMLElement>(null)
  const pin = useRef<HTMLDivElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const nodes = useRef(new Map<number, HTMLDivElement>())
  const queued = useRef<number | null>(null)
  const paint = usePainter(pin)
  const at = (position: number) => places[wrap(position, count)]

  useScene(section, pin, (p) => {
    paint({ '--s': seg(p, 0, 0.95), '--leave': ease(seg(p, 0, 0.42)), '--sink': ease(seg(p, 0.02, 0.72)) })
    setAway(p > 0.06)
  })

  const fetchLayers = useCallback(
    (position: number) => {
      const place = places[wrap(position, count)]
      if (place && canSplit(place.photo)) for (const part of ['sky', 'land', 'plane', 'birds'] as const) new Image().src = layerUrl(place.photo, part)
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
      node.style.visibility = 'visible'
      const done = () => {
        if (!cancelled) setStage([target])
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
      old?.querySelector('[data-name]')?.animate([{ translate: '0 0' }, { translate: `${-side * 9}cqw 0` }], { duration: PAN_MS, easing: LEAVE, fill: 'both' })

      node.querySelectorAll('[data-letter]').forEach((letter, i) =>
        letter.animate([{ transform: 'translateY(52cqh)' }, { transform: 'translateY(0)' }], { duration: 900, delay: PAN_MS * 0.3 + i * 22, easing: RISE, fill: 'backwards' }),
      )
      node.querySelector('[data-plane]')?.animate([{ translate: '-40cqw 13cqh' }, { translate: '0 0' }], { duration: 2000, delay: PAN_MS * 0.25, easing: RISE, fill: 'backwards' })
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

  // Fetch the next destination's layers while this one is being looked at.
  useEffect(() => {
    if (count < 2) return
    const timer = window.setTimeout(() => fetchLayers(turn + 1), 700)
    return () => window.clearTimeout(timer)
  }, [turn, count, fetchLayers])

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
  const first = turn + 1 - Math.max(0, travel)
  const cards = Array.from({ length: Math.max(0, count - 1 + Math.abs(travel)) }, (_, i) => first + i)
  const running = !paused && !away && !still && loading === null && stage.length === 1

  return (
    <section ref={section} id="top" className="hm-hero" data-tone="photo">
      <div ref={pin} className="hm-pin hm-stage">
        {count === 0 ? <div className="hm-scene hm-scene--empty" /> : null}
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
                <Scene place={place} first={position === 0} arabic={rtl} />
              </div>
            </div>
          )
        })}
        <div className="hm-dusk" aria-hidden="true" />

        <div className="hm-safe hm-hero-ui">
          <div className="hm-hero-copy">
            <h1 className="hm-hero-title">{title}</h1>
            <p className="hm-hero-sub">{subtitle}</p>
            <div className="hm-hero-actions">
              <Link href={current?.open ? `/start?city=${encodeURIComponent(current.title)}` : '/start'} className="hm-btn hm-btn--white">
                {copy.hero.start}
                <span className="hm-btn-dot" aria-hidden="true">
                  <ArrowRight className="h-[18px] w-[18px] rtl:-scale-x-100" />
                </span>
              </Link>
              <a href="#how" className="hm-btn hm-btn--glass">
                {copy.hero.how}
              </a>
            </div>
          </div>

          {count > 1 && current ? (
            <div className="hm-places" role="group" aria-label={t.hero.destinationsLabel}>
              <div className="hm-places-bar">
                <p className="hm-places-now">
                  <span className="hm-places-count" dir="ltr">
                    {String(wrap(turn, count) + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}
                  </span>
                  <span className="hm-places-tag" aria-live={paused ? 'polite' : 'off'}>
                    <span key={turn} className="hm-swap">
                      <span className="sr-only">{current.name}. </span>
                      {current.tagline}
                    </span>
                  </span>
                </p>
                <div className="hm-places-keys">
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
                        className="hm-card"
                        style={{ '--slot': slot } as CSSProperties}
                        tabIndex={gone ? -1 : undefined}
                        aria-hidden={gone || undefined}
                        onPointerEnter={() => fetchLayers(position)}
                        onClick={() => go(position)}
                        aria-label={fill(copy.hero.show, { city: place.name })}
                      >
                        <span className="hm-card-photo">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img {...cardImage(place.card)} alt="" draggable={false} loading={slot < 6 ? 'eager' : 'lazy'} style={heroCropImageStyle(place.focusX, place.focusY, place.crop)} />
                        </span>
                        <span className="hm-card-text">
                          {place.open ? (
                            <span className="hm-card-open">
                              <i aria-hidden="true" />
                              {copy.journey.live}
                            </span>
                          ) : null}
                          <span className="hm-card-name">{place.name}</span>
                        </span>
                        {slot === 0 && !still ? (
                          <span className="hm-card-timer" aria-hidden="true">
                            <i data-running={running || undefined} onAnimationEnd={() => go(turn + 1)} />
                          </span>
                        ) : null}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  )
}

function Scene({ place, first, arabic }: { place: Place; first: boolean; arabic: boolean }) {
  const { em, stretch } = fitName(place.name, arabic)
  const style = { '--fx': place.focusX / 100, '--em': em.toFixed(3), '--stretch': `${stretch}%` } as CSSProperties
  return (
    <div className="hm-scene" data-first={first || undefined} style={style}>
      <Layers photo={place.photo} eager={first}>
        <p className="hm-name" data-name aria-hidden="true" dir={arabic ? 'rtl' : 'ltr'}>
          {(arabic ? [place.name] : [...place.name]).map((letter, i) => (
            <span key={i} data-letter style={{ '--i': i } as CSSProperties}>
              {letter === ' ' ? '\u00a0' : letter}
            </span>
          ))}
        </p>
      </Layers>
      <div className="hm-shade" aria-hidden="true" />
    </div>
  )
}
