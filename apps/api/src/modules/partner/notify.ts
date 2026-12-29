import { and, eq, inArray } from 'drizzle-orm'
import { cleanServiceTitle, needsSetup } from '@safar/shared'
import { db } from '../../db/index.js'
import { partners, planItems, plans, services, whatsappOutbox, type PartnerRow, type PlanItemRow, type PlanRow, type ServiceRow } from '../../db/schema.js'
import { publicLink } from '../../lib/public-link.js'
import { enqueueWhatsapp } from '../whatsapp/outbox.js'
import { answerLink } from './answer-link.js'
import { blocks, day, fill, lines, money, oneLine, partnerLocale, type WaLocale } from '../whatsapp/words.js'

/** What happened to a booking, told to the partner who holds it. */
export type PartnerNews = 'cancelled' | 'expired' | 'offerExpired' | 'offerAccepted' | 'offerRefused' | 'acceptedForYou' | 'declinedForYou'

type Words = {
  request: string
  reminder: string
  /** Under the lines of a request, above the link. */
  answer: string
  /** After he tapped "Modify": above the link, and under it. */
  change: string
  changeNote: string
  total: string
  onRequest: string
  nights: (n: number) => string
  days: (n: number) => string
  party: (adults: number, children: number) => string
  arrives: string
  leaves: string
  ages: string
  driver: (age: number) => string
  news: Record<PartnerNews, string>
  /** One more line under some of them. */
  more: Partial<Record<PartnerNews, string>>
  see: string
  receipt: { confirmed: string; declined: string; closed: string; waiting: string; failed: string }
  approved: string
  approvedSetup: string
  approvedReady: string
  approvedAccount: string
  paused: string
  review: string
}

const s = (n: number) => (n > 1 ? 's' : '')

const TEXT: Record<WaLocale, Words> = {
  en: {
    request: '🔔 *New request*',
    reminder: '⏰ *Reminder: still waiting for you*',
    answer: 'Answer below within 24 h, or here:',
    change: '✏️ *Change this request*\nPropose another price, another day or another offer:',
    changeNote: 'Nothing is booked before the traveller says yes.',
    total: 'Total',
    onRequest: 'price on request',
    nights: (n) => `${n} night${s(n)}`,
    days: (n) => `${n} day${s(n)}`,
    party: (adults, children) => `${adults} adult${s(adults)}${children > 0 ? `, ${children} ${children > 1 ? 'children' : 'child'}` : ''}`,
    arrives: 'Lands at',
    leaves: 'Flight home at',
    ages: 'ages',
    driver: (age) => `Driver aged ${age}`,
    news: {
      cancelled: '🚫 *Booking cancelled*',
      expired: '⌛ *Request closed: no answer in 24 h*',
      offerExpired: '⌛ *The traveller did not answer your proposal*',
      offerAccepted: '✅ *Your proposal is accepted*',
      offerRefused: '❌ *Your proposal was refused*',
      acceptedForYou: '✅ *Safar confirmed this for you*',
      declinedForYou: '❌ *Safar declined this for you*',
    },
    more: { offerRefused: 'The request is closed.', offerExpired: 'The request is closed.' },
    see: 'See the booking:',
    receipt: { confirmed: '✅ Confirmed, thank you!', declined: '❌ Declined. We offer the traveller something else.', closed: 'ℹ️ This request was already closed.', waiting: '⏳ Your proposal is with the traveller. We will tell you the answer.', failed: '⚠️ Your answer was not saved. Answer here:' },
    approved: '🎉 *{name}* is approved!',
    approvedSetup: 'Add your photos and prices to receive bookings:',
    approvedReady: 'Travellers can book you now. Your space:',
    approvedAccount: 'Choose your password to open your space:',
    paused: '⏸️ *{name}* is paused\nTravellers cannot book you for now. Confirmed bookings stay.',
    review: 'Answer:',
  },
  fr: {
    request: '🔔 *Nouvelle demande*',
    reminder: '⏰ *Rappel : votre réponse est attendue*',
    answer: 'Répondez ci-dessous sous 24 h, ou ici :',
    change: '✏️ *Modifier la demande*\nProposez un autre prix, un autre jour ou une autre offre :',
    changeNote: 'Rien n’est réservé avant l’accord du voyageur.',
    total: 'Total',
    onRequest: 'prix sur demande',
    nights: (n) => `${n} nuit${s(n)}`,
    days: (n) => `${n} jour${s(n)}`,
    party: (adults, children) => `${adults} adulte${s(adults)}${children > 0 ? `, ${children} enfant${s(children)}` : ''}`,
    arrives: 'Atterrit à',
    leaves: 'Vol retour à',
    ages: 'âges',
    driver: (age) => `Conducteur de ${age} ans`,
    news: {
      cancelled: '🚫 *Réservation annulée*',
      expired: '⌛ *Demande fermée : sans réponse sous 24 h*',
      offerExpired: '⌛ *Le voyageur n’a pas répondu à votre proposition*',
      offerAccepted: '✅ *Votre proposition est acceptée*',
      offerRefused: '❌ *Votre proposition est refusée*',
      acceptedForYou: '✅ *Safar a confirmé pour vous*',
      declinedForYou: '❌ *Safar a refusé pour vous*',
    },
    more: { offerRefused: 'La demande est fermée.', offerExpired: 'La demande est fermée.' },
    see: 'Voir la réservation :',
    receipt: { confirmed: '✅ Confirmé, merci !', declined: '❌ Refusé. Nous proposons autre chose au voyageur.', closed: 'ℹ️ Cette demande était déjà fermée.', waiting: '⏳ Votre proposition est chez le voyageur. Nous vous dirons sa réponse.', failed: '⚠️ Votre réponse n’a pas été enregistrée. Répondez ici :' },
    approved: '🎉 *{name}* est validé !',
    approvedSetup: 'Ajoutez vos photos et vos prix pour recevoir des réservations :',
    approvedReady: 'Les voyageurs peuvent maintenant réserver. Votre espace :',
    approvedAccount: 'Choisissez votre mot de passe pour ouvrir votre espace :',
    paused: '⏸️ *{name}* est en pause\nLes voyageurs ne peuvent plus réserver pour le moment. Les réservations confirmées restent.',
    review: 'Répondre :',
  },
  ar: {
    request: '🔔 *طلب جديد*',
    reminder: '⏰ *تذكير: ننتظر ردك*',
    answer: 'أجب في الأسفل خلال 24 ساعة، أو هنا:',
    change: '✏️ *تعديل الطلب*\nاقترح سعرًا آخر أو يومًا آخر أو عرضًا آخر:',
    changeNote: 'لا يُحجز شيء قبل موافقة المسافر.',
    total: 'المجموع',
    onRequest: 'السعر عند الطلب',
    nights: (n) => `الليالي: ${n}`,
    days: (n) => `الأيام: ${n}`,
    party: (adults, children) => `البالغون: ${adults}${children > 0 ? `، الأطفال: ${children}` : ''}`,
    arrives: 'وصول الطائرة',
    leaves: 'رحلة العودة',
    ages: 'الأعمار',
    driver: (age) => `عمر السائق: ${age}`,
    news: {
      cancelled: '🚫 *أُلغي الحجز*',
      expired: '⌛ *أُغلق الطلب: لا رد خلال 24 ساعة*',
      offerExpired: '⌛ *لم يرد المسافر على اقتراحك*',
      offerAccepted: '✅ *قُبل اقتراحك*',
      offerRefused: '❌ *رُفض اقتراحك*',
      acceptedForYou: '✅ *أكدت سفر هذا الحجز نيابة عنك*',
      declinedForYou: '❌ *رفضت سفر هذا الطلب نيابة عنك*',
    },
    more: { offerRefused: 'أُغلق الطلب.', offerExpired: 'أُغلق الطلب.' },
    see: 'اعرض الحجز:',
    receipt: { confirmed: '✅ تم التأكيد، شكرًا لك!', declined: '❌ تم الرفض. سنقترح على المسافر خيارًا آخر.', closed: 'ℹ️ كان هذا الطلب مغلقًا من قبل.', waiting: '⏳ اقتراحك عند المسافر. سنخبرك برده.', failed: '⚠️ لم يُحفظ ردك. أجب من هنا:' },
    approved: '🎉 تمت الموافقة على *{name}*!',
    approvedSetup: 'أضف صورك وأسعارك لتستقبل الحجوزات:',
    approvedReady: 'يمكن للمسافرين الحجز لديك الآن. فضاؤك:',
    approvedAccount: 'اختر كلمة المرور لفتح فضائك:',
    paused: '⏸️ *{name}* متوقف مؤقتًا\nلا يمكن للمسافرين الحجز حاليًا. تبقى الحجوزات المؤكدة.',
    review: 'للرد:',
  },
  es: {
    request: '🔔 *Nueva solicitud*',
    reminder: '⏰ *Recordatorio: esperamos tu respuesta*',
    answer: 'Responde abajo en 24 h, o aquí:',
    change: '✏️ *Modificar la solicitud*\nPropón otro precio, otro día u otra oferta:',
    changeNote: 'Nada queda reservado hasta que el viajero diga que sí.',
    total: 'Total',
    onRequest: 'precio a consultar',
    nights: (n) => `${n} noche${s(n)}`,
    days: (n) => `${n} día${s(n)}`,
    party: (adults, children) => `${adults} adulto${s(adults)}${children > 0 ? `, ${children} niño${s(children)}` : ''}`,
    arrives: 'Aterriza a las',
    leaves: 'Vuelo de vuelta a las',
    ages: 'edades',
    driver: (age) => `Conductor de ${age} años`,
    news: {
      cancelled: '🚫 *Reserva cancelada*',
      expired: '⌛ *Solicitud cerrada: sin respuesta en 24 h*',
      offerExpired: '⌛ *El viajero no respondió a tu propuesta*',
      offerAccepted: '✅ *Tu propuesta está aceptada*',
      offerRefused: '❌ *Tu propuesta fue rechazada*',
      acceptedForYou: '✅ *Safar confirmó por ti*',
      declinedForYou: '❌ *Safar rechazó por ti*',
    },
    more: { offerRefused: 'La solicitud está cerrada.', offerExpired: 'La solicitud está cerrada.' },
    see: 'Ver la reserva:',
    receipt: { confirmed: '✅ Confirmado, ¡gracias!', declined: '❌ Rechazado. Le ofrecemos otra opción al viajero.', closed: 'ℹ️ Esta solicitud ya estaba cerrada.', waiting: '⏳ Tu propuesta está con el viajero. Te diremos su respuesta.', failed: '⚠️ Tu respuesta no se guardó. Responde aquí:' },
    approved: '🎉 ¡*{name}* está aprobado!',
    approvedSetup: 'Añade tus fotos y precios para recibir reservas:',
    approvedReady: 'Los viajeros ya pueden reservarte. Tu espacio:',
    approvedAccount: 'Elige tu contraseña para abrir tu espacio:',
    paused: '⏸️ *{name}* está en pausa\nLos viajeros no pueden reservarte por ahora. Las reservas confirmadas siguen.',
    review: 'Responder:',
  },
}

const INBOX = '/partner/inbox'
const numberOf = (partner: Pick<PartnerRow, 'phone' | 'whatsapp'>) => partner.whatsapp || partner.phone

/** Who comes, with the number to reach him: tapped in WhatsApp, it calls or writes to him. */
const guest = (plan: PlanRow) => {
  const contact = plan.whatsapp || plan.travellerContact
  return `👤 ${oneLine(plan.travellerName, 60)}${contact ? ` · ${oneLine(contact, 80)}` : ''}`
}

type Row = { item: PlanItemRow; service: ServiceRow; plan: PlanRow; partner: PartnerRow }

async function rowsOf(itemIds: string[]): Promise<Row[]> {
  if (itemIds.length === 0) return []
  const rows = await db
    .select({ item: planItems, service: services, plan: plans, partner: partners })
    .from(planItems)
    .innerJoin(services, eq(planItems.serviceId, services.id))
    .innerJoin(plans, eq(planItems.planId, plans.id))
    .innerJoin(partners, eq(planItems.partnerId, partners.id))
    .where(inArray(planItems.id, itemIds))
  return rows.sort((a, b) => a.item.dayIndex - b.item.dayIndex)
}

/** The rows of each partner and trip: he gets one message for all his bookings of a trip. */
function grouped(rows: Row[]): Row[][] {
  const groups = new Map<string, Row[]>()
  for (const row of rows) {
    const key = `${row.plan.id}:${row.partner.id}`
    groups.set(key, [...(groups.get(key) ?? []), row])
  }
  return [...groups.values()]
}

/** What he proposed instead of a request. */
export type Proposal = { priceCents: number; dayIndex: number | null; serviceId: string | null }

/** "• ven. 12 janv. · Chambre double · 3 nuits · 450 €" */
function booking({ item, service, plan }: Row, locale: WaLocale, priceCents: number | null, dayIndex = item.dayIndex): string {
  const t = TEXT[locale]
  const amount = service.unit === 'night' ? t.nights(item.quantity) : service.details?.car ? t.days(item.quantity) : item.quantity > 1 ? `×${item.quantity}` : null
  return `• ${[day(plan.startDate, dayIndex, locale), oneLine(cleanServiceTitle(service.title), 70), amount, priceCents === null ? t.onRequest : money(priceCents, locale)].filter(Boolean).join(' · ')}`
}

export function requestMessage(rows: Row[], locale: WaLocale, reminder: boolean): string {
  const t = TEXT[locale]
  const { plan } = rows[0]!
  const known = rows.filter((row) => row.item.proposedTotalCents !== null)
  const total = known.reduce((sum, row) => sum + row.item.proposedTotalCents!, 0)
  const landing = plan.arrivalClock && rows.some((row) => row.item.dayIndex === 0)
  const leaving = plan.departureClock && rows.some((row) => row.service.type === 'stay' || row.service.details?.car || row.item.dayIndex === plan.nights)
  const ages = plan.childAges?.length ? ` (${t.ages}: ${plan.childAges.join(', ')})` : ''
  return blocks(
    reminder ? t.reminder : t.request,
    lines(
      ...rows.map((row) => booking(row, locale, row.item.proposedTotalCents)),
      rows.length > 1 && known.length > 0 && `*${t.total} ${money(total, locale)}*`,
    ),
    lines(
      guest(plan),
      `👥 ${t.party(plan.people - plan.children, plan.children)}${ages}`,
      landing && `✈️ ${t.arrives} ${plan.arrivalClock}${plan.arrivalAirport ? ` (${plan.arrivalAirport})` : ''}${plan.flightNumber ? ` · ${plan.flightNumber}` : ''}`,
      leaving && `🛫 ${t.leaves} ${plan.departureClock}`,
      plan.driverAge !== null && rows.some((row) => row.service.details?.car) && `🪪 ${t.driver(plan.driverAge)}`,
      plan.notes && `💬 ${oneLine(plan.notes, 300)}`,
    ),
    `${t.answer}\n${answerLink(plan.id, rows[0]!.partner.id, locale)}`,
  )
}

/** A WhatsApp problem must never undo what was done on the platform. */
async function quietly(what: string, run: () => Promise<void>): Promise<void> {
  try {
    await run()
  } catch (error) {
    console.error(`${what} could not be queued`, error)
  }
}

/** Asks every partner of these bookings to confirm, decline or change them: one message each, with a poll to answer. */
export const askPartners = (items: PlanItemRow[], reminder = false): Promise<void> =>
  quietly('partner request', async () => {
    for (const rows of grouped(await rowsOf(items.map((item) => item.id)))) {
      const { plan, partner } = rows[0]!
      const toNumber = numberOf(partner)
      if (!toNumber) continue
      await enqueueWhatsapp({ toNumber, message: requestMessage(rows, await partnerLocale(partner.id), reminder), kind: 'partner', mode: 'confirm', planId: plan.id, partnerId: partner.id })
    }
  })

/** Tells the partners of these bookings what became of them. `proposal` when it is about one that was not taken. */
export const tellPartners = (itemIds: string[], news: PartnerNews, proposal?: Proposal): Promise<void> =>
  quietly(`partner news (${news})`, async () => {
    const [other] = proposal?.serviceId ? await db.select().from(services).where(eq(services.id, proposal.serviceId)).limit(1) : []
    for (const rows of grouped(await rowsOf(itemIds))) {
      const { plan, partner } = rows[0]!
      const toNumber = numberOf(partner)
      if (!toNumber) continue
      const locale = await partnerLocale(partner.id)
      const t = TEXT[locale]
      const booked = news === 'offerAccepted' || news === 'acceptedForYou'
      const message = blocks(
        t.news[news],
        lines(...rows.map((row) => booking(other ? { ...row, service: other } : row, locale, proposal?.priceCents ?? row.item.confirmedPriceCents ?? row.item.proposedTotalCents, proposal?.dayIndex ?? undefined)), (booked || news === 'cancelled') && guest(plan), t.more[news]),
        booked && `${t.see}\n${publicLink(INBOX)}`,
      )
      await enqueueWhatsapp({ toNumber, message, kind: 'partner', planId: plan.id, partnerId: partner.id })
    }
  })

/** The partners who really heard of a trip: the request reached them. The others have nothing to hear about it. */
export async function askedPartners(planId: string): Promise<Set<string>> {
  const rows = await db
    .select({ partnerId: whatsappOutbox.partnerId })
    .from(whatsappOutbox)
    .where(and(eq(whatsappOutbox.planId, planId), eq(whatsappOutbox.mode, 'confirm'), inArray(whatsappOutbox.status, ['sending', 'sent'])))
  return new Set(rows.flatMap((row) => (row.partnerId ? [row.partnerId] : [])))
}

/** The lines of a trip he still has to answer, or that wait for the traveller with a proposal of his. */
const stillOpen = (planId: string, partnerId: string) =>
  db.select({ offered: planItems.offeredPriceCents }).from(planItems).where(and(eq(planItems.planId, planId), eq(planItems.partnerId, partnerId), eq(planItems.status, 'sent')))

/**
 * What he reads right after his tap: what was saved, never more. `done` is null when it failed.
 * `open` when his question still counts, because a proposal of his is with the traveller.
 */
export async function answerReceipt(planId: string, partnerId: string, answer: 'confirmed' | 'declined', done: number | null): Promise<{ text: string; open: boolean }> {
  const locale = await partnerLocale(partnerId)
  const { receipt, see } = TEXT[locale]
  if (done === null) return { text: `${receipt.failed}\n${answerLink(planId, partnerId, locale)}`, open: true }
  if (done === 0) {
    const open = (await stillOpen(planId, partnerId)).length > 0
    return { text: open ? receipt.waiting : receipt.closed, open }
  }
  if (answer === 'declined') return { text: receipt.declined, open: false }
  const [plan] = await db.select().from(plans).where(eq(plans.id, planId)).limit(1)
  return { text: blocks(lines(receipt.confirmed, plan && guest(plan)), `${see}\n${publicLink(INBOX)}`), open: false }
}

/** He tapped "Modify": the page where he writes what he can do instead. */
export async function changeInvitation(planId: string, partnerId: string): Promise<string> {
  const locale = await partnerLocale(partnerId)
  const t = TEXT[locale]
  if ((await stillOpen(planId, partnerId)).length === 0) return t.receipt.closed
  return blocks(`${t.change}\n${answerLink(planId, partnerId, locale, true)}`, t.changeNote)
}

/** An admin let his business in, or paused it. `accountLink` when he has no account yet. */
export const tellPartnerState = (partner: PartnerRow, state: 'approved' | 'paused', accountLink?: string): Promise<void> =>
  quietly(`partner ${state}`, async () => {
    const toNumber = numberOf(partner)
    if (!toNumber) return
    const t = TEXT[await partnerLocale(partner.id)]
    const name = oneLine(partner.name, 80)
    const next = accountLink
      ? `${t.approvedAccount}\n${accountLink}`
      : `${needsSetup({ active: true, kind: partner.kind ?? null, details: partner.details ?? null }) ? t.approvedSetup : t.approvedReady}\n${publicLink('/partner')}`
    await enqueueWhatsapp({ toNumber, message: state === 'approved' ? blocks(fill(t.approved, { name }), next) : fill(t.paused, { name }), kind: 'partner', partnerId: partner.id })
  })

/** A traveller rated a booking for the first time. */
export const tellReview = (itemId: string, rating: number, comment: string): Promise<void> =>
  quietly('partner review', async () => {
    const [row] = await rowsOf([itemId])
    const toNumber = row && numberOf(row.partner)
    if (!row || !toNumber) return
    const t = TEXT[await partnerLocale(row.partner.id)]
    const message = blocks(lines(`⭐ *${rating}/5* · ${oneLine(row.plan.travellerName, 60)}`, oneLine(cleanServiceTitle(row.service.title), 70), comment && `“${oneLine(comment, 200)}”`), `${t.review}\n${publicLink('/partner/reviews')}`)
    await enqueueWhatsapp({ toNumber, message, kind: 'partner', planId: row.plan.id, partnerId: row.partner.id })
  })
