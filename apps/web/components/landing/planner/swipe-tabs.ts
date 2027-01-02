'use client'

import { useEffect, useLayoutEffect, useReducer, useRef, type MouseEvent, type PointerEvent } from 'react'

/** Less than this is a tap. */
const SLOP = 6
/** How far ahead a flick is looked at, in milliseconds. */
const FLICK_MS = 120

/**
 * Tabs that slide like the ones of iOS: the lens goes with the finger, the tab under it lights up, and
 * letting go chooses the nearest one (a flick, the one it was heading for). Taps and keys stay as they
 * are. For a row whose lens stands at `--at`; spread the result on the row.
 */
export function useSwipeTabs(count: number, at: number, onPick: (index: number) => void) {
  const row = useRef<HTMLDivElement>(null)
  const pull = useRef<{ id: number; x: number; y: number; from: number; pos: number; step: number; sign: 1 | -1; on: boolean; lastX: number; lastAt: number; speed: number } | null>(null)
  /** The click that follows a slide chooses nothing. */
  const slid = useRef(false)
  const [, redraw] = useReducer((n: number) => n + 1, 0)

  // The lens was moved by hand: every drawing puts it back on the chosen tab, whether the choice was taken or not.
  useLayoutEffect(() => {
    if (!pull.current?.on) row.current?.style.setProperty('--at', String(at))
  })
  useEffect(() => () => void (pull.current = null), [])

  const light = (index: number | null) =>
    [...(row.current?.querySelectorAll<HTMLElement>('button') ?? [])].forEach((button, i) => (i === index ? (button.dataset.over = '') : delete button.dataset.over))

  function end(event: PointerEvent, dropped: boolean) {
    const now = pull.current
    if (!now || now.id !== event.pointerId) return
    pull.current = null
    if (!now.on) return
    // A finger that rested before letting go is no flick.
    const speed = event.timeStamp - now.lastAt > 80 ? 0 : now.speed
    const next = Math.min(count - 1, Math.max(0, Math.round(now.pos + (speed * FLICK_MS) / now.step)))
    delete row.current?.dataset.sliding
    light(null)
    window.setTimeout(() => (slid.current = false), 0)
    if (dropped && next !== at) onPick(next)
    redraw()
  }

  return {
    ref: row,
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
      slid.current = false
      if (!event.isPrimary || event.button !== 0 || count < 2) return
      const step = row.current?.querySelector<HTMLElement>('button')?.offsetWidth ?? 0
      if (!step) return
      const sign = getComputedStyle(event.currentTarget).direction === 'rtl' ? -1 : 1
      pull.current = { id: event.pointerId, x: event.clientX, y: event.clientY, from: at, pos: at, step, sign, on: false, lastX: event.clientX, lastAt: event.timeStamp, speed: 0 }
    },
    onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
      const now = pull.current
      if (!now || now.id !== event.pointerId) return
      const dx = event.clientX - now.x
      if (!now.on) {
        const dy = Math.abs(event.clientY - now.y)
        if (Math.abs(dx) < SLOP && dy < SLOP) return
        // Up or down is the page being scrolled.
        if (dy > Math.abs(dx)) return void (pull.current = null)
        now.on = true
        now.x = event.clientX
        slid.current = true
        event.currentTarget.setPointerCapture(event.pointerId)
        event.currentTarget.dataset.sliding = ''
      }
      const passed = event.timeStamp - now.lastAt
      if (passed > 0) now.speed = ((event.clientX - now.lastX) * now.sign) / passed
      now.lastX = event.clientX
      now.lastAt = event.timeStamp
      now.pos = Math.min(count - 1, Math.max(0, now.from + ((event.clientX - now.x) * now.sign) / now.step))
      row.current?.style.setProperty('--at', String(now.pos))
      light(Math.round(now.pos))
    },
    onPointerUp: (event: PointerEvent<HTMLDivElement>) => end(event, true),
    onPointerCancel: (event: PointerEvent<HTMLDivElement>) => end(event, false),
    onClickCapture: (event: MouseEvent<HTMLDivElement>) => {
      if (!slid.current) return
      slid.current = false
      event.preventDefault()
      event.stopPropagation()
    },
  }
}
