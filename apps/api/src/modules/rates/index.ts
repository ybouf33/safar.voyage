import type { FastifyInstance } from 'fastify'

/**
 * Third-party room rates for a stay that is not in our catalogue.
 *
 * Xotelo publishes TripAdvisor rates and needs no account. It indexes hotels by
 * TripAdvisor ids, so a city has to be resolved once by hand: only cities whose
 * location key has actually been confirmed appear below, and a city without one
 * returns no rate at all rather than a guess.
 *
 * Whatever comes back is somebody else's price, not ours, and the caller must label
 * it that way.
 */
type Rate = { provider: string; amount: number; currency: string; checkIn: string; checkOut: string }

/** Confirmed TripAdvisor location keys. Never guess one: an unlisted city has no rate. */
const CITY_KEYS: Record<string, string> = {
  marrakech: 'g293734',
  casablanca: 'g293732',
}

const LIST_TTL_MS = 30 * 60_000
const RATE_TTL_MS = 10 * 60_000
const TIMEOUT_MS = 5_000

const listCache = new Map<string, { at: number; hotels: Array<{ key: string; name: string }> }>()
const rateCache = new Map<string, { at: number; rate: Rate | null }>()

async function getJson(url: string): Promise<unknown | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': 'Safar/1.0 (+https://safar.paloza.shop)', Accept: 'application/json' },
      signal: controller.signal,
    })
    if (!response.ok) return null
    return await response.json()
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

function normalise(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

async function cityHotels(locationKey: string): Promise<Array<{ key: string; name: string }>> {
  const cached = listCache.get(locationKey)
  if (cached && Date.now() - cached.at < LIST_TTL_MS) return cached.hotels
  const body = (await getJson(`https://data.xotelo.com/api/list?location_key=${locationKey}&limit=100`)) as
    | { result?: { list?: Array<{ key?: string; name?: string }> } }
    | null
  const hotels = (body?.result?.list ?? [])
    .filter((row) => typeof row.key === 'string' && typeof row.name === 'string')
    .map((row) => ({ key: row.key as string, name: row.name as string }))
  listCache.set(locationKey, { at: Date.now(), hotels })
  return hotels
}

export async function ratesModule(app: FastifyInstance): Promise<void> {
  app.get('/geo/rate', async (request) => {
    const params = (request.query ?? {}) as Record<string, unknown>
    const city = typeof params.city === 'string' ? normalise(params.city) : ''
    const name = typeof params.name === 'string' ? params.name.trim().slice(0, 120) : ''
    const checkIn = typeof params.checkIn === 'string' ? params.checkIn : ''
    const checkOut = typeof params.checkOut === 'string' ? params.checkOut : ''
    const adults = Math.min(9, Math.max(1, Number(params.adults) || 2))
    const rooms = Math.min(5, Math.max(1, Number(params.rooms) || 1))

    const locationKey = CITY_KEYS[city]
    if (!locationKey || name.length < 3 || !/^\d{4}-\d{2}-\d{2}$/.test(checkIn) || !/^\d{4}-\d{2}-\d{2}$/.test(checkOut)) {
      return { rate: null as Rate | null }
    }

    const hotels = await cityHotels(locationKey)
    const needle = normalise(name)
    const match =
      hotels.find((hotel) => normalise(hotel.name) === needle) ??
      hotels.find((hotel) => normalise(hotel.name).includes(needle) || needle.includes(normalise(hotel.name)))
    if (!match) return { rate: null as Rate | null }

    const cacheKey = `${match.key}|${checkIn}|${checkOut}|${adults}|${rooms}`
    const cached = rateCache.get(cacheKey)
    if (cached && Date.now() - cached.at < RATE_TTL_MS) return { rate: cached.rate }

    const url = new URL('https://data.xotelo.com/api/rates')
    url.searchParams.set('hotel_key', match.key)
    url.searchParams.set('chk_in', checkIn)
    url.searchParams.set('chk_out', checkOut)
    url.searchParams.set('adults', String(adults))
    url.searchParams.set('rooms', String(rooms))
    url.searchParams.set('currency', 'EUR')

    const body = (await getJson(url.toString())) as
      | { result?: { rates?: Array<{ name?: string; rate?: number }> } }
      | null
    const rows = (body?.result?.rates ?? []).filter(
      (row): row is { name?: string; rate: number } => typeof row.rate === 'number' && row.rate > 0,
    )
    const best = rows.sort((a, b) => a.rate - b.rate)[0]
    const rate: Rate | null = best
      ? { provider: best.name ?? 'Booking site', amount: best.rate, currency: 'EUR', checkIn, checkOut }
      : null

    rateCache.set(cacheKey, { at: Date.now(), rate })
    return { rate, hotel: match.name }
  })
}
