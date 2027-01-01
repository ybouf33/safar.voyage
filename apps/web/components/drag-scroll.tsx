'use client'

import { useEffect } from 'react'

/** Told on a row when a mouse lets go of it, for rows that answer to being swiped. */
export const DRAG_END = 'safar:dragend'
/** Further than this and the press was a swipe, not a click. */
const SLOP = 6
const NOT_HERE = 'input, textarea, select, [contenteditable="true"], table, .maplibregl-map'

/** The row under the mouse that has more to show sideways. */
function rowAt(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element) || target.closest(NOT_HERE)) return null
  for (let node: Element | null = target; node && node !== document.body; node = node.parentElement) {
    if (!(node instanceof HTMLElement) || node.scrollWidth <= node.clientWidth + 2) continue
    if (/auto|scroll/.test(getComputedStyle(node).overflowX)) return node
  }
  return null
}

/** How far the row is from resting on the card nearest to where it would stop. */
function toSnap(row: HTMLElement, ahead: number): number {
  const style = getComputedStyle(row)
  const box = row.getBoundingClientRect()
  const rtl = style.direction === 'rtl'
  const pad = parseFloat(style.scrollPaddingInlineStart) || 0
  let best: number | null = null
  for (const card of row.children) {
    const [align] = getComputedStyle(card).scrollSnapAlign.split(' ').slice(-1)
    if (!align || align === 'none') continue
    const at = card.getBoundingClientRect()
    const off = align === 'center' ? at.left + at.width / 2 - (box.left + box.width / 2) : rtl ? at.right - (box.right - pad) : at.left - (box.left + pad)
    if (best === null || Math.abs(off - ahead) < Math.abs(best - ahead)) best = off
  }
  return best ?? ahead
}

/**
 * A mouse swipes every sideways list the way a finger does: press, pull, let go. Mounted once for the
 * whole site. Touch and trackpads keep their own scrolling.
 */
export function DragScroll() {
  useEffect(() => {
    let stop: (() => void) | null = null
    let restore: (() => void) | null = null
    let hinted: HTMLElement | null = null

    const over = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || stop) return
      const row = rowAt(event.target)
      if (row === hinted) return
      if (hinted) delete hinted.dataset.grab
      if (row) row.dataset.grab = ''
      hinted = row
    }

    const down = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || event.button !== 0) return
      const row = rowAt(event.target)
      if (!row) return
      const from = { x: event.clientX, y: event.clientY, left: row.scrollLeft }
      let pulled = false
      let last = { x: event.clientX, at: event.timeStamp }
      let speed = 0

      const move = (now: PointerEvent) => {
        const dx = now.clientX - from.x
        if (!pulled) {
          if (Math.abs(dx) < SLOP || Math.abs(dx) < Math.abs(now.clientY - from.y)) return
          pulled = true
          restore?.()
          row.dataset.grab = 'on'
          row.style.scrollSnapType = 'none'
          row.style.scrollBehavior = 'auto'
          window.getSelection()?.removeAllRanges()
        }
        const passed = now.timeStamp - last.at
        if (passed > 0) speed = 0.6 * ((now.clientX - last.x) / passed) + 0.4 * speed
        last = { x: now.clientX, at: now.timeStamp }
        row.scrollLeft = from.left - dx
      }
      const keep = (drag: Event) => drag.preventDefault()
      const up = (now: PointerEvent) => {
        stop?.()
        if (!pulled) return
        row.dataset.grab = ''
        // The button under the mouse was pulled, not pressed.
        const swallow = (click: Event) => {
          click.preventDefault()
          click.stopPropagation()
        }
        window.addEventListener('click', swallow, { capture: true, once: true })
        window.setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0)

        const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        const ahead = now.timeStamp - last.at > 80 ? 0 : -speed * 160
        row.scrollBy({ left: toSnap(row, ahead), behavior: calm ? 'auto' : 'smooth' })
        // Snapping comes back once the row is at rest on a card, so that it does not jump.
        const timer = window.setTimeout(() => restore?.(), 600)
        restore = () => {
          window.clearTimeout(timer)
          row.style.scrollSnapType = ''
          row.style.scrollBehavior = ''
          restore = null
        }
        row.dispatchEvent(new CustomEvent(DRAG_END))
      }
      stop = () => {
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', up)
        window.removeEventListener('pointercancel', up)
        window.removeEventListener('dragstart', keep)
        stop = null
      }
      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', up)
      window.addEventListener('pointercancel', up)
      window.addEventListener('dragstart', keep)
    }

    document.addEventListener('pointerover', over, { passive: true })
    document.addEventListener('pointerdown', down)
    return () => {
      document.removeEventListener('pointerover', over)
      document.removeEventListener('pointerdown', down)
      stop?.()
      restore?.()
    }
  }, [])
  return null
}
