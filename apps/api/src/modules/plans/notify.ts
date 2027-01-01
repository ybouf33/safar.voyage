import { asc, eq, inArray } from 'drizzle-orm'
import { cleanServiceTitle } from '@safar/shared'
import { db } from '../../db/index.js'
import { events, partners, planItems, plans, services, users, type PlanItemRow, type PlanRow } from '../../db/schema.js'
import { offeredServices } from '../../lib/offered-services.js'
import { publicLink } from '../../lib/public-link.js'
import { allowPerHour } from '../../plugins/rate-limit.js'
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
    created: 'Your trip is ready. Check it and confirm it:',
    asked: (n) => (n > 1 ? `📨 ${n} requests sent to the partners` : '📨 1 request sent to the partner'),
    total: 'Total {total}, fees included',
    follow: 'Every answer comes to you here. Follow your trip:',
    accepted: '✅ *{partner}* confirmed',
    declined: '❌ *{partner}* declined',
    expired: '⌛ *{partner}* did not answer in time',
    offerExpired: '⌛ The proposal of *{partner}* has expired',
    progress: '{done} of {all} bookings confirmed',
    allConfirmed: '🎉 Everything is confirmed. Have a great trip!',
    replaced: '🔁 We found another option. Confirm it here:',
    offer: '💬 *{partner}* asks another price',
    change: '✏️ *{partner}* proposes a change',
    insteadOf: 'instead of {old}',
    offerAsk: 'Accept or refuse within 24 h:',
    cancelled: '🚫 *Trip cancelled*',
    cancelledBySafar: '🚫 *Safar cancelled your trip*',
    partnersTold: 'The partners are told.',
    team: '💬 *The Safar team*',
    teamAnswer: 'Answer:',
  },
  fr: {
    created: 'Votre voyage est prêt. Vérifiez-le et confirmez-le :',
    asked: (n) => (n > 1 ? `📨 ${n} demandes envoyées aux partenaires` : '📨 1 demande envoyée au partenaire'),
    total: 'Total {total}, frais inclus',
    follow: 'Vous recevez chaque réponse ici. Suivre votre voyage :',
    accepted: '✅ *{partner}* a confirmé',
    declined: '❌ *{partner}* a refusé',
    expired: '⌛ *{partner}* n’a pas répondu à temps',
    offerExpired: '⌛ La proposition de *{partner}* a expiré',
    progress: '{done} réservations confirmées sur {all}',
    allConfirmed: '🎉 Tout est confirmé. Bon voyage !',
    replaced: '🔁 Nous avons trouvé une autre option. À confirmer ici :',
    offer: '💬 *{partner}* propose un autre prix',
    change: '✏️ *{partner}* propose un changement',
    insteadOf: 'au lieu de {old}',
    offerAsk: 'Acceptez ou refusez sous 24 h :',
    cancelled: '🚫 *Voyage annulé*',
    cancelledBySafar: '🚫 *Safar a annulé votre voyage*',
    partnersTold: 'Les partenaires sont prévenus.',
    team: '💬 *L’équipe Safar*',
    teamAnswer: 'Répondre :',
  },
  es: {
    created: 'Tu viaje está listo. Revísalo y confírmalo:',
    asked: (n) => (n > 1 ? `📨 ${n} solicitudes enviadas a los socios` : '📨 1 solicitud enviada al socio'),
    total: 'Total {total}, comisión incluida',
    follow: 'Recibirás aquí cada respuesta. Sigue tu viaje:',
    accepted: '✅ *{partner}* ha confirmado',
    declined: '❌ *{partner}* ha rechazado',
    expired: '⌛ *{partner}* no respondió a tiempo',
    offerExpired: '⌛ La propuesta de *{partner}* ha caducado',
    progress: '{done} de {all} reservas confirmadas',
    allConfirmed: '🎉 Todo está confirmado. ¡Buen viaje!',
    replaced: '🔁 Hemos encontrado otra opción. Confírmala aquí:',
    offer: '💬 *{partner}* propone otro precio',
    change: '✏️ *{partner}* propone un cambio',
    insteadOf: 'en lugar de {old}',
    offerAsk: 'Acéptalo o recházalo en 24 h:',
    cancelled: '🚫 *Viaje cancelado*',
    cancelledBySafar: '🚫 *Safar ha cancelado tu viaje*',
    partnersTold: 'Hemos avisado a los socios.',
    team: '💬 *El equipo de Safar*',
    teamAnswer: 'Responder:',
  },
  ar: {
    created: 'رحلتك جاهزة. راجعها وأكّدها:',
    asked: (n) => `📨 الطلبات المرسلة إلى الشركاء: ${n}`,
    total: 'المجموع {total} شامل الرسوم',
    follow: 'يصلك كل رد هنا. تابع رحلتك:',
    accepted: '✅ أكّد *{partner}* الحجز',
    declined: '❌ رفض *{partner}* الحجز',
    expired: '⌛ لم يرد *{partner}* في الوقت المحدد',
    offerExpired: '⌛ انتهت مهلة اقتراح *{partner}*',
    progress: 'الحجوزات المؤكدة: {done} من {all}',
    allConfirmed: '🎉 تم تأكيد كل شيء. رحلة سعيدة!',
    replaced: '🔁 وجدنا خيارًا آخر. أكّده هنا:',
    offer: '💬 يقترح *{partner}* سعرًا آخر',
    change: '✏️ يقترح *{partner}* تعديلًا',
    insteadOf: 'بدلًا من {old}',
    offerAsk: 'اقبله أو ارفضه خلال 24 ساعة:',
    cancelled: '🚫 *أُلغيت الرحلة*',
    cancelledBySafar: '🚫 *ألغت سفر رحلتك*',
    partnersTold: 'أبلغنا الشركاء.',
    team: '💬 *فريق سفر*',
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
/** "*Marrakech* · 12–15 janv. · 👥 2": says which trip a message is about. */
const head = (plan: PlanRow) => `*${plan.city}* · ${days(plan.startDate, plan.nights, localeOfPlan(plan))} · 👥 ${plan.people}`

const inPlan = (item: PlanItemRow) => item.status !== 'declined' && item.status !== 'expired'
/** Same total as on the site: the services as their partners priced them, with no fee added on top. */
const totalOf = (items: PlanItemRow[]) => Math.round(items.filter(inPlan).reduce((sum, item) => sum + (item.confirmedPriceCents ?? item.proposedTotalCents ?? 0), 0))

async function loadPlan(planId: string) {
  const [plan] = await db.select().from(plans).where(eq(plans.id, planId)).limit(1)
  if (!plan) return null
  return { plan, items: await db.select().from(planItems).where(eq(planItems.planId, planId)) }
}

async function bookingsOf(itemIds: string[]) {
  if (itemIds.length === 0) return []
  return db
    .select({ item: planItems, title: services.title, partner: partners.name })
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
async function deliver(plan: PlanRow, message: string, about: string, skipReason?: string): Promise<void> {
  const record = (type: string, payload: Record<string, unknown>) => db.insert(events).values({ planId: plan.id, type, payload: { about, ...payload } })
  const digits = digitsOf(plan.whatsapp)
  const reason = !digits ? 'no_number' : digits === PLACEHOLDER_NUMBER ? 'demo_number' : skipReason
  if (reason) return void (await record('whatsapp_skipped', { reason }))
  const outboxId = await enqueueWhatsapp({ toNumber: digits, message, kind: 'client', planId: plan.id })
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

/** Writes to the traveller of a trip. Never throws: a WhatsApp problem must not break the trip. */
async function tell(planId: string, about: string, write: (loaded: { plan: PlanRow; items: PlanItemRow[]; t: Words; locale: WaLocale }) => Promise<string | null> | string | null, ip?: string): Promise<void> {
  try {
    const loaded = await loadPlan(planId)
    if (!loaded) return
    const locale = localeOfPlan(loaded.plan)
    const message = await write({ ...loaded, t: TEXT[locale], locale })
    if (!message) return
    const plan = await withNumber(loaded.plan)
    await deliver(plan, message, about, ip === undefined ? undefined : tooMany(about, ip, digitsOf(plan.whatsapp)))
  } catch (error) {
    console.error(`WhatsApp message (${about}) could not be queued`, error)
  }
}

export const notifyPlanCreated = (planId: string, ip: string): Promise<void> =>
  tell(planId, 'plan_created', ({ plan, t }) => blocks(`🧳 ${head(plan)}`, `${t.created}\n${planLink(plan)}`), ip)

/** The requests are on their way to the partners: how many, for how much, and where to follow them. */
export const notifyPlanConfirmed = (planId: string, ip: string, asked: number): Promise<void> =>
  tell(planId, 'plan_confirmed', ({ plan, items, t, locale }) => blocks(lines(head(plan), t.asked(asked), `💶 ${fill(t.total, { total: money(totalOf(items), locale) })}`), `${t.follow}\n${planLink(plan)}`), ip)

/** What a partner proposes instead, in one message for all his bookings of the trip, with the link to answer. */
export const notifyOffers = (planId: string, itemIds: string[]): Promise<void> =>
  tell(planId, 'price_offered', async ({ plan, t, locale }) => {
    const rows = (await bookingsOf(itemIds)).filter(({ item }) => item.offeredPriceCents !== null)
    if (rows.length === 0) return null
    const others = await offeredServices(rows.map(({ item }) => item))
    const more = rows.some(({ item }) => item.offeredDayIndex !== null || item.offeredServiceId !== null)
    return blocks(
      fill(more ? t.change : t.offer, { partner: rows[0]!.partner }),
      ...rows.map(({ item, title }) => {
        const other = item.offeredServiceId ? others.get(item.offeredServiceId) : undefined
        const old = item.proposedTotalCents
        const price = item.offeredPriceCents!
        return lines(
          other ? `• ~${cleanServiceTitle(title)}~\n🔁 *${cleanServiceTitle(other.title)}*` : `• ${cleanServiceTitle(title)}`,
          item.offeredDayIndex !== null && `📅 ~${day(plan.startDate, item.dayIndex, locale)}~ *${day(plan.startDate, item.offeredDayIndex, locale)}*`,
          `💶 *${money(price, locale)}*${old === null || old === price ? '' : ` ${fill(t.insteadOf, { old: money(old, locale) })}`}`,
          item.offerNote && `“${oneLine(item.offerNote, 200)}”`,
        )
      }),
      `${t.offerAsk}\n${planLink(plan)}`,
    )
  })

export type PartnerAnswer = 'accepted' | 'declined' | 'expired' | 'offerExpired'

/** What a partner answered, or that he did not, in one message for all his bookings of the trip. */
export const notifyPartnerAnswer = (planId: string, itemIds: string[], answer: PartnerAnswer, note?: string | null, replaced = false): Promise<void> =>
  tell(planId, `item_${answer}`, async ({ plan, items, t, locale }) => {
    const rows = await bookingsOf(itemIds)
    if (rows.length === 0) return null
    const active = items.filter(inPlan)
    const done = active.filter((item) => item.status === 'accepted').length
    const said = note && !OWN_NOTE.test(note) ? oneLine(note, 200) : ''
    return blocks(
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
  })

/** The team picked something else for a booking that fell through. */
export const notifySuggestion = (planId: string, itemId: string): Promise<void> =>
  tell(planId, 'item_suggested', async ({ plan, t, locale }) => {
    const [row] = await bookingsOf([itemId])
    if (!row) return null
    const price = row.item.proposedTotalCents
    return blocks(lines(head(plan), `• ${cleanServiceTitle(row.title)}${price === null ? '' : ` · ${money(price, locale)}`}`), `${t.replaced}\n${planLink(plan)}`)
  })

export const notifyPlanCancelled = (planId: string, bySafar: boolean, partnersTold: boolean): Promise<void> =>
  tell(planId, 'plan_cancelled', ({ plan, t }) => lines(bySafar ? t.cancelledBySafar : t.cancelled, head(plan), partnersTold && t.partnersTold))

/** The team wrote in the conversation of the trip. */
export const notifyTeamMessage = (planId: string, body: string): Promise<void> =>
  tell(planId, 'team_message', ({ plan, t }) => blocks(lines(t.team, `“${oneLine(body, 300)}”`), plan.userId ? `${t.teamAnswer}\n${publicLink('/me/messages')}` : planLink(plan)))
