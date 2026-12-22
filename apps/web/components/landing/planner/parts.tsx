'use client'

import { useEffect, useRef, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { Check, Minus, Plus, TriangleAlert, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useSt } from '../start-i18n'

/** Small controls every step is made of, so a choice looks and answers the same everywhere. */

/** Ink spreads from the finger: the fill starts where the option was pressed. */
function markPress(event: MouseEvent<HTMLElement>) {
  const node = event.currentTarget
  const box = node.getBoundingClientRect()
  const byKeyboard = event.clientX === 0 && event.clientY === 0
  node.style.setProperty('--x', byKeyboard ? '50%' : `${event.clientX - box.left}px`)
  node.style.setProperty('--y', byKeyboard ? '50%' : `${event.clientY - box.top}px`)
}

export function Opt({
  on,
  soon,
  className,
  onPick,
  children,
  ...rest
}: {
  on: boolean
  /** Shown, but it cannot be planned yet. */
  soon?: boolean
  className?: string
  onPick: () => void
  children: ReactNode
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'>) {
  return (
    <button
      type="button"
      aria-pressed={on}
      data-on={on || undefined}
      data-soon={soon || undefined}
      className={cn('pl-opt', className)}
      onClick={(event) => {
        markPress(event)
        onPick()
      }}
      {...rest}
    >
      {children}
    </button>
  )
}

export function Segmented<T extends string>({ value, options, label, onChange }: { value: T; options: { value: T; label: string; Icon?: LucideIcon }[]; label: string; onChange: (value: T) => void }) {
  const at = Math.max(0, options.findIndex((option) => option.value === value))
  return (
    <div className="pl-seg" role="group" aria-label={label} style={{ '--n': options.length, '--at': at } as CSSProperties}>
      <span className="pl-seg-lens" aria-hidden="true" />
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>
          {option.Icon && <option.Icon size={17} aria-hidden="true" />}
          <span>{option.label}</span>
        </button>
      ))}
    </div>
  )
}

/** Number with a round key on each side. Holding a key keeps counting. */
export function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (value: number) => void }) {
  const st = useSt()
  const now = useRef(value)
  now.current = value
  const timer = useRef(0)
  const stop = () => window.clearTimeout(timer.current)
  useEffect(() => stop, [])
  const change = (by: number) => {
    const next = Math.min(max, Math.max(min, now.current + by))
    if (next === now.current) return stop()
    now.current = next
    onChange(next)
  }
  const hold = (by: number) => {
    const again = () => {
      change(by)
      timer.current = window.setTimeout(again, 85)
    }
    stop()
    timer.current = window.setTimeout(again, 450)
  }
  const key = (by: 1 | -1, text: string, Icon: LucideIcon) => (
    <button
      type="button"
      className="pl-round"
      aria-label={`${text}: ${label}`}
      disabled={by < 0 ? value <= min : value >= max}
      onPointerDown={() => hold(by)}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onClick={() => change(by)}
    >
      <Icon size={18} aria-hidden="true" />
    </button>
  )
  return (
    <div className="pl-step-count" role="group" aria-label={label}>
      <span className="pl-label">{label}</span>
      <div>
        {key(-1, st('Fewer'), Minus)}
        <output key={value} aria-live="polite">
          {value}
        </output>
        {key(1, st('More'), Plus)}
      </div>
    </div>
  )
}

export function Problem({ id, children }: { id?: string; children: string | null }) {
  if (!children) return null
  return (
    <p id={id} role="alert" className="pl-problem">
      <TriangleAlert size={15} aria-hidden="true" />
      {children}
    </p>
  )
}

/** A choice that is made says so with more than its colour. */
export function Tick() {
  return (
    <span className="pl-tick" aria-hidden="true">
      <Check size={13} strokeWidth={3} />
    </span>
  )
}

/** One row of cards that scrolls sideways and opens on the chosen one. */
export function CardRow({ chosen, className, label, children }: { chosen: string | null; className?: string; label: string; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null)
  const first = useRef(true)
  useEffect(() => {
    const node = row.current
    const card = node?.querySelector<HTMLElement>('[data-on]')
    if (!node || !card || node.scrollWidth <= node.clientWidth) return
    const at = card.getBoundingClientRect()
    const box = node.getBoundingClientRect()
    node.scrollBy({ left: at.left - box.left - (box.width - at.width) / 2, behavior: first.current ? 'auto' : 'smooth' })
    first.current = false
  }, [chosen])
  return (
    <div ref={row} data-row role="group" aria-label={label} className={cn('pl-cards', className)}>
      {children}
    </div>
  )
}
