import { CURRENCIES, type Rates, type RatesDto } from '@safar/shared'

/**
 * Live exchange rates, without an account or a key. The first source follows the market through the
 * day; the other two change once a day and only stand in when it does not answer.
 */
type Source = { name: string; url: string; read: (body: any) => Record<string, unknown> | undefined }
const SOURCES: readonly Source[] = [
  { name: 'Coinbase', url: 'https://api.coinbase.com/v2/exchange-rates?currency=EUR', read: (body) => body?.data?.rates },
  { name: 'ExchangeRate-API', url: 'https://open.er-api.com/v6/latest/EUR', read: (body) => body?.rates },
  {
    name: 'Currency-api',
    url: 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/eur.min.json',
    read: (body) => body?.eur && Object.fromEntries(Object.entries(body.eur).map(([code, rate]) => [code.toUpperCase(), rate])),
  },
]
const TTL_MS = 60_000
/** After every source failed, the next try waits a little. */
const RETRY_MS = 15_000
const TIMEOUT_MS = 4_000

let last: RatesDto | null = null
let checkedAt = 0
let asking: Promise<RatesDto | null> | null = null

async function ask({ name, url, read }: Source): Promise<RatesDto | null> {
  try {
    const response = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) })
    if (!response.ok) return null
    const found = read(await response.json())
    const rates = Object.fromEntries(CURRENCIES.map((code) => [code, code === 'EUR' ? 1 : Number(found?.[code])])) as Rates
    // One that is missing or senseless makes the whole answer useless.
    if (CURRENCIES.some((code) => !(rates[code] > 0) || !Number.isFinite(rates[code]))) return null
    return { rates, at: new Date().toISOString(), source: name }
  } catch {
    return null
  }
}

async function refresh(): Promise<RatesDto | null> {
  let found: RatesDto | null = null
  for (const source of SOURCES) {
    found = await ask(source)
    if (found) break
  }
  if (found) last = found
  checkedAt = Date.now() - (found ? 0 : TTL_MS - RETRY_MS)
  return last
}

/** The rates of this minute, or the last ones known. Null only when none was ever read. */
export async function liveRates(): Promise<RatesDto | null> {
  if (Date.now() - checkedAt < TTL_MS) return last
  asking ??= refresh().finally(() => {
    asking = null
  })
  // Once there are some, nobody waits for the newer ones.
  return last ?? asking
}

/** For the tests: the next question asks the sources again. */
export function forgetRates(): void {
  last = null
  checkedAt = 0
}
