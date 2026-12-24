import { distanceKm } from '@safar/shared'
import { eq } from 'drizzle-orm'
import { db } from '../db/index.js'
import { cities } from '../db/schema.js'
import { PLACE_ROWS } from './places-data.js'

export type PlaceLang = 'en' | 'fr' | 'ar' | 'es'
export type KnownPlace = { name: string; lat: number; lon: number; rank: number; names: Record<PlaceLang, string> }

/** "Fès", "fes" and "فَاس" typed any way: no accents, no vowel marks, no dashes. */
export const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f\u0640\u064b-\u065f\u0670]/g, '')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase()
    .replace(/[’'`\-_.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

export const PLACES: KnownPlace[] = PLACE_ROWS.split('\n').map((row) => {
  const [name = '', lat, lon, rank, ar, fr, en, es] = row.split('|')
  return { name, lat: Number(lat), lon: Number(lon), rank: Number(rank), names: { ar: ar || name, fr: fr || name, en: en || name, es: es || name } }
})
const KEYS = PLACES.map((place) => [...new Set([place.name, ...Object.values(place.names)].map(plain))])
const BY_NAME = new Map(PLACES.map((place) => [place.name, place]))
const BY_KEY = new Map<string, KnownPlace>()
PLACES.forEach((place, i) => KEYS[i]!.forEach((key) => BY_KEY.has(key) || BY_KEY.set(key, place)))

/** The place stored under exactly this name. */
export const placeNamed = (name: string) => BY_NAME.get(name)
/** The place somebody means by a name in any of the four languages. */
export const placeLike = (name: string) => BY_KEY.get(plain(name))

/** 0 starts with it, 1 a word of it starts with it, 2 somewhere in it, 3 not at all. */
export const closeness = (keys: string[], query: string) => Math.min(...keys.map((key) => (key.startsWith(query) ? 0 : key.includes(` ${query}`) ? 1 : key.includes(query) ? 2 : 3)))

export function searchPlaces(query: string, limit: number): KnownPlace[] {
  const wanted = plain(query)
  if (!wanted) return PLACES.slice(0, limit)
  return PLACES.map((place, order) => ({ place, order, score: closeness(KEYS[order]!, wanted) }))
    .filter(({ score }) => score < 3)
    .sort((a, b) => a.score - b.score || a.place.rank - b.place.rank || a.order - b.order)
    .slice(0, limit)
    .map(({ place }) => place)
}

/** The city or town around a point. */
export function townAround(lat: number, lon: number): KnownPlace {
  let best = PLACES[0]!
  let least = Infinity
  for (const place of PLACES) {
    if (place.rank > 1) break
    const km = distanceKm(lat, lon, place.lat, place.lon)
    if (km < least) [best, least] = [place, km]
  }
  return best
}

/** Where a city is: as the admin placed it, or from the list of Morocco's towns. */
export async function cityPoint(city: string): Promise<{ lat: number; lon: number } | null> {
  const [row] = await db.select({ lat: cities.lat, lon: cities.lon }).from(cities).where(eq(cities.name, city)).limit(1)
  if (row && (row.lat !== 0 || row.lon !== 0)) return row
  const known = placeNamed(city) ?? placeLike(city)
  return known ? { lat: known.lat, lon: known.lon } : null
}
