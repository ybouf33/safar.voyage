'use client'

import { useRef } from 'react'
import { BedDouble, Car, Check, Landmark, Lock, Mountain, PlaneLanding, UtensilsCrossed } from 'lucide-react'
import { useLanguage } from '../language'
import { useCopy } from './copy'
import { usePrice } from './money'
import { usePainter, useScene } from './motion'

const PARTNER_ICONS = [BedDouble, Landmark, Car, Mountain, PlaneLanding, UtensilsCrossed]

/** Four reasons, each shown with the piece of the product that proves it. */
export function Why({ services }: { services: number }) {
  const { t, locale } = useLanguage()
  const cost = usePrice()
  const copy = useCopy()
  const [partners, price, link, account] = t.why.points
  const section = useRef<HTMLElement>(null)
  const paint = usePainter(section)
  useScene(section, null, (p) => paint({ '--go': p - 0.5 }))
  return (
    <section ref={section} id="why" className="hm-why" data-tone="light" data-cta="on">
      <div className="hm-wrap">
        <div className="hm-head">
          <h2 data-in>{t.why.title}</h2>
          <p data-in>{t.why.intro}</p>
        </div>
        <div className="hm-bento">
          <article className="hm-tile-a" data-in>
            <div className="hm-orbit" aria-hidden="true">
              {PARTNER_ICONS.map((Icon, i) => (
                <span key={i}>
                  <Icon strokeWidth={1.6} />
                </span>
              ))}
            </div>
            {services > 0 ? (
              <p className="hm-count">
                <b>{services}</b>
                <span>{copy.why.services}</span>
              </p>
            ) : null}
            <h3>{partners!.title}</h3>
            <p>{partners!.body}</p>
          </article>
          <article className="hm-tile-b" data-in>
            <div className="hm-tags" aria-hidden="true">
              <p>
                <span>{copy.why.proposed}</span>
                <b>{cost(22500)}</b>
              </p>
              <p>
                <span>
                  <i>
                    <Check strokeWidth={3.4} />
                  </i>
                  {copy.why.confirmed}
                </span>
                <b>{cost(22500)}</b>
              </p>
            </div>
            <h3>{price!.title}</h3>
            <p>{price!.body}</p>
          </article>
          <article className="hm-tile-c" data-in>
            <div className="hm-link" aria-hidden="true">
              <p dir="ltr">
                <Lock strokeWidth={2} />
                {t.preview.url}
              </p>
              <div>
                {[1, 1, 1, 0, 0].map((on, i) => (
                  <i key={i} data-on={on || undefined}>
                    {on ? <Check strokeWidth={3.4} /> : null}
                  </i>
                ))}
              </div>
            </div>
            <h3>{link!.title}</h3>
            <p>{link!.body}</p>
          </article>
          <article className="hm-tile-d" data-in>
            <div className="hm-fields" aria-hidden="true">
              <p>{copy.why.name}</p>
              <p>{copy.why.phone}</p>
            </div>
            <h3>{account!.title}</h3>
            <p>{account!.body}</p>
          </article>
        </div>
      </div>
    </section>
  )
}
