'use client'

import { CURRENCIES, type Currency, type Rates } from '@safar/shared'
import { INTL_TAG } from '@/components/landing/format'
import type { Locale } from '@/components/landing/dictionary'
import { CURRENCY_SIGN, useCurrency } from '@/lib/currency'
import { currencyName, CURRENCY_WORDS } from './words'
import { CurrencyFlag } from './currency-flag'
import './currency.css'

/** "1 € = 10.85 MAD" */
export function rateLine(locale: Locale, currency: Currency, rate: number): string {
  return `1 € = ${new Intl.NumberFormat(INTL_TAG[locale], { maximumFractionDigits: rate < 2 ? 3 : 2 }).format(rate)} ${currency}`
}

/** "1 USD = 10.29 MAD": what the chosen currency is worth in dirhams. In dirhams itself, what a euro is. */
function inDirhams(locale: Locale, currency: Currency, rates: Rates): string {
  const from = currency === 'MAD' ? 'EUR' : currency
  const rate = new Intl.NumberFormat(INTL_TAG[locale], { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(rates.MAD / rates[from])
  return `1 ${from} = ${rate} MAD`
}

/** Every currency, and what the chosen one is worth in dirhams right now. */
export function CurrencyList({ locale, onPick }: { locale: Locale; onPick?: () => void }) {
  const { currency, setCurrency, live } = useCurrency()
  const words = CURRENCY_WORDS[locale]
  return (
    <div className="cur">
      <p className="cur-title">{words.title}</p>
      <div className="cur-list" role="group" aria-label={words.title}>
        {CURRENCIES.map((code) => (
          <button
            key={code}
            type="button"
            aria-pressed={code === currency}
            aria-label={`${currencyName(code, locale)} (${code})`}
            title={currencyName(code, locale)}
            disabled={!live && code !== 'EUR'}
            onClick={() => {
              setCurrency(code)
              onPick?.()
            }}
          >
            <span className="cur-code"><CurrencyFlag code={code} /><b>{code}</b></span>
            {CURRENCY_SIGN[code] !== code && <span aria-hidden="true">{CURRENCY_SIGN[code]}</span>}
          </button>
        ))}
      </div>
      {!live ? (
        <p className="cur-live" data-off="">{words.offline}</p>
      ) : (
        <p className="cur-live">
          <i aria-hidden="true" />
          {words.live} · <bdi dir="ltr">{inDirhams(locale, currency, live.rates)}</bdi>
        </p>
      )}
    </div>
  )
}
