import { and, desc, eq, inArray, isNull } from 'drizzle-orm'
import { db } from '../../db/index.js'
import { invites, partners, whatsappOutbox, type PartnerRow } from '../../db/schema.js'
import { env } from '../../env.js'
import { safeEqual, sha256Hex } from '../../lib/crypto.js'
import { httpError } from '../../lib/http-error.js'
import { publicLink } from '../../lib/public-link.js'
import { allowPerHour } from '../../plugins/rate-limit.js'
import { createInvite } from '../auth/index.js'
import { whatsappReady } from '../whatsapp/openwa.js'
import { enqueueWhatsapp } from '../whatsapp/outbox.js'
import { oneLine, partnerLocale, type WaLocale } from '../whatsapp/words.js'
import { tellPartnerState } from './notify.js'

type Of = { name: string; city: string; link: string }
const NOT_LINKED = 'WhatsApp is not linked on this site, so the message is waiting in the queue and nobody has received it.'
const STUCK = 'The message is in the queue but has not left: nothing is draining the WhatsApp queue on this site. Nothing has reached him.'
const TEXT: Record<WaLocale, (of: Of) => string> = {
  en: ({ name, city, link }) => `🔑 *${name}* · ${city}\nWe have your application. Choose your password:\n${link}\n\nValid 7 days, works once. Not you? Ignore this message.`,
  fr: ({ name, city, link }) => `🔑 *${name}* · ${city}\nCandidature reçue. Choisissez votre mot de passe :\n${link}\n\nValable 7 jours, une seule fois. Ce n’est pas vous ? Ignorez ce message.`,
  es: ({ name, city, link }) => `🔑 *${name}* · ${city}\nHemos recibido tu solicitud. Elige tu contraseña:\n${link}\n\nVálido 7 días, un solo uso. ¿No eres tú? Ignora este mensaje.`,
  ar: ({ name, city, link }) => `🔑 *${name}* · ${city}\nتوصلنا بطلبك. اختر كلمة المرور:\n${link}\n\nصالح 7 أيام ولمرة واحدة. لست أنت؟ تجاهل هذه الرسالة.`,
}

const seal = (id: string) => sha256Hex(`${env.SESSION_SECRET}:application:${id}`)

/** Proves later that he is the one who sent this application. A partner's id alone is public. */
export const ticketFor = (partnerId: string) => `${partnerId}.${seal(partnerId)}`

/** The application of a ticket, as long as it is one: no account yet. */
export async function applicationOf(ticket: string): Promise<PartnerRow | undefined> {
  const [id = '', proof = ''] = ticket.split('.')
  if (!safeEqual(proof, seal(id))) return undefined
  const [row] = await db.select().from(partners).where(and(eq(partners.id, id), isNull(partners.userId))).limit(1)
  return row
}

/** The number was wrong: whoever got the first link must not open this account with it. */
export async function dropInvites(partnerId: string): Promise<void> {
  await db.delete(invites).where(and(eq(invites.partnerId, partnerId), isNull(invites.acceptedAt)))
  await db.delete(whatsappOutbox).where(and(eq(whatsappOutbox.partnerId, partnerId), isNull(whatsappOutbox.planId), eq(whatsappOutbox.status, 'pending')))
}

/** The site turns the language in front into his choice, so the page opens in the one he reads. */
async function accountLink(partnerId: string, email: string, locale: WaLocale): Promise<string> {
  const { token } = await createInvite({ email, role: 'partner', partnerId })
  return publicLink(`/${locale}/invite/${token}`)
}

/** An admin approved or paused him. An approved business without an account gets the link to open it. */
export async function tellApproval(partner: PartnerRow): Promise<void> {
  if (!partner.active) return tellPartnerState(partner, 'paused')
  if (partner.userId) return tellPartnerState(partner, 'approved')
  // Without an email there is no account to open: the admin invites him himself.
  const email = partner.details?.email
  if (email) await tellPartnerState(partner, 'approved', await accountLink(partner.id, email, await partnerLocale(partner.id)))
}

/** Queues the message with the link to his account. A link still in line, or just sent, is not doubled. */
export type InviteResult = {
  /** The link to open the account, always: the page shows it when WhatsApp did not take the message. */
  link: string
  /** True only when the message is queued on a linked WhatsApp line, i.e. it can still leave. */
  sent: boolean
  /** Why it is not on its way, in words the page can show as they are. */
  reason: string | null
}

export async function invitePartner(partner: Pick<PartnerRow, 'id' | 'name' | 'city' | 'phone' | 'whatsapp' | 'details'>, locale: WaLocale): Promise<InviteResult> {
  const email = partner.details?.email
  if (!email) throw httpError(409, 'Conflict', 'This application has no email address.')
  const to = partner.whatsapp || partner.phone
  // The link is made once and kept: the page shows it when WhatsApp did not take the message.
  let link: string | null = null
  const linkOf = async () => (link ??= await accountLink(partner.id, email, locale))
  const ready = whatsappReady()
  const mine = and(eq(whatsappOutbox.partnerId, partner.id), isNull(whatsappOutbox.planId), eq(whatsappOutbox.toNumber, to.replace(/\D/g, '')))
  const [last] = await db.select().from(whatsappOutbox).where(and(mine, inArray(whatsappOutbox.status, ['pending', 'sending', 'sent']))).orderBy(desc(whatsappOutbox.createdAt)).limit(1)
  if (last && last.status !== 'sent') return { link: await linkOf(), sent: ready, reason: ready ? null : NOT_LINKED }
  if (last && Date.now() - last.createdAt.getTime() < 55_000) throw httpError(429, 'TooManyRequests', 'Please wait a minute before asking for a new link.')
  if (!allowPerHour(`invite:${partner.id}`, 5)) throw httpError(429, 'TooManyRequests', 'Too many tries. Try again in an hour.')

  const url = await linkOf()
  const message = TEXT[locale]({ name: oneLine(partner.name, 80), city: partner.city, link: url })
  const queued = await enqueueWhatsapp({ toNumber: to, message, kind: 'partner', partnerId: partner.id })
  if (!queued) return { link: url, sent: false, reason: 'That number cannot receive a WhatsApp message.' }
  if (!ready) return { link: url, sent: false, reason: NOT_LINKED }
  // Being linked is not the same as being sent: watch the queue for a moment and say what really happened.
  for (let i = 0; i < 6; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 700))
    const [row] = await db.select().from(whatsappOutbox).where(eq(whatsappOutbox.id, queued)).limit(1)
    if (row?.status === 'sent') return { link: url, sent: true, reason: null }
    if (row?.status === 'failed') return { link: url, sent: false, reason: row.error ?? 'WhatsApp refused the message.' }
  }
  return { link: url, sent: false, reason: STUCK }
}
