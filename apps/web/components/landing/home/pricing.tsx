'use client'

import { useRef } from 'react'
import { useLanguage } from '../language'
import { usePrice } from './money'

/** What you pay and when, and what you never pay. The 15% fee is gone, and so is its meter. */
export function Pricing() {
  const { t, locale } = useLanguage()
  const cost = usePrice()
  const p = t.pricing
  const section = useRef<HTMLElement>(null)

  return (
    <section ref={section} id="pricing" className="hm-fee" data-tone="dark" data-cta="on">
      <i className="hm-lip" aria-hidden="true" />
      <div className="hm-wrap">
        <div className="hm-head">
          <h2 data-in>{p.title}</h2>
          <p data-in>{p.intro}</p>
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
                  <b>{cost(0)}</b>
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
