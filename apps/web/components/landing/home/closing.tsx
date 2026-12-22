'use client'

import { useMemo, useRef, useState, type CSSProperties } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, Minus, Plus } from 'lucide-react'
import { LOCALES, LOCALE_NAME } from '../dictionary'
import { fill } from '../format'
import { useLanguage } from '../language'
import { RoleLink } from '../role-link'
import type { CityRow } from '../types'
import { useCopy } from './copy'
import { Layers, type Backdrop } from './layers'
import { ease, seg, usePainter, useScene } from './motion'
import { placeName } from './names'

/** A fixed scatter of stars: the same on the server and in the browser. */
const STARS = Array.from({ length: 90 }, (_, i) => {
  const spin = (i * 0.61803398875) % 1
  const rise = (i * 0.7548776662) % 1
  return { x: spin * 100, y: rise * 62, size: 1 + ((i * 7) % 5) * 0.45, wait: ((i * 13) % 40) / 10 }
})

/** Night falls over the last dune while the visitor picks two numbers and leaves for the planner. */
export function Closing({ backdrop, live }: { backdrop: Backdrop | null; live: CityRow | null }) {
  const { t, locale } = useLanguage()
  const copy = useCopy()
  const c = copy.close
  const [nights, setNights] = useState(3)
  const [people, setPeople] = useState(2)
  const section = useRef<HTMLElement>(null)
  const pin = useRef<HTMLDivElement>(null)
  const paint = usePainter(pin)
  useScene(section, pin, (p) => paint({ '--s': p * 0.7, '--night': 0.24 + 0.76 * ease(seg(p, 0, 0.78)), '--up': ease(seg(p, 0.02, 0.36)) }))
  const link = useMemo(() => {
    const query = new URLSearchParams({ nights: String(nights), people: String(people) })
    if (live) query.set('city', live.city)
    return `/start?${query}`
  }, [live, nights, people])

  return (
    <section ref={section} className="hm-close" data-tone="photo">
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
          <h2>{c.title}</h2>
          <div className="hm-dial">
            {live ? <p className="hm-dial-city">{placeName(live.city, locale)}</p> : null}
            <Stepper label={c.nights} less={c.less} more={c.more} value={nights} max={60} onChange={setNights} />
            <Stepper label={c.people} less={c.less} more={c.more} value={people} max={20} onChange={setPeople} />
            <Link href={link} className="hm-btn hm-btn--white">
              {copy.hero.start}
              <span className="hm-btn-dot" aria-hidden="true">
                <ArrowRight className="h-[18px] w-[18px] rtl:-scale-x-100" />
              </span>
            </Link>
          </div>
          <p className="hm-close-note">{t.how.rule}</p>
        </div>
      </div>
    </section>
  )
}

function Stepper({ label, less, more, value, max, onChange }: { label: string; less: string; more: string; value: number; max: number; onChange: (value: number) => void }) {
  return (
    <div className="hm-stepper" role="group" aria-label={label}>
      <span>{label}</span>
      <div>
        <button type="button" className="hm-key" onClick={() => onChange(Math.max(1, value - 1))} disabled={value <= 1} aria-label={`${label}: ${less}`}>
          <Minus className="h-5 w-5" aria-hidden="true" />
        </button>
        <output aria-live="polite">{value}</output>
        <button type="button" className="hm-key" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={`${label}: ${more}`}>
          <Plus className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    </div>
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
            <Image src="/logo-safar-trim.png" alt="Safar" width={1108} height={500} className="hm-foot-logo" />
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
