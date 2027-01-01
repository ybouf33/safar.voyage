'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { convertCents, isCurrency, type Currency, type Rates, type RatesDto } from '@safar/shared'
import { apiFetch, apiPath } from './api'
import { syncAccountPref } from './prefs'

/**
 * The currency he reads prices in. Like the language it lives in a cookie, so the server already
 * writes the page in it; localStorage keeps a copy for the account settings (lib/prefs.ts).
 */
export const CURRENCY_COOKIE = 'safar-currency'
/** The rates are read again this often while the page is looked at. */
const EVERY_MS = 60_000

/** What a price is written with: prices are kept in euro cents. */
export type Exchange = { currency: Currency; rates: Rates | null }
export const IN_EUROS: Exchange = { currency: 'EUR', rates: null }

type CurrencyValue = { currency: Currency; setCurrency: (next: Currency) => void; live: RatesDto | null; exchange: Exchange }
const CurrencyContext = createContext<CurrencyValue>({ currency: 'EUR', setCurrency: () => undefined, live: null, exchange: IN_EUROS })

const keepCookie = (next: Currency) => {
  document.cookie = `${CURRENCY_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`
}

export function CurrencyProvider({ start, startRates, children }: { start: Currency; startRates: RatesDto | null; children: ReactNode }) {
  const [chosen, setChosen] = useState<Currency>(start)
  const [live, setLive] = useState<RatesDto | null>(startRates)

  useEffect(() => {
    const follow = (event: StorageEvent) => {
      // Changed in another tab, or loaded from the account after sign-in.
      if (event.key !== CURRENCY_COOKIE || !isCurrency(event.newValue)) return
      keepCookie(event.newValue)
      setChosen(event.newValue)
    }
    window.addEventListener('storage', follow)
    return () => window.removeEventListener('storage', follow)
  }, [])

  useEffect(() => {
    let gone = false
    const read = () => {
      if (document.hidden) return
      apiFetch<RatesDto>(apiPath('/currency/rates')).then(
        (next) => !gone && setLive(next),
        // The last ones stay.
        () => undefined,
      )
    }
    if (!startRates) read()
    const timer = window.setInterval(read, EVERY_MS)
    document.addEventListener('visibilitychange', read)
    return () => {
      gone = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', read)
    }
  }, [startRates])

  const setCurrency = useCallback((next: Currency) => {
    setChosen(next)
    keepCookie(next)
    try {
      window.localStorage.setItem(CURRENCY_COOKIE, next)
    } catch {
      // Storage can be blocked; the cookie still works.
    }
    syncAccountPref(CURRENCY_COOKIE, next)
  }, [])

  // Without rates a price is only known in euros. New rates that say the same draw nothing again.
  const same = live ? JSON.stringify(live.rates) : ''
  const exchange = useMemo<Exchange>(() => {
    const rates = same ? (JSON.parse(same) as Rates) : null
    return { currency: rates ? chosen : 'EUR', rates }
  }, [same, chosen])
  const value = useMemo(() => ({ currency: exchange.currency, setCurrency, live, exchange }), [exchange, setCurrency, live])
  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>
}

export const useCurrency = () => useContext(CurrencyContext)

/** Short sign in front of a field. */
export const CURRENCY_SIGN: Record<Currency, string> = { EUR: '€', MAD: 'DH', USD: '$', GBP: '£', CHF: 'CHF', CAD: 'C$', AED: 'AED', SAR: 'SAR' }

export const fromEuros = (cents: number, { currency, rates }: Exchange): number => (rates ? convertCents(cents, 'EUR', currency, rates) : cents)
export const toEuros = (cents: number, { currency, rates }: Exchange): number => (rates ? convertCents(cents, currency, 'EUR', rates) : cents)

/**
 * A price in euro cents, written in the chosen currency. A converted price of ten or more is a
 * whole one; `digits` is how a price in euros itself is written.
 */
export function writePrice(cents: number, tag: string, exchange: Exchange, digits: { minimumFractionDigits?: number; maximumFractionDigits?: number } = {}): string {
  const inEuros = exchange.currency === 'EUR'
  const amount = fromEuros(cents, exchange) / 100
  const shown = inEuros ? digits : Math.abs(amount) >= 10 || Number.isInteger(amount) || digits.maximumFractionDigits === 0 ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 }
  return new Intl.NumberFormat(tag, { style: 'currency', currency: exchange.currency, ...shown }).format(amount)
}
