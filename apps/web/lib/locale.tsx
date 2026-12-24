'use client'

import { createContext, useContext, type ReactNode } from 'react'
import { isLocale, type Locale } from '@/components/landing/dictionary'

/**
 * The language he chose, known before the first paint: it lives in a cookie, so the server already
 * writes the page in it. localStorage keeps a copy for the account settings (lib/prefs.ts).
 */
export const LOCALE_COOKIE = 'safar-locale'

const StartLocale = createContext<Locale>('en')

/** Around the whole site: the language the server read from the cookie. */
export function LocaleStart({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <StartLocale.Provider value={locale}>{children}</StartLocale.Provider>
}

/** What he chose since this page was loaded. Moving to another page does not ask the server for it again. */
let chosen: Locale | null = null

/** The language a page starts with. */
export function useStartLocale(): Locale {
  const served = useContext(StartLocale)
  return (typeof window !== 'undefined' && chosen) || served
}

/** Keeps the choice for the next page, the next visit and the server. */
export function keepLocale(next: string) {
  if (!isLocale(next)) return
  chosen = next
  document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`
}
