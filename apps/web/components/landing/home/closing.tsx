'use client'

import { useRef, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import type { Airport } from '@safar/shared'
import { Logo } from '@/components/brand/logo'
import { LOCALES, LOCALE_NAME } from '../dictionary'
import { fill } from '../format'
import { useLanguage } from '../language'
import { RoleLink } from '../role-link'
import { Ask } from './ask'
import { useCopy } from './copy'
import { Layers, type Backdrop } from './layers'
import { ease, seg, usePainter, useScene } from './motion'

/** A fixed scatter of stars: the same on the server and in the browser. */
const STARS = Array.from({ length: 90 }, (_, i) => {
  const spin = (i * 0.61803398875) % 1
  const rise = (i * 0.7548776662) % 1
  return { x: spin * 100, y: rise * 62, size: 1 + ((i * 7) % 5) * 0.45, wait: ((i * 13) % 40) / 10 }
})

/** Night falls over the last dune while the visitor answers the planner's first questions and leaves for the rest. */
export function Closing({ backdrop, airports }: { backdrop: Backdrop | null; airports: Airport[] }) {
  const [stage, setStage] = useState<HTMLDivElement | null>(null)
  const section = useRef<HTMLElement>(null)
  const pin = useRef<HTMLDivElement>(null)
  const paint = usePainter(pin)
  useScene(section, pin, (p) => paint({ '--s': p * 0.7, '--night': 0.24 + 0.76 * ease(seg(p, 0, 0.9)) }))

  return (
    <section ref={section} className="hm-close" data-tone="photo" data-cta="on">
      <div ref={pin} className="hm-pin hm-stage">
        <div className="hm-scene" style={{ '--fx': backdrop?.focus } as CSSProperties}>
          {backdrop ? (
            <Layers photo={backdrop.photo} lazy>
              <div className="hm-stars" aria-hidden="true">
                {STARS.map((star, i) => (
                  <i key={i} style={{ left: `${star.x}%`, top: `${star.y}%`, width: star.size, height: star.size, animationDelay: `${star.wait}s` } as CSSProperties} />
                ))}
              </div>
            </Layers>
          ) : null}
        </div>
        <div className="hm-nightfall" aria-hidden="true" />
        <div className="hm-safe hm-close-ui">
          <Ask airports={airports} stage={stage} />
        </div>
      </div>
      {/* The pickers of the planner open here, over the page. Outside the pinned stage, which would hold them in. */}
      <div ref={setStage} className="pl-stage hm-ask-stage" />
    </section>
  )
}

export function Footer() {
  const { t, locale, setLocale } = useLanguage()
  const copy = useCopy()
  const f = t.footer
  const links = [
    ['#how', f.how],
    ['#destinations', f.destinations],
    ['#activities', t.preview.budget.activities],
    ['#pricing', f.pricing],
    ['#why', f.why],
    ['#faq', copy.nav.faq],
  ] as const
  return (
    <footer className="hm-foot" data-tone="dark">
      <div className="hm-wrap">
        <div className="hm-foot-top">
          <div>
            <Logo className="hm-foot-logo" />
            <p>{copy.close.line}</p>
          </div>
          <nav aria-label={f.explore}>
            {links.map(([href, label]) => (
              <a key={href} href={href}>
                {label}
              </a>
            ))}
          </nav>
          <div className="hm-foot-side">
            <RoleLink role="traveller">{t.hero.travellerLogin}</RoleLink>
            <RoleLink role="partner">{f.partnerInbox}</RoleLink>
            <Link href="/register/partner">{copy.partners.register}</Link>
            <a href={`mailto:${f.contactValue}`} dir="ltr">
              {f.contactValue}
            </a>
          </div>
        </div>
        <div className="hm-foot-low">
          <div role="group" aria-label={f.language}>
            {LOCALES.map((code) => (
              <button key={code} type="button" lang={code} aria-pressed={locale === code} onClick={() => setLocale(code)}>
                {LOCALE_NAME[code]}
              </button>
            ))}
          </div>
          <p>
            {fill(f.rights, { year: new Date().getFullYear() })} {f.legalNote}
          </p>
        </div>
      </div>
    </footer>
  )
}
