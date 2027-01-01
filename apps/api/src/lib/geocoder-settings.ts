import { eq } from 'drizzle-orm'
import { db } from '../db/index.js'
import { appSettings } from '../db/schema.js'

/**
 * Server-side keys that must never reach the browser.
 *
 * They live as rows in app_settings, one row per key, so another one can be added
 * without a new page or a new table. The geocoder reads the database value first and
 * falls back to the environment, which keeps a fresh deploy working before anyone
 * opens the admin page.
 */
export const GEOCODER_KEY = 'geocoder.locationiq'

export type KeyState = {
  configured: boolean
  /** Never the value: only enough to recognise which key is in use. */
  masked: string
  source: 'database' | 'environment' | 'none'
}

export function mask(value: string): string {
  const trimmed = value.trim()
  if (trimmed.length <= 6) return '••••'
  return `${trimmed.slice(0, 3)}••••${trimmed.slice(-4)}`
}

async function readStoredKey(): Promise<string | null> {
  // A settings read must never break the search: fall through to the environment.
  try {
    const rows = await db.select().from(appSettings).where(eq(appSettings.key, GEOCODER_KEY)).limit(1)
    const stored = rows[0]?.value
    return typeof stored === 'string' ? stored : null
  } catch {
    return null
  }
}

export async function getGeocoderKey(): Promise<string | null> {
  const stored = await readStoredKey()
  if (stored && stored.trim().length > 0) return stored.trim()
  const fromEnv = process.env.LOCATIONIQ_KEY?.trim()
  return fromEnv && fromEnv.length > 0 ? fromEnv : null
}

export async function getGeocoderKeyState(): Promise<KeyState> {
  const stored = await readStoredKey()
  if (stored && stored.trim().length > 0) {
    return { configured: true, masked: mask(stored), source: 'database' }
  }
  const fromEnv = process.env.LOCATIONIQ_KEY?.trim()
  if (fromEnv && fromEnv.length > 0) return { configured: true, masked: mask(fromEnv), source: 'environment' }
  return { configured: false, masked: '', source: 'none' }
}

export async function saveGeocoderKey(value: string): Promise<KeyState> {
  const trimmed = value.trim()
  await db
    .insert(appSettings)
    .values({ key: GEOCODER_KEY, value: trimmed })
    .onDuplicateKeyUpdate({ set: { value: trimmed } })
  return getGeocoderKeyState()
}

export async function clearGeocoderKey(): Promise<KeyState> {
  await db.delete(appSettings).where(eq(appSettings.key, GEOCODER_KEY))
  return getGeocoderKeyState()
}
