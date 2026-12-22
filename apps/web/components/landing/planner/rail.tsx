'use client'

import { useEffect, useRef, type CSSProperties } from 'react'
import { Check } from 'lucide-react'
import { useLanguage } from '../language'
import { useSt } from '../start-i18n'
import { STEP_INFO } from './model'
import { usePlan } from './use-planner'

/**
 * The steps as floating glass bubbles. The current one sits in a drop of water that runs along
 * the row to the next step: it stretches until it touches it, then pulls its tail in.
 */
export function Rail() {
  const plan = usePlan()
  const st = useSt()
  const { dir } = useLanguage()
  const list = useRef<HTMLOListElement>(null)
  const drop = useRef<HTMLSpanElement>(null)
  const at = useRef(plan.index)
  const count = plan.steps.length

  useEffect(() => {
    const from = at.current
    at.current = plan.index
    const row = list.current
    const node = drop.current
    if (!row || !node || from === plan.index || from >= count || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const cells = [...row.querySelectorAll<HTMLElement>('.pl-bubble')]
    const a = cells[from]?.getBoundingClientRect()
    const b = cells[plan.index]?.getBoundingClientRect()
    if (!a || !b) return
    const base = row.getBoundingClientRect().left
    const size = b.width
    const wide = Math.abs(b.left - a.left) + size
    const place = (x: number, width: number, scale: string) => ({ left: `${x - base}px`, right: 'auto', width: `${width}px`, transform: `scale(${scale})` })
    node.animate(
      [
        { ...place(a.left, size, '1, 1'), easing: 'cubic-bezier(0.5, 0, 0.3, 1)' },
        { ...place(Math.min(a.left, b.left), wide, '1, 0.72'), offset: 0.45, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' },
        { ...place(b.left, size, '1.14, 0.88'), offset: 0.78, easing: 'ease-out' },
        place(b.left, size, '1, 1'),
      ],
      { duration: 720 },
    )
  }, [plan.index, count])

  return (
    <nav className="pl-rail" aria-label={st('Steps')}>
      <ol ref={list} style={{ '--n': count, '--at': plan.index } as CSSProperties} dir={dir}>
        <span ref={drop} className="pl-drop" aria-hidden="true" />
        <span key={`ripple-${plan.index}`} className="pl-ripple" aria-hidden="true" />
        {plan.steps.map((id, i) => {
          const { label, Icon } = STEP_INFO[id]
          const state = i === plan.index ? 'now' : i < plan.index ? 'done' : 'next'
          return (
            <li key={id} data-state={state} style={{ '--i': i } as CSSProperties}>
              <button type="button" aria-current={state === 'now' ? 'step' : undefined} aria-label={`${i + 1}. ${st(label)}`} onClick={() => plan.go(id)}>
                <span className="pl-bubble">{state === 'done' ? <Check size={16} strokeWidth={2.8} aria-hidden="true" /> : <Icon size={17} aria-hidden="true" />}</span>
                <span className="pl-rail-label">{st(label)}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/** The same steps as small dots, for the dashboard where they sit between Back and Continue. */
export function Dots() {
  const plan = usePlan()
  const st = useSt()
  return (
    <ol className="pl-dots" aria-label={st('Steps')}>
      {plan.steps.map((id, i) => (
        <li key={id} data-state={i === plan.index ? 'now' : i < plan.index ? 'done' : 'next'}>
          <button type="button" aria-current={i === plan.index ? 'step' : undefined} aria-label={`${i + 1}. ${st(STEP_INFO[id].label)}`} onClick={() => plan.go(id)}>
            <i />
          </button>
        </li>
      ))}
    </ol>
  )
}
