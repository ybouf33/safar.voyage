/**
 * Flight-number lookup: validation, provider mapping and the typed fallbacks.
 * No live key and no network — the provider is a fixture fetch.
 */
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { isLookupDate, localWallTime, lookupFlight, mapFlights, normalizeFlightNumber, resetFlightCacheForTests } from '../modules/flights/lookup.js'

beforeEach(() => resetFlightCacheForTests())

test('flight numbers normalize and validate', () => {
  assert.equal(normalizeFlightNumber('at 1234'), 'AT1234')
  assert.equal(normalizeFlightNumber('FR-123'), 'FR123')
  assert.equal(normalizeFlightNumber('RAM1234'), 'RAM1234')
  assert.equal(normalizeFlightNumber(''), null)
  assert.equal(normalizeFlightNumber('AT'), null)
  assert.equal(normalizeFlightNumber('AT12345'), null)
  assert.equal(normalizeFlightNumber('hello world'), null)
  assert.equal(normalizeFlightNumber(42), null)
})

test('lookup dates are real days near today', () => {
  const now = new Date('2026-12-30T12:00:00Z')
  assert.equal(isLookupDate('2027-01-15', now), true)
  assert.equal(isLookupDate('2026-12-29', now), true)
  assert.equal(isLookupDate('2026-12-01', now), false)
  assert.equal(isLookupDate('2028-06-01', now), false)
  assert.equal(isLookupDate('2027-02-30', now), false)
  assert.equal(isLookupDate('15/01/2027', now), false)
})

test('local wall times keep the airport clock', () => {
  assert.equal(localWallTime('2027-01-15 14:35+01:00'), '2027-01-15 14:35')
  assert.equal(localWallTime('2027-01-15T09:05:00Z'), '2027-01-15 09:05')
  assert.equal(localWallTime('soon'), null)
  assert.equal(localWallTime(undefined), null)
})

const FIXTURE = [
  {
    number: 'AT 1234',
    status: 'Expected',
    airline: { name: 'Royal Air Maroc', iata: 'AT', icao: 'RAM' },
    departure: {
      airport: { iata: 'CDG', icao: 'LFPG', name: 'Paris Charles de Gaulle', municipalityName: 'Paris' },
      scheduledTime: { utc: '2027-01-15 08:10Z', local: '2027-01-15 09:10+01:00' },
      terminal: '2E',
    },
    arrival: {
      airport: { iata: 'RAK', icao: 'GMMX', name: 'Marrakech Menara', municipalityName: 'Marrakech' },
      scheduledTime: { utc: '2027-01-15 12:35Z', local: '2027-01-15 13:35+01:00' },
      terminal: '1',
    },
  },
  { number: 'AT 1234', status: 'Expected', departure: {}, arrival: {} },
]

test('provider payload maps to the planner DTO, junk rows dropped', () => {
  const flights = mapFlights(FIXTURE, 'AT1234')
  assert.equal(flights.length, 1)
  assert.deepEqual(flights[0], {
    number: 'AT1234',
    airline: { name: 'Royal Air Maroc', iata: 'AT' },
    status: 'Expected',
    departure: {
      airport: { iata: 'CDG', icao: 'LFPG', name: 'Paris Charles de Gaulle', city: 'Paris' },
      scheduledLocal: '2027-01-15 09:10',
      terminal: '2E',
    },
    arrival: {
      airport: { iata: 'RAK', icao: 'GMMX', name: 'Marrakech Menara', city: 'Marrakech' },
      scheduledLocal: '2027-01-15 13:35',
      terminal: '1',
    },
  })
  assert.deepEqual(mapFlights({ nope: true }, 'AT1234'), [])
  assert.deepEqual(mapFlights([], 'AT1234'), [])
})

const reply = (status: number, body: unknown) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response

test('without a key the lookup is unavailable and never calls out', async () => {
  let calls = 0
  const result = await lookupFlight('AT1234', '2027-01-15', {
    key: null,
    fetchFn: async () => {
      calls += 1
      return reply(200, FIXTURE)
    },
  })
  assert.deepEqual(result, { status: 'unavailable', flights: [] })
  assert.equal(calls, 0)
})

test('a found flight is cached; not-found and quota map to typed answers', async () => {
  let calls = 0
  const okFetch = async (url: string | URL | Request, init?: RequestInit) => {
    calls += 1
    assert.match(String(url), /aerodatabox\.p\.rapidapi\.com\/flights\/number\/AT1234\/2027-01-15$/)
    assert.equal((init?.headers as Record<string, string>)['X-RapidAPI-Host'], 'aerodatabox.p.rapidapi.com')
    return reply(200, FIXTURE)
  }
  const first = await lookupFlight('AT1234', '2027-01-15', { key: 'test-key', fetchFn: okFetch as typeof fetch })
  const second = await lookupFlight('AT1234', '2027-01-15', { key: 'test-key', fetchFn: okFetch as typeof fetch })
  assert.equal(first.status, 'ok')
  assert.deepEqual(second, first)
  assert.equal(calls, 1)

  resetFlightCacheForTests()
  const missing = await lookupFlight('AT9999', '2027-01-15', { key: 'test-key', fetchFn: (async () => reply(404, {})) as typeof fetch })
  assert.deepEqual(missing, { status: 'not_found', flights: [] })

  resetFlightCacheForTests()
  const quota = await lookupFlight('AT1234', '2027-01-16', { key: 'test-key', fetchFn: (async () => reply(429, {})) as typeof fetch })
  assert.deepEqual(quota, { status: 'unavailable', flights: [] })

  resetFlightCacheForTests()
  const down = await lookupFlight('AT1234', '2027-01-17', {
    key: 'test-key',
    fetchFn: (async () => {
      throw new Error('network')
    }) as typeof fetch,
  })
  assert.deepEqual(down, { status: 'unavailable', flights: [] })
})

test('without a date the nearest-occurrence endpoint answers, cached apart', async () => {
  const urls: string[] = []
  const fetchFn = async (url: string | URL | Request) => {
    urls.push(String(url))
    return reply(200, FIXTURE)
  }
  const first = await lookupFlight('AT1234', null, { key: 'test-key', fetchFn: fetchFn as typeof fetch })
  const second = await lookupFlight('AT1234', null, { key: 'test-key', fetchFn: fetchFn as typeof fetch })
  assert.equal(first.status, 'ok')
  assert.deepEqual(second, first)
  assert.deepEqual(urls, ['https://aerodatabox.p.rapidapi.com/flights/number/AT1234'])
  // The dated lookup is a different cache entry and still goes out.
  await lookupFlight('AT1234', '2027-01-15', { key: 'test-key', fetchFn: fetchFn as typeof fetch })
  assert.equal(urls.length, 2)
  assert.match(urls[1]!, /\/AT1234\/2027-01-15$/)
})
