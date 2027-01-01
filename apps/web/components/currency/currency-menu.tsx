'use client'

import { useEffect, useRef, useState } from 'react'
import { useDash } from '@/components/dash/i18n'
import { useCurrency } from '@/lib/currency'
import { CurrencyList } from './currency-list'
import { currencyName, CURRENCY_WORDS } from './words'

/** The currency of the prices, beside the language in the bar of the dashboards. */
export function CurrencyMenu() {
  const { locale } = useDash()
  const { currency } = useCurrency()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => !box.current?.contains(event.target as Node) && setOpen(false)
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      button.current?.focus()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', key)
    }
  }, [open])
  return (
    <div ref={box} className="cur-menu">
      <button ref={button} type="button" className="sd-icon" aria-expanded={open} aria-label={`${CURRENCY_WORDS[locale].title}: ${currencyName(currency, locale)}`} onClick={() => setOpen((now) => !now)} style={{ fontSize: 12.5, fontWeight: 700 }}>
        {currency}
      </button>
      {open && <div className="cur-pop"><CurrencyList locale={locale} onPick={() => setOpen(false)} /></div>}
    </div>
  )
}
