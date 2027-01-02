import type { FastifyInstance } from 'fastify'
import { distanceKm, type GeoPlaceInfoDto, type GeoRouteDto } from '@safar/shared'
import { getGeocoderKey } from '../../lib/geocoder-settings.js'
import { findPlace, LANGS, type Lang } from './place.js'
import { spotsModule } from './spots.js'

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

type Bias = { lat: number; lon: number }

/** A box around the trip's city, in the left,top,right,bottom order both services use. */
function viewbox(bias: Bias): string {
  const d = 0.4
  return [bias.lon - d, bias.lat + d, bias.lon + d, bias.lat - d].map((n) => n.toFixed(4)).join(',')
}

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

async function nominatimSearch(query: string, bias: Bias | null): Promise<Place[]> {
  const url = new URL('https://nominatim.openstreetmap.org/search')
  url.searchParams.set('q', query)
  url.searchParams.set('format', 'jsonv2')
  url.searchParams.set('limit', String(MAX_RESULTS))
  url.searchParams.set('accept-language', 'en')
  url.searchParams.set('countrycodes', 'ma')
  if (bias) {
    url.searchParams.set('viewbox', viewbox(bias))
    url.searchParams.set('bounded', '1')
  }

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

async function locationIqSearch(query: string, key: string, bias: Bias | null): Promise<Place[]> {
  const url = new URL('https://api.locationiq.com/v1/autocomplete')
  url.searchParams.set('key', key)
  url.searchParams.set('q', query)
  url.searchParams.set('format', 'json')
  url.searchParams.set('limit', String(MAX_RESULTS))
  url.searchParams.set('accept-language', 'en')
  // Only Morocco, and only around the city he is asked about.
  url.searchParams.set('countrycodes', 'ma')
  if (bias) {
    url.searchParams.set('viewbox', viewbox(bias))
    url.searchParams.set('bounded', '1')
  }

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

/** A place this far from the middle of a city still counts as in it: a palm grove, a beach, a village next door. */
const CITY_KM = 40

/**
 * What he typed, in the city he stays in and nowhere else: a hotel of Chefchaouen is no answer for
 * Casablanca. Written with the name of the city as well, for an address that is only known that way.
 */
async function lookup(query: string, bias: Bias | null, near: string | null): Promise<Place[]> {
  const key = await getGeocoderKey()
  const here = (places: Place[]) => (bias ? places.filter((place) => distanceKm(bias.lat, bias.lon, place.lat, place.lon) <= CITY_KM) : places)
  for (const attempt of near ? [query, `${query}, ${near}`] : [query]) {
    if (key) {
      const places = here(await locationIqSearch(attempt, key, bias))
      if (places.length > 0) return places
    }
    const places = here(await nominatimSearch(attempt, bias))
    if (places.length > 0) return places
  }
  return []
}

/* ---------- The road between two points ---------- */

type Point = [lat: number, lon: number]
const ROUTE_TTL_MS = 24 * 60 * 60_000
const routes = new Map<string, { at: number; route: GeoRouteDto | null }>()
const routesInFlight = new Map<string, Promise<GeoRouteDto | null>>()
let lastOsrmAt = 0

/** "31.6069,-8.0363", inside Morocco only: this endpoint is not a router for the whole world. */
function readPoint(value: unknown): Point | null {
  if (typeof value !== 'string') return null
  const [lat, lon, ...rest] = value.split(',').map(Number)
  if (rest.length > 0 || !Number.isFinite(lat) || !Number.isFinite(lon)) return null
  if (lat! < 20.5 || lat! > 36.3 || lon! < -17.6 || lon! > -0.8) return null
  return [Number(lat!.toFixed(4)), Number(lon!.toFixed(4))]
}

/** LocationIQ and OSRM answer in the same shape. */
function toRoute(body: unknown): GeoRouteDto | null {
  const best = (body as { routes?: Array<{ distance?: number; duration?: number; geometry?: { coordinates?: [number, number][] } }> } | null)?.routes?.[0]
  const line = best?.geometry?.coordinates
  if (!best || !Array.isArray(line) || line.length < 2 || !Number.isFinite(best.distance) || !Number.isFinite(best.duration)) return null
  return { line, meters: Math.round(best.distance!), seconds: Math.round(best.duration!) }
}

/** The key's own router first; without one, the public OSRM server, never more than once a second. */
async function findRoute(from: Point, to: Point): Promise<GeoRouteDto | null> {
  // Across the country a simplified line looks the same and is a fraction of the size.
  const detail = distanceKm(from[0], from[1], to[0], to[1]) > 60 ? 'simplified' : 'full'
  const path = `${from[1]},${from[0]};${to[1]},${to[0]}?overview=${detail}&geometries=geojson&steps=false`
  const key = await getGeocoderKey()
  if (key) {
    const found = toRoute(await fetchJson(`https://us1.locationiq.com/v1/directions/driving/${path}&key=${encodeURIComponent(key)}`, { headers: { Accept: 'application/json' } }))
    if (found) return found
  }
  const wait = Math.max(0, lastOsrmAt + 1_000 - Date.now())
  lastOsrmAt = Date.now() + wait
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
  return toRoute(await ask(`https://router.project-osrm.org/route/v1/driving/${path}`))
}

const placesKnown = new Map<string, { at: number; place: GeoPlaceInfoDto }>()
const placesInFlight = new Map<string, ReturnType<typeof findPlace>>()

const OPEN = { headers: { 'User-Agent': 'trip-planner/1.0', Accept: 'application/json' } }
const ask = (url: string) => fetchJson(url, OPEN)
const askNominatim = async (url: string) => {
  await respectNominatimRate()
  return ask(url)
}

export async function geoModule(app: FastifyInstance): Promise<void> {
  await spotsModule(app, { ask, askNominatim, readPoint })

  app.get('/geo/place', async (request, reply) => {
    const params = (request.query ?? {}) as { name?: unknown; at?: unknown; kind?: unknown; lang?: unknown; osm?: unknown }
    const at = readPoint(params.at)
    const name = typeof params.name === 'string' ? params.name.trim().slice(0, 120) : ''
    if (!at || !name) return reply.status(400).send({ error: 'BadRequest', message: 'A name and a point in Morocco are needed.' })
    const lang: Lang = LANGS.find((one) => one === params.lang) ?? 'en'
    const kind = typeof params.kind === 'string' ? params.kind.slice(0, 12) : ''

    const osm = typeof params.osm === 'string' && /^[NWR]\d{1,14}$/.test(params.osm) ? params.osm : null

    const key = `${osm ?? ''}|${lang}|${kind}|${at.join()}|${name.toLowerCase()}`
    const cached = placesKnown.get(key)
    if (cached && Date.now() - cached.at < ROUTE_TTL_MS) return { place: cached.place }
    let pending = placesInFlight.get(key)
    if (!pending) {
      if (placesInFlight.size >= 8) return { place: null }
      pending = findPlace({ name, lat: at[0], lon: at[1], kind, lang, osm }, askNominatim).finally(() => placesInFlight.delete(key))
      placesInFlight.set(key, pending)
    }
    const { place, complete } = await pending
    // A source that did not answer is asked again next time.
    if (complete) placesKnown.set(key, { at: Date.now(), place })
    if (placesKnown.size > CACHE_MAX) {
      const oldest = placesKnown.keys().next().value
      if (oldest) placesKnown.delete(oldest)
    }
    return { place }
  })

  app.get('/geo/search', async (request) => {
    const params = (request.query ?? {}) as { q?: unknown; lat?: unknown; lon?: unknown; near?: unknown }
    const query = typeof params.q === 'string' ? params.q.trim().slice(0, 120) : ''
    if (query.length < 3) return { places: [] as Place[] }
    const lat = Number(params.lat)
    const lon = Number(params.lon)
    const bias = Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null
    const near = typeof params.near === 'string' ? params.near.trim().slice(0, 80) : null

    const key = `${query.toLowerCase()}|${bias ? `${lat.toFixed(2)},${lon.toFixed(2)}` : 'none'}|${near ?? ''}`
    const cached = cache.get(key)
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) return { places: cached.places }

    let pending = inFlight.get(key)
    if (!pending) {
      pending = lookup(query, bias, near).finally(() => inFlight.delete(key))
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

  // No request log: the start of the drive can be where a traveller stands right now.
  app.get('/geo/route', { logLevel: 'warn' }, async (request, reply) => {
    const params = (request.query ?? {}) as { from?: unknown; to?: unknown; live?: unknown }
    const from = readPoint(params.from)
    const to = readPoint(params.to)
    if (!from || !to) return reply.status(400).send({ error: 'BadRequest', message: 'Two points in Morocco are needed.' })
    if (distanceKm(from[0], from[1], to[0], to[1]) < 0.05) return { route: null }

    const key = `${from.join()}|${to.join()}`
    const cached = routes.get(key)
    if (cached && Date.now() - cached.at < ROUTE_TTL_MS) return { route: cached.route }
    let pending = routesInFlight.get(key)
    if (!pending) {
      // A burst of different trips must not pile up behind the once-a-second limit.
      if (routesInFlight.size >= 6) return { route: null }
      pending = findRoute(from, to).finally(() => routesInFlight.delete(key))
      routesInFlight.set(key, pending)
    }
    const route = await pending
    // A failure is not remembered: the next visitor may get the road.
    if (route && !params.live) routes.set(key, { at: Date.now(), route })
    if (routes.size > CACHE_MAX) {
      const oldest = routes.keys().next().value
      if (oldest) routes.delete(oldest)
    }
    return { route }
  })
}
