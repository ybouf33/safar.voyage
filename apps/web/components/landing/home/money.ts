import type { Locale } from '../dictionary'
import { INTL_TAG } from '../format'

/** A price the partner did not publish, in the reader's language. */
export const PRICE_ON_REQUEST: Record<Locale, string> = {
  en: 'Price on request',
  fr: 'Prix sur demande',
  ar: 'السعر عند الطلب',
  es: 'Precio a consultar',
}

/** "€605" when there are no cents, "€90.75" when there are; words when the price is on request. */
export function euros(cents: number | null, locale: Locale, currency = 'EUR'): string {
  if (cents === null) return PRICE_ON_REQUEST[locale]
  const digits = cents % 100 === 0 ? 0 : 2
  return new Intl.NumberFormat(INTL_TAG[locale], {
    style: 'currency',
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(cents / 100)
}
