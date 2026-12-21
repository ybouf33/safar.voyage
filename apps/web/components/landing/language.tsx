'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { syncAccountLocale, syncTripLocale } from '@/lib/prefs'
import { dictionaries, isLocale, type Dictionary, type Locale } from './dictionary'

const STORAGE_KEY = 'safar-locale'

type LanguageContextValue = {
  locale: Locale
  t: Dictionary
  dir: 'ltr' | 'rtl'
  setLocale: (next: Locale) => void
}

const LanguageContext = createContext<LanguageContextValue | null>(null)

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>('en')

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY)
      if (isLocale(saved)) {
        setLocaleState(saved)
        return
      }
    } catch {
      // Storage can be blocked; fall through to the cookie / English.
    }
    // First visit from a /fr-style link: the proxy stored the language in a cookie.
    const fromCookie = document.cookie
      .split('; ')
      .find((row) => row.startsWith(`${STORAGE_KEY}=`))
      ?.slice(STORAGE_KEY.length + 1) ?? null
    if (isLocale(fromCookie)) {
      setLocaleState(fromCookie)
      try {
        window.localStorage.setItem(STORAGE_KEY, fromCookie)
      } catch {
        // Ignore storage failures.
      }
    }
  }, [])

  useEffect(() => {
    document.documentElement.lang = locale
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr'
  }, [locale])

  // Remember where the visitor last clicked: the new language spreads from there.
  const origin = useRef({ x: 0, y: 0 })
  useEffect(() => {
    const onDown = (event: PointerEvent) => {
      origin.current = { x: event.clientX, y: event.clientY }
    }
    window.addEventListener('pointerdown', onDown, { capture: true, passive: true })
    return () => window.removeEventListener('pointerdown', onDown, { capture: true })
  }, [])

  const setLocale = useCallback((next: Locale) => {
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (doc.startViewTransition && !reduce && next !== document.documentElement.lang) {
      const { x, y } = origin.current
      const root = document.documentElement
      root.style.setProperty('--lang-x', `${x || window.innerWidth / 2}px`)
      root.style.setProperty('--lang-y', `${y || 40}px`)
      root.classList.add('lang-switching')
      const transition = doc.startViewTransition(() => {
        flushSync(() => setLocaleState(next))
        root.lang = next
        root.dir = next === 'ar' ? 'rtl' : 'ltr'
      }) as { finished: Promise<void>; ready: Promise<void> }
      // If the browser skips the animation, the language still changes.
      transition.ready.catch(() => undefined)
      transition.finished.catch(() => undefined).finally(() => root.classList.remove('lang-switching'))
    } else {
      setLocaleState(next)
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Ignore storage failures.
    }
    syncAccountLocale(next)
    syncTripLocale(next)
  }, [])

  const value = useMemo<LanguageContextValue>(
    () => ({
      locale,
      t: dictionaries[locale],
      dir: locale === 'ar' ? 'rtl' : 'ltr',
      setLocale,
    }),
    [locale, setLocale],
  )

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguage(): LanguageContextValue {
  const value = useContext(LanguageContext)
  if (!value) throw new Error('useLanguage must be used inside LanguageProvider')
  return value
}
