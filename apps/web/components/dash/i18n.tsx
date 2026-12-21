'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { usePathname } from 'next/navigation'
import type { Unit } from '@safar/shared'
import { isLocale, LOCALES, LOCALE_NAME, LOCALE_SHORT, type Locale } from '@/components/landing/dictionary'
import { fill, formatDate, formatDateTime, formatMoney } from '@/components/landing/format'
import { savePref, syncTripLocale } from '@/lib/prefs'
import { cn } from '@/lib/utils'
import { dashDictionaries, type DashDictionary, type DashKey } from './dict'

// Same key as the landing page so the language choice is shared across the whole site.
const STORAGE_KEY = 'safar-locale'

/** The admin and partner areas are not offered in Spanish: they show English instead. */
const STAFF_AREA = /^\/(admin|partner|invite|login\/(admin|partner)|register\/partner)(\/|$)/
const STAFF_LOCALES: readonly Locale[] = LOCALES.filter((code) => code !== 'es')

type DashContextValue = {
  locale: Locale
  /** Languages offered on this page. */
  locales: readonly Locale[]
  dir: 'ltr' | 'rtl'
  setLocale: (next: Locale) => void
  t: (key: DashKey, vars?: Record<string, string | number>) => string
  money: (cents: number) => string
  /** Formats a YYYY-MM-DD date or an ISO timestamp as a date. */
  date: (value: string) => string
  dateTime: (iso: string) => string
  /** "3 nights" in the active language. */
  unit: (unit: Unit, count: number) => string
}

const DashContext = createContext<DashContextValue | null>(null)

export function DashLanguageProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const locales = STAFF_AREA.test(pathname ?? '') ? STAFF_LOCALES : LOCALES
  const [chosen, setLocaleState] = useState<Locale>('en')
  const locale = locales.includes(chosen) ? chosen : 'en'

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY)
      if (isLocale(saved)) {
        setLocaleState(saved)
      } else {
        // First visit from a /fr-style link: the proxy stored the language in a cookie.
        const fromCookie = document.cookie
          .split('; ')
          .find((row) => row.startsWith(`${STORAGE_KEY}=`))
          ?.slice(STORAGE_KEY.length + 1) ?? null
        if (isLocale(fromCookie)) {
          setLocaleState(fromCookie)
          try {
            savePref(STORAGE_KEY, fromCookie)
          } catch {
            // Ignore storage failures.
          }
        }
      }
    } catch {
      // Storage can be blocked; the dashboard still works in English.
    }
    // Changed in another tab, or loaded from the account after sign-in.
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY && isLocale(event.newValue)) setLocaleState(event.newValue)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  useEffect(() => {
    document.documentElement.lang = locale
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr'
  }, [locale])

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next)
    try {
      savePref(STORAGE_KEY, next)
      syncTripLocale(next)
    } catch {
      // Ignore storage failures.
    }
  }, [])

  const value = useMemo<DashContextValue>(() => {
    const dict: DashDictionary = dashDictionaries[locale]
    const t = (key: DashKey, vars?: Record<string, string | number>) => {
      const template = dict[key] ?? key
      return vars ? fill(template, vars) : template
    }
    return {
      locale,
      locales,
      dir: locale === 'ar' ? 'rtl' : 'ltr',
      setLocale,
      t,
      money: (cents: number) => formatMoney(cents, locale),
      date: (input: string) =>
        /^\d{4}-\d{2}-\d{2}$/.test(input) ? formatDate(input, locale) : formatDateTime(input, locale).split(',')[0] ?? input,
      dateTime: (iso: string) => formatDateTime(iso, locale),
      unit: (unit: Unit, count: number) =>
        `${count} ${t(`unit.${unit}.${count === 1 ? 'one' : 'other'}` as DashKey)}`,
    }
  }, [locale, locales, setLocale])

  return <DashContext.Provider value={value}>{children}</DashContext.Provider>
}

export function useDash(): DashContextValue {
  const value = useContext(DashContext)
  if (!value) throw new Error('useDash must be used inside DashLanguageProvider')
  return value
}

/** Language switch. `tone="dark"` is used on the dark admin chrome, `tone="partner"` on the partner workspace. */
export function DashLanguageSwitch({ tone = 'light', className }: { tone?: 'light' | 'dark' | 'partner'; className?: string }) {
  const { locale, locales, setLocale, t } = useDash()

  return (
    <div
      role="group"
      aria-label={t('common.language')}
      className={cn(
        'inline-flex items-center rounded-full border p-0.5',
        tone === 'light'
          ? 'border-dash-line bg-white'
          : tone === 'partner'
            ? 'border-partner-line bg-partner-surface'
            : 'border-white/15 bg-white/[0.04]',
        className,
      )}
    >
      {locales.map((code) => {
        const active = locale === code
        return (
          <button
            key={code}
            type="button"
            onClick={() => setLocale(code)}
            aria-pressed={active}
            aria-label={LOCALE_NAME[code]}
            className={cn(
              'rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2',
              tone === 'light'
                ? active
                  ? 'bg-dash-atlas text-white focus-visible:ring-dash-atlas/40'
                  : 'text-dash-muted hover:text-dash-ink focus-visible:ring-dash-atlas/40'
                : tone === 'partner'
                  ? active
                    ? 'bg-partner-ink text-white focus-visible:ring-partner-brand/30'
                    : 'text-partner-muted hover:text-partner-ink focus-visible:ring-partner-brand/30'
                  : active
                    ? 'bg-sneat-teal text-white focus-visible:ring-sneat-teal/50'
                    : 'text-sneat-muted hover:text-sneat-ink focus-visible:ring-sneat-teal/50',
            )}
          >
            {LOCALE_SHORT[code]}
          </button>
        )
      })}
    </div>
  )
}
