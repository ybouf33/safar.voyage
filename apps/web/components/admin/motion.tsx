'use client'

import { useEffect, useRef, useState, type RefObject } from 'react'
import { cn } from '@/lib/utils'

/**
 * Scroll state for the app bar: `hidden` once the user scrolls down past the
 * top bar (it comes back on scroll up), `scrolled` once the menu bar is stuck,
 * and `progress` (0–1) for the reading bar. One rAF-throttled listener.
 */
export function useScrollChrome(topBarHeight = 64) {
  const [state, setState] = useState({ hidden: false, scrolled: false, progress: 0 })
  const last = useRef(0)
  const frame = useRef(0)

  useEffect(() => {
    const read = () => {
      frame.current = 0
      const y = window.scrollY
      const max = document.documentElement.scrollHeight - window.innerHeight
      const delta = y - last.current
      setState((prev) => {
        let hidden = prev.hidden
        if (y <= topBarHeight) hidden = false
        else if (delta > 6) hidden = true
        else if (delta < -6) hidden = false
        const next = { hidden, scrolled: y > 4, progress: max > 0 ? Math.min(1, y / max) : 0 }
        return next.hidden === prev.hidden && next.scrolled === prev.scrolled && Math.abs(next.progress - prev.progress) < 0.002
          ? prev
          : next
      })
      if (Math.abs(delta) > 6 || y <= topBarHeight) last.current = y
    }
    const onScroll = () => {
      if (!frame.current) frame.current = window.requestAnimationFrame(read)
    }
    read()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (frame.current) window.cancelAnimationFrame(frame.current)
    }
  }, [topBarHeight])

  return state
}

/**
 * Reveals every `.admin-card` inside `root` as it scrolls into view, staggering
 * cards that enter together. New cards (data loaded later) are picked up too.
 */
export function useAdminReveal(root: RefObject<HTMLElement | null>, resetKey: unknown) {
  useEffect(() => {
    const el = root.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    let batch = 0
    let batchTimer = 0
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          const card = entry.target as HTMLElement
          card.style.setProperty('--reveal-delay', `${Math.min(batch, 6) * 25}ms`)
          batch += 1
          card.classList.add('admin-in')
          io.unobserve(card)
        }
        window.clearTimeout(batchTimer)
        batchTimer = window.setTimeout(() => (batch = 0), 120)
      },
      { rootMargin: '0px 0px -6% 0px', threshold: 0.06 },
    )

    const watch = () => {
      el.querySelectorAll<HTMLElement>('.admin-card:not(.admin-in):not([data-reveal-watched])').forEach((card) => {
        card.dataset.revealWatched = '1'
        io.observe(card)
      })
    }

    el.classList.add('admin-reveal-armed')
    watch()
    const mo = new MutationObserver(watch)
    mo.observe(el, { childList: true, subtree: true })

    return () => {
      mo.disconnect()
      io.disconnect()
      window.clearTimeout(batchTimer)
      el.classList.remove('admin-reveal-armed')
      el.querySelectorAll<HTMLElement>('[data-reveal-watched]').forEach((card) => {
        delete card.dataset.revealWatched
        card.classList.remove('admin-in')
      })
    }
  }, [root, resetKey])
}

/** Click ripple for every `.admin-ripple` element (delegated, one listener). */
export function useAdminRipple() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const onDown = (event: PointerEvent) => {
      if (event.button !== 0) return
      const host = (event.target as HTMLElement | null)?.closest<HTMLElement>('.admin-ripple')
      if (!host || host.hasAttribute('disabled')) return
      const rect = host.getBoundingClientRect()
      const size = Math.max(rect.width, rect.height)
      const wave = document.createElement('span')
      wave.className = 'admin-ripple-wave'
      wave.style.width = wave.style.height = `${size}px`
      wave.style.left = `${event.clientX - rect.left - size / 2}px`
      wave.style.top = `${event.clientY - rect.top - size / 2}px`
      host.appendChild(wave)
      window.setTimeout(() => wave.remove(), 650)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [])
}

/** Floating "back to top" button that appears after scrolling a screen down. */
export function BackToTop({ visible, label }: { visible: boolean; label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      className={cn(
        'admin-ripple fixed bottom-5 start-5 z-50 flex h-11 w-11 items-center justify-center rounded-full bg-sneat-teal text-white shadow-[0_0.25rem_1rem_0_rgb(var(--admin-teal-rgb)/0.45)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-sneat-tealDark',
        visible ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-4 opacity-0',
      )}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
        <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  )
}
