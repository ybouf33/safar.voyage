'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useSt } from '../start-i18n'
import { useStage } from './stage'

/**
 * A card over the planner: a sheet from the bottom on phones, a card beside the panel on wide
 * screens. It floats over the step, so opening it never changes the step's height.
 */
export function Pop({ open, title, onClose, children, foot, tall }: { open: boolean; title: string; onClose: () => void; children: ReactNode; foot?: ReactNode; tall?: boolean }) {
  const st = useSt()
  const { node: stage } = useStage()
  const card = useRef<HTMLDivElement>(null)
  const [mounted, setMounted] = useState(open)
  if (open && !mounted) setMounted(true)
  const close = useRef(onClose)
  close.current = onClose

  useEffect(() => {
    if (open || !mounted) return
    const timer = window.setTimeout(() => setMounted(false), 320)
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

  if (!mounted || !stage) return null
  return createPortal(
    <div className="pl-pop" data-open={open || undefined}>
      <div className="pl-pop-shade" onClick={onClose} aria-hidden="true" />
      <div ref={card} className="pl-pop-card" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} data-tall={tall || undefined}>
        <header className="pl-pop-head">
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
