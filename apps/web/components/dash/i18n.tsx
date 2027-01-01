'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Globe } from 'lucide-react'
import { usePathname } from 'next/navigation'
import type { Unit } from '@safar/shared'
import { isLocale, LOCALES, LOCALE_NAME, LOCALE_SHORT, type Locale } from '@/components/landing/dictionary'
import { fill, formatDate, formatDateTime, formatMoney } from '@/components/landing/format'
import { IN_EUROS, useCurrency } from '@/lib/currency'
import { keepLocale, useStartLocale } from '@/lib/locale'
import { savePref, syncTripLocale } from '@/lib/prefs'
import { cn } from '@/lib/utils'
import { dashDictionaries, type DashDictionary, type DashKey } from './dict'
import './lang-menu.css'

// Same key as the landing page so the language choice is shared across the whole site.
const STORAGE_KEY = 'safar-locale'

/** The admin area is not offered in Spanish: it shows English instead. */
const STAFF_AREA = /^\/(admin|login\/admin)(\/|$)/
const STAFF_LOCALES: readonly Locale[] = LOCALES.filter((code) => code !== 'es')

type DashContextValue = {
  locale: Locale
  /** Languages offered on this page. */
  locales: readonly Locale[]
  dir: 'ltr' | 'rtl'
  setLocale: (next: Locale) => void
  t: (key: DashKey, vars?: Record<string, string | number>) => string
  money: (cents: number | null) => string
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
  const [chosen, setLocaleState] = useState<Locale>(useStartLocale())
  const locale = locales.includes(chosen) ? chosen : 'en'
  // The accounts of the admin are kept in euros, like its exports.
  const { exchange: his } = useCurrency()
  const exchange = locales === STAFF_LOCALES ? IN_EUROS : his

  useEffect(() => {
    // Changed in another tab, or loaded from the account after sign-in.
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY || !isLocale(event.newValue)) return
      keepLocale(event.newValue)
      setLocaleState(event.newValue)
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
    keepLocale(next)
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
      money: (cents: number | null) => formatMoney(cents, locale, exchange),
      date: (input: string) =>
        /^\d{4}-\d{2}-\d{2}$/.test(input) ? formatDate(input, locale) : formatDateTime(input, locale).split(',')[0] ?? input,
      dateTime: (iso: string) => formatDateTime(iso, locale),
      unit: (unit: Unit, count: number) =>
        `${count} ${t(`unit.${unit}.${count === 1 ? 'one' : 'other'}` as DashKey)}`,
    }
  }, [locale, locales, setLocale, exchange])

  return <DashContext.Provider value={value}>{children}</DashContext.Provider>
}

export function useDash(): DashContextValue {
  const value = useContext(DashContext)
  if (!value) throw new Error('useDash must be used inside DashLanguageProvider')
  return value
}

/** The colours the list wears: the page's own tokens, resolved where the button stands. The list is
 *  drawn in the page's layer, outside the themed box, so it cannot inherit them; a throwaway probe
 *  inside that box resolves the chain for it. */
function readSkin(button: HTMLElement): Record<string, string> {
  const host = button.parentElement ?? button
  const read = (token: string, fallback: string) => {
    const probe = document.createElement('span')
    probe.style.cssText = `position:absolute;left:-9999px;top:0;width:0;height:0;background:var(${token})`
    host.appendChild(probe)
    const value = getComputedStyle(probe).backgroundColor
    probe.remove()
    return value && value !== 'rgba(0, 0, 0, 0)' && value !== 'transparent' ? value : fallback
  }
  return {
    '--lm-surface': read('--card', '#fff'),
    '--lm-ink': read('--ink', '#1e2139'),
    '--lm-line': read('--hair', read('--line', 'rgba(30, 33, 57, 0.1)')),
    '--lm-well': read('--mist', read('--well', '#f3f4f7')),
    '--lm-accent': read('--go', '#2546d0'),
    '--lm-accent-ink': read('--go-ink', '#fff'),
  }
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
  const panelRef = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<{ top: number; left: number; width: number; skin: Record<string, string> } | null>(null)

  // The list is drawn in the page's own layer, not inside the header. A header sits in a box that
  // clips what leaves it and that the sheet is painted over, so a list opened there goes behind the
  // sheet and its edge cuts it. Placed from the button's own box, it opens over what is under it.
  const place = useCallback(() => {
    const button = rootRef.current?.querySelector('button')
    if (!button) return
    const box = button.getBoundingClientRect()
    const width = Math.min(220, window.innerWidth - 16)
    const rtl = getComputedStyle(button).direction === 'rtl'
    const left = rtl ? box.left : box.right - width
    setAt({
      top: Math.round(box.bottom + 8),
      left: Math.round(Math.max(8, Math.min(left, window.innerWidth - width - 8))),
      width: Math.round(width),
      skin: readSkin(button),
    })
  }, [])

  // Close on a click outside or on Escape, and follow the button if the page moves under it.
  useEffect(() => {
    if (!open) return
    place()
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (rootRef.current?.contains(target) || panelRef.current?.contains(target)) return
      setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    const onMove = () => place()
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', onMove)
    window.addEventListener('scroll', onMove, true)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onMove)
      window.removeEventListener('scroll', onMove, true)
    }
  }, [open, place])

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
          'inline-flex h-10 items-center gap-2 rounded-full border ps-2 pe-3 text-[12.5px] font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-safar-orange active:scale-[0.97]',
          trigger,
        )}
      >
        <span
          className={cn(
            'flex h-7 w-7 items-center justify-center rounded-full',
            tone === 'glass' ? 'bg-white/20' : 'text-white bg-safar-orange',
          )}
          aria-hidden="true"
        >
          <Globe className="h-3.5 w-3.5" />
        </span>
        <span className="tracking-wide">{LOCALE_SHORT[locale]}</span>
        <ChevronDown className={cn('h-3.5 w-3.5 opacity-70 transition-transform duration-300', open && 'rotate-180')} aria-hidden="true" />
      </button>

      {open && at
        ? createPortal(
            <div
              ref={panelRef}
              role="listbox"
              aria-label={t('common.language')}
              data-tone={tone}
              style={{ ...at.skin, top: at.top, left: at.left, width: at.width, zIndex: 2147483000 }}
              className="lang-menu"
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
              data-active={active || undefined}
              onClick={() => {
                setLocale(code)
                setOpen(false)
              }}
              className="lang-menu__row"
            >
              <span className="lang-menu__code">{LOCALE_SHORT[code]}</span>
              <span className="lang-menu__name">{LOCALE_NAME[code]}</span>
              {active && <Check className="lang-menu__tick" aria-hidden="true" />}
            </button>
          )
        })}
            </div>,
            document.body,
          )
        : null}
    </div>
  )
}
