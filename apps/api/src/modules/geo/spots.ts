import type { FastifyInstance } from 'fastify'
import type { GeoPlaceDto, MoroccoPlaceDto } from '@safar/shared'
import { asc, eq } from 'drizzle-orm'
import { db } from '../../db/index.js'
import { cities } from '../../db/schema.js'
import { getGeocoderKey } from '../../lib/geocoder-settings.js'
import { closeness, PLACES, placeLike, plain, searchPlaces, townAround, type KnownPlace, type PlaceLang } from '../../lib/places.js'

type Ask = (url: string) => Promise<unknown | null>
type Point = [lat: number, lon: number]
type Found = GeoPlaceDto & { city: string }
type Tools = { ask: Ask; askNominatim: Ask; readPoint: (value: unknown) => Point | null }

const LANGS: readonly PlaceLang[] = ['en', 'fr', 'ar', 'es']
const KINDS = ['city', 'town', 'village'] as const
const TTL_MS = 60 * 60_000
const MAX_KEPT = 500
const langOf = (value: unknown): PlaceLang => LANGS.find((one) => one === value) ?? 'en'
const text = (value: unknown, max = 120) => (typeof value === 'string' ? value.trim().slice(0, max) : '')

/** Keeps what was found for an hour; the same question asked twice at once is sent once. A failure is not kept. */
function remembered<T>(find: (key: string) => Promise<T | null>) {
  const kept = new Map<string, { at: number; value: T }>()
  const flying = new Map<string, Promise<T | null>>()
  return async (key: string): Promise<T | null> => {
    const before = kept.get(key)
    if (before && Date.now() - before.at < TTL_MS) return before.value
    let pending = flying.get(key)
    if (!pending) {
      if (flying.size >= 12) return null
      pending = find(key).finally(() => flying.delete(key))
      flying.set(key, pending)
    }
    const value = await pending
    if (value !== null) kept.set(key, { at: Date.now(), value })
    if (kept.size > MAX_KEPT) kept.delete(kept.keys().next().value!)
    return value
  }
}

const cityOf = (names: (string | undefined)[], [lat, lon]: Point): string => {
  for (const name of names) {
    const known = name ? placeLike(name) : undefined
    // Many villages share a name: only the one that is really there counts.
    if (known && Math.abs(known.lat - lat) < 0.4 && Math.abs(known.lon - lon) < 0.4) return known.name
  }
  return townAround(lat, lon).name
}
/** Signs in Morocco are named in three alphabets at once: "Oued Laou ⵡⴰⴷ ⵍⴰⵡ وادي لو". One is enough. */
function oneScript(name: string, lang: string): string {
  const arabic = name.match(/[\u0600-\u06ff][\u0600-\u06ff\s]*/)?.[0].trim()
  const latin = name.split(/\s*[\u0600-\u06ff\u2d30-\u2d7f]/)[0]!.trim()
  return (lang === 'ar' ? arabic || latin : latin || arabic) || name
}
const line = (parts: (string | undefined)[]) => [...new Set(parts.filter((part): part is string => Boolean(part?.trim())))].join(', ')

/** The cities of Morocco, the search of any place in it, and the address of a point: what a map picker needs. */
export async function spotsModule(app: FastifyInstance, { ask, askNominatim, readPoint }: Tools): Promise<void> {
  // Every city, town and known village. The ones Safar already works in come first when nothing is typed.
  app.get('/geo/cities', async (request) => {
    const params = (request.query ?? {}) as { q?: unknown; lang?: unknown }
    const query = plain(text(params.q, 60))
    const lang = langOf(params.lang)
    const own = await db.select({ name: cities.name, lat: cities.lat, lon: cities.lon }).from(cities).where(eq(cities.active, true)).orderBy(asc(cities.name))
    const mine = own.flatMap((row): KnownPlace[] => {
      const known = placeLike(row.name)
      const place = known ? { ...known, name: row.name } : { ...row, rank: 0, names: { en: row.name, fr: row.name, ar: row.name, es: row.name } }
      return closeness([place.name, ...Object.values(place.names)].map(plain), query) < 3 ? [place] : []
    })
    const taken = new Set(mine.map((place) => plain(place.name)))
    const others = (query ? searchPlaces(query, 20) : PLACES.filter((place) => place.rank === 0)).filter((place) => !taken.has(plain(place.name)))
    const list = [...mine, ...others]
    // An exact start beats a word in the middle, whoever has it.
    if (query) list.sort((a, b) => closeness(Object.values(a.names).map(plain), query) - closeness(Object.values(b.names).map(plain), query))
    return { cities: list.slice(0, query ? 14 : 70).map(({ name, names, lat, lon, rank }): MoroccoPlaceDto => ({ name, label: names[lang], lat, lon, kind: KINDS[rank] ?? 'village' })) }
  })

  // Any place in Morocco while it is typed: Photon, the open search made for that, on OpenStreetMap's data.
  const search = remembered<Found[]>(async (key) => {
    const [lang = 'en', near = '', query = ''] = key.split('|')
    const url = new URL('https://photon.komoot.io/api/')
    url.searchParams.set('q', query)
    url.searchParams.set('limit', '12')
    url.searchParams.set('bbox', '-17.3,20.6,-0.9,36.1')
    url.searchParams.set('lang', lang === 'fr' ? 'fr' : lang === 'en' ? 'en' : 'default')
    const at = readPoint(near)
    if (at) {
      url.searchParams.set('lat', String(at[0]))
      url.searchParams.set('lon', String(at[1]))
    }
    type Row = { properties?: Record<string, string | number | undefined>; geometry?: { coordinates?: [number, number] } }
    const rows = ((await ask(url.toString())) as { features?: Row[] } | null)?.features
    if (!Array.isArray(rows)) return null
    const seen = new Set<string>()
    return rows.flatMap(({ properties: p = {}, geometry }): Found[] => {
      const [lon, lat] = geometry?.coordinates ?? []
      if (!['MA', 'EH'].includes(String(p.countrycode)) || !Number.isFinite(lat) || !Number.isFinite(lon)) return []
      const said = (name: string) => (p[name] === undefined ? undefined : oneScript(String(p[name]), lang))
      const street = [said('housenumber'), said('street')].filter(Boolean).join(' ')
      const name = said('name') ?? street
      const address = line([street === name ? undefined : street, said('district'), said('city') ?? said('county'), said('state')].filter((part) => part !== name))
      if (!name || seen.has(`${name}|${address}`)) return []
      seen.add(`${name}|${address}`)
      return [{ id: `${p.osm_type}${p.osm_id}`, name, address, lat: lat!, lon: lon!, priceLevel: null, city: cityOf([said('type') === 'city' ? name : undefined, said('city')], [lat!, lon!]) }]
    })
  })
  app.get('/geo/find', async (request) => {
    const params = (request.query ?? {}) as { q?: unknown; at?: unknown; lang?: unknown }
    const query = text(params.q).replace(/\|/g, ' ')
    if (query.length < 2) return { places: [] }
    const lang = langOf(params.lang)
    const towns = searchPlaces(query, 2).map((place): Found => ({ id: `town-${place.name}`, name: place.names[lang], address: '', lat: place.lat, lon: place.lon, priceLevel: null, city: place.name }))
    const at = readPoint(params.at)
    const near = at ? `${at[0].toFixed(1)},${at[1].toFixed(1)}` : ''
    const found = query.length < 3 ? [] : ((await search(`${lang}|${near}|${query.toLowerCase()}`)) ?? [])
    const known = new Set(towns.map((town) => plain(town.name)))
    return { places: [...towns, ...found.filter((place) => !(known.has(plain(place.name)) && !place.address.includes(',')))].slice(0, 8) }
  })

  const reverse = remembered<{ name: string; address: string }>(async (key) => {
    const [lang = 'en', point = ''] = key.split('|')
    const [lat, lon] = point.split(',')
    const query = `lat=${lat}&lon=${lon}&zoom=18&addressdetails=1&accept-language=${lang}`
    const locationIq = await getGeocoderKey()
    type Answer = { name?: string; display_name?: string; address?: Record<string, string | undefined> } | null
    let body = locationIq ? ((await ask(`https://us1.locationiq.com/v1/reverse?format=json&${query}&key=${encodeURIComponent(locationIq)}`)) as Answer) : null
    body = body?.address ? body : ((await askNominatim(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&${query}`)) as Answer)
    const a = body?.address
    if (!a) return null
    const town = a.city ?? a.town ?? a.village ?? a.municipality
    const street = [a.house_number, a.road ?? a.pedestrian ?? a.footway].filter(Boolean).join(' ')
    return { name: town ?? '', address: line([body?.name && body.name !== a.road ? body.name : undefined, street, a.neighbourhood ?? a.quarter ?? a.suburb, town]) }
  })
  app.get('/geo/address', async (request, reply) => {
    const params = (request.query ?? {}) as { at?: unknown; lang?: unknown }
    const at = readPoint(params.at)
    if (!at) return reply.status(400).send({ error: 'BadRequest', message: 'Choose a point in Morocco.' })
    const found = await reverse(`${langOf(params.lang)}|${at.join()}`)
    return { address: found?.address ?? '', city: cityOf([found?.name], at) }
  })
}
