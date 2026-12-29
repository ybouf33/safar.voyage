'use client'

import { useRef, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { ArrowRight, ChevronLeft, ChevronRight, MapPin } from 'lucide-react'
import type { Interest } from '@safar/shared'
import { fill } from '../format'
import { ANY_ICON, INTEREST_INFO } from '../interests'
import { useLanguage } from '../language'
import { useSt } from '../start-i18n'
import type { ActivityCard } from '../types'
import { useCopy } from './copy'
import { euros } from './money'
import { easeOut, seg, usePainter, useScene } from './motion'
import { placeName } from './names'

/** Behind a photo that is missing or still loading: the sky of the hour the activity belongs to. */
const SKIES: Record<Interest | 'any', [string, string, string]> = {
  wellness: ['#5f6fd0', '#a996e2', '#ffc6c4'],
  nature: ['#2f7bc4', '#6fb0e0', '#ffe0ac'],
  adventure: ['#1f5fd0', '#3f8df0', '#a9d6ff'],
  family: ['#1788b8', '#3fb0cf', '#ffe3a3'],
  shopping: ['#6b3f9e', '#d95f86', '#ffb877'],
  culture: ['#4b3a93', '#c8557a', '#ff9c5b'],
  desert: ['#b8431f', '#f07a35', '#ffc566'],
  food: ['#1c2360', '#6b3a86', '#f2734d'],
  any: ['#4b3a93', '#c8557a', '#ff9c5b'],
}
const nameOf = (item: ActivityCard) => item.title.replace(/^DEMO\s+/, '')

/**
 * What the partners offer, straight from the catalogue: pick a theme, then swipe through its
 * photos. A card opens the planner on its city and theme.
 */
export function Activities({ activities, city }: { activities: ActivityCard[]; city: string | null }) {
  const { locale } = useLanguage()
  const st = useSt()
  const copy = useCopy()
  const c = copy.activities
  const section = useRef<HTMLElement>(null)
  const rail = useRef<HTMLUListElement>(null)
  const [theme, setTheme] = useState<string | null>(null)
  const paint = usePainter(section)
  useScene(section, null, (p) => paint({ '--in': 1 - easeOut(seg(p, 0.05, 0.52)) }))

  // Only themes that have something to show, in the order the planner lists them.
  const themes = Object.keys(INTEREST_INFO).filter((key) => activities.some((item) => item.interests.includes(key)))
  const shown = theme ? activities.filter((item) => item.interests.includes(theme)) : activities
  const credited = activities.filter((item) => item.image && item.imageSource)
  const demo = activities.some((item) => item.title.startsWith('DEMO '))

  const slide = (by: number) => {
    const on = rail.current
    if (!on) return
    const sign = getComputedStyle(on).direction === 'rtl' ? -1 : 1
    on.scrollBy({ left: by * sign * Math.min(960, on.clientWidth * 0.8), behavior: 'smooth' })
  }
  const pick = (next: string | null) => {
    setTheme(next)
    rail.current?.scrollTo({ left: 0 })
  }

  return (
    <section ref={section} id="activities" className="hm-acts" data-tone="light" data-cta="on">
      <i className="hm-lip" aria-hidden="true" />
      <div className="hm-wrap hm-acts-head">
        <div>
          <h2 data-in>{c.title}</h2>
          <p data-in>
            {activities.length ? fill(c.body, { city: placeName(city ?? activities[0]?.city ?? '', locale) }) : c.empty}
            {demo ? <span className="hm-tag">{c.demo}</span> : null}
          </p>
        </div>
        {activities.length ? (
          <div className="hm-acts-keys" data-in>
            <button type="button" onClick={() => slide(-1)} aria-label={c.prev}>
              <ChevronLeft className="rtl:-scale-x-100" aria-hidden="true" />
            </button>
            <button type="button" onClick={() => slide(1)} aria-label={c.next}>
              <ChevronRight className="rtl:-scale-x-100" aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>
      {themes.length > 1 ? (
        <div className="hm-themes" role="group" aria-label={c.filter}>
          <button type="button" aria-pressed={theme === null} onClick={() => pick(null)}>
            <ANY_ICON aria-hidden="true" />
            {c.all}
          </button>
          {themes.map((key) => {
            const { Icon, label } = INTEREST_INFO[key]!
            return (
              <button key={key} type="button" aria-pressed={theme === key} onClick={() => pick(key)}>
                <Icon aria-hidden="true" />
                {st(label)}
              </button>
            )
          })}
        </div>
      ) : null}
      {activities.length ? (
        <ul ref={rail} className="hm-days">
          {shown.map((item, i) => (
            <li key={`${theme ?? 'all'}:${item.id}`} style={{ '--i': Math.min(i, 6) } as CSSProperties}>
              <Day item={item} theme={theme} />
            </li>
          ))}
        </ul>
      ) : null}
      {credited.length ? (
        <details className="hm-wrap hm-credits">
          <summary>{c.credits}</summary>
          <p>
            {credited.map((item) => (
              <a key={item.id} href={item.imageSource!} target="_blank" rel="noreferrer">
                {nameOf(item)}
              </a>
            ))}
          </p>
        </details>
      ) : null}
    </section>
  )
}

function Day({ item, theme }: { item: ActivityCard; theme: string | null }) {
  const { locale } = useLanguage()
  const copy = useCopy()
  const [broken, setBroken] = useState(false)
  const main = theme ?? item.interests[0]
  const Icon = (main && INTEREST_INFO[main]?.Icon) || ANY_ICON
  // An interest the admin added has no sky of its own.
  const [top, middle, low] = SKIES[main as keyof typeof SKIES] ?? SKIES.any
  const title = nameOf(item)
  const price = euros(item.priceCents, locale, item.currency)
  const per = item.priceCents === null ? '' : copy.activities.per[item.unit]
  const link = `/start?city=${encodeURIComponent(item.city)}${item.interests.length ? `&interests=${item.interests.join(',')}` : ''}`
  return (
    <Link href={link} className="hm-day" draggable={false} style={{ '--a': top, '--b': middle, '--c': low } as CSSProperties} aria-label={`${title}, ${price} ${per}. ${copy.activities.plan}`}>
      {item.image && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element -- partners host their own photos
        <img src={item.image} alt="" loading="lazy" decoding="async" draggable={false} onError={() => setBroken(true)} />
      ) : (
        <Icon strokeWidth={1.15} aria-hidden="true" />
      )}
      <span className="hm-day-price">
        <strong>{price}</strong> {per}
      </span>
      <span className="hm-day-text">
        <span>
          <b>{title}</b>
          {item.location ? (
            <small>
              <MapPin aria-hidden="true" />
              <span>{item.location}</span>
            </small>
          ) : null}
        </span>
        <i aria-hidden="true">
          <ArrowRight className="rtl:-scale-x-100" />
        </i>
      </span>
    </Link>
  )
}
