'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Globe } from 'lucide-react'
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
export function DashLanguageSwitch({
  tone = 'light',
  className,
}: {
  tone?: 'light' | 'dark' | 'partner' | 'glass'
  className?: string
}) {
  const { locale, locales, setLocale, t } = useDash()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  // Close on a click outside or on Escape.
  useEffect(() => {
    if (!open) return
    const onDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const trigger =
    tone === 'glass'
      ? 'border-white/35 bg-white/15 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_10px_24px_-14px_rgba(0,0,0,0.6)] backdrop-blur-xl hover:bg-white/25'
      : tone === 'partner'
        ? 'border-partner-line bg-partner-surface text-partner-ink hover:border-partner-brand/40'
        : tone === 'dark'
          ? 'border-white/15 bg-white/[0.04] text-sneat-ink hover:bg-white/[0.08]'
          : 'border-dash-line bg-white text-dash-ink hover:border-dash-atlas/40'

  return (
    <div ref={rootRef} className={cn('relative inline-block', className)}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${t('common.language')}: ${LOCALE_NAME[locale]}`}
        className={cn(
          'inline-flex h-10 items-center gap-2 rounded-full border ps-2 pe-3 text-[12.5px] font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f97316]/50 active:scale-[0.97]',
          trigger,
        )}
      >
        <span
          className={cn(
            'flex h-7 w-7 items-center justify-center rounded-full',
            tone === 'glass' ? 'bg-white/20' : 'bg-gradient-to-b from-[#fb923c] to-[#ea580c] text-white',
          )}
          aria-hidden="true"
        >
          <Globe className="h-3.5 w-3.5" />
        </span>
        <span className="tracking-wide">{LOCALE_SHORT[locale]}</span>
        <ChevronDown className={cn('h-3.5 w-3.5 opacity-70 transition-transform duration-300', open && 'rotate-180')} aria-hidden="true" />
      </button>

      <div
        role="listbox"
        aria-label={t('common.language')}
        className={cn(
          'absolute end-0 top-[calc(100%+8px)] z-50 w-[200px] origin-top-right overflow-hidden rounded-[18px] border border-[#f3e7de] bg-white/95 p-1.5 shadow-[0_24px_50px_-22px_rgba(30,33,57,0.55)] backdrop-blur-xl transition-all duration-200 rtl:origin-top-left',
          open ? 'pointer-events-auto translate-y-0 scale-100 opacity-100' : 'pointer-events-none -translate-y-1 scale-95 opacity-0',
        )}
      >
        {locales.map((code) => {
          const active = locale === code
          return (
            <button
              key={code}
              type="button"
              role="option"
              aria-selected={active}
              tabIndex={open ? 0 : -1}
              onClick={() => {
                setLocale(code)
                setOpen(false)
              }}
              className={cn(
                'flex w-full items-center gap-3 rounded-[12px] px-2.5 py-2 text-start transition-colors',
                active ? 'bg-[#fff1e6]' : 'hover:bg-[#fdf6f0]',
              )}
            >
              <span
                className={cn(
                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-[11px] font-extrabold tracking-wide',
                  active ? 'bg-gradient-to-b from-[#fb923c] to-[#ea580c] text-white' : 'bg-[#f6efe8] text-[#5f6673]',
                )}
              >
                {LOCALE_SHORT[code]}
              </span>
              <span className={cn('flex-1 text-[13.5px] font-semibold', active ? 'text-[#c2410c]' : 'text-[#1e2139]')}>{LOCALE_NAME[code]}</span>
              {active && <Check className="h-4 w-4 text-[#ea580c]" aria-hidden="true" />}
            </button>
          )
        })}
      </div>
    </div>
  )
}
