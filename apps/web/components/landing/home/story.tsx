'use client'

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { BadgeCheck, BedDouble, MapPin, MessageCircle, Pause, Plane, Play, ReceiptText } from 'lucide-react'
import { fill } from '../format'
import { useLanguage } from '../language'
import { SAMPLE_PLAN, SERVICE_FEE_RATE, sampleTotals } from '../sample'
import type { CityRow } from '../types'
import { useCopy } from './copy'
import { euros } from './money'
import { clamp, ease, easeOut, mix, seg, settle, usePainter, useStill } from './motion'
import { PartnerPhone, TravellerPhone } from './phones'
import './phones.css'

/** The riad answers first: it is the one we just watched. */
const ANSWERS = [1, 0, 2, 4, 3]
/**
 * The film of the trip runs from 0 to 1. Each step plays its own part of it, then stays on screen
 * for a moment, so there is time to read before the next one starts.
 */
const PARTS = [
  { from: 0, to: 0.226, ms: 6400, hold: 900 },
  { from: 0.226, to: 0.5, ms: 7200, hold: 1200 },
  { from: 0.5, to: 0.785, ms: 7800, hold: 1200 },
  { from: 0.785, to: 1, ms: 6000, hold: 2800 },
] as const
const ICONS = [MapPin, ReceiptText, MessageCircle, BadgeCheck]
/** The pins land on the map before the first tap. */
const INTRO = 1300
/** In heights of the stage: where the hero has closed into the phone, and where the words come in. */
const READY = 0.785
const NEAR = 0.5
/** Up and back down again: a finger on a key. */
const tap = (q: number, at: number) => seg(q, at, at + 0.009) - seg(q, at + 0.013, at + 0.024)

/**
 * How Safar works, told by one trip on one phone. It plays by itself while it is on screen: the
 * planner is filled in, the trip page arrives line by line at partner prices, one line goes to its
 * partner on WhatsApp, and the answers come back while the sun gives way to the moon. A tap on a
 * step runs the film to that step. Scrolling only moves the page. The screens are the app's own
 * (phones.tsx); all amounts are the planner's own output for the sample request (sample.ts).
 */
export function Story({ cities }: { cities: CityRow[] }) {
  const { t, locale } = useLanguage()
  const s = useCopy().story
  const still = useStill()
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [night, setNight] = useState(false)
  const [near, setNear] = useState(false)
  const section = useRef<HTMLElement>(null)
  const pin = useRef<HTMLDivElement>(null)
  const panes = useRef<HTMLDivElement>(null)
  const sum = useRef<HTMLElement>(null)
  const fee = useRef<HTMLElement>(null)
  const total = useRef<HTMLElement>(null)
  const count = useRef<HTMLElement>(null)
  const time = useRef<HTMLElement>(null)
  const paint = usePainter(pin)
  const totals = sampleTotals()
  /** Where the film is. `at` is the time spent in this step; `glide` runs it to another step. */
  const film = useRef({ q: 0, step: 0, at: -INTRO, intro: 0, on: false, playing: true, frame: 0, before: 0, glide: null as { from: number; to: number; at: number; ms: number } | null })

  // The sheet is as tall as its words, and every language has its own.
  const heights = useRef([332, 206, 446])

  const draw = () => {
    const { q, intro, at, step: now } = film.current
    const values: Record<string, number> = {}
    let landed = 0
    let answered = 0
    for (let i = 0; i < 5; i++) {
      values[`--r${i}`] = easeOut(seg(q, 0.148 + i * 0.009, 0.174 + i * 0.009))
      const line = seg(q, 0.335 + i * 0.024, 0.395 + i * 0.024)
      values[`--l${i}`] = settle(line)
      landed += SAMPLE_PLAN.items[i]!.totalCents * easeOut(line)
      const answer = seg(q, 0.835 + i * 0.024, 0.858 + i * 0.024)
      values[`--c${ANSWERS[i]}`] = easeOut(answer)
      if (answer > 0.5) answered++
    }
    PARTS.forEach((part, i) => (values[`--p${i}`] = i < now ? 1 : i > now ? 0 : clamp(at / (part.ms + part.hold))))
    const side = ease(seg(q, 0.5, 0.58)) - ease(seg(q, 0.79, 0.86))
    const fly = ease(seg(q, 0.545, 0.615))
    // Arrival, city, review: the pane, the sheet's height, the map and the rail move as one.
    const city = ease(seg(q, 0.076, 0.104))
    const review = ease(seg(q, 0.136, 0.162))
    const [arrivalTall, cityTall, reviewTall] = heights.current as [number, number, number]
    // The sun goes down while the plan is made; the moon slides over it while the partners answer.
    const down = ease(seg(q, 0.08, 0.5))
    const up = ease(seg(q, 0.52, 0.76))
    paint({
      ...values,
      '--up': settle(seg(intro, 0, 900)),
      '--pins': seg(intro, 150, 1500),
      '--pick': tap(q, 0.026),
      '--rak': settle(seg(q, 0.03, 0.055)),
      '--d0': easeOut(seg(q, 0.044, 0.056)),
      '--d1': easeOut(seg(q, 0.053, 0.065)),
      '--t0': tap(q, 0.062),
      '--st': city + review,
      '--sh': mix(mix(arrivalTall, cityTall, city), reviewTall, review),
      '--mz': city,
      '--rail': city + review * 6,
      '--run': Math.sin(Math.PI * city) + Math.sin(Math.PI * review),
      '--deck': easeOut(seg(q, 0.08, 0.122)),
      '--sel': easeOut(seg(q, 0.112, 0.122)),
      '--t1': tap(q, 0.122),
      '--press': tap(q, 0.199),
      '--trip': ease(seg(q, 0.228, 0.275)),
      '--road': ease(seg(q, 0.262, 0.325)),
      '--bed': settle(seg(q, 0.305, 0.345)),
      '--sc': ease(seg(q, 0.315, 0.385)),
      '--tot': settle(seg(q, 0.33, 0.39)),
      '--fee': ease(seg(q, 0.44, 0.475)) - ease(seg(q, 0.505, 0.53)),
      '--side': side,
      '--lean': Math.sin(Math.PI * seg(q, 0.02, 0.5)) * 7,
      '--fly': fly,
      '--arc': Math.sin(Math.PI * fly),
      '--ask': settle(seg(q, 0.595, 0.64)),
      '--poll': settle(seg(q, 0.635, 0.675)),
      '--press2': tap(q, 0.69),
      '--bar': ease(seg(q, 0.698, 0.73)),
      '--thx': settle(seg(q, 0.738, 0.772)),
      '--all': seg(q, 0.945, 0.965),
      '--win': settle(seg(q, 0.958, 0.998)),
      '--dusk': ease(seg(q, 0.16, 0.48)),
      '--night': ease(seg(q, 0.52, 0.68)),
      '--moon': ease(seg(q, 0.53, 0.74)),
      '--ox': mix(mix(-0.45, 0.6, down), mix(0, 1, ease(seg(q, 0.785, 0.93))), up),
      '--oy': mix(mix(0.34, 0.8, down), mix(0.42, 0.33, ease(seg(q, 0.785, 0.93))), up),
    })
    // The sums follow the lines as they land, in whole euros until the last one is in.
    const base = landed >= totals.baseCents ? totals.baseCents : Math.round(landed / 100) * 100
    const cut = landed >= totals.baseCents ? totals.serviceFeeCents : Math.round((base * SERVICE_FEE_RATE) / 100) * 100
    write(sum.current, euros(base, locale))
    write(fee.current, euros(cut, locale))
    write(total.current, euros(base + cut, locale))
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
      latest.current()
      f.frame = f.on && (f.playing || f.glide || f.intro < 1500) ? requestAnimationFrame(tick) : 0
    }
    f.frame = requestAnimationFrame(tick)
  }, [cue])

  // It plays while it is on screen, and waits where it was when it is not.
  useEffect(() => {
    const f = film.current
    if (still) {
      // Less motion: every step is simply shown finished.
      Object.assign(f, { q: 1, step: PARTS.length - 1, intro: 1500, on: false, glide: null })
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
          <div className="hm-orb">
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

          <div className="hm-story-stage" role="img" aria-label={s.phone}>
            <TravellerPhone cities={cities} refs={{ panes, sum, fee, total, count, time }} />
            <PartnerPhone />
            <div className="hm-fly" aria-hidden="true">
              <i>
                <BedDouble size={21} />
              </i>
              <span>
                <b>{s.plan.items[1]!.title}</b>
                <small>{s.plan.items[1]!.meta} · {euros(SAMPLE_PLAN.items[1]!.totalCents, locale)}</small>
              </span>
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
