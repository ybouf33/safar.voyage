'use client'

import { useEffect, useRef, useState, type RefObject } from 'react'

/** Scroll motion for the landing page. One loop for every scene; it sleeps when nothing moves. */

export const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value))
/** Where p stands between a and b, from 0 to 1. */
export const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a))
export const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
/** Starts and stops softly without rushing the middle: for moves tied to the scroll. */
export const glide = (t: number) => t * t * (3 - 2 * t)
export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)
/** Arrives a little past its place, then settles. */
export const settle = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -9 * t) * Math.cos(t * 7.2))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t

type Scene = {
  el: HTMLElement
  /** The pinned stage inside el; null when el simply scrolls past. */
  pin: HTMLElement | null
  draw: (p: number) => void
  at: number
  shown: number
}

const scenes = new Set<Scene>()
let frame = 0
let before = 0

function progress(scene: Scene, vh: number): number | null {
  const rect = scene.el.getBoundingClientRect()
  if (rect.bottom < -vh * 0.25 || rect.top > vh * 1.25) return null
  if (scene.pin) return clamp(-rect.top / Math.max(1, rect.height - scene.pin.offsetHeight))
  // Passing by: 0 when its top edge enters at the bottom, 1 when its bottom edge has left.
  return clamp((vh - rect.top) / (vh + rect.height))
}

function tick(now: number) {
  const dt = Math.min(64, Math.max(1, now - before))
  before = now
  const vh = window.innerHeight
  const follow = 1 - Math.pow(0.86, dt / 16.7)
  // Read every position first, then write: mixing the two makes the browser lay out again and again.
  const wanted: [Scene, number][] = []
  for (const scene of scenes) {
    const p = progress(scene, vh)
    if (p !== null) wanted.push([scene, p])
  }
  let moving = false
  for (const [scene, p] of wanted) {
    if (scene.shown < 0) scene.at = p
    scene.at += (p - scene.at) * follow
    if (Math.abs(p - scene.at) < 0.0002) scene.at = p
    else moving = true
    if (scene.at !== scene.shown) {
      scene.shown = scene.at
      scene.draw(scene.at)
    }
  }
  frame = moving ? requestAnimationFrame(tick) : 0
}

function wake() {
  if (frame) return
  before = performance.now()
  frame = requestAnimationFrame(tick)
}

function register(scene: Scene) {
  if (scenes.size === 0) {
    window.addEventListener('scroll', wake, { passive: true })
    window.addEventListener('resize', wake)
  }
  scenes.add(scene)
  wake()
  return () => {
    scenes.delete(scene)
    if (scenes.size === 0) {
      window.removeEventListener('scroll', wake)
      window.removeEventListener('resize', wake)
    }
  }
}

/**
 * Calls draw with the section's smoothed scroll progress. With a pin, 0 is the moment the stage
 * sticks and 1 the moment it lets go. Does nothing when the visitor asked for less motion: the
 * stylesheet lays those sections out as plain content.
 */
export function useScene(
  el: RefObject<HTMLElement | null>,
  pin: RefObject<HTMLElement | null> | null,
  draw: (p: number) => void,
) {
  const latest = useRef(draw)
  latest.current = draw
  const still = useStill()
  useEffect(() => {
    if (still || !el.current) return
    return register({
      el: el.current,
      pin: pin?.current ?? null,
      draw: (p) => latest.current(p),
      at: 0,
      shown: -1,
    })
  }, [el, pin, still])
}

/** How long his own scrolling must be over before the page scrolls by itself. */
const QUIET_MS = 320
const HANDS = ['wheel', 'touchstart', 'touchmove', 'pointerdown', 'keydown'] as const

/**
 * Scrolls a pinned section by itself, in `seconds` from end to end, once he has arrived from above and
 * let go. The first wheel, touch, key or click gives the page back to him, and it stays his until he
 * has gone back above the section. Never runs for a visitor who asked for less motion.
 */
export function useAutoScroll(el: RefObject<HTMLElement | null>, pin: RefObject<HTMLElement | null>, seconds: number) {
  const still = useStill()
  useEffect(() => {
    const node = el.current
    const stage = pin.current
    if (still || !node || !stage || seconds <= 0) return
    let armed = true
    let run = 0
    let wait = 0
    let held = false
    let from = window.scrollY
    let down = false

    const stop = () => {
      cancelAnimationFrame(run)
      run = 0
    }
    const play = () => {
      const { top, height } = node.getBoundingClientRect()
      const length = height - stage.offsetHeight
      // Arriving, or in its first third: further in, he is already moving through it himself.
      if (!armed || run || held || !down || length <= 0 || top > window.innerHeight * 0.3 || -top > length * 0.34) return
      armed = false
      const end = Math.round(window.scrollY + top + length)
      const speed = length / (seconds * 1000)
      const soft = window.innerHeight * 0.2
      let at = window.scrollY
      let before = performance.now()
      let age = 0
      const step = (now: number) => {
        // Something else moved the page: the scrollbar, a link, a menu that locks it.
        if (Math.abs(window.scrollY - at) > 4) return stop()
        const dt = Math.min(50, Math.max(0, now - before))
        before = now
        age += dt
        at = Math.min(end, at + speed * dt * Math.min(1, age / 700) * Math.max(0.2, Math.min(1, (end - at) / soft)))
        window.scrollTo({ top: at, behavior: 'instant' })
        run = at < end ? requestAnimationFrame(step) : 0
      }
      run = requestAnimationFrame(step)
    }
    const later = () => {
      window.clearTimeout(wait)
      wait = window.setTimeout(play, QUIET_MS)
    }
    const moved = () => {
      const y = window.scrollY
      if (y !== from) down = y > from
      from = y
      if (run) return
      if (node.getBoundingClientRect().top > window.innerHeight * 0.6) armed = true
      if (armed) later()
    }
    const taken = (event: Event) => {
      if (event.type === 'touchstart') held = true
      if (run) stop()
      else if (armed) later()
    }
    const released = (event: TouchEvent) => {
      held = event.touches.length > 0
      if (armed) later()
    }
    window.addEventListener('scroll', moved, { passive: true })
    for (const name of HANDS) window.addEventListener(name, taken, { passive: true })
    window.addEventListener('touchend', released, { passive: true })
    window.addEventListener('touchcancel', released, { passive: true })
    return () => {
      stop()
      window.clearTimeout(wait)
      window.removeEventListener('scroll', moved)
      for (const name of HANDS) window.removeEventListener(name, taken)
      window.removeEventListener('touchend', released)
      window.removeEventListener('touchcancel', released)
    }
  }, [el, pin, seconds, still])
}

/** True when the visitor prefers reduced motion. False on the server and on the first render. */
export function useStill(): boolean {
  const [still, setStill] = useState(false)
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setStill(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return still
}

/** Writes CSS variables, skipping the ones that have not changed. */
export function painter(el: RefObject<HTMLElement | null>) {
  const last = new Map<string, string>()
  return (values: Record<string, number | string>) => {
    const node = el.current
    if (!node) return
    for (const key in values) {
      const value = values[key]!
      const text = typeof value === 'number' ? value.toFixed(4) : value
      if (last.get(key) === text) continue
      last.set(key, text)
      node.style.setProperty(key, text)
    }
  }
}

/** One painter per mounted section. */
export function usePainter(el: RefObject<HTMLElement | null>) {
  const paint = useRef<ReturnType<typeof painter> | null>(null)
  paint.current ??= painter(el)
  return paint.current
}

/**
 * Shows [data-in] elements the first time they are reached. Everything is visible until the
 * script arms it, and after a language change the rebuilt elements are picked up again.
 */
export function useReveal(root: RefObject<HTMLElement | null>, key: string) {
  useEffect(() => {
    const node = root.current
    if (!node) return
    const items = [...node.querySelectorAll<HTMLElement>('[data-in]')]
    if (items.length === 0) return
    const show = (el: HTMLElement) => el.classList.add('is-in')
    // Less motion, or no observer: everything is simply there.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || typeof IntersectionObserver === 'undefined') {
      items.forEach(show)
      return
    }
    // What is already on screen stays as it is; only what is still below gets an entrance.
    const waiting = new Set<HTMLElement>()
    for (const el of items) {
      if (el.getBoundingClientRect().top < window.innerHeight) show(el)
      else waiting.add(el)
    }
    node.classList.add('is-armed')
    // Shown the moment any part of it is in view, so the last element on the page is never left
    // hidden for want of another scroll.
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        const el = entry.target as HTMLElement
        show(el)
        waiting.delete(el)
        observer.unobserve(el)
      }
      if (waiting.size === 0) observer.disconnect()
    })
    waiting.forEach((el) => observer.observe(el))
    // A jump, a zoom or a rebuilt list can move things without a scroll event.
    const sweep = () => {
      for (const el of [...waiting]) {
        const rect = el.getBoundingClientRect()
        if (rect.top < window.innerHeight && rect.bottom > 0) {
          show(el)
          waiting.delete(el)
          observer.unobserve(el)
        }
      }
      if (waiting.size === 0) window.clearInterval(timer)
    }
    const timer = window.setInterval(sweep, 500)
    return () => {
      window.clearInterval(timer)
      observer.disconnect()
    }
  }, [root, key])
}
