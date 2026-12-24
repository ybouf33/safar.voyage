import { eq } from 'drizzle-orm'
import type { Prefs } from '@safar/shared'
import { db } from '../../db/index.js'
import { partners, users } from '../../db/schema.js'

/** What every WhatsApp message shares: the language, the dates and the money. */
export type WaLocale = 'en' | 'fr' | 'ar' | 'es'

const isLocale = (value: unknown): value is WaLocale => value === 'en' || value === 'fr' || value === 'ar' || value === 'es'
export const asLocale = (value: unknown, otherwise: WaLocale = 'en'): WaLocale => (isLocale(value) ? value : otherwise)
/** The language an account last chose on the site. */
export const localeOf = (prefs: Prefs | null | undefined, otherwise: WaLocale = 'en') => asLocale(prefs?.['safar-locale'], otherwise)

/** A partner reads his own choice, else the language he applied in, else French. */
export async function partnerLocale(partnerId: string): Promise<WaLocale> {
  const [row] = await db
    .select({ prefs: users.prefs, details: partners.details })
    .from(partners)
    .leftJoin(users, eq(partners.userId, users.id))
    .where(eq(partners.id, partnerId))
    .limit(1)
  return localeOf(row?.prefs, asLocale(row?.details?.locale, 'fr'))
}

export const fill = (text: string, vars: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? ''))

const TAG: Record<WaLocale, string> = { en: 'en-GB', fr: 'fr-FR', ar: 'ar-MA', es: 'es-ES' }

/** "450 €", with cents only when there are some. */
export const money = (cents: number, locale: WaLocale) =>
  new Intl.NumberFormat(TAG[locale], { style: 'currency', currency: 'EUR', minimumFractionDigits: cents % 100 === 0 ? 0 : 2, maximumFractionDigits: 2 }).format(cents / 100)

const dayAt = (startDate: string, dayIndex: number) => {
  const date = new Date(`${startDate}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + dayIndex)
  return date
}
/** "ven. 12 janv." */
export const day = (startDate: string, dayIndex: number, locale: WaLocale) =>
  new Intl.DateTimeFormat(TAG[locale], { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(dayAt(startDate, dayIndex))
/** "12–15 janv." */
export const days = (startDate: string, nights: number, locale: WaLocale) =>
  new Intl.DateTimeFormat(TAG[locale], { day: 'numeric', month: 'short', timeZone: 'UTC' }).formatRange(dayAt(startDate, 0), dayAt(startDate, nights))

/** Names and notes are typed by people: one line, and never longer than the message needs. */
export const oneLine = (text: string | null | undefined, max: number) => {
  const line = (text ?? '').replace(/\s+/g, ' ').trim()
  return line.length > max ? `${line.slice(0, max - 1)}…` : line
}

/** Blocks with an empty line between them; what does not apply is left out. */
export const blocks = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join('\n\n')
export const lines = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join('\n')
