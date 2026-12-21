'use client'

import { useCallback } from 'react'
import { useDash } from '@/components/dash/i18n'
import { AR } from './locales/ar'
import { ES } from './locales/es'
import { FR } from './locales/fr'

/** Translations live in ./locales (one file per language). */
const DICTS: Record<string, Record<string, string>> = { fr: FR, ar: AR, es: ES }

export function translateWa(locale: string, text: string, vars?: Record<string, string | number>): string {
  let out = DICTS[locale]?.[text] ?? text
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v))
  return out
}

/** `tx('English text')` in the current admin language. */
export function useTx() {
  const { locale } = useDash()
  return useCallback((text: string, vars?: Record<string, string | number>) => translateWa(locale, text, vars), [locale])
}

/** "5 min ago" in the current language. */
export function useAgo() {
  const tx = useTx()
  return useCallback(
    (iso: string) => {
      const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
      if (s < 60) return tx('just now')
      if (s < 3600) return tx('{n} min ago', { n: Math.floor(s / 60) })
      if (s < 86400) return tx('{n} h ago', { n: Math.floor(s / 3600) })
      if (s < 86400 * 7) return tx('{n} d ago', { n: Math.floor(s / 86400) })
      return new Date(iso).toLocaleDateString()
    },
    [tx],
  )
}
