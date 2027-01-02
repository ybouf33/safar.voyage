import { createHmac, timingSafeEqual } from 'node:crypto'
import { env } from '../../env.js'
import { publicLink } from '../../lib/public-link.js'
import type { WaLocale } from '../whatsapp/words.js'

/** Longer than a request can stay open: his 24 hours, then the traveller's for a proposal. */
const LIFE_MS = 8 * 24 * 60 * 60 * 1000
const BODY = 36
const SEAL = 16

const seal = (body: Buffer) => createHmac('sha256', env.SESSION_SECRET).update('partner-answer:').update(body).digest().subarray(0, SEAL)
const uuid = (bytes: Buffer) => bytes.toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')

/**
 * The key in the link of a WhatsApp request. It answers for one partner on one trip and nothing else,
 * so he needs no password on his phone. Sealed, not stored.
 */
export function answerToken(planId: string, partnerId: string, now = Date.now(), life = LIFE_MS): string {
  const body = Buffer.alloc(BODY)
  body.write(planId.replace(/-/g, ''), 0, 'hex')
  body.write(partnerId.replace(/-/g, ''), 16, 'hex')
  body.writeUInt32BE(Math.floor((now + life) / 1000), 32)
  return Buffer.concat([body, seal(body)]).toString('base64url')
}

export function readAnswerToken(token: string): { planId: string; partnerId: string } | null {
  const raw = Buffer.from(token, 'base64url')
  if (raw.length !== BODY + SEAL) return null
  const body = raw.subarray(0, BODY)
  if (!timingSafeEqual(raw.subarray(BODY), seal(body)) || body.readUInt32BE(32) * 1000 < Date.now()) return null
  return { planId: uuid(body.subarray(0, 16)), partnerId: uuid(body.subarray(16, 32)) }
}

/**
 * The page where he answers a request. `confirm` and `decline` answer it as the page opens (the page
 * sends the answer itself, so a link preview never does); `change` opens it on his changes.
 */
export const answerLink = (planId: string, partnerId: string, locale: WaLocale, what?: 'confirm' | 'decline' | 'change') =>
  publicLink(`/${locale}/answer/${answerToken(planId, partnerId)}${what ? `?do=${what}` : ''}`)

/** The link under a confirmation: the same page, opened on its cancellation. Over after a day. */
export const cancelLink = (planId: string, partnerId: string, locale: WaLocale) =>
  publicLink(`/${locale}/answer/${answerToken(planId, partnerId, Date.now(), 24 * 60 * 60 * 1000)}?do=cancel`)
