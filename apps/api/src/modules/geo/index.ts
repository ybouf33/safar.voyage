import type { FastifyInstance } from 'fastify'

/**
 * Free-text place search for the stay step.
 *
 * The browser never talks to a geocoder: this endpoint proxies one server-side.
 * LocationIQ (key in LOCATIONIQ_KEY, server environment only) is asked first; when
 * its key is missing or it returns nothing, OpenStreetMap's Nominatim answers, which
 * needs no account. Both are cached briefly, identical queries in flight share one
 * call, and a failure returns an empty list so the traveller's field keeps working
 * with the catalogue results the page already has.
 */
type Place = { id: string; name: string; address: string; lat: number; lon: number; priceLevel: string | null }

const MAX_RESULTS = 6
const TIMEOUT_MS = 4_000
const CACHE_TTL_MS = 10 * 60_000
const CACHE_MAX = 500
const USER_AGENT = 'Safar/1.0 (+https://safar.paloza.shop)'

const cache = new Map<string, { at: number; places: Place[] }>()
const inFlight = new Map<string, Promise<Place[]>>()
let lastNominatimAt = 0

/** Nominatim allows about one request a second; never fire faster than that. */
async function respectNominatimRate(): Promise<void> {
  const wait = Math.max(0, 1_000 - (Date.now() - lastNominatimAt))
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
  lastNominatimAt = Date.now()
}

async function fetchJson(url: string, init: RequestInit): Promise<unknown | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const response = await fetch(url, { ...init, signal: controller.signal })
    if (!response.ok) return null
    return await response.json()
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

async function nominatimSearch(query: string): Promise<Place[]> {
  const url = new URL('https://nominatim.openstreetmap.org/search')
  url.searchParams.set('q', query)
  url.searchParams.set('format', 'jsonv2')
  url.searchParams.set('limit', String(MAX_RESULTS))
  url.searchParams.set('accept-language', 'en')

  await respectNominatimRate()
  const body = await fetchJson(url.toString(), {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
  })
  if (!Array.isArray(body)) return []
  return (body as Array<{ place_id: number; name?: string; display_name: string; lat: string; lon: string }>)
    .map((row) => ({
      id: `osm-${row.place_id}`,
      name: row.name?.trim() || row.display_name.split(',')[0].trim(),
      address: row.display_name,
      lat: Number(row.lat),
      lon: Number(row.lon),
      priceLevel: null,
    }))
    .filter((place) => place.name.length > 0 && Number.isFinite(place.lat) && Number.isFinite(place.lon))
}

async function locationIqSearch(query: string, key: string): Promise<Place[]> {
  const url = new URL('https://api.locationiq.com/v1/autocomplete')
  url.searchParams.set('key', key)
  url.searchParams.set('q', query)
  url.searchParams.set('format', 'json')
  url.searchParams.set('limit', String(MAX_RESULTS))
  url.searchParams.set('accept-language', 'en')

  const body = await fetchJson(url.toString(), { headers: { Accept: 'application/json' } })
  if (!Array.isArray(body)) return []
  return (body as Array<{ place_id: string; display_place?: string; display_name?: string; display_address?: string; lat: string; lon: string }>)
    .map((row) => ({
      id: `liq-${row.place_id}`,
      name: (row.display_place || row.display_name || '').trim(),
      address: (row.display_address || row.display_name || '').trim(),
      lat: Number(row.lat),
      lon: Number(row.lon),
      priceLevel: null,
    }))
    .filter((place) => place.name.length > 0 && Number.isFinite(place.lat) && Number.isFinite(place.lon))
}

async function lookup(query: string): Promise<Place[]> {
  const key = process.env.LOCATIONIQ_KEY?.trim()
  if (key) {
    const places = await locationIqSearch(query, key)
    if (places.length > 0) return places
  }
  return nominatimSearch(query)
}

export async function geoModule(app: FastifyInstance): Promise<void> {
  app.get('/geo/search', async (request) => {
    const raw = (request.query as { q?: unknown } | undefined)?.q
    const query = typeof raw === 'string' ? raw.trim().slice(0, 120) : ''
    if (query.length < 3) return { places: [] as Place[] }

    const key = query.toLowerCase()
    const cached = cache.get(key)
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) return { places: cached.places }

    let pending = inFlight.get(key)
    if (!pending) {
      pending = lookup(query).finally(() => inFlight.delete(key))
      inFlight.set(key, pending)
    }
    const places = await pending
    cache.set(key, { at: Date.now(), places })
    if (cache.size > CACHE_MAX) {
      const oldest = cache.keys().next().value
      if (oldest) cache.delete(oldest)
    }
    return { places }
  })
}
