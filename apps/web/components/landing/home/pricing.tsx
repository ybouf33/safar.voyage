'use client'

import { useRef, useState, type CSSProperties } from 'react'
import { useLanguage } from '../language'
import { SERVICE_FEE_RATE, sampleTotals } from '../sample'
import { useCopy } from './copy'
import { euros } from './money'
import { easeOut, seg, usePainter, useScene } from './motion'

const LEAST = 100
const MOST = 3000

/**
 * The price as one bar you can pull: the white part is what partners charge, and the orange
 * part that follows it is always 15% of it. It opens on the sample trip's own amount.
 */
export function Pricing() {
  const { t, locale } = useLanguage()
  const copy = useCopy()
  const p = t.pricing
  const [amount, setAmount] = useState(sampleTotals().baseCents / 100)
  const section = useRef<HTMLElement>(null)
  const meter = useRef<HTMLDivElement>(null)
  const paint = usePainter(meter)
  useScene(section, null, (at) => paint({ '--grow': easeOut(seg(at, 0.16, 0.42)) }))

  const cents = amount * 100
  const fee = Math.round(cents * SERVICE_FEE_RATE)
  const share = (amount - LEAST) / (MOST - LEAST)

  return (
    <section ref={section} id="pricing" className="hm-fee" data-tone="dark" data-cta="on">
      <i className="hm-lip" aria-hidden="true" />
      <div className="hm-wrap">
        <div className="hm-head">
          <h2 data-in>{p.title}</h2>
          <p data-in>{p.intro}</p>
        </div>

        <div ref={meter} className="hm-meter" style={{ '--v': share.toFixed(4) } as CSSProperties}>
          <div className="hm-meter-sums" aria-live="polite">
            <p>
              <span>{copy.pricing.partners}</span>
              <b>{euros(cents, locale)}</b>
            </p>
            <p className="hm-meter-fee">
              <span>{copy.pricing.fee}</span>
              <b>{euros(fee, locale)}</b>
            </p>
            <p className="hm-meter-total">
              <span>{copy.pricing.total}</span>
              <b>{euros(cents + fee, locale)}</b>
            </p>
          </div>
          <div className="hm-meter-bar">
            <i className="hm-meter-base" aria-hidden="true">
              <u />
            </i>
            <i className="hm-meter-cut" aria-hidden="true" />
            <input
              type="range"
              min={LEAST}
              max={MOST}
              step={5}
              value={amount}
              onChange={(event) => setAmount(Number(event.target.value))}
              aria-label={copy.pricing.drag}
              aria-valuetext={`${copy.pricing.partners} ${euros(cents, locale)}, ${copy.pricing.fee} ${euros(fee, locale)}, ${copy.pricing.total} ${euros(cents + fee, locale)}`}
            />
          </div>
          <p className="hm-meter-hint">{copy.pricing.drag}</p>
        </div>

        <div className="hm-terms">
          <div>
            <h3 data-in>{p.payTitle}</h3>
            <dl>
              {p.paySteps.map((item) => (
                <div key={item.when} data-in>
                  <dt>{item.when}</dt>
                  <dd>{item.pay}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div>
            <h3 data-in>{p.neverTitle}</h3>
            <ul className="hm-zeros">
              {p.never.map((item) => (
                <li key={item} data-in>
                  <span>{item}</span>
                  <b>{euros(0, locale)}</b>
                </li>
              ))}
            </ul>
            <p className="hm-terms-note" data-in>
              {p.paymentBody}
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
