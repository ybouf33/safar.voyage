'use client'

import { useRef, useState, type CSSProperties } from 'react'
import { BedDouble, CalendarDays, Car, Check, ChevronLeft, Compass, Landmark, MapPin, Mountain, Plane, PlaneLanding, Users, Wallet } from 'lucide-react'
import { fill } from '../format'
import { useLanguage } from '../language'
import { SAMPLE_PLAN, SERVICE_FEE_RATE, sampleTotals } from '../sample'
import { useCopy } from './copy'
import { euros } from './money'
import { ease, easeOut, seg, usePainter, useScene } from './motion'

const REQUEST_ICONS = [MapPin, CalendarDays, Users, Compass, Wallet]
const LINE_ICONS = [PlaneLanding, BedDouble, Landmark, Mountain, Car]
/** Where each line of the plan comes from before it lands: across and down (em), and its turn. */
const FLIGHTS = [
  [-24, -3, -10],
  [25, -6, 9],
  [-27, 4, 8],
  [24, 2, -9],
  [-22, 8, -7],
] as const
/** The riad answers first: it is the one we just watched. */
const ANSWERS = [1, 0, 2, 4, 3]
/** Scroll positions where each step has finished playing. */
const STOPS = [0.185, 0.485, 0.775, 1]

/**
 * How Safar works, told by one trip. The request is filled in, the plan arrives line by line
 * at partner prices, one line goes to its partner on WhatsApp, and the answers come back.
 * All amounts are the planner's own output for the sample request (sample.ts).
 */
export function Story({ photo }: { photo: string | null }) {
  const { t, locale } = useLanguage()
  const copy = useCopy()
  const s = copy.story
  const [step, setStep] = useState(0)
  const section = useRef<HTMLElement>(null)
  const pin = useRef<HTMLDivElement>(null)
  const sum = useRef<HTMLElement>(null)
  const fee = useRef<HTMLElement>(null)
  const total = useRef<HTMLElement>(null)
  const count = useRef<HTMLElement>(null)
  const paint = usePainter(pin)
  const totals = sampleTotals()

  useScene(section, pin, (p) => {
    const values: Record<string, number> = {}
    let landed = 0
    let answered = 0
    for (let i = 0; i < 5; i++) {
      values[`--r${i}`] = easeOut(seg(p, 0.03 + i * 0.028, 0.072 + i * 0.028))
      const line = easeOut(seg(p, 0.255 + i * 0.032, 0.335 + i * 0.032))
      values[`--l${i}`] = line
      landed += SAMPLE_PLAN.items[i]!.totalCents * line
      const answer = seg(p, 0.835 + i * 0.024, 0.858 + i * 0.024)
      values[`--c${ANSWERS[i]}`] = easeOut(answer)
      if (answer > 0.5) answered++
    }
    const side = ease(seg(p, 0.5, 0.58)) - ease(seg(p, 0.79, 0.86))
    const fly = ease(seg(p, 0.55, 0.62))
    paint({
      ...values,
      '--press': seg(p, 0.19, 0.205) - seg(p, 0.212, 0.228),
      '--swap': ease(seg(p, 0.22, 0.28)),
      '--tot': easeOut(seg(p, 0.27, 0.32)),
      '--fee': easeOut(seg(p, 0.42, 0.475)),
      '--side': side,
      '--sent': seg(p, 0.53, 0.56),
      '--fly': fly,
      '--arc': Math.sin(Math.PI * fly),
      '--poll': easeOut(seg(p, 0.63, 0.665)),
      '--tap': seg(p, 0.678, 0.692) - seg(p, 0.704, 0.72),
      '--bar': ease(seg(p, 0.698, 0.74)),
      '--thx': easeOut(seg(p, 0.745, 0.775)),
      '--win': easeOut(seg(p, 0.955, 0.99)),
      '--day': p,
      '--arch': Math.sin(Math.PI * (0.12 + p * 0.78)),
      '--dusk': seg(p, 0.4, 1),
      '--q0': seg(p, 0, 0.23),
      '--q1': seg(p, 0.23, 0.5),
      '--q2': seg(p, 0.5, 0.79),
      '--q3': seg(p, 0.79, 0.98),
    })
    // The sums follow the lines as they land, in whole euros until the last one is in.
    const base = landed >= totals.baseCents ? totals.baseCents : Math.round(landed / 100) * 100
    const cut = landed >= totals.baseCents ? totals.serviceFeeCents : Math.round((base * SERVICE_FEE_RATE) / 100) * 100
    write(sum.current, euros(base, locale))
    write(fee.current, euros(cut, locale))
    write(total.current, euros(base + cut, locale))
    write(count.current, fill(s.done.count, { n: answered }))
    const now = p < 0.235 ? 0 : p < 0.505 ? 1 : p < 0.79 ? 2 : 3
    if (now !== step) setStep(now)
  })

  const jump = (index: number) => {
    const node = section.current
    if (!node || !pin.current) return
    const top = node.getBoundingClientRect().top + window.scrollY
    window.scrollTo({ top: top + STOPS[index]! * (node.offsetHeight - pin.current.offsetHeight), behavior: 'smooth' })
  }

  return (
    <section ref={section} id="how" className="hm-story hm-over" data-tone="light">
      <i className="hm-lip" aria-hidden="true" />
      <span id="plan" className="hm-anchor" style={{ '--at': STOPS[1] } as CSSProperties} />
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
            <div className="hm-ph hm-ph--me" aria-hidden="true">
              <div className="hm-ph-screen">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo ?? '/photos/marrakech.jpg'} alt="" className="hm-ph-photo" loading="lazy" />
                <div className="hm-ph-head hm-ph-head--a">
                  <b>{s.request.title}</b>
                </div>
                <div className="hm-ph-head hm-ph-head--b">
                  <b>{s.plan.title}</b>
                  <em ref={count}>{fill(s.done.count, { n: 5 })}</em>
                  <small>{s.plan.meta}</small>
                </div>
                <div className="hm-ph-sheet">
                  <div className="hm-ask">
                    {s.request.rows.map((row, i) => {
                      const Icon = REQUEST_ICONS[i]!
                      return (
                        <div key={row.label} className="hm-ask-row" style={{ '--r': `var(--r${i}, 1)` } as CSSProperties}>
                          <span className="hm-tile">
                            <Icon />
                          </span>
                          <span className="hm-ask-label">{row.label}</span>
                          <span className="hm-ask-value">
                            <b>{row.value}</b>
                          </span>
                        </div>
                      )
                    })}
                    <span className="hm-ask-go">{s.request.action}</span>
                  </div>
                  <div className="hm-sums">
                    <p>
                      <span>{s.plan.partners}</span>
                      <b ref={sum}>{euros(totals.baseCents, locale)}</b>
                    </p>
                    <p className="hm-sums-fee">
                      <span>{s.plan.fee}</span>
                      <b ref={fee}>{euros(totals.serviceFeeCents, locale)}</b>
                    </p>
                    <p className="hm-sums-total">
                      <span>{s.plan.total}</span>
                      <b ref={total}>{euros(totals.totalCents, locale)}</b>
                    </p>
                  </div>
                </div>
              </div>
              {/* The lines land from outside the phone, so they live above its screen. */}
              <div className="hm-lines">
                {s.plan.items.map((item, i) => {
                  const Icon = LINE_ICONS[i]!
                  const [fx, fy, turn] = FLIGHTS[i]!
                  return (
                    <div
                      key={i}
                      className="hm-line"
                      style={{ '--i': i, '--l': `var(--l${i}, 1)`, '--c': `var(--c${i}, 1)`, '--fx': `${fx}em`, '--fy': `${fy}em`, '--turn': `${turn}deg` } as CSSProperties}
                    >
                      <span className="hm-tile">
                        <Icon />
                        <i>
                          <Check strokeWidth={3.4} />
                        </i>
                      </span>
                      <span className="hm-line-text">
                        <b>{item.title}</b>
                        <small>{item.meta}</small>
                      </span>
                      <span className="hm-line-side">
                        <b>{euros(SAMPLE_PLAN.items[i]!.totalCents, locale)}</b>
                        <small>
                          <span>{s.waiting}</span>
                          <span>{s.confirmed}</span>
                        </small>
                      </span>
                    </div>
                  )
                })}
              </div>
              <div className="hm-win">
                <span>
                  <Check strokeWidth={3} />
                </span>
                <p>
                  <b>{s.done.title}</b>
                  <small>{s.done.body}</small>
                </p>
              </div>
            </div>

            <div className="hm-ph hm-ph--partner" aria-hidden="true">
              <div className="hm-ph-screen hm-chat">
                <div className="hm-chat-head">
                  <ChevronLeft className="rtl:-scale-x-100" />
                  <span className="hm-chat-face">S</span>
                  <span>
                    <b>Safar</b>
                    <small>{s.chat.online}</small>
                  </span>
                </div>
              </div>
              <div className="hm-chat-body">
                <div className="hm-bubble hm-bubble--ask">
                  <b>{s.chat.intro}</b>
                  {s.chat.rows.map(([label, value]) => (
                    <p key={label}>
                      <span>{label}</span>
                      <span>{value}</span>
                    </p>
                  ))}
                </div>
                <div className="hm-bubble hm-bubble--poll">
                  <b>{s.chat.ask}</b>
                  <p className="hm-poll hm-poll--yes">
                    <i>
                      <Check strokeWidth={4} />
                    </i>
                    <span>{s.chat.yes}</span>
                    <u />
                  </p>
                  <p className="hm-poll">
                    <i />
                    <span>{s.chat.no}</span>
                    <u />
                  </p>
                </div>
                <div className="hm-bubble hm-bubble--thx">{s.chat.thanks}</div>
              </div>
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
