import { PREF_KEYS, type PrefKey, type Prefs } from '@safar/shared'
import { apiFetch, apiPath } from './api'

/**
 * Settings are written to localStorage (instant, also used before sign-in) and saved to the
 * account in the database, so they follow the person to another browser.
 */
const OWNER_KEY = 'safar-prefs-user'
const LISTS: PrefKey[] = ['safar-admin-notif-dismissed', 'safar-wa-read']

let loadedFor: string | null = null

/** Preferences belong to one role's account; sessions are separate per role. */
function panelRole(): string {
  const path = window.location.pathname
  return path.startsWith('/partner') ? 'partner' : path.startsWith('/admin') ? 'admin' : 'traveller'
}
let pending: Prefs = {}
let timer: number | undefined

function flush() {
  window.clearTimeout(timer)
  if (Object.keys(pending).length === 0) return
  const body = JSON.stringify(pending)
  pending = {}
  void apiFetch(apiPath(`/me/preferences?role=${panelRole()}`), { method: 'PATCH', body }).catch(() => undefined)
}

export function savePref(key: PrefKey, value: string) {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Storage can be blocked; the account copy below still works.
  }
  if (!loadedFor) return
  pending[key] = value
  window.clearTimeout(timer)
  timer = window.setTimeout(flush, 600)
}

function parseList(value: string | null | undefined): string[] {
  try {
    const list: unknown = JSON.parse(value || '[]')
    return Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

function combine(key: PrefKey, local: string | null, remote: string | undefined): string | null {
  if (LISTS.includes(key)) return JSON.stringify([...new Set([...parseList(remote), ...parseList(local)])].slice(-2000))
  if (key === 'safar-admin-notif-seen' || key === 'safar-me-notif-seen') return String(Math.max(Number(local) || 0, Number(remote) || 0))
  // The language picked on the public pages of this browser is the most recent choice.
  if (key === 'safar-locale' || key === 'safar-currency') return local ?? remote ?? null
  return remote ?? local
}

/** Called once after sign-in, before the panel shows. Never blocks the panel when it fails. */
export async function loadPrefs(userId: string): Promise<void> {
  if (loadedFor === userId) return
  try {
    const remote = await apiFetch<Prefs>(apiPath(`/me/preferences?role=${panelRole()}`))
    const owner = window.localStorage.getItem(OWNER_KEY)
    const mine = owner === null || owner === userId
    loadedFor = userId
    pending = {}
    window.localStorage.setItem(OWNER_KEY, userId)
    for (const key of PREF_KEYS) {
      const current = window.localStorage.getItem(key)
      const next = combine(key, mine ? current : null, remote[key])
      if (next === null) continue
      if (next !== current) {
        window.localStorage.setItem(key, next)
        // The theme, language and read-state hooks already follow changes made in another tab.
        window.dispatchEvent(new StorageEvent('storage', { key, newValue: next }))
      }
      if (next !== remote[key]) savePref(key, next)
    }
  } catch {
    // Offline or blocked storage: the panel works with this browser's own settings.
  }
}

const TRIPS_KEY = 'safar-my-trips'

function myTrips(): string[] {
  try {
    return parseList(window.localStorage.getItem(TRIPS_KEY))
  } catch {
    return []
  }
}

/**
 * Trips created in this browser, so their WhatsApp messages follow the language picked here.
 * Kept as "id.token": the API only changes a trip for whoever holds the token of its link.
 */
export function rememberTrip(id: string, token: string) {
  try {
    const others = myTrips().filter((other) => other.split('.')[0] !== id)
    window.localStorage.setItem(TRIPS_KEY, JSON.stringify([`${id}.${token}`, ...others].slice(0, 10)))
  } catch {
    // Storage can be blocked; the trip keeps the language it was created in.
  }
}

/** WhatsApp messages of the trips made in this browser switch to this language. */
export function syncTripLocale(locale: string) {
  for (const trip of myTrips()) {
    // Trips remembered before the token was kept have only an id: those still work for their signed-in owner.
    const [id = '', token = ''] = trip.split('.')
    void apiFetch(apiPath(`/plans/${encodeURIComponent(id)}/locale`), {
      method: 'PATCH',
      headers: token ? { 'x-plan-token': token } : {},
      body: JSON.stringify({ locale }),
    }).catch(() => undefined)
  }
}

/** Public pages: saves the language or the currency to the account when this browser has signed in before. */
export function syncAccountPref(key: PrefKey, value: string) {
  try {
    if (!window.localStorage.getItem(OWNER_KEY)) return
  } catch {
    return
  }
  void apiFetch(apiPath(`/me/preferences?role=${panelRole()}`), { method: 'PATCH', body: JSON.stringify({ [key]: value }) }).catch(() => undefined)
}

/** Fired after the profile changes so the shells read the account again. */
export const USER_CHANGED_EVENT = 'safar:user'
