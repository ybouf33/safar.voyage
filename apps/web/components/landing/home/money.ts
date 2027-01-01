import { useCallback } from 'react'
import { useCurrency, writePrice, type Exchange } from '@/lib/currency'
import type { Locale } from '../dictionary'
import { INTL_TAG } from '../format'
import { useLanguage } from '../language'

/** A price the partner did not publish, in the reader's language. */
export const PRICE_ON_REQUEST: Record<Locale, string> = {
  en: 'Price on request',
  fr: 'Prix sur demande',
  ar: 'السعر عند الطلب',
  es: 'Precio a consultar',
}

/** "€605" when there are no cents, "€90.75" when there are; words when the price is on request. */
function price(cents: number | null, locale: Locale, exchange: Exchange): string {
  if (cents === null) return PRICE_ON_REQUEST[locale]
  const digits = cents % 100 === 0 ? 0 : 2
  return writePrice(cents, INTL_TAG[locale], exchange, { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

/** Prices in the reader's language and currency. */
export function usePrice() {
  const { locale } = useLanguage()
  const { exchange } = useCurrency()
  return useCallback((cents: number | null) => price(cents, locale, exchange), [locale, exchange])
}

/** A sentence of the copy with its "€225" in the reader's currency. */
export function useSaidPrice() {
  const write = usePrice()
  const { currency } = useCurrency()
  return (text: string) => (currency === 'EUR' ? text : text.replace(/€\s?(\d+)|(\d+)\s?€/g, (_, before?: string, after?: string) => write(Number(before ?? after) * 100)))
}
