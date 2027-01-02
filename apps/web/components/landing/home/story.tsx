'use client'

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { BadgeCheck, BedDouble, Check, MapPin, MessageCircle, Pause, Plane, Play, ReceiptText } from 'lucide-react'
import { fill } from '../format'
import { useLanguage } from '../language'
import { SAMPLE_PLAN, sampleTotals } from '../sample'
import type { CityRow } from '../types'
import { useCopy } from './copy'
import { usePrice } from './money'
import { clamp, ease, easeOut, mix, seg, settle, usePainter, useStill } from './motion'
import { CABLE, PARTNER_AT, onCable } from './cable'
import { openDisc, type Disc } from './sky-disc'
import { PartnerPhone, TravellerPhone } from './phones'
import './phones.css'

/** The riad answers first: it is the one we just watched. */
const ANSWERS = [1, 0, 2, 4, 3]
/**
 * The film of the trip runs from 0 to 1. Each step plays its own part of it, then stays on screen
 * for a moment, so there is time to read before the next one starts.
 */
const PARTS = [
  { from: 0, to: 0.226, ms: 8200, hold: 700 },
  { from: 0.226, to: 0.5, ms: 7600, hold: 500 },
  { from: 0.5, to: 0.785, ms: 11000, hold: 1400 },
  { from: 0.785, to: 1, ms: 7200, hold: 2800 },
] as const
const ICONS = [MapPin, ReceiptText, MessageCircle, BadgeCheck]
/** The pins land on the map before the first tap. */
const INTRO = 1300
/** In heights of the stage: where the hero has closed into the phone, and where the words come in. */
const READY = 0.91
const NEAR = 0.56
/** A value that goes from one key of the film to the next, softly. */
const keys = (q: number, list: readonly (readonly [number, number])[]) => {
  const next = list.findIndex(([at]) => at > q)
  if (next === 0) return list[0]![1]
  if (next < 0) return list.at(-1)![1]
  const [a, from] = list[next - 1]!
  const [b, to] = list[next]!
  return mix(from, to, ease(seg(q, a, b)))
}
/** How each phone is turned, in degrees. He stands straight at first: the hero closes into him. */
const MY_TURN = [[0, 0], [0.02, 0], [0.085, -24], [0.16, 14], [0.215, 10], [0.27, -20], [0.42, 16], [0.5, 6], [0.54, 0], [0.78, 0], [0.86, 22], [0.95, -14]] as const
const MY_TILT = [[0, 0], [0.02, 0], [0.085, 7], [0.27, 4], [0.42, 8], [0.54, 0], [0.86, 6]] as const
const HIS_TURN = [[0.54, 46], [0.645, -18], [0.7, -10], [0.755, 15], [0.8, -10]] as const
/** Up and back down again: a finger on a key. */
const tap = (q: number, at: number) => seg(q, at, at + 0.009) - seg(q, at + 0.013, at + 0.024)

/**
 * How Safar works, told by one trip on one phone. It plays by itself while it is on screen: the
 * planner is filled in and its itinerary sent, then the camera follows one line down a cable to the
 * phone of its partner, who confirms it, and comes back with the answer while night falls. The phones
 * are solids standing in one space: a drag turns them. A tap on a
 * step runs the film to that step. Scrolling only moves the page. The screens are the app's own
 * (phones.tsx); all amounts are the planner's own output for the sample request (sample.ts).
 */
export function Story({ cities }: { cities: CityRow[] }) {
  const { t, locale } = useLanguage()
  const cost = usePrice()
  const s = useCopy().story
  const still = useStill()
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [night, setNight] = useState(false)
  const [near, setNear] = useState(false)
  const section = useRef<HTMLElement>(null)
  const pin = useRef<HTMLDivElement>(null)
  const panes = useRef<HTMLDivElement>(null)
  const total = useRef<HTMLElement>(null)
  const count = useRef<HTMLElement>(null)
  const time = useRef<HTMLElement>(null)
  const paint = usePainter(pin)
  const orb = useRef<HTMLCanvasElement>(null)
  const disc = useRef<Disc | null>(null)
  const [lit, setLit] = useState(false)
  const totals = sampleTotals()
  /** His own hand on the phone: how far he has turned it, and whether he still holds it. */
  const hand = useRef({ yaw: 0, tilt: 0, held: null as { id: number; x: number; y: number } | null })
  /** Where the film is. `at` is the time spent in this step; `glide` runs it to another step. */
  const film = useRef({ q: 0, step: 0, at: -INTRO, intro: 0, on: false, playing: true, square: 0, frame: 0, before: 0, glide: null as { from: number; to: number; at: number; ms: number } | null })

  // The sheet is as tall as its words, and every language has its own.
  const heights = useRef([332, 206, 446])

  const draw = () => {
    const { q, intro, at, step: now } = film.current
    const values: Record<string, number> = {}
    let landed = 0
    let answered = 0
    for (let i = 0; i < 5; i++) {
      const line = seg(q, 0.262 + i * 0.028, 0.312 + i * 0.028)
      values[`--l${i}`] = settle(line)
      landed += SAMPLE_PLAN.items[i]!.totalCents * easeOut(line)
      const answer = i === 0 ? seg(q, 0.845, 0.865) : seg(q, 0.86 + i * 0.021, 0.882 + i * 0.021)
      values[`--c${ANSWERS[i]}`] = easeOut(answer)
      if (answer > 0.5) answered++
    }
    PARTS.forEach((part, i) => (values[`--p${i}`] = i < now ? 1 : i > now ? 0 : clamp(at / (part.ms + part.hold))))
    // Down the line with the request, and back up with the answer.
    const go = ease(seg(q, 0.54, 0.632))
    const back = ease(seg(q, 0.785, 0.85))
    // Going back up the page, he stands straight again: the hero opens out of him.
    const loose = film.current.square
    const away = (go - back) * loose
    const flight = Math.sin(Math.PI * away)
    const spot = onCable(away)
    // Arrival, city, stay: the pane, the sheet's height, the map and the rail move as one.
    const city = ease(seg(q, 0.07, 0.096))
    const stay = ease(seg(q, 0.13, 0.155))
    const review = ease(seg(q, 0.227, 0.262))
    const [arrivalTall, cityTall, stayTall] = heights.current as [number, number, number]
    const trip = ease(seg(q, 0.494, 0.522))
    const page = ease(seg(q, 0.708, 0.732))
    const hold = hand.current
    const sway = seg(q, 0.02, 0.07)
    const beat = performance.now() / 1000
    const yaw = Math.sin(beat * 0.7) * 2.4 * sway
    const tilt = Math.cos(beat * 0.55) * 1.2 * sway
    // The sun goes down while the plan is made; the moon slides over it while the partners answer.
    const down = ease(seg(q, 0.08, 0.5))
    const up = ease(seg(q, 0.52, 0.76))
    const moon = seg(q, 0.535, 0.77)
    disc.current?.draw(beat % 3600, moon, ease(seg(q, 0.16, 0.48)))
    paint({
      ...values,
      '--up': settle(seg(intro, 0, 900)),
      '--pins': seg(intro, 150, 1500),
      '--d0': easeOut(seg(q, 0.024, 0.036)),
      '--d1': easeOut(seg(q, 0.038, 0.05)),
      '--t0': tap(q, 0.058),
      '--st': city + stay,
      '--sh': mix(mix(arrivalTall, cityTall, city), stayTall, stay),
      '--mz': city,
      '--rail': city + stay * 4 + review * 2,
      '--run': Math.sin(Math.PI * city) + Math.sin(Math.PI * stay) + Math.sin(Math.PI * review),
      '--deck': easeOut(seg(q, 0.075, 0.108)),
      '--t2': tap(q, 0.1),
      '--sel': easeOut(seg(q, 0.108, 0.117)),
      '--t1': tap(q, 0.119),
      '--t3': tap(q, 0.178),
      '--own': easeOut(seg(q, 0.186, 0.196)),
      '--press': tap(q, 0.206),
      '--rev': review,
      '--rs': ease(seg(q, 0.318, 0.42)),
      '--send': tap(q, 0.476),
      '--trip': trip,
      '--road': ease(seg(q, 0.506, 0.54)),
      '--bed': settle(seg(q, 0.53, 0.55)),
      '--sc': ease(seg(q, 0.6, 0.7)),
      '--tot': 1,
      '--away': away,
      '--flight': flight,
      '--sent': go,
      '--won': back,
      '--px': spot.x,
      '--py': spot.y,
      '--card': Math.min(1, flight * 3.2),
      '--cx': PARTNER_AT.x * away,
      '--cy': PARTNER_AT.y * away,
      '--yaw1': (keys(q, MY_TURN) + yaw + hold.yaw) * loose,
      '--tilt1': (keys(q, MY_TILT) + tilt - hold.tilt) * loose,
      '--yaw2': keys(q, HIS_TURN) + yaw + hold.yaw,
      '--tilt2': 5 + tilt - hold.tilt,
      // Only what can be seen is kept on the graphics card: behind the hero, the front of one phone.
      '--solid': loose > 0 ? 'visible' : 'hidden',
      '--on-plan': review < 1 || trip < 1 ? 'visible' : 'hidden',
      '--on-map': review < 1 ? 'visible' : 'hidden',
      '--on-rev': review > 0 && trip < 1 ? 'visible' : 'hidden',
      '--on-trip': trip > 0 ? 'visible' : 'hidden',
      '--on-note': q > 0.95 ? 'visible' : 'hidden',
      '--on-page': page > 0 ? 'visible' : 'hidden',
      '--see1': away < 0.985 ? 'visible' : 'hidden',
      '--see2': away > 0.01 ? 'visible' : 'hidden',
      '--ask': settle(seg(q, 0.63, 0.66)),
      '--press2': tap(q, 0.698),
      '--page': page,
      '--thx': settle(seg(q, 0.738, 0.768)),
      '--all': seg(q, 0.945, 0.965),
      '--win': settle(seg(q, 0.958, 0.998)),
      '--dusk': ease(seg(q, 0.16, 0.48)),
      '--night': ease(seg(q, 0.52, 0.68)),
      '--moon': moon,
      '--ox': mix(mix(-0.45, 0.6, down), mix(0, 1, ease(seg(q, 0.785, 0.93))), up),
      '--oy': mix(mix(0.34, 0.8, down), mix(0.42, 0.33, ease(seg(q, 0.785, 0.93))), up),
    })
    // The sums follow the lines as they land, in whole euros until the last one is in.
    const base = landed >= totals.baseCents ? totals.baseCents : Math.round(landed / 100) * 100
    write(total.current, cost(base))
    write(count.current, fill(s.done.count, { n: answered }))
    // The partner answers in the evening, and the traveller reads it that night.
    write(time.current, q < 0.52 ? '14:02' : q < 0.8 ? '19:36' : '21:10')
    setNight(q > 0.59)
  }
  const latest = useRef(draw)
  latest.current = draw

  const measure = useCallback(() => {
    const found = [...(panes.current?.children ?? [])].map((pane) => (pane as HTMLElement).offsetHeight)
    if (found.length === 3 && found.every(Boolean)) heights.current = found
    latest.current()
  }, [])

  /** Puts a step on, and runs the film there when it is somewhere else. */
  const cue = useCallback((index: number) => {
    const f = film.current
    const to = PARTS[index]!.from
    const far = Math.abs(f.q - to)
    f.step = index
    f.at = 0
    f.glide = far > 0.002 ? { from: f.q, to, at: 0, ms: 450 + far * 1000 } : null
    setStep(index)
  }, [])

  const wake = useCallback(() => {
    const f = film.current
    if (f.frame || !f.on) return
    f.before = performance.now()
    const tick = (now: number) => {
      const dt = clamp(now - f.before, 0, 64)
      f.before = now
      f.intro += dt
      if (f.glide) {
        f.glide.at += dt
        const k = clamp(f.glide.at / f.glide.ms)
        f.q = mix(f.glide.from, f.glide.to, ease(k))
        if (k === 1) f.glide = null
      } else if (f.playing) {
        const part = PARTS[f.step]!
        f.at += dt
        f.q = mix(part.from, part.to, clamp(f.at / part.ms))
        if (f.at >= part.ms + part.hold) cue((f.step + 1) % PARTS.length)
      }
      const h = hand.current
      if (!h.held) {
        const rest = Math.pow(0.94, dt / 16.7)
        h.yaw = Math.abs(h.yaw) < 0.05 ? 0 : h.yaw * rest
        h.tilt = Math.abs(h.tilt) < 0.05 ? 0 : h.tilt * rest
      }
      latest.current()
      f.frame = f.on && (f.playing || f.glide || f.intro < 1500 || h.held || h.yaw || h.tilt) ? requestAnimationFrame(tick) : 0
    }
    f.frame = requestAnimationFrame(tick)
  }, [cue])

  // The sun is lit once the page is calm; without WebGL the drawn one stays.
  useEffect(() => {
    const canvas = orb.current
    if (!canvas) return
    const timer = window.setTimeout(() => {
      disc.current = openDisc(canvas, () => {
        disc.current = null
        setLit(false)
      })
      if (disc.current) {
        latest.current()
        setLit(true)
      }
    }, 900)
    return () => {
      window.clearTimeout(timer)
      disc.current?.stop()
      disc.current = null
    }
  }, [])

  // It plays while it is on screen, and waits where it was when it is not.
  useEffect(() => {
    const f = film.current
    if (still) {
      // Less motion: every step is simply shown finished.
      Object.assign(f, { q: 1, step: PARTS.length - 1, intro: 1500, on: false, glide: null, square: 1 })
      setStep(f.step)
      latest.current()
      return
    }
    const look = () => {
      const rect = section.current?.getBoundingClientRect()
      const tall = pin.current?.offsetHeight
      if (!rect || !tall) return
      const past = -rect.top / tall
      setNear((was) => past > (was ? NEAR - 0.12 : NEAR))
      const square = ease(seg(past, 0.74, READY))
      if (square !== f.square) {
        f.square = square
        latest.current()
      }
      // Back in the hero: the film starts again from its first picture.
      if (past < 0.4 && f.q > 0) {
        Object.assign(f, { q: 0, step: 0, at: -INTRO, intro: 0, glide: null })
        setStep(0)
        latest.current()
      }
      f.on = past > READY && rect.bottom > tall * 0.35 && !document.hidden
      wake()
    }
    look()
    window.addEventListener('scroll', look, { passive: true })
    window.addEventListener('resize', look)
    document.addEventListener('visibilitychange', look)
    return () => {
      window.removeEventListener('scroll', look)
      window.removeEventListener('resize', look)
      document.removeEventListener('visibilitychange', look)
      cancelAnimationFrame(f.frame)
      f.frame = 0
    }
  }, [still, wake])

  useEffect(() => {
    measure()
    void document.fonts?.ready.then(measure)
  }, [measure, locale])

  // The bar over the section goes with the sky.
  useEffect(() => void window.dispatchEvent(new Event('hm:tone')), [night])

  const play = (on: boolean) => {
    film.current.playing = on
    setPlaying(on)
    wake()
  }
  const grab = (event: PointerEvent<HTMLDivElement>) => {
    if (still || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    hand.current.held = { id: event.pointerId, x: event.clientX, y: event.clientY }
    wake()
  }
  const turn = (event: PointerEvent<HTMLDivElement>) => {
    const h = hand.current
    if (h.held?.id !== event.pointerId) return
    h.yaw = clamp(h.yaw + (event.clientX - h.held.x) * 0.5, -180, 180)
    // A finger that goes up or down is scrolling the page.
    if (event.pointerType === 'mouse') h.tilt = clamp(h.tilt + (event.clientY - h.held.y) * 0.25, -32, 32)
    h.held = { id: event.pointerId, x: event.clientX, y: event.clientY }
  }
  const drop = () => void (hand.current.held = null)
  const pick = (index: number) => {
    if (still) {
      Object.assign(film.current, { q: PARTS[index]!.to, step: index, at: Infinity })
      setStep(index)
      latest.current()
      return
    }
    film.current.intro = Math.max(film.current.intro, 1500)
    cue(index)
    play(true)
  }

  return (
    <section ref={section} className="hm-story">
      <span className="hm-story-tone" data-tone={night ? 'dark' : 'light'} data-cta="on" aria-hidden="true" />
      <span id="how" className="hm-anchor" style={{ '--at': 0.9 } as CSSProperties} />
      <span id="plan" className="hm-anchor" style={{ '--at': 0.9 } as CSSProperties} />
      <div ref={pin} className="hm-pin hm-story-pin" data-near={near || still || undefined} data-night={night || undefined}>
        <div className="hm-sky" aria-hidden="true">
          <i className="hm-sky-dusk" />
          <i className="hm-sky-night" />
          <i className="hm-sky-stars" />
          <i className="hm-sky-stars" />
          <div className="hm-orb" data-lit={lit || undefined}>
            <canvas ref={orb} />
            <i />
            <i />
            <span>
              <b />
            </span>
          </div>
        </div>
        <div className="hm-story-jet" aria-hidden="true">
          <Plane />
        </div>
        <div className="hm-safe hm-story-grid">
          <div className="hm-story-copy">
            <h2>{t.how.eyebrow}</h2>
            <ol className="hm-steps">
              {s.steps.map((item, i) => {
                const Icon = ICONS[i]!
                return (
                  <li key={i} data-on={step === i || undefined} data-past={step > i || undefined} style={{ '--p': `var(--p${i}, 0)` } as CSSProperties}>
                    <button type="button" onClick={() => pick(i)} aria-current={step === i ? 'step' : undefined}>
                      <span className="hm-step-dot">
                        <svg viewBox="0 0 52 52" aria-hidden="true">
                          <circle cx="26" cy="26" r="24" pathLength="1" />
                        </svg>
                        <Icon size={21} strokeWidth={2} aria-hidden="true" />
                      </span>
                      <span className="hm-step-text">
                        <b>{item.title}</b>
                        <span>
                          <span>{item.body}</span>
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ol>
            <div className="hm-steps-now" aria-hidden="true">
              {s.steps.map((item, i) => (
                <p key={i} data-on={step === i || undefined}>
                  <b>{item.title}</b>
                  {item.body}
                </p>
              ))}
            </div>
            <div className="hm-story-foot">
              {!still && (
                <button type="button" onClick={() => play(!playing)} aria-label={playing ? s.pause : s.play}>
                  {playing ? <Pause size={18} fill="currentColor" strokeWidth={0} aria-hidden="true" /> : <Play size={18} fill="currentColor" strokeWidth={0} aria-hidden="true" />}
                </button>
              )}
              <p>{s.sample}</p>
            </div>
          </div>

          <div className="hm-story-stage" role="img" aria-label={s.phone} onPointerDown={grab} onPointerMove={turn} onPointerUp={drop} onPointerCancel={drop}>
            <div className="hm-world" aria-hidden="true">
              <TravellerPhone cities={cities} refs={{ panes, total, count, time }} />
              <svg className="hm-cable" viewBox="0 0 600 500" fill="none" strokeLinecap="round">
                <path d={CABLE} />
                <path d={CABLE} />
                <path d={CABLE} pathLength={100} />
                <path d={CABLE} pathLength={100} />
              </svg>
              <div className="hm-fly">
                <i>
                  <BedDouble size={21} />
                  <Check size={22} strokeWidth={3} />
                </i>
                <span>
                  <b>{s.plan.items[1]!.title}</b>
                  <small>{s.plan.items[1]!.meta} · {cost(SAMPLE_PLAN.items[1]!.totalCents)}</small>
                </span>
              </div>
              <PartnerPhone />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function write(node: HTMLElement | null, text: string) {
  if (node && node.textContent !== text) node.textContent = text
}
