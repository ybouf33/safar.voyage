import type { Locale } from '@/components/landing/dictionary'
import { ar } from './locales/ar'
import { en } from './locales/en'
import { es } from './locales/es'
import { fr } from './locales/fr'

/**
 * Dashboard dictionary (traveller, partner, admin, auth pages).
 * One file per language in ./locales (en.ts holds the keys).
 * Flat keys so a key can be resolved from a variable, e.g. t('nav.overview').
 * Placeholders use {name} syntax and are filled by t(key, { name: '...' }).
 */
export type DashKey = keyof typeof en
export type DashDictionary = Record<DashKey, string>

export const dashDictionaries: Record<Locale, DashDictionary> = { en, fr, ar, es: { ...en, ...es } }