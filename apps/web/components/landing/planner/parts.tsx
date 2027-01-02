'use client'

import { useSwipeTabs } from './swipe-tabs'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { Check, ChevronLeft, ChevronRight, Minus, Plus, TriangleAlert, type LucideIcon } from 'lucide-react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/utils'
import { useSt } from '../start-i18n'
import { DRAG_END } from '@/components/drag-scroll'
import { useStage } from './stage'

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
  const swipe = useSwipeTabs(options.length, at, (index) => onChange(options[index]!.value))
  return (
    <div {...swipe} className="pl-seg" role="group" aria-label={label} style={{ '--n': options.length, '--at': at } as CSSProperties}>
      {/* The lens slides; the drop inside it stretches on the way, so it runs like water. */}
      <span className="pl-seg-lens" aria-hidden="true">
        <i key={at} />
      </span>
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
export function Stepper({ label, hint, Icon, value, min, max, onChange }: { label: string; hint?: string; Icon?: LucideIcon; value: number; min: number; max: number; onChange: (value: number) => void }) {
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
      {Icon && (
        <i className="pl-count-icon">
          <Icon size={19} aria-hidden="true" />
        </i>
      )}
      <span className="pl-count-text">
        <b>{label}</b>
        {hint && <small>{hint}</small>}
      </span>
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

/**
 * Cards that float over the map, above the sheet and from edge to edge. On a page too short for
 * that they stay in the step itself. When the step goes, a picture of them sinks away.
 */
export function Deck({ children }: { children: ReactNode }) {
  const { deck } = useStage()
  return deck ? createPortal(<DeckRow>{children}</DeckRow>, deck) : children
}

function DeckRow({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const node = box.current
    const deck = node?.parentElement
    if (!node || !deck) return
    return () => {
      const at = [...node.querySelectorAll('[data-row]')].map((row) => row.scrollLeft)
      queueMicrotask(() => {
        // Still there: React only ran its checks. A picture is for a row that really left.
        if (node.isConnected || !deck.isConnected || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
        const ghost = node.cloneNode(true) as HTMLElement
        ghost.className = 'pl-deck-ghost'
        ghost.inert = true
        ghost.setAttribute('aria-hidden', 'true')
        ghost.querySelectorAll('[data-field], [data-card-id]').forEach((one) => {
          one.removeAttribute('data-field')
          one.removeAttribute('data-card-id')
        })
        deck.append(ghost)
        ghost.querySelectorAll('[data-row]').forEach((row, i) => (row.scrollLeft = at[i] ?? 0))
        window.setTimeout(() => ghost.remove(), 340)
      })
    }
  }, [])
  return (
    <div ref={box} className="pl-deck-row">
      {children}
    </div>
  )
}

/** One row of cards that scrolls sideways and opens on the chosen one. */
export function CardRow({ chosen, className, label, onSettle, children }: { chosen: string | null; className?: string; label: string; onSettle?: (id: string) => void; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null)
  const first = useRef(true)

  // The card a swipe comes to rest on is told once the row is still. Only a hand counts, not our
  // own scrolling to the chosen card.
  const settle = useRef(onSettle)
  settle.current = onSettle
  const watched = Boolean(onSettle)
  useEffect(() => {
    const node = row.current
    if (!node || !watched) return
    let byHand = false
    let timer = 0
    const hand = () => {
      byHand = true
    }
    const rest = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        // Still held by the mouse: it rests when it is let go.
        if (!byHand || node.dataset.grab === 'on') return
        byHand = false
        const box = node.getBoundingClientRect()
        const end = Math.abs(node.scrollLeft) + node.clientWidth >= node.scrollWidth - 4
        const cards = [...node.querySelectorAll<HTMLElement>('[data-card-id]')]
        // The snapped card leads; at the far end of the row the last card has no way to lead.
        const mirrored = getComputedStyle(node).direction === 'rtl'
        const lead = (card: HTMLElement) => Math.abs(mirrored ? box.right - card.getBoundingClientRect().right : card.getBoundingClientRect().left - box.left)
        const card = end ? cards[cards.length - 1] : cards.sort((a, b) => lead(a) - lead(b))[0]
        if (card?.dataset.cardId) settle.current?.(card.dataset.cardId)
      }, 140)
    }
    const dropped = () => {
      hand()
      rest()
    }
    node.addEventListener('scroll', rest, { passive: true })
    node.addEventListener(DRAG_END, dropped)
    node.addEventListener('touchstart', hand, { passive: true })
    node.addEventListener('wheel', hand, { passive: true })
    return () => {
      window.clearTimeout(timer)
      node.removeEventListener('scroll', rest)
      node.removeEventListener(DRAG_END, dropped)
      node.removeEventListener('touchstart', hand)
      node.removeEventListener('wheel', hand)
    }
  }, [watched])

  useEffect(() => {
    const node = row.current
    const card = node?.querySelector<HTMLElement>('[data-on]')
    if (!node || !card || node.scrollWidth <= node.clientWidth) return
    const at = card.getBoundingClientRect()
    const box = node.getBoundingClientRect()
    node.scrollBy({ left: at.left - box.left - (box.width - at.width) / 2, behavior: first.current ? 'auto' : 'smooth' })
    first.current = false
  }, [chosen])

  // Which way there is more to see: a mouse gets a button for it, a finger just swipes.
  const [more, setMore] = useState({ back: false, on: false })
  useEffect(() => {
    const node = row.current
    if (!node) return
    const look = () => {
      const at = Math.abs(node.scrollLeft)
      const next = { back: at > 8, on: at + node.clientWidth < node.scrollWidth - 8 }
      setMore((now) => (now.back === next.back && now.on === next.on ? now : next))
    }
    look()
    const size = new ResizeObserver(look)
    size.observe(node)
    node.addEventListener('scroll', look, { passive: true })
    return () => {
      size.disconnect()
      node.removeEventListener('scroll', look)
    }
  }, [children])
  const turn = (way: 1 | -1) => {
    const node = row.current
    if (node) node.scrollBy({ left: way * node.clientWidth * 0.7 * (getComputedStyle(node).direction === 'rtl' ? -1 : 1), behavior: 'smooth' })
  }
  return (
    <div className="pl-row">
      <div ref={row} data-row role="group" aria-label={label} className={cn('pl-cards', className)}>
        {children}
      </div>
      {/* Every card can be reached with the keyboard already: these are for the mouse alone. */}
      {([-1, 1] as const).map((way) => (
        <button key={way} type="button" className="pl-row-key" data-way={way} data-on={(way === 1 ? more.on : more.back) || undefined} tabIndex={-1} aria-hidden="true" onClick={() => turn(way)}>
          {way === 1 ? <ChevronRight size={19} className="pl-flip" /> : <ChevronLeft size={19} className="pl-flip" />}
        </button>
      ))}
    </div>
  )
}
