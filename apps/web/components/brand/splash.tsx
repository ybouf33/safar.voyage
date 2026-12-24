'use client'

import { useEffect, useRef, type CSSProperties } from 'react'
import { DOOR, DOOR_LINE, Dot, WORD } from './logo'

/** How long the door takes to open, and the longest the visitor waits for the first photo. */
const OPEN_MS = 1350
const WAIT_MS = 2200

const letters = WORD.split(/(?=M)/)

/**
 * The first thing a visitor sees when he arrives by address: the sign is drawn, the dot drives up
 * the road, the name is written, and the door opens on the hero. A script in the page head decides
 * before the first paint whether it plays (app/layout.tsx): never on a reload, never when coming
 * back from another page, never with reduced motion. A press or a key skips it.
 */
export function Splash() {
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const root = document.documentElement
    const node = box.current
    if (!node || root.dataset.intro !== 'on') return
    let end = 0
    let gone = false
    const open = () => {
      if (gone || root.dataset.intro !== 'on') return
      root.dataset.late = ''
      root.dataset.intro = 'open'
      end = window.setTimeout(() => delete root.dataset.intro, OPEN_MS)
    }
    const drawn = node.getAnimations({ subtree: true }).filter((one) => one.effect?.getComputedTiming().iterations !== Infinity)
    const photo = document.querySelector<HTMLImageElement>('.hm-hero img')
    const ready = photo ? Promise.race([photo.decode().catch(() => undefined), new Promise((done) => window.setTimeout(done, WAIT_MS))]) : null
    void Promise.all(drawn.map((one) => one.finished))
      .catch(() => undefined)
      .then(() => ready)
      .then(open)
    window.addEventListener('keydown', open)
    node.addEventListener('pointerdown', open)
    return () => {
      gone = true
      window.clearTimeout(end)
      window.removeEventListener('keydown', open)
      node.removeEventListener('pointerdown', open)
    }
  }, [])

  return (
    <div ref={box} className="splash" aria-hidden="true">
      <svg className="splash-sign" viewBox="0 0 100 120">
        <path className="splash-door" fill="currentColor" fillRule="evenodd" d={DOOR} />
        <path className="splash-line" pathLength={100} d={DOOR_LINE} />
        <Dot />
      </svg>
      <svg className="splash-word" viewBox="121 15 274 90" fill="none" stroke="currentColor" strokeWidth="14.4" strokeLinecap="round" strokeLinejoin="round">
        {letters.map((letter, i) => (
          <path key={i} pathLength={100} d={letter} style={{ '--i': i } as CSSProperties} />
        ))}
      </svg>
    </div>
  )
}
