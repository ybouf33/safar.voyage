'use client'

import { useEffect } from 'react'

const CARD = '.landing-page main article, .landing-page main li[data-reveal], .landing-page main [data-interactive]'
const MAGNET = '.landing-page a.rounded-full, .landing-page button.rounded-full, .landing-page [data-magnetic]'
const RIPPLE = '.landing-page a, .landing-page button'

/**
 * Page-wide interaction layer for the landing sections, so every card and
 * button responds to the visitor without each component wiring it up:
 * - cards: a soft spotlight follows the pointer and the card lifts slightly;
 * - pill buttons: magnetic pull toward the pointer;
 * - links and buttons: a ripple from the click point;
 * - a thin scroll-progress bar at the top of the page.
 * Pointer effects run only on devices with a fine pointer; all are off when
 * the visitor prefers reduced motion. Only CSS variables and the individual
 * `translate` property are written, so components' own transforms and hover
 * classes keep working.
 */
export function LandingInteractions() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('.landing-page')
    if (!root) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    // Scroll progress bar.
    const bar = document.createElement('div')
    bar.className = 'li-progress'
    bar.setAttribute('aria-hidden', 'true')
    root.appendChild(bar)
    let frame = 0
    const onScroll = () => {
      if (frame) return
      frame = window.requestAnimationFrame(() => {
        frame = 0
        const max = document.documentElement.scrollHeight - window.innerHeight
        bar.style.transform = `scaleX(${max > 0 ? Math.min(1, window.scrollY / max) : 0})`
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()

    if (reduce) {
      return () => {
        window.removeEventListener('scroll', onScroll)
        bar.remove()
      }
    }

    const fine = window.matchMedia('(pointer: fine)').matches
    let activeCard: HTMLElement | null = null
    let activeMagnet: HTMLElement | null = null

    const onMove = (event: PointerEvent) => {
      if (!fine || event.pointerType !== 'mouse') return
      const target = event.target as Element | null
      const card = target?.closest<HTMLElement>(CARD) ?? null
      if (card !== activeCard) {
        activeCard?.classList.remove('li-card--on')
        activeCard = card
        if (card && !card.classList.contains('li-card') && getComputedStyle(card).position === 'static') {
          card.style.position = 'relative'
        }
        card?.classList.add('li-card', 'li-card--on')
      }
      if (card) {
        const r = card.getBoundingClientRect()
        card.style.setProperty('--li-x', `${event.clientX - r.left}px`)
        card.style.setProperty('--li-y', `${event.clientY - r.top}px`)
      }

      const magnet = target?.closest<HTMLElement>(MAGNET) ?? null
      if (magnet !== activeMagnet) {
        if (activeMagnet) activeMagnet.style.translate = ''
        activeMagnet = magnet
        magnet?.classList.add('li-magnet')
      }
      if (magnet) {
        const r = magnet.getBoundingClientRect()
        const dx = (event.clientX - (r.left + r.width / 2)) / r.width
        const dy = (event.clientY - (r.top + r.height / 2)) / r.height
        magnet.style.translate = `${(dx * 8).toFixed(1)}px ${(dy * 6).toFixed(1)}px`
      }
    }
    const onLeave = () => {
      activeCard?.classList.remove('li-card--on')
      activeCard = null
      if (activeMagnet) activeMagnet.style.translate = ''
      activeMagnet = null
    }

    const onDown = (event: PointerEvent) => {
      const el = (event.target as Element | null)?.closest<HTMLElement>(RIPPLE)
      if (!el || !root.contains(el)) return
      const style = getComputedStyle(el)
      if (style.display === 'inline') return
      const r = el.getBoundingClientRect()
      const size = Math.max(r.width, r.height) * 2.2
      const wave = document.createElement('span')
      wave.className = 'li-ripple'
      wave.style.width = wave.style.height = `${size}px`
      wave.style.left = `${event.clientX - r.left - size / 2}px`
      wave.style.top = `${event.clientY - r.top - size / 2}px`
      if (style.position === 'static') el.style.position = 'relative'
      el.classList.add('li-ripple-host')
      el.appendChild(wave)
      wave.addEventListener('animationend', () => wave.remove(), { once: true })
    }

    root.addEventListener('pointermove', onMove, { passive: true })
    root.addEventListener('pointerleave', onLeave)
    root.addEventListener('pointerdown', onDown)

    return () => {
      window.removeEventListener('scroll', onScroll)
      if (frame) window.cancelAnimationFrame(frame)
      root.removeEventListener('pointermove', onMove)
      root.removeEventListener('pointerleave', onLeave)
      root.removeEventListener('pointerdown', onDown)
      onLeave()
      bar.remove()
    }
  }, [])

  return null
}
