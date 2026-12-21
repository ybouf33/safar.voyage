'use client'

import { useEffect } from 'react'

/**
 * Publishes the part of the screen you can actually see as two CSS variables.
 *
 * On a phone the layout viewport does not change when the on-screen keyboard opens: the
 * page keeps its height and the keyboard is drawn over the bottom of it, so anything
 * anchored to the bottom of the page (the step sheet, the city sheet) disappears behind
 * the keys. window.visualViewport is the only place a phone reports the real visible
 * area, so the layout follows --vv-height and --vv-top instead of 100dvh. Browsers
 * without it fall back to the window size, which is what the page used before.
 */
export function useVisualViewport() {
  useEffect(() => {
    const root = document.documentElement
    const viewport = window.visualViewport

    const apply = () => {
      const height = viewport ? viewport.height : window.innerHeight
      const top = viewport ? viewport.offsetTop : 0
      root.style.setProperty('--vv-height', `${Math.round(height)}px`)
      root.style.setProperty('--vv-top', `${Math.round(top)}px`)
    }

    apply()
    // The keyboard opening and closing is a resize of the visual viewport, and iOS also
    // scrolls it, so both events move the visible area.
    viewport?.addEventListener('resize', apply)
    viewport?.addEventListener('scroll', apply)
    window.addEventListener('resize', apply)
    window.addEventListener('orientationchange', apply)

    return () => {
      viewport?.removeEventListener('resize', apply)
      viewport?.removeEventListener('scroll', apply)
      window.removeEventListener('resize', apply)
      window.removeEventListener('orientationchange', apply)
    }
  }, [])
}
