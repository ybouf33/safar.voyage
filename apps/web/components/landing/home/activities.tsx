'use client'

import { useRef, type CSSProperties } from 'react'
import Link from 'next/link'
import { ArrowRight, ChevronLeft, ChevronRight, MapPin } from 'lucide-react'
import type { Interest } from '@safar/shared'
import { fill } from '../format'
import { ANY_ICON, INTEREST_INFO } from '../interests'
import { useLanguage } from '../language'
import type { ActivityCard } from '../types'
import { useCopy } from './copy'
import { euros } from './money'
import { easeOut, seg, usePainter, useScene } from './motion'
import { placeName } from './names'

/** Every activity gets the hour of the day it belongs to: sky from top to bottom, then the sun's height. */
const SKIES: Record<Interest | 'any', [string, string, string, string]> = {
  wellness: ['#5f6fd0', '#a996e2', '#ffc6c4', '78%'],
  nature: ['#2f7bc4', '#6fb0e0', '#ffe0ac', '62%'],
  adventure: ['#1f5fd0', '#3f8df0', '#a9d6ff', '30%'],
  family: ['#1788b8', '#3fb0cf', '#ffe3a3', '44%'],
  shopping: ['#6b3f9e', '#d95f86', '#ffb877', '66%'],
  culture: ['#4b3a93', '#c8557a', '#ff9c5b', '74%'],
  desert: ['#b8431f', '#f07a35', '#ffc566', '58%'],
  food: ['#1c2360', '#6b3a86', '#f2734d', '92%'],
  any: ['#4b3a93', '#c8557a', '#ff9c5b', '74%'],
}

/**
 * What the partners offer, straight from the catalogue, as two rows of tickets that slide in
 * from opposite sides and can then be swiped. A ticket opens the planner on its city and theme.
 */
export function Activities({ activities, city }: { activities: ActivityCard[]; city: string | null }) {
  const { locale } = useLanguage()
  const copy = useCopy()
  const c = copy.activities
  const section = useRef<HTMLElement>(null)
  const paint = usePainter(section)
  useScene(section, null, (p) => paint({ '--in': 1 - easeOut(seg(p, 0.05, 0.52)) }))

  const half = activities.length > 6 ? Math.ceil(activities.length / 2) : activities.length
  const rows = [activities.slice(0, half), activities.slice(half)].filter((row) => row.length > 0)
  const demo = activities.some((item) => item.title.startsWith('DEMO '))

  const slide = (by: number) => {
    const sign = getComputedStyle(section.current!).direction === 'rtl' ? -1 : 1
    section.current?.querySelectorAll<HTMLElement>('.hm-tickets').forEach((row) => row.scrollBy({ left: by * sign * Math.min(900, row.clientWidth * 0.8), behavior: 'smooth' }))
  }

  return (
    <section ref={section} id="activities" className="hm-acts" data-tone="light" data-cta="on">
      <i className="hm-lip" aria-hidden="true" />
      <div className="hm-wrap hm-acts-head">
        <div>
          <h2 data-in>{c.title}</h2>
          <p data-in>
            {rows.length ? fill(c.body, { city: placeName(city ?? activities[0]?.city ?? '', locale) }) : c.empty}
            {demo ? <span className="hm-tag">{c.demo}</span> : null}
          </p>
        </div>
        {rows.length ? (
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
      {rows.map((row, r) => (
        <ul key={r} className="hm-tickets" style={{ '--way': r % 2 ? -1 : 1 } as CSSProperties}>
          {row.map((item) => (
            <Ticket key={item.id} item={item} />
          ))}
        </ul>
      ))}
    </section>
  )
}

function Ticket({ item }: { item: ActivityCard }) {
  const { locale } = useLanguage()
  const copy = useCopy()
  const theme = item.interests[0]
  const Icon = theme ? (INTEREST_INFO[theme]?.Icon ?? ANY_ICON) : ANY_ICON
  const [top, middle, low, sun] = SKIES[(theme ?? 'any') as keyof typeof SKIES]
  const title = item.title.replace(/^DEMO\s+/, '')
  const link = `/start?city=${encodeURIComponent(item.city)}${item.interests.length ? `&interests=${item.interests.join(',')}` : ''}`
  return (
    <li>
      <Link href={link} className="hm-ticket" aria-label={`${title}, ${euros(item.priceCents, locale, item.currency)} ${copy.activities.per[item.unit]}. ${copy.activities.plan}`}>
        <span className="hm-ticket-sky" style={{ '--a': top, '--b': middle, '--c': low, '--sun-y': sun } as CSSProperties}>
          <Icon strokeWidth={1.15} aria-hidden="true" />
        </span>
        <span className="hm-ticket-body">
          <b>{title}</b>
          {item.location ? (
            <small>
              <MapPin aria-hidden="true" />
              <span>{item.location}</span>
            </small>
          ) : null}
          <span className="hm-ticket-foot">
            <span>
              <strong>{euros(item.priceCents, locale, item.currency)}</strong> {copy.activities.per[item.unit]}
            </span>
            <i aria-hidden="true">
              <ArrowRight className="rtl:-scale-x-100" />
            </i>
          </span>
        </span>
      </Link>
    </li>
  )
}
