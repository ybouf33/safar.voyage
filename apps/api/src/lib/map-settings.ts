import { eq } from 'drizzle-orm'
import { DEFAULT_MAP_SETTINGS, mapSettingsSchema, type MapSettings } from '@safar/shared'
import { db } from '../db/index.js'
import { appSettings } from '../db/schema.js'

const KEY = 'map'

export async function getMapSettings(): Promise<MapSettings> {
  const rows = await db.select().from(appSettings).where(eq(appSettings.key, KEY)).limit(1)
  const parsed = mapSettingsSchema.safeParse(rows[0]?.value)
  return parsed.success ? parsed.data : DEFAULT_MAP_SETTINGS
}

export async function saveMapSettings(value: MapSettings): Promise<MapSettings> {
  await db.insert(appSettings).values({ key: KEY, value }).onDuplicateKeyUpdate({ set: { value } })
  return value
}
