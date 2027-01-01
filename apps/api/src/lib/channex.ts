import { and, count, eq, sql } from 'drizzle-orm'
import { CHANNEX_SERVERS, type ChannexServer, type ChannexStateDto } from '@safar/shared'
import { db } from '../db/index.js'
import { appSettings, channelAccounts } from '../db/schema.js'
import { mask } from './geocoder-settings.js'

/**
 * Channex is the company that is allowed to speak with Airbnb and Booking.com. Neither of them gives
 * keys to a new site, so Safar uses the Channex key an admin saves on /admin/keys.
 */
const SETTING = 'channex.key'
const HOST: Record<ChannexServer, string> = { staging: 'https://staging.channex.io', live: 'https://app.channex.io' }
const WAIT_MS = 25_000

export type ChannexAccess = { key: string; server: ChannexServer }
const isServer = (value: unknown): value is ChannexServer => CHANNEX_SERVERS.includes(value as ChannexServer)

async function readSaved(): Promise<ChannexAccess | null> {
  const [row] = await db.select().from(appSettings).where(eq(appSettings.key, SETTING)).limit(1)
  const value = row?.value as Partial<ChannexAccess> | undefined
  return value && typeof value.key === 'string' && value.key && isServer(value.server) ? { key: value.key, server: value.server } : null
}
function fromEnvironment(): ChannexAccess | null {
  const key = process.env.CHANNEX_API_KEY?.trim()
  const server = process.env.CHANNEX_SERVER?.trim()
  return key ? { key, server: isServer(server) ? server : 'staging' } : null
}
export const channexAccess = async (): Promise<ChannexAccess | null> => (await readSaved()) ?? fromEnvironment()

export async function saveChannexKey(value: ChannexAccess): Promise<void> {
  await db.insert(appSettings).values({ key: SETTING, value }).onDuplicateKeyUpdate({ set: { value } })
  lastProblem = null
}
export async function clearChannexKey(): Promise<void> {
  await db.delete(appSettings).where(eq(appSettings.key, SETTING))
  lastProblem = null
}

/** `status` is 0 when Channex did not answer at all. */
export class ChannexError extends Error {
  constructor(readonly status: number, readonly detail: string) {
    super(`Channex answered ${status || 'nothing'}: ${detail}`)
  }
}
let lastProblem: ChannexStateDto['problem'] = null

async function send<T>(access: ChannexAccess, method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown): Promise<T> {
  let response: Response
  let text: string
  try {
    response = await fetch(`${HOST[access.server]}/api/v1${path}`, {
      method,
      headers: { 'user-api-key': access.key, accept: 'application/json', ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(WAIT_MS),
      redirect: 'error',
    })
    text = await response.text()
  } catch {
    throw new ChannexError(0, 'no answer')
  }
  let data: unknown = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    throw new ChannexError(response.ok ? 502 : response.status, 'not a JSON answer')
  }
  if (response.ok) return data as T
  throw new ChannexError(response.status, JSON.stringify((data as { errors?: unknown } | null)?.errors ?? data).slice(0, 400))
}

/** One call to Channex with the saved key. What it refuses is kept for the admin page. */
export async function channex<T>(access: ChannexAccess, method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown): Promise<T> {
  try {
    return await send<T>(access, method, path, body)
  } catch (error) {
    if (error instanceof ChannexError) lastProblem = { at: new Date().toISOString(), call: `${method} ${path.split('?')[0]}`, text: error.status ? `${error.status} ${error.detail}` : error.detail }
    throw error
  }
}

export async function tryChannex(access: ChannexAccess): Promise<'ok' | 'refused' | 'unreachable'> {
  try {
    await send(access, 'GET', '/properties?pagination[page]=1&pagination[limit]=1')
    return 'ok'
  } catch (error) {
    return error instanceof ChannexError && (error.status === 401 || error.status === 403) ? 'refused' : 'unreachable'
  }
}

export async function channexState(): Promise<ChannexStateDto> {
  const saved = await readSaved()
  const access = saved ?? fromEnvironment()
  if (!access) return { configured: false, masked: '', source: 'none', server: 'staging', check: null, partners: 0, problem: null }
  const [check, [row]] = await Promise.all([
    tryChannex(access),
    db.select({ value: count() }).from(channelAccounts).where(and(eq(channelAccounts.server, access.server), sql`json_length(${channelAccounts.sites}) > 0`)),
  ])
  return { configured: true, masked: mask(access.key), source: saved ? 'database' : 'environment', server: access.server, check, partners: Number(row?.value ?? 0), problem: lastProblem }
}
