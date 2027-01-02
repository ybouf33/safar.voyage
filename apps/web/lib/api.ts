import type { ApiError as ApiErrorShape } from '@safar/shared'

const CONFIGURED_API_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000').replace(/\/$/, '')

/**
 * The API address the browser should call. When the site is opened from another device
 * on the network (a phone tapping a WhatsApp link to http://<this PC>:3000), "localhost"
 * would point at that phone, and the API only listens on this PC. So the page asks its own
 * address, and the site passes /v1 on to the API (next.config.ts).
 */
function apiBase(): string {
  if (typeof window === 'undefined') return CONFIGURED_API_URL
  try {
    const url = new URL(CONFIGURED_API_URL)
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
    const here = window.location.hostname
    if (local && here && here !== 'localhost' && here !== '127.0.0.1') {
      return window.location.origin
    }
  } catch {
    // Not a URL: use it as configured.
  }
  return CONFIGURED_API_URL
}
const CSRF_COOKIE = 'safar_csrf'

export class ApiError extends Error {
  status: number
  payload: ApiErrorShape

  constructor(status: number, payload: ApiErrorShape) {
    super(payload.message || `Request failed (${status})`)
    this.name = 'ApiError'
    this.status = status
    this.payload = payload
  }
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null
  for (const part of document.cookie.split(';')) {
    const [key, ...rest] = part.trim().split('=')
    if (key === name) return decodeURIComponent(rest.join('='))
  }
  return null
}

let csrfToken: string | null = null
let csrfRequest: Promise<string> | null = null

/**
 * Double-submit CSRF token. The API sets a readable safar_csrf cookie; on a shared host the
 * cookie is visible to document.cookie. Otherwise the token is fetched from /v1/auth/csrf.
 */
async function ensureCsrf(force = false): Promise<string> {
  const fromCookie = readCookie(CSRF_COOKIE)
  if (fromCookie && !force) {
    csrfToken = fromCookie
    return fromCookie
  }
  if (!csrfRequest) {
    csrfRequest = fetch(`${apiBase()}/v1/auth/csrf`, { credentials: 'include' })
      .then(async (response) => {
        const payload = (await response.json().catch(() => null)) as { token?: string } | null
        if (payload?.token) csrfToken = payload.token
        return csrfToken ?? readCookie(CSRF_COOKIE) ?? ''
      })
      .catch(() => csrfToken ?? readCookie(CSRF_COOKIE) ?? '')
      .finally(() => {
        csrfRequest = null
      })
  }
  return csrfRequest
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase()
  const mutating = !['GET', 'HEAD', 'OPTIONS'].includes(method)

  const send = async (token: string | null) =>
    fetch(`${apiBase()}${path}`, {
      ...init,
      credentials: 'include',
      headers: {
        ...(init.body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(mutating && token ? { 'x-csrf-token': token } : {}),
        ...init.headers,
      },
    })

  let response = await send(mutating ? await ensureCsrf() : null)

  // A stale CSRF token (for example after a cookie reset) gets one fresh retry.
  if (mutating && response.status === 403) {
    const payload = (await response.clone().json().catch(() => null)) as ApiErrorShape | null
    if (payload?.error === 'CsrfError') {
      const fresh = await ensureCsrf(true)
      response = await send(fresh)
    }
  }

  const payload = (await response.json().catch(() => null)) as ApiErrorShape | null
  if (!response.ok) {
    throw new ApiError(response.status, payload ?? { error: 'UnknownError', message: 'Request failed' })
  }
  return payload as T
}

export function apiPath(path: string): string {
  return `/v1${path}`
}

/** Absolute URL of the API for links (for example the public status page is on the web origin). */
export const API_ORIGIN = apiBase()
