import { asc, eq, inArray } from 'drizzle-orm'
import { cleanServiceTitle } from '@safar/shared'
import { db } from '../../db/index.js'
import { cities, events, partners, planItems, plans, services, users, type PlanItemRow, type PlanRow } from '../../db/schema.js'
import { offeredServices } from '../../lib/offered-services.js'
import { publicLink } from '../../lib/public-link.js'
import { allowPerHour } from '../../plugins/rate-limit.js'
import { photoOf } from '../../lib/service-photo.js'
import { pushToPlan } from './push.js'
import { enqueueWhatsapp } from '../whatsapp/outbox.js'
import { asLocale, blocks, day, days, fill, lines, money, oneLine, type WaLocale } from '../whatsapp/words.js'

type Words = {
  /** Under the head line of the trip. */
  created: string
  asked: (n: number) => string
  total: string
  follow: string
  accepted: string
  declined: string
  expired: string
  /** He let the 24 hours of a proposal go by. */
  offerExpired: string
  /** He confirmed, then took it back. */
  withdrawn: string
  progress: string
  allConfirmed: string
  replaced: string
  offer: string
  /** Another day or another of his offers, with or without another price. */
  change: string
  insteadOf: string
  offerAsk: string
  cancelled: string
  cancelledBySafar: string
  partnersTold: string
  team: string
  teamAnswer: string
}

const TEXT: Record<WaLocale, Words> = {
  en: {
    asked: (n) => `${n} booking request${n > 1 ? 's' : ''} sent`,
    created: 'Your trip is ready. Review and confirm it:',
    total: 'Total: {total}',
    follow: 'Follow your trip:',
    accepted: '*{partner}* confirmed your booking',
    declined: '*{partner}* declined the request',
    expired: '*{partner}* did not answer in time',
    offerExpired: 'The proposal from *{partner}* has expired',
    withdrawn: '*{partner}* cancelled your booking',
    progress: '{done} of {all} bookings confirmed',
    allConfirmed: 'All your bookings are confirmed. Have a good trip.',
    replaced: 'Another option is ready for you:',
    offer: '*{partner}* proposes a new price',
    change: '*{partner}* proposes a change',
    insteadOf: 'instead of {old}',
    offerAsk: 'Accept or decline within 24 hours:',
    cancelled: '*Trip cancelled*',
    cancelledBySafar: '*Trip cancelled by Safar*',
    partnersTold: 'Your partners have been informed.',
    team: '*Safar team*',
    teamAnswer: 'Reply:',
  },
  fr: {
    asked: (n) => `${n} demande${n > 1 ? 's' : ''} de réservation envoyée${n > 1 ? 's' : ''}`,
    created: 'Votre voyage est prêt. Vérifiez-le et confirmez-le :',
    total: 'Total : {total}',
    follow: 'Suivre votre voyage :',
    accepted: '*{partner}* a confirmé votre réservation',
    declined: '*{partner}* a refusé la demande',
    expired: '*{partner}* n’a pas répondu à temps',
    offerExpired: 'La proposition de *{partner}* a expiré',
    withdrawn: '*{partner}* a annulé votre réservation',
    progress: '{done} réservations confirmées sur {all}',
    allConfirmed: 'Toutes vos réservations sont confirmées. Bon voyage.',
    replaced: 'Une autre option vous attend :',
    offer: '*{partner}* propose un nouveau prix',
    change: '*{partner}* propose une modification',
    insteadOf: 'au lieu de {old}',
    offerAsk: 'Acceptez ou refusez sous 24 h :',
    cancelled: '*Voyage annulé*',
    cancelledBySafar: '*Voyage annulé par Safar*',
    partnersTold: 'Vos partenaires sont informés.',
    team: '*Équipe Safar*',
    teamAnswer: 'Répondre :',
  },
  es: {
    asked: (n) => `${n} solicitud${n > 1 ? 'es' : ''} de reserva enviada${n > 1 ? 's' : ''}`,
    created: 'Tu viaje está listo. Revísalo y confírmalo:',
    total: 'Total: {total}',
    follow: 'Sigue tu viaje:',
    accepted: '*{partner}* ha confirmado tu reserva',
    declined: '*{partner}* ha rechazado la solicitud',
    expired: '*{partner}* no respondió a tiempo',
    offerExpired: 'La propuesta de *{partner}* ha caducado',
    withdrawn: '*{partner}* ha cancelado tu reserva',
    progress: '{done} de {all} reservas confirmadas',
    allConfirmed: 'Todas tus reservas están confirmadas. Buen viaje.',
    replaced: 'Tienes otra opción disponible:',
    offer: '*{partner}* propone un nuevo precio',
    change: '*{partner}* propone un cambio',
    insteadOf: 'en lugar de {old}',
    offerAsk: 'Acepta o rechaza en 24 h:',
    cancelled: '*Viaje cancelado*',
    cancelledBySafar: '*Viaje cancelado por Safar*',
    partnersTold: 'Hemos informado a tus proveedores.',
    team: '*Equipo de Safar*',
    teamAnswer: 'Responder:',
  },
  ar: {
    asked: (n) => `طلبات الحجز المرسلة: ${n}`,
    created: 'رحلتك جاهزة. راجعها وأكّدها:',
    total: 'المجموع: {total}',
    follow: 'تابع رحلتك:',
    accepted: 'أكّد *{partner}* حجزك',
    declined: 'رفض *{partner}* الطلب',
    expired: 'لم يرد *{partner}* في الوقت المحدد',
    offerExpired: 'انتهت مهلة اقتراح *{partner}*',
    withdrawn: 'ألغى *{partner}* حجزك',
    progress: 'الحجوزات المؤكدة: {done} من {all}',
    allConfirmed: 'تم تأكيد جميع حجوزاتك. رحلة موفقة.',
    replaced: 'يوجد خيار آخر لك:',
    offer: 'يقترح *{partner}* سعرًا جديدًا',
    change: 'يقترح *{partner}* تعديلًا',
    insteadOf: 'بدلًا من {old}',
    offerAsk: 'اقبل أو ارفض خلال 24 ساعة:',
    cancelled: '*أُلغيت الرحلة*',
    cancelledBySafar: '*ألغت سفر الرحلة*',
    partnersTold: 'تم إبلاغ الشركاء.',
    team: '*فريق سفر*',
    teamAnswer: 'للرد:',
  },
}

/** Placeholder number used by the demo plan and form hints: never message it. */
const PLACEHOLDER_NUMBER = '212612345678'
/** What the platform writes itself when an answer comes from WhatsApp. No news for the traveller. */
const OWN_NOTE = /^(Accepted|Confirmed|Declined) by /

const localeOfPlan = (plan: PlanRow): WaLocale => asLocale(plan.locale)
/** The traveller's own link: its token lets him answer, edit and cancel. Only ever sent to him. */
const planLink = (plan: PlanRow) => publicLink(`/plan/${plan.publicToken}`)
const PARTY: Record<WaLocale, (n: number) => string> = {
  en: (n) => `${n} guest${n > 1 ? 's' : ''}`,
  fr: (n) => `${n} voyageur${n > 1 ? 's' : ''}`,
  es: (n) => `${n} viajero${n > 1 ? 's' : ''}`,
  ar: (n) => `المسافرون: ${n}`,
}
/** "*Marrakech* · 12–15 janv. · 2 voyageurs": says which trip a message is about. */
const head = (plan: PlanRow) => `*${plan.city}* · ${days(plan.startDate, plan.nights, localeOfPlan(plan))} · ${PARTY[localeOfPlan(plan)](plan.people)}`

const inPlan = (item: PlanItemRow) => item.status !== 'declined' && item.status !== 'expired'
/** Same total as on the site: the services as their partners priced them, with no fee added on top. */
const totalOf = (items: PlanItemRow[]) => Math.round(items.filter(inPlan).reduce((sum, item) => sum + (item.confirmedPriceCents ?? item.proposedTotalCents ?? 0), 0))

async function loadPlan(planId: string) {
  const [plan] = await db.select().from(plans).where(eq(plans.id, planId)).limit(1)
  if (!plan) return null
  return { plan, items: await db.select().from(planItems).where(eq(planItems.planId, planId)) }
}

/** The photo of the first city of a trip, for the messages about the whole of it. */
async function cityPhoto(plan: PlanRow): Promise<string | null> {
  const [city] = await db.select({ image: cities.image }).from(cities).where(eq(cities.name, plan.city.split(' · ')[0]!.trim())).limit(1)
  return city?.image || null
}

async function bookingsOf(itemIds: string[]) {
  if (itemIds.length === 0) return []
  return db
    .select({ item: planItems, title: services.title, partner: partners.name, service: services })
    .from(planItems)
    .innerJoin(services, eq(planItems.serviceId, services.id))
    .innerJoin(partners, eq(planItems.partnerId, partners.id))
    .where(inArray(planItems.id, itemIds))
    .orderBy(asc(planItems.dayIndex))
}

const digitsOf = (number: string | null | undefined) => (number ?? '').replace(/\D/g, '')

/**
 * Puts one message to the traveller in the WhatsApp queue and records what became of it: queued, or
 * skipped with the reason (no number, the demo number, a rate limit). The queue itself records
 * `whatsapp_sent` when it has left. It waits there while no phone is linked, so nothing is lost.
 */
async function deliver(plan: PlanRow, message: string, about: string, skipReason?: string, imageUrl?: string | null): Promise<void> {
  const record = (type: string, payload: Record<string, unknown>) => db.insert(events).values({ planId: plan.id, type, payload: { about, ...payload } })
  const digits = digitsOf(plan.whatsapp)
  const reason = !digits ? 'no_number' : digits === PLACEHOLDER_NUMBER ? 'demo_number' : skipReason
  if (reason) return void (await record('whatsapp_skipped', { reason }))
  const outboxId = await enqueueWhatsapp({ toNumber: digits, message, imageUrl, kind: 'client', planId: plan.id })
  await record(outboxId ? 'whatsapp_queued' : 'whatsapp_skipped', outboxId ? { outboxId } : { reason: 'no_number' })
}

// Creating a plan needs no account, so cap how many messages one visitor or one phone number can
// trigger. The queue already leaves a pause between two messages.
const PER_VISITOR = 20
const PER_NUMBER = 10
const tooMany = (about: string, ip: string, digits: string) =>
  digits && (!allowPerHour(`${about}-ip:${ip}`, PER_VISITOR) || !allowPerHour(`${about}-to:${digits}`, PER_NUMBER)) ? 'rate_limited' : undefined

/** A trip without its own number uses the one saved in the traveller's account. */
async function withNumber(plan: PlanRow): Promise<PlanRow> {
  if (plan.whatsapp || !plan.userId) return plan
  const [owner] = await db.select({ phone: users.phone }).from(users).where(eq(users.id, plan.userId)).limit(1)
  return { ...plan, whatsapp: owner?.phone ?? null }
}

/** A text, or a text under the photo of the service it is about. */
type Note = string | { message: string; imageUrl: string | null }

/** Writes to the traveller of a trip. Never throws: a WhatsApp problem must not break the trip. */
async function tell(planId: string, about: string, write: (loaded: { plan: PlanRow; items: PlanItemRow[]; t: Words; locale: WaLocale }) => Promise<Note | null> | Note | null, ip?: string): Promise<void> {
  try {
    const loaded = await loadPlan(planId)
    if (!loaded) return
    const locale = localeOfPlan(loaded.plan)
    const note = await write({ ...loaded, t: TEXT[locale], locale })
    if (!note) return
    const { message, imageUrl } = typeof note === 'string' ? { message: note, imageUrl: null } : note
    void pushToPlan(loaded.plan, about, message)
    const plan = await withNumber(loaded.plan)
    await deliver(plan, message, about, ip === undefined ? undefined : tooMany(about, ip, digitsOf(plan.whatsapp)), imageUrl)
  } catch (error) {
    console.error(`WhatsApp message (${about}) could not be queued`, error)
  }
}

export const notifyPlanCreated = (planId: string, ip: string): Promise<void> =>
  tell(planId, 'plan_created', async ({ plan, t }) => ({ message: blocks(head(plan), `${t.created}\n${planLink(plan)}`), imageUrl: await cityPhoto(plan) }), ip)

/** The requests are on their way to the partners: how many, for how much, and where to follow them. */
export const notifyPlanConfirmed = (planId: string, ip: string, asked: number): Promise<void> =>
  tell(planId, 'plan_confirmed', async ({ plan, items, t, locale }) => ({ message: blocks(lines(head(plan), t.asked(asked), fill(t.total, { total: money(totalOf(items), locale) })), `${t.follow}\n${planLink(plan)}`), imageUrl: await cityPhoto(plan) }), ip)

/** What a partner proposes instead, in one message for all his bookings of the trip, with the link to answer. */
export const notifyOffers = (planId: string, itemIds: string[]): Promise<void> =>
  tell(planId, 'price_offered', async ({ plan, t, locale }) => {
    const rows = (await bookingsOf(itemIds)).filter(({ item }) => item.offeredPriceCents !== null)
    if (rows.length === 0) return null
    const others = await offeredServices(rows.map(({ item }) => item))
    const more = rows.some(({ item }) => item.offeredDayIndex !== null || item.offeredServiceId !== null)
    const message = blocks(
      fill(more ? t.change : t.offer, { partner: rows[0]!.partner }),
      ...rows.map(({ item, title }) => {
        const other = item.offeredServiceId ? others.get(item.offeredServiceId) : undefined
        const old = item.proposedTotalCents
        const price = item.offeredPriceCents!
        return lines(
          other ? `• ~${cleanServiceTitle(title)}~\n→ *${cleanServiceTitle(other.title)}*` : `• ${cleanServiceTitle(title)}`,
          item.offeredDayIndex !== null && `~${day(plan.startDate, item.dayIndex, locale)}~ → *${day(plan.startDate, item.offeredDayIndex, locale)}*`,
          `*${money(price, locale)}*${old === null || old === price ? '' : ` ${fill(t.insteadOf, { old: money(old, locale) })}`}`,
          item.offerNote && `“${oneLine(item.offerNote, 200)}”`,
        )
      }),
      `${t.offerAsk}\n${planLink(plan)}`,
    )
    // He sees what it is about; another service than the one he chose, above all.
    const other = rows.map(({ item }) => item.offeredServiceId).find(Boolean)
    const [shown] = other ? await db.select().from(services).where(eq(services.id, other)).limit(1) : []
    return { message, imageUrl: shown ? photoOf(shown) : (rows.map((row) => photoOf(row.service)).find(Boolean) ?? null) }
  })

export type PartnerAnswer = 'accepted' | 'declined' | 'expired' | 'offerExpired' | 'withdrawn'

/** What a partner answered, or that he did not, in one message for all his bookings of the trip. */
export const notifyPartnerAnswer = (planId: string, itemIds: string[], answer: PartnerAnswer, note?: string | null, replaced = false): Promise<void> =>
  tell(planId, `item_${answer}`, async ({ plan, items, t, locale }) => {
    const rows = await bookingsOf(itemIds)
    if (rows.length === 0) return null
    const active = items.filter(inPlan)
    const done = active.filter((item) => item.status === 'accepted').length
    // One photo, of the first service confirmed that has one.
    const imageUrl = answer === 'accepted' ? (rows.map((row) => photoOf(row.service)).find(Boolean) ?? null) : null
    const said = note && !OWN_NOTE.test(note) ? oneLine(note, 200) : ''
    const message = blocks(
      lines(
        fill(t[answer], { partner: rows[0]!.partner }),
        ...rows.map(({ item, title }) => `• ${cleanServiceTitle(title)}${answer === 'accepted' && item.confirmedPriceCents ? ` · ${money(item.confirmedPriceCents, locale)}` : ''}`),
        said && `“${said}”`,
      ),
      lines(
        done > 0 && done === active.length ? t.allConfirmed : active.length > 0 && fill(t.progress, { done, all: active.length }),
        answer !== 'accepted' && replaced && t.replaced,
        planLink(plan),
      ),
    )
    return { message, imageUrl }
  })

/** The team picked something else for a booking that fell through. */
export const notifySuggestion = (planId: string, itemId: string): Promise<void> =>
  tell(planId, 'item_suggested', async ({ plan, t, locale }) => {
    const [row] = await bookingsOf([itemId])
    if (!row) return null
    const price = row.item.proposedTotalCents
    const message = blocks(lines(head(plan), `• ${cleanServiceTitle(row.title)}${price === null ? '' : ` · ${money(price, locale)}`}`), `${t.replaced}\n${planLink(plan)}`)
    return { message, imageUrl: photoOf(row.service) }
  })

export const notifyPlanCancelled = (planId: string, bySafar: boolean, partnersTold: boolean): Promise<void> =>
  tell(planId, 'plan_cancelled', ({ plan, t }) => lines(bySafar ? t.cancelledBySafar : t.cancelled, head(plan), partnersTold && t.partnersTold))

/** The team wrote in the conversation of the trip. */
export const notifyTeamMessage = (planId: string, body: string): Promise<void> =>
  tell(planId, 'team_message', ({ plan, t }) => blocks(lines(t.team, `“${oneLine(body, 300)}”`), plan.userId ? `${t.teamAnswer}\n${publicLink('/me/messages')}` : planLink(plan)))
