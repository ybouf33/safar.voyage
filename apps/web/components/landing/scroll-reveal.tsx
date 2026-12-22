'use client'

import { useEffect } from 'react'

const REVEAL_SELECTOR = '[data-reveal]'

/**
 * Scroll-reveal driver for every `.landing-page` surface (home, planner,
 * footer pages). Elements marked `data-reveal` start hidden in CSS; this
 * controller adds `data-revealed="true"` as soon as any part of an element
 * enters the viewport (running its entrance animation) and removes it once the
 * element has fully left, so the transition replays when the visitor scrolls
 * back. A MutationObserver picks up content mounted later (locale switches,
 * route changes inside a shared layout, conditional content).
 *
 * The check is a rAF-throttled viewport pass rather than an
 * IntersectionObserver: IO only fires when crossing its thresholds, so an
 * element peeking into the viewport below the threshold stayed invisible until
 * the visitor scrolled further. A pass on every frame after a scroll reveals
 * anything on screen right away.
 */
export function ScrollReveal() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('.landing-page')
    if (!root) return

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return
    }

    // Only now does CSS hide the unrevealed elements. Until this runs, everything
    // is visible, so the first paint shows the page rather than an empty gradient.
    root.setAttribute('data-reveal-armed', 'true')

    const tracked = new Set<Element>()
    const revealed = new Set<Element>()

    const isFixed = (node: Element) => getComputedStyle(node).position === 'fixed'

    const reveal = (node: Element) => {
      if (revealed.has(node)) return
      // Coming back from below (scrolling up): enter from above instead.
      const rect = node.getBoundingClientRect()
      if (rect.bottom < window.innerHeight * 0.5) node.setAttribute('data-reveal-from', 'top')
      else node.removeAttribute('data-reveal-from')
      node.setAttribute('data-revealed', 'true')
      revealed.add(node)
    }

    const hide = (node: Element) => {
      if (!revealed.has(node)) return
      node.removeAttribute('data-revealed')
      revealed.delete(node)
    }

    const inViewport = (node: Element) => {
      const rect = node.getBoundingClientRect()
      return (
        rect.width > 0 &&
        rect.height > 0 &&
        // A little inside the viewport, so the entrance is seen, not run off-screen.
        rect.bottom > Math.min(48, rect.height * 0.25) &&
        rect.top < window.innerHeight - Math.min(72, rect.height * 0.25) &&
        rect.right > 0 &&
        rect.left < window.innerWidth
      )
    }

    // Hide only once fully off screen, so nothing flickers at the edges.
    const nearViewport = (node: Element) => {
      const rect = node.getBoundingClientRect()
      return rect.bottom > 0 && rect.top < window.innerHeight
    }

    let frame = 0
    const sync = () => {
      frame = 0
      tracked.forEach((node) => {
        if (!node.isConnected) {
          tracked.delete(node)
          revealed.delete(node)
          return
        }
        if (inViewport(node)) reveal(node)
        // Fixed elements (the nav bar) cannot scroll away, so they never hide again.
        else if (!isFixed(node) && !nearViewport(node)) hide(node)
      })
    }
    const queueSync = () => {
      if (!frame) frame = window.requestAnimationFrame(sync)
    }

    window.addEventListener('scroll', queueSync, { passive: true })
    window.addEventListener('resize', queueSync)
    window.addEventListener('load', queueSync)

    const observe = (node: Element) => {
      if (tracked.has(node)) return
      tracked.add(node)
      // Auto-stagger siblings (cards in a grid) unless a delay is set inline.
      if (node instanceof HTMLElement && !node.style.getPropertyValue('--reveal-delay') && node.parentElement) {
        const peers = Array.from(node.parentElement.children).filter((el) => el.hasAttribute('data-reveal'))
        const index = peers.indexOf(node)
        if (peers.length > 1 && index > 0) node.style.setProperty('--reveal-delay', `${Math.min(index, 6) * 90}ms`)
      }
      // Anything already on screen reveals in the same frame the observer mounts.
      if (inViewport(node)) reveal(node)
    }

    const unobserve = (node: Element) => {
      tracked.delete(node)
      revealed.delete(node)
    }

    const scan = (scope: ParentNode) => {
      if (scope instanceof Element && scope.matches(REVEAL_SELECTOR)) observe(scope)
      scope.querySelectorAll?.(REVEAL_SELECTOR).forEach(observe)
    }

    scan(root)
    // Catch layout shifts after mount (fonts, images, late content).
    queueSync()

    const mutations = new MutationObserver((records) => {
      for (const record of records) {
        record.addedNodes.forEach((node) => {
          if (!(node instanceof Element) || !root.contains(node)) return
          scan(node)
        })
        record.removedNodes.forEach((node) => {
          if (!(node instanceof Element)) return
          if (node.matches(REVEAL_SELECTOR)) unobserve(node)
          node.querySelectorAll(REVEAL_SELECTOR).forEach(unobserve)
        })
      }
    })
    mutations.observe(root, { childList: true, subtree: true })

    return () => {
      mutations.disconnect()
      window.removeEventListener('scroll', queueSync)
      window.removeEventListener('resize', queueSync)
      window.removeEventListener('load', queueSync)
      if (frame) window.cancelAnimationFrame(frame)
      tracked.clear()
      revealed.clear()
      // Disarmed on unmount, so the elements are visible again rather than stuck hidden.
      root.removeAttribute('data-reveal-armed')
    }
  }, [])

  return null
}
