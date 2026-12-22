'use client'

import { useMemo, type CSSProperties } from 'react'
import { fitName } from '../home/names'
import { Layers } from '../home/layers'
import { clockMinutes } from './model'

const clamp = (value: number) => Math.min(1, Math.max(0, value))
/** 0 before a, 1 after b, a soft slope between. */
const slope = (value: number, a: number, b: number) => {
  const t = clamp((value - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** The light at a time of day: how dark it is, how golden, and where the sun or the moon stands. */
export function lightAt(clock: string) {
  const hour = clockMinutes(clock) / 60
  const night = hour < 13 ? 1 - slope(hour, 5.2, 7.4) : slope(hour, 18.8, 21)
  const gold = hour < 13 ? slope(hour, 5.4, 7.2) * (1 - slope(hour, 7.6, 10)) : slope(hour, 16, 18.6) * (1 - slope(hour, 19, 21))
  const day = hour >= 6.2 && hour <= 19.8
  const way = day ? (hour - 6.2) / 13.6 : ((hour < 12 ? hour + 24 : hour) - 19.8) / 10.4
  return { night, gold, day, x: way, y: Math.sin(Math.PI * way) }
}

/** The city as the landing page shows it: sky, name, skyline, lit for the hour the traveller lands. */
export function PhotoScene({ photo, focus, name, clock, arabic, shown }: { photo: string; focus: number; name: string; clock: string; arabic: boolean; shown: boolean }) {
  const light = lightAt(clock)
  const { em, stretch } = fitName(name, arabic)
  const style = {
    '--fx': focus,
    '--em': em.toFixed(3),
    '--stretch': `${stretch}%`,
    '--night': light.night.toFixed(3),
    '--gold': light.gold.toFixed(3),
    '--ox': light.x.toFixed(3),
    '--oy': light.y.toFixed(3),
  } as CSSProperties
  return (
    <div className="pl-photo hm-stage" data-shown={shown || undefined} data-body={light.day ? 'sun' : 'moon'} style={style} aria-hidden="true">
      <div className="hm-scene">
        <Layers key={photo} photo={photo} eager={shown}>
          <span className="pl-hour" />
          <Stars />
          <span className="pl-sunmoon" />
          <p className="hm-name" dir={arabic ? 'rtl' : 'ltr'}>
            {(arabic ? [name] : [...name]).map((letter, i) => (
              <span key={`${name}-${i}`} style={{ '--i': i } as CSSProperties}>
                {letter === ' ' ? '\u00a0' : letter}
              </span>
            ))}
          </p>
        </Layers>
      </div>
    </div>
  )
}

/** Fixed positions, so the server and the browser draw the same sky. */
function Stars() {
  const stars = useMemo(
    () =>
      Array.from({ length: 34 }, (_, i) => {
        const a = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1
        const b = Math.abs(Math.sin(i * 78.233) * 12543.123) % 1
        return { left: `${(a * 100).toFixed(2)}%`, top: `${(b * 62).toFixed(2)}%`, width: i % 7 === 0 ? 3 : 2, height: i % 7 === 0 ? 3 : 2, animationDelay: `${(-3.6 * a).toFixed(2)}s` }
      }),
    [],
  )
  return (
    <span className="pl-stars">
      {stars.map((star, i) => (
        <i key={i} style={star} />
      ))}
    </span>
  )
}
