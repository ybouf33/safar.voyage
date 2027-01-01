import { isDeepStrictEqual } from 'node:util'
import type { FastifyBaseLogger } from 'fastify'
import { eq, sql } from 'drizzle-orm'
import { applyQuote, type PartnerDetails, type Quote, type Rates, type ServiceDetails, type ServiceInput } from '@safar/shared'
import { db } from '../../db/index.js'
import { partners, services, type ServiceRow } from '../../db/schema.js'
import { httpError } from '../../lib/http-error.js'
import { syncDriver } from '../partner/own.js'
import { liveRates } from './rates.js'

/** The highest price the forms accept, in euro cents. */
const MOST = 10_000_000

async function ratesOrFail(): Promise<Rates> {
  const live = await liveRates()
  // Not a 5xx: those never say why.
  if (!live) throw httpError(409, 'Conflict', 'Exchange rates are not available right now. Try again in a minute, or write your prices in euros.')
  return live.rates
}

function assertFits(value: unknown): void {
  if (typeof value === 'number' ? value > MOST : false) throw httpError(400, 'BadRequest', 'This price is too high.')
}

/** His price and the ones in the details of an offer, in euros, whatever currency he wrote them in. */
function offerInEuros(priceCents: number, details: ServiceDetails, quote: Quote, rates: Rates) {
  const counted = applyQuote({ priceCents, ...details }, quote, rates)
  const { priceCents: price, ...rest } = counted.value
  return { priceCents: price, details: { ...rest, quote: counted.quote } as ServiceDetails }
}

export async function inEuros<T extends Partial<ServiceInput>>(input: T, before?: ServiceRow): Promise<T> {
  const written = input.currency && input.currency !== 'EUR' && input.priceCents !== undefined ? input.currency : null
  const quote = input.details?.quote ?? (written ? { currency: written, cents: { priceCents: input.priceCents! } } : null)
  if (quote && quote.currency !== 'EUR') {
    const priceCents = input.priceCents ?? before?.priceCents ?? 0
    const counted = offerInEuros(priceCents, (input.details ?? before?.details ?? {}) as ServiceDetails, quote, await ratesOrFail())
    assertFits(counted.priceCents)
    if (priceCents > 0 && counted.priceCents < 1) throw httpError(400, 'BadRequest', 'Write a price above zero.')
    return { ...input, ...counted, currency: 'EUR' }
  }
  // A new price in euros alone: what he once wrote in another currency no longer counts.
  if (input.priceCents !== undefined && !input.details && before?.details?.quote) return { ...input, details: { ...before.details, quote: null }, currency: 'EUR' }
  return input.currency ? { ...input, currency: 'EUR' } : input
}

export async function detailsInEuros<T extends PartnerDetails>(details: T): Promise<T> {
  if (!details.quote || details.quote.currency === 'EUR') return details
  const counted = applyQuote(details, details.quote, await ratesOrFail())
  return { ...counted.value, quote: counted.quote }
}

/** Counts every price that was written in another currency again. What a traveller already booked keeps its price. */
export async function refreshQuotes(): Promise<number> {
  const live = await liveRates()
  if (!live) return 0
  let changed = 0
  const offers = await db.select({ id: services.id }).from(services).where(sql`json_type(json_extract(${services.details}, '$.quote')) = 'OBJECT'`)
  for (const { id } of offers) {
    await db.transaction(async (tx) => {
      const [row] = await tx.select().from(services).where(eq(services.id, id)).for('update')
      if (!row?.details?.quote || row.priceCents === null) return
      const next = offerInEuros(row.priceCents, row.details, row.details.quote, live.rates)
      if (next.priceCents === row.priceCents && isDeepStrictEqual(next.details, row.details)) return
      await tx.update(services).set(next).where(eq(services.id, id))
      changed += 1
    })
  }
  const businesses = await db.select({ id: partners.id }).from(partners).where(sql`json_type(json_extract(${partners.details}, '$.quote')) = 'OBJECT'`)
  for (const { id } of businesses) {
    const saved = await db.transaction(async (tx) => {
      const [row] = await tx.select().from(partners).where(eq(partners.id, id)).for('update')
      if (!row?.details?.quote) return null
      const next = applyQuote(row.details, row.details.quote, live.rates)
      const details = { ...next.value, quote: next.quote }
      if (isDeepStrictEqual(details, row.details)) return null
      await tx.update(partners).set({ details }).where(eq(partners.id, id))
      return { ...row, details }
    })
    if (!saved) continue
    changed += 1
    await syncDriver(saved)
  }
  return changed
}

const EVERY_MS = 30 * 60_000
export function startQuoteRefresh(log: FastifyBaseLogger): void {
  const run = () => void refreshQuotes().catch((error) => log.error(error, 'Prices in other currencies were not counted again'))
  run()
  setInterval(run, EVERY_MS).unref?.()
}
