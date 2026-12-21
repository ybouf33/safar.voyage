import os from 'node:os'
import { env } from '../env.js'

/** This PC's address on the local network (Wi-Fi or Ethernet), or null. */
function lanAddress(): string | null {
  const candidates: string[] = []
  for (const list of Object.values(os.networkInterfaces())) {
    for (const net of list ?? []) {
      if (net.family === 'IPv4' && !net.internal) candidates.push(net.address)
    }
  }
  // Prefer the usual home and office ranges.
  return (
    candidates.find((ip) => ip.startsWith('192.168.')) ??
    candidates.find((ip) => ip.startsWith('10.')) ??
    candidates.find((ip) => /^172\.(1[6-9]|2\d|3[01])\./.test(ip)) ??
    candidates[0] ??
    null
  )
}

let cached: string | null = null

/**
 * Address used in links sent by WhatsApp. WhatsApp only makes a real address tappable,
 * and "localhost" on a phone is the phone itself, so:
 * - PUBLIC_WEB_ORIGIN when set (the live domain, for example https://safar.voyage);
 * - in development with a localhost WEB_ORIGIN, this PC's network address, so a phone
 *   on the same Wi-Fi can open the link;
 * - otherwise WEB_ORIGIN.
 */
export function publicWebOrigin(): string {
  if (cached) return cached
  const configured = (process.env.PUBLIC_WEB_ORIGIN ?? '').trim().replace(/\/$/, '')
  if (configured) return (cached = configured)
  const origin = new URL(env.WEB_ORIGIN)
  const local = origin.hostname === 'localhost' || origin.hostname === '127.0.0.1'
  if (local && env.NODE_ENV !== 'production') {
    const ip = lanAddress()
    if (ip) {
      origin.hostname = ip
      return (cached = origin.toString().replace(/\/$/, ''))
    }
  }
  return (cached = env.WEB_ORIGIN.replace(/\/$/, ''))
}

/** Full link to a page of the site, for a WhatsApp message. */
export const publicLink = (path: string) => `${publicWebOrigin()}${path.startsWith('/') ? path : `/${path}`}`
