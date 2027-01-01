/**
 * Flight-number lookup through AeroDataBox (RapidAPI), proxied server-side.
 *
 * The browser only ever talks to our own endpoint: the RapidAPI key lives in
 * the API environment (AERODATABOX_RAPIDAPI_KEY) and never reaches the web
 * bundle. Without a key — or when the provider quota is spent or it errors —
 * the answer is a typed `unavailable`, and the planner falls back to manual
 * entry. Nothing is ever invented here.
 *
 * Provider shape (AeroDataBox docs, Dec 2026):
 *   GET https://aerodatabox.p.rapidapi.com/flights/number/{number}/{dateLocal}
 *   GET https://aerodatabox.p.rapidapi.com/flights/number/{number}
 *     (no date: the nearest occurrence, past or future — its own date comes
 *     back in the scheduled times, which is how the planner fills the dates)
 *   headers: X-RapidAPI-Key, X-RapidAPI-Host: aerodatabox.p.rapidapi.com
 *   dateLocal is the local departure-or-arrival date (YYYY-MM-DD); the call
 *   is Tier 2 (2 units), so results are cached for hours and identical
 *   lookups in flight share one call.
 *   Response: an array of flights, each with number, status, airline
 *   { name, iata, icao } and departure/arrival movements
 *   { airport: { iata, icao, name, municipalityName }, scheduledTime:
 *   { utc, local }, terminal }.
 */

export type FlightAirportDto = {
  iata: string | null
  icao: string | null
  name: string | null
  city: string | null
}

export type FlightMovementDto = {
  airport: FlightAirportDto
  /** Airport-local wall time, "YYYY-MM-DD HH:MM" — what a traveller reads. */
  scheduledLocal: string | null
  terminal: string | null
}

export type FlightDto = {
  number: string
  airline: { name: string | null; iata: string | null }
  status: string | null
  departure: FlightMovementDto
  arrival: FlightMovementDto
}

export type FlightLookupResult =
  | { status: 'ok'; flights: FlightDto[] }
  | { status: 'not_found'; flights: [] }
  | { status: 'unavailable'; flights: [] }

const PROVIDER_HOST = 'aerodatabox.p.rapidapi.com'
const TIMEOUT_MS = 8_000
const CACHE_TTL_MS = 6 * 60 * 60_000
const CACHE_MAX = 500
/** Basic allows about one request a second; stay under it. */
const MIN_PROVIDER_GAP_MS = 1_100

/** "at 1234", "AT-1234" and "at1234" are the same flight: "AT1234". */
export function normalizeFlightNumber(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const compact = raw.toUpperCase().replace(/[\s-]+/g, '')
  return /^([A-Z]{2}|[A-Z]\d|\d[A-Z]|[A-Z]{3})\d{1,4}[A-Z]?$/.test(compact) ? compact : null
}

/** A real calendar day, near enough to today that a schedule can exist for it. */
export function isLookupDate(raw: unknown, now = new Date()): raw is string {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false
  const day = new Date(`${raw}T00:00:00Z`)
  if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== raw) return false
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  const diff = (day.getTime() - today) / 86_400_000
  return diff >= -2 && diff <= 365
}

type ProviderMovement = {
  airport?: { iata?: string; icao?: string; name?: string; municipalityName?: string }
  scheduledTime?: { utc?: string; local?: string }
  terminal?: string
}
type ProviderFlight = {
  number?: string
  status?: string
  airline?: { name?: string; iata?: string }
  departure?: ProviderMovement
  arrival?: ProviderMovement
}

const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null)

/** "2027-01-15 14:35+01:00" -> "2027-01-15 14:35"; anything else is dropped. */
export function localWallTime(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const match = value.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/)
  return match ? `${match[1]} ${match[2]}` : null
}

function movement(raw: ProviderMovement | undefined): FlightMovementDto {
  return {
    airport: {
      iata: text(raw?.airport?.iata)?.toUpperCase() ?? null,
      icao: text(raw?.airport?.icao)?.toUpperCase() ?? null,
      name: text(raw?.airport?.name),
      city: text(raw?.airport?.municipalityName),
    },
    scheduledLocal: localWallTime(raw?.scheduledTime?.local),
    terminal: text(raw?.terminal),
  }
}

/** Provider payload -> the small DTO the planner needs. Junk rows are dropped. */
export function mapFlights(body: unknown, asked: string): FlightDto[] {
  if (!Array.isArray(body)) return []
  return (body as ProviderFlight[])
    .map((row) => ({
      number: normalizeFlightNumber(row?.number) ?? asked,
      airline: { name: text(row?.airline?.name), iata: text(row?.airline?.iata)?.toUpperCase() ?? null },
      status: text(row?.status),
      departure: movement(row?.departure),
      arrival: movement(row?.arrival),
    }))
    .filter((flight) => flight.departure.scheduledLocal || flight.arrival.scheduledLocal)
    .slice(0, 6)
}

const cache = new Map<string, { at: number; result: FlightLookupResult }>()
const inFlight = new Map<string, Promise<FlightLookupResult>>()
let lastProviderAt = 0

export function resetFlightCacheForTests(): void {
  cache.clear()
  inFlight.clear()
  lastProviderAt = 0
}

async function askProvider(number: string, date: string | null, key: string, fetchFn: typeof fetch): Promise<FlightLookupResult> {
  const wait = Math.max(0, MIN_PROVIDER_GAP_MS - (Date.now() - lastProviderAt))
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait))
  lastProviderAt = Date.now()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const response = await fetchFn(`https://${PROVIDER_HOST}/flights/number/${encodeURIComponent(number)}${date ? `/${date}` : ''}`, {
      headers: { 'X-RapidAPI-Key': key, 'X-RapidAPI-Host': PROVIDER_HOST, Accept: 'application/json' },
      signal: controller.signal,
    })
    // 404/204: the provider knows no such flight that day. 429: quota spent.
    // Either way the raw provider answer never reaches the traveller.
    if (response.status === 404 || response.status === 204) return { status: 'not_found', flights: [] }
    if (!response.ok) return { status: 'unavailable', flights: [] }
    const flights = mapFlights(await response.json().catch(() => null), number)
    return flights.length > 0 ? { status: 'ok', flights } : { status: 'not_found', flights: [] }
  } catch {
    return { status: 'unavailable', flights: [] }
  } finally {
    clearTimeout(timer)
  }
}

export async function lookupFlight(
  number: string,
  date: string | null,
  options: { key?: string | null; fetchFn?: typeof fetch } = {},
): Promise<FlightLookupResult> {
  const key = options.key?.trim()
  if (!key) return { status: 'unavailable', flights: [] }
  const cacheKey = `${number}|${date ?? 'nearest'}`
  const held = cache.get(cacheKey)
  if (held && Date.now() - held.at < CACHE_TTL_MS) return held.result
  const running = inFlight.get(cacheKey)
  if (running) return running
  const work = askProvider(number, date, key, options.fetchFn ?? fetch)
    .then((result) => {
      // A spent quota or a provider hiccup is not cached: the next traveller
      // (or the same one retrying) gets a fresh chance.
      if (result.status !== 'unavailable') {
        if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string)
        cache.set(cacheKey, { at: Date.now(), result })
      }
      return result
    })
    .finally(() => inFlight.delete(cacheKey))
  inFlight.set(cacheKey, work)
  return work
}
