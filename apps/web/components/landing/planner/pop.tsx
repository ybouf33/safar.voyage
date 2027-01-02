'use client'

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useSt } from '../start-i18n'
import { useStage } from './stage'

/**
 * A card over the planner: a sheet from the bottom on phones, a card beside the panel on wide
 * screens. It floats over the step, so opening it never changes the step's height.
 */
export function Pop({ open, title, onClose, children, foot, tall, full, half, mapThrough, stacked, mapClear }: { open: boolean; title: string; onClose: () => void; children: ReactNode; foot?: ReactNode; tall?: boolean; /** A second sheet over another sheet, like the train tickets over one journey. */ stacked?: boolean; /** On phones: never more than the lower part, so the map over it can be read. */ half?: boolean; /** Map pins stay tappable above the sheet (Arrival/Return airport choice). */ mapThrough?: boolean; /** The shade stays light, so the map and its route can be read over the sheet. */ mapClear?: boolean; /** On phones: the whole height of the screen, closed by pulling its head down. */ full?: boolean }) {
  const st = useSt()
  const { node: stage } = useStage()
  const card = useRef<HTMLDivElement>(null)
  const [mounted, setMounted] = useState(open)
  if (open && !mounted) setMounted(true)
  const close = useRef(onClose)
  close.current = onClose

  useEffect(() => {
    if (open || !mounted) return
    const timer = window.setTimeout(() => setMounted(false), 340)
    return () => window.clearTimeout(timer)
  }, [open, mounted])

  useEffect(() => {
    if (!open) return
    const opener = document.activeElement as HTMLElement | null
    const node = card.current
    const wanted = node?.querySelector<HTMLElement>('[data-first-focus]')
    // On a touch screen the cursor in a text field would throw the keyboard over the list.
    const field = wanted instanceof HTMLInputElement && window.matchMedia('(pointer: coarse)').matches
    ;(field ? node : (wanted ?? node))?.focus({ preventScroll: true })
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        close.current()
      }
      if (event.key !== 'Tab' || !node) return
      const stops = [...node.querySelectorAll<HTMLElement>('button:not([disabled]), input, a[href]')].filter((one) => one.tabIndex >= 0 && one.offsetParent !== null)
      const edge = event.shiftKey ? stops[0] : stops[stops.length - 1]
      if (document.activeElement !== edge && document.activeElement !== node) return
      if (document.activeElement === node && !event.shiftKey) return
      event.preventDefault()
      ;(event.shiftKey ? stops[stops.length - 1] : stops[0])?.focus()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      opener?.focus({ preventScroll: true })
    }
  }, [open])

  const pull = useRef<number | null>(null)
  const drop = (y: number) => {
    const node = card.current
    const from = pull.current
    pull.current = null
    if (!node || from === null) return
    node.style.transition = ''
    node.style.transform = ''
    if (y - from > 90) close.current()
  }
  const head = full
    ? {
        onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
          if ((event.target as HTMLElement).closest('button') || window.matchMedia('(min-width: 1000px)').matches) return
          pull.current = event.clientY
          event.currentTarget.setPointerCapture(event.pointerId)
        },
        onPointerMove: (event: ReactPointerEvent<HTMLElement>) => {
          if (pull.current === null || !card.current) return
          card.current.style.transition = 'none'
          card.current.style.transform = `translateY(${Math.max(0, event.clientY - pull.current)}px)`
        },
        onPointerUp: (event: ReactPointerEvent<HTMLElement>) => drop(event.clientY),
        onPointerCancel: () => drop(-1e6),
      }
    : {}

  if (!mounted || !stage) return null
  return createPortal(
    <div className="pl-pop" data-open={open || undefined} data-map-through={mapThrough || undefined} data-stacked={stacked || undefined} data-map-clear={mapClear || undefined}>
      <div className="pl-pop-shade" onClick={onClose} aria-hidden="true" />
      <div ref={card} className="pl-pop-card" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} data-tall={tall || undefined} data-full={full || undefined} data-half={half || undefined}>
        <header className="pl-pop-head" {...head}>
          <h3>{title}</h3>
          <button type="button" className="pl-round" aria-label={st('Close')} onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div className="pl-pop-body">{children}</div>
        {foot && <footer className="pl-pop-foot">{foot}</footer>}
      </div>
    </div>,
    stage,
  )
}
