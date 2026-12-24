'use client'

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { BedDouble, Plane } from 'lucide-react'
import { fill } from '../format'
import { useLanguage } from '../language'
import { SAMPLE_PLAN, SERVICE_FEE_RATE, sampleTotals } from '../sample'
import type { CityRow } from '../types'
import { useCopy } from './copy'
import { euros } from './money'
import { ease, easeOut, mix, seg, settle, usePainter, useScene } from './motion'
import { PartnerPhone, TravellerPhone } from './phones'
import './phones.css'

/** The part of the scroll in which the hero is still closing into the phone. */
const START = 0.16
/** The riad answers first: it is the one we just watched. */
const ANSWERS = [1, 0, 2, 4, 3]
/** Where each step has finished playing, in the story's own time. */
const STOPS = [0.2, 0.495, 0.775, 1]
const place = (stop: number) => START + (1 - START) * stop
/** Up and back down again: a finger on a key. */
const tap = (q: number, at: number) => seg(q, at, at + 0.009) - seg(q, at + 0.013, at + 0.024)

/**
 * How Safar works, told by one trip on one phone. The hero closes into the phone, the planner is
 * filled in, the trip page arrives line by line at partner prices, one line goes to its partner on
 * WhatsApp, and the answers come back. The screens are the app's own (phones.tsx); all amounts are
 * the planner's own output for the sample request (sample.ts).
 */
export function Story({ cities }: { cities: CityRow[] }) {
  const { t, locale } = useLanguage()
  const copy = useCopy()
  const s = copy.story
  const [step, setStep] = useState(0)
  const section = useRef<HTMLElement>(null)
  const pin = useRef<HTMLDivElement>(null)
  const panes = useRef<HTMLDivElement>(null)
  const sum = useRef<HTMLElement>(null)
  const fee = useRef<HTMLElement>(null)
  const total = useRef<HTMLElement>(null)
  const count = useRef<HTMLElement>(null)
  const paint = usePainter(pin)
  const totals = sampleTotals()

  // The sheet is as tall as its words, and every language has its own.
  const heights = useRef([332, 206, 446])
  const measure = useCallback(() => {
    const found = [...(panes.current?.children ?? [])].map((pane) => (pane as HTMLElement).offsetHeight)
    if (found.length === 3 && found.every(Boolean)) heights.current = found
  }, [])
  useEffect(() => {
    measure()
    void document.fonts?.ready.then(measure)
  }, [measure, locale])

  useScene(section, pin, (p) => {
    const q = seg(p, START, 1)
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
    const side = ease(seg(q, 0.5, 0.58)) - ease(seg(q, 0.79, 0.86))
    const fly = ease(seg(q, 0.545, 0.615))
    // Arrival, city, review: the pane, the sheet's height, the map and the rail move as one.
    const city = ease(seg(q, 0.076, 0.104))
    const review = ease(seg(q, 0.136, 0.162))
    const trip = ease(seg(q, 0.228, 0.275))
    const [arrivalTall, cityTall, reviewTall] = heights.current as [number, number, number]
    paint({
      ...values,
      '--in': easeOut(seg(p, START * 0.55, START)),
      '--up': settle(seg(p, START * 0.9, START * 1.3)),
      '--pins': seg(p, START * 0.92, START * 1.4),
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
      '--press': tap(q, 0.21),
      '--trip': trip,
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
      '--day': q,
      '--arch': Math.sin(Math.PI * (0.12 + q * 0.78)),
      '--dusk': seg(q, 0.4, 1),
      '--q0': seg(q, 0, 0.23),
      '--q1': seg(q, 0.23, 0.5),
      '--q2': seg(q, 0.5, 0.79),
      '--q3': seg(q, 0.79, 0.98),
    })
    // The sums follow the lines as they land, in whole euros until the last one is in.
    const base = landed >= totals.baseCents ? totals.baseCents : Math.round(landed / 100) * 100
    const cut = landed >= totals.baseCents ? totals.serviceFeeCents : Math.round((base * SERVICE_FEE_RATE) / 100) * 100
    write(sum.current, euros(base, locale))
    write(fee.current, euros(cut, locale))
    write(total.current, euros(base + cut, locale))
    write(count.current, fill(s.done.count, { n: answered }))
    const now = q < 0.235 ? 0 : q < 0.505 ? 1 : q < 0.79 ? 2 : 3
    if (now !== step) setStep(now)
  })

  const jump = (index: number) => {
    const node = section.current
    if (!node || !pin.current) return
    const top = node.getBoundingClientRect().top + window.scrollY
    window.scrollTo({ top: top + place(STOPS[index]!) * (node.offsetHeight - pin.current.offsetHeight), behavior: 'smooth' })
  }

  return (
    <section ref={section} className="hm-story">
      <span className="hm-story-tone" data-tone="light" data-cta="on" aria-hidden="true" />
      <span id="how" className="hm-anchor" style={{ '--at': place(0.02) } as CSSProperties} />
      <span id="plan" className="hm-anchor" style={{ '--at': place(STOPS[1]!) } as CSSProperties} />
      <div ref={pin} className="hm-pin hm-story-pin">
        <div className="hm-story-dusk" aria-hidden="true" />
        <div className="hm-story-sun" aria-hidden="true" />
        <div className="hm-story-jet" aria-hidden="true">
          <Plane />
        </div>
        <div className="hm-safe hm-story-grid">
          <div className="hm-story-copy">
            <h2 className="sr-only">{t.how.title}</h2>
            <div className="hm-story-steps">
              {s.steps.map((item, i) => (
                <div key={i} className="hm-story-step" data-on={step === i || undefined} data-past={step > i || undefined}>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                </div>
              ))}
            </div>
            <div className="hm-story-bars" role="group" aria-label={t.how.eyebrow}>
              {s.steps.map((item, i) => (
                <button key={i} type="button" onClick={() => jump(i)} aria-label={item.title} aria-current={step === i ? 'step' : undefined}>
                  <i style={{ '--q': `var(--q${i}, 1)` } as CSSProperties} />
                </button>
              ))}
            </div>
            <p className="hm-story-note">{s.sample}</p>
          </div>

          <div className="hm-story-stage" role="img" aria-label={s.phone}>
            <TravellerPhone cities={cities} refs={{ panes, sum, fee, total, count }} />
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
