import { IN_EUROS, writePrice, type Exchange } from '@/lib/currency'
import type { Locale, Plural } from './dictionary'

export const INTL_TAG: Record<Locale, string> = { en: 'en-GB', fr: 'fr-FR', ar: 'ar-MA', es: 'es-ES' }

/**
 * Money in the traveller's language and currency (`useCurrency().exchange`). `whole` is for totals and anything that is a sum of prices:
 * they are whole euros, so "1 240 €" never reads "1 240,00 €". Per-unit prices keep their cents.
 */
export function formatMoney(cents: number | null, locale: Locale, exchange: Exchange = IN_EUROS, whole = false): string {
  if (cents === null) {
    const words = { en: 'Price on request', fr: 'Prix sur demande', ar: 'السعر عند الطلب', es: 'Precio a consultar' } as const
    return words[locale]
  }
  return writePrice(cents, INTL_TAG[locale], exchange, whole ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {})
}

export function formatDate(isoDate: string, locale: Locale): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  return new Intl.DateTimeFormat(INTL_TAG[locale], {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, (month ?? 1) - 1, day ?? 1)))
}

export function formatDateTime(iso: string, locale: Locale): string {
  return new Intl.DateTimeFormat(INTL_TAG[locale], {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso))
}

export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''))
}

export function plural(forms: Plural, count: number): string {
  if (count === 1) return forms.one
  if (count === 2 && forms.two) return forms.two
  return forms.other
}

/** "3 nights", "2 travellers", "1 trip" in the active language. */
export function countUnit(forms: Plural, count: number): string {
  return `${count} ${plural(forms, count)}`
}
