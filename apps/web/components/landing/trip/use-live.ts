'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { distanceKm, type GeoRouteDto } from '@safar/shared'
import { ApiError, apiFetch, apiPath } from '@/lib/api'
import type { LonLat } from '../planner/road'

const read = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const write = (key: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  } catch {
    // Private browsing: it lasts as long as the page.
  }
}
export const metersBetween = (a: LonLat, b: LonLat) => distanceKm(a[1], a[0], b[1], b[0]) * 1000

/* ---------- Notifications ---------- */

/** 'install' is an iPhone whose browser only receives them once the site is on the Home Screen. */
export type PushState = 'off' | 'on' | 'blocked' | 'install' | 'none'
const SW = '/trip-sw.js'

function pushState(): PushState {
  const phone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  if (!window.isSecureContext) return 'none'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return phone ? 'install' : 'none'
  return Notification.permission === 'denied' ? 'blocked' : 'off'
}
const bytesOf = (key: string) => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (one) => one.charCodeAt(0))

/** This browser following one trip. `send` carries the trip's own key. */
export function useTripPush(planId: string, send: (path: string, body: unknown) => Promise<unknown>) {
  const [state, setState] = useState<PushState>('none')
  const flag = `safar-push:${planId}`
  useEffect(() => {
    const now = pushState()
    setState(now)
    if (now !== 'off' || Notification.permission !== 'granted' || !read(flag)) return
    let gone = false
    void navigator.serviceWorker
      .getRegistration(SW)
      .then((one) => one?.pushManager.getSubscription())
      .then((held) => !gone && held && setState('on'))
      .catch(() => undefined)
    return () => {
      gone = true
    }
  }, [flag])

  /** Asks the browser, then the server. Throws when either could not be reached. */
  const enable = async (): Promise<PushState> => {
    const now = pushState()
    if (now !== 'off') {
      setState(now)
      return now
    }
    const answer = await Notification.requestPermission()
    if (answer !== 'granted') {
      const next = answer === 'denied' ? 'blocked' : 'off'
      setState(next)
      return next
    }
    await navigator.serviceWorker.register(SW)
    const { pushManager } = await navigator.serviceWorker.ready
    const { key } = await apiFetch<{ key: string }>(apiPath('/push/key'))
    const ours = bytesOf(key)
    let held = await pushManager.getSubscription()
    const before = held?.options.applicationServerKey
    // Subscribed with another key: this server could never write to it.
    if (held && before && new Uint8Array(before).join() !== ours.join()) {
      await held.unsubscribe()
      held = null
    }
    held ??= await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: ours })
    const { endpoint, keys } = held.toJSON()
    await send('/push', { endpoint, p256dh: keys?.p256dh, auth: keys?.auth })
    write(flag, '1')
    setState('on')
    return 'on'
  }
  /** Only this trip: another one followed in the same browser goes on. */
  const disable = async () => {
    const held = await (await navigator.serviceWorker.getRegistration(SW))?.pushManager.getSubscription()
    if (held) await send('/push/off', { endpoint: held.endpoint })
    write(flag, null)
    setState('off')
  }
  return { state, enable, disable }
}

/** A notification of the page itself, for when it is open but out of sight. */
export async function tellHere(title: string, body: string, url: string) {
  if (!('Notification' in window) || Notification.permission !== 'granted' || document.visibilityState === 'visible') return
  const worker = await navigator.serviceWorker.getRegistration(SW)
  await worker?.showNotification(title, { body, tag: `here:${url}`, icon: '/icon-safar.png', data: { url } })
}

/* ---------- Where he is ---------- */

export type LiveState = 'off' | 'finding' | 'on' | 'blocked' | 'lost' | 'none'
/** Standing still, a phone still wanders by a few metres. */
const STEP_M = 15

/** His position while he wants it followed. It stays on this page: nothing here sends or keeps it. */
export function useLivePosition(planId: string, allowed: boolean) {
  const flag = `safar-live:${planId}`
  const [wanted, setWanted] = useState(false)
  const [state, setState] = useState<LiveState>('off')
  const [at, setAt] = useState<LonLat | null>(null)

  // He left it on: it goes on by itself, but only where the browser does not have to ask again.
  useEffect(() => {
    if (!allowed || !read(flag) || !navigator.permissions) return
    let gone = false
    void navigator.permissions
      .query({ name: 'geolocation' })
      .then((one) => !gone && one.state === 'granted' && setWanted(true))
      .catch(() => undefined)
    return () => {
      gone = true
    }
  }, [flag, allowed])

  const on = wanted && allowed
  useEffect(() => {
    if (!on) return
    if (!window.isSecureContext || !navigator.geolocation) return setState('none')
    setState('finding')
    const watch = navigator.geolocation.watchPosition(
      ({ coords }) => {
        const next: LonLat = [coords.longitude, coords.latitude]
        setAt((now) => (now && metersBetween(now, next) < STEP_M ? now : next))
        setState('on')
      },
      (error) => {
        if (error.code !== error.PERMISSION_DENIED) return setState('lost')
        write(flag, null)
        setWanted(false)
        setState('blocked')
      },
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 30_000 },
    )
    return () => {
      navigator.geolocation.clearWatch(watch)
      setAt(null)
      setState((now) => (now === 'blocked' ? now : 'off'))
    }
  }, [on, flag])

  const start = useCallback(() => {
    write(flag, '1')
    setWanted(true)
  }, [flag])
  const stop = useCallback(() => {
    write(flag, null)
    setWanted(false)
  }, [flag])
  return { on, state, at, start, stop }
}

/** Looked up again once he has moved this far, and never more often than this. */
const MOVED_M = 150
const EVERY_MS = 20_000

/** The road from where he is to the next place. 'away' when he is not in Morocco. */
export function useLiveRoad(at: LonLat | null, to: LonLat | null): GeoRouteDto | 'away' | null {
  const [found, setFound] = useState<{ to: string; road: GeoRouteDto | 'away' | null } | null>(null)
  const last = useRef<{ at: LonLat; to: string; time: number } | null>(null)
  const [turn, setTurn] = useState(0)
  const goal = to ? to.join() : ''
  useEffect(() => {
    if (!at || !goal) return
    const before = last.current
    const same = before?.to === goal
    if (same && metersBetween(before.at, at) < MOVED_M) return
    const wait = same ? before.time + EVERY_MS - Date.now() : 0
    if (wait > 0) {
      const timer = window.setTimeout(() => setTurn((n) => n + 1), wait)
      return () => window.clearTimeout(timer)
    }
    last.current = { at, to: goal, time: Date.now() }
    const [lon, lat] = goal.split(',')
    apiFetch<{ route: GeoRouteDto | null }>(apiPath(`/geo/route?live=1&from=${at[1].toFixed(4)},${at[0].toFixed(4)}&to=${lat},${lon}`)).then(
      ({ route }) => {
        // Busy for a moment: the road already drawn stays.
        if (last.current?.to === goal) setFound((now) => (route || now?.to !== goal ? { to: goal, road: route } : now))
      },
      (caught) => {
        if (caught instanceof ApiError && caught.status === 400 && last.current?.to === goal) setFound({ to: goal, road: 'away' })
      },
    )
  }, [at, goal, turn])
  return at && found?.to === goal ? found.road : null
}

/* ---------- What he has done ---------- */

/** The places he ticked off, kept in this browser. */
export function useDone(planId: string) {
  const key = `safar-done:${planId}`
  const [done, setDone] = useState<string[]>([])
  useEffect(() => {
    try {
      const saved: unknown = JSON.parse(read(key) ?? '[]')
      if (Array.isArray(saved)) setDone(saved.filter((one): one is string => typeof one === 'string'))
    } catch {
      // Not ours any more: he starts with a clean day.
    }
  }, [key])
  const toggle = (id: string) => {
    const next = done.includes(id) ? done.filter((one) => one !== id) : [...done, id]
    setDone(next)
    write(key, JSON.stringify(next))
  }
  return { done, toggle }
}
