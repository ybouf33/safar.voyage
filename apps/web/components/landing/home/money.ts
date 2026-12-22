import type { Locale } from '../dictionary'
import { INTL_TAG } from '../format'

/** "€605" when there are no cents, "€90.75" when there are. */
export function euros(cents: number, locale: Locale, currency = 'EUR'): string {
  const digits = cents % 100 === 0 ? 0 : 2
  return new Intl.NumberFormat(INTL_TAG[locale], {
    style: 'currency',
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(cents / 100)
}
