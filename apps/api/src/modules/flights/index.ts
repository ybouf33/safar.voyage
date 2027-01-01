import type { FastifyInstance } from 'fastify'
import { env } from '../../env.js'
import { isLookupDate, lookupFlight, normalizeFlightNumber } from './lookup.js'

/**
 * GET /v1/flights/lookup?number=AT1234[&date=2027-01-15]
 * Without a date the provider's nearest occurrence answers, dates included.
 *
 * Public on purpose: the planner asks before any account exists. A small
 * per-address allowance keeps one visitor from spending the provider quota
 * (each uncached lookup costs 2 AeroDataBox units); the cache in lookup.ts
 * does the rest. Answers are typed — ok / not_found / unavailable — so the
 * planner can always fall back to typing the times by hand.
 */
const ALLOWANCE = 30
const WINDOW_MS = 60 * 60_000
const spent = new Map<string, { at: number; count: number }>()

function withinAllowance(address: string): boolean {
  const now = Date.now()
  const held = spent.get(address)
  if (!held || now - held.at > WINDOW_MS) {
    spent.set(address, { at: now, count: 1 })
    return true
  }
  held.count += 1
  return held.count <= ALLOWANCE
}

export async function flightsModule(app: FastifyInstance): Promise<void> {
  /** Whether a flight number can be looked up at all: without a key the planner does not offer it. */
  app.get('/flights/status', async () => ({ lookup: Boolean(env.AERODATABOX_RAPIDAPI_KEY) }))

  app.get('/flights/lookup', async (request, reply) => {
    const query = request.query as { number?: unknown; date?: unknown }
    const number = normalizeFlightNumber(query.number)
    const date = query.date === undefined ? null : isLookupDate(query.date) ? query.date : undefined
    if (!number || date === undefined) {
      return reply.status(400).send({ status: 'invalid', flights: [] })
    }
    if (!withinAllowance(request.ip)) return { status: 'unavailable', flights: [] }
    return lookupFlight(number, date, { key: env.AERODATABOX_RAPIDAPI_KEY })
  })
}
