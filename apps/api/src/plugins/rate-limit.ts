/**
 * Sign-in rate limit: 5 failed attempts per minute per IP and per email,
 * then a 15 minute lockout. Keyed by the email string regardless of whether
 * an account exists, so a lockout never reveals that an email is registered.
 */
const WINDOW_MS = 60 * 1000
const MAX_ATTEMPTS = 5
const LOCKOUT_MS = 15 * 60 * 1000

type Entry = { failures: number[]; lockedUntil: number }

const byIp = new Map<string, Entry>()
const byEmail = new Map<string, Entry>()

function prune(entry: Entry, now: number): void {
  if (entry.lockedUntil <= now) entry.lockedUntil = 0
  entry.failures = entry.failures.filter((at) => now - at < WINDOW_MS)
}

function lockRemaining(entry: Entry | undefined, now: number): number {
  if (!entry) return 0
  prune(entry, now)
  return Math.max(0, entry.lockedUntil - now)
}

/** Milliseconds until the IP or email may try again, 0 when not locked. */
export function loginLockedFor(ip: string, email: string): number {
  const now = Date.now()
  return Math.max(lockRemaining(byIp.get(ip), now), lockRemaining(byEmail.get(email), now))
}

function record(map: Map<string, Entry>, key: string, now: number): void {
  const entry = map.get(key) ?? { failures: [], lockedUntil: 0 }
  prune(entry, now)
  entry.failures.push(now)
  if (entry.failures.length >= MAX_ATTEMPTS) {
    entry.lockedUntil = now + LOCKOUT_MS
    entry.failures = []
  }
  map.set(key, entry)
}

export function recordLoginFailure(ip: string, email: string): void {
  const now = Date.now()
  record(byIp, ip, now)
  record(byEmail, email, now)
}

export function clearLoginFailures(ip: string, email: string): void {
  byIp.delete(ip)
  byEmail.delete(email)
}

const HOUR_MS = 60 * 60 * 1000
const recent = new Map<string, number[]>()

/** Counts one more use of this key and says whether it is still within `max` an hour. */
export function allowPerHour(key: string, max: number): boolean {
  const now = Date.now()
  for (const [other, times] of recent) if (now - times[times.length - 1]! > HOUR_MS) recent.delete(other)
  const times = (recent.get(key) ?? []).filter((at) => now - at < HOUR_MS)
  if (times.length >= max) return false
  recent.set(key, [...times, now])
  return true
}

/** Test helper: drop all counters. */
export function resetLoginRateLimit(): void {
  byIp.clear()
  byEmail.clear()
  recent.clear()
}

export const LOGIN_LOCKOUT_MINUTES = LOCKOUT_MS / 60_000
