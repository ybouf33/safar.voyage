'use client'

import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Globe } from 'lucide-react'
import { CurrencyList } from '@/components/currency/currency-list'
import { CURRENCY_WORDS } from '@/components/currency/words'
import { useCurrency } from '@/lib/currency'
import { cn } from '@/lib/utils'
import { LOCALES, LOCALE_NAME, LOCALE_SHORT } from './dictionary'
import { useLanguage } from './language'

export function LanguageSwitch({
  tone = 'onLight',
  className,
}: {
  tone?: 'onLight' | 'onDark' | 'onGlass'
  className?: string
}) {
  const { locale, setLocale, t } = useLanguage()

  return (
    <div
      role="group"
      aria-label={t.nav.language}
      className={cn(
        'inline-flex items-center gap-0.5 rounded-full border p-0.5 transition-colors duration-300',
        tone === 'onLight'
          ? 'border-safar-line bg-white/70'
          : tone === 'onGlass'
            ? 'border-white/25 bg-white/15 backdrop-blur-md'
            : 'border-white/20 bg-white/[0.08] backdrop-blur-md',
        className,
      )}
    >
      {LOCALES.map((code) => {
        const active = locale === code
        return (
          <button
            key={code}
            type="button"
            onClick={() => setLocale(code)}
            aria-pressed={active}
            aria-label={LOCALE_NAME[code]}
            className={cn(
              'inline-flex min-h-[2.75rem] min-w-[2.75rem] items-center justify-center rounded-full px-2.5 py-1 text-[12px] font-semibold tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80',
              active
                ? tone === 'onGlass'
                  ? 'bg-[#223C59] text-white shadow-sm'
                  : tone === 'onDark'
                    ? 'bg-[#F59C54] text-[#2B1710] shadow-sm'
                    : 'bg-safar-clay text-white'
                : tone === 'onLight'
                  ? 'text-safar-ink/60 hover:text-safar-ink'
                  : 'text-white/85 hover:text-white',
            )}
          >
            {LOCALE_SHORT[code]}
          </button>
        )
      })}
    </div>
  )
}

/** Liquid-glass language dropdown for the navigation bar. */
export function LanguageDropdown({ tone = 'onLight', className }: { tone?: 'onLight' | 'onGlass'; className?: string }) {
  const { locale, setLocale, t } = useLanguage()
  const { currency } = useCurrency()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const lensRef = useRef<HTMLSpanElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  // Glass lens glides to the hovered row; rests on the current language.
  function moveLens(row: HTMLElement | null) {
    const lens = lensRef.current
    const list = listRef.current
    const target = row ?? list?.querySelector<HTMLElement>('[aria-selected="true"]') ?? null
    if (!lens || !list || !target) return
    // Measured against the list (rows are animated, so offsetTop is unreliable).
    const top = target.getBoundingClientRect().top - list.getBoundingClientRect().top - list.clientTop
    lens.style.height = `${target.offsetHeight}px`
    lens.style.transform = `translate3d(0, ${top}px, 0)`
    lens.style.opacity = '1'
  }

  useEffect(() => {
    if (open) moveLens(null)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false)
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

  return (
    <div ref={ref} className={cn('relative', className)}>
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={`${CURRENCY_WORDS[locale].both}: ${LOCALE_NAME[locale]}, ${currency}`}
        onClick={() => setOpen((v) => !v)}
        className={cn('lg-chip lg-press inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold', tone === 'onGlass' ? 'lg-chip--dark text-white' : 'lg-chip--light text-safar-ink')}
      >
        <Globe className="h-4 w-4 opacity-80" aria-hidden="true" />
        <span className="whitespace-nowrap">{LOCALE_SHORT[locale]}<span className="lg-cur"> · {currency}</span></span>
        <ChevronDown className={cn('h-3.5 w-3.5 opacity-70 transition-transform duration-300', open && 'rotate-180')} aria-hidden="true" />
      </button>
      {open && (
        <div className="lg-drop absolute end-0 top-[calc(100%+8px)] z-50 w-[15.5rem] rounded-2xl p-1.5">
        <ul ref={listRef} role="listbox" aria-label={t.nav.language} onPointerLeave={() => moveLens(null)} className="relative">
          <span ref={lensRef} className="lg-drop-lens" aria-hidden="true" />
          {LOCALES.map((code, index) => {
            const active = locale === code
            return (
              <li key={code} role="none" style={{ animationDelay: `${index * 45}ms` }} className="lg-drop-item">
                <button
                  type="button"
                  role="option"
                  onPointerEnter={(e) => moveLens(e.currentTarget)}
                  onFocus={(e) => moveLens(e.currentTarget)}
                  aria-selected={active}
                  onClick={() => {
                    setLocale(code)
                    setOpen(false)
                  }}
                  className={cn('lg-press relative z-[1] flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start text-sm transition-[scale,color]', active && 'font-semibold')}
                >
                  <span className={cn('flex h-7 w-7 items-center justify-center rounded-full text-[12px] font-bold', active ? 'bg-safar-clay text-white' : 'bg-[#1e2139]/[0.07] text-[#1e2139]')}>
                    {LOCALE_SHORT[code]}
                  </span>
                  <span className="flex-1">{LOCALE_NAME[code]}</span>
                  {active ? <Check className="h-4 w-4 text-safar-clay" aria-hidden="true" /> : null}
                </button>
              </li>
            )
          })}
        </ul>
        <CurrencyList locale={locale} />
        </div>
      )}
    </div>
  )
}