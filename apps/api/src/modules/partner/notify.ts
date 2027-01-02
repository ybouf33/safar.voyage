import { and, eq, inArray } from 'drizzle-orm'
import { cleanServiceTitle, needsSetup } from '@safar/shared'
import { db } from '../../db/index.js'
import { partners, planItems, plans, services, whatsappOutbox, type PartnerRow, type PlanItemRow, type PlanRow, type ServiceRow } from '../../db/schema.js'
import { publicLink } from '../../lib/public-link.js'
import { cookingPlaces } from '../../lib/chef-place.js'
import { photoOf } from '../../lib/service-photo.js'
import { enqueueWhatsapp } from '../whatsapp/outbox.js'
import { answerLink, cancelLink } from './answer-link.js'
import { blocks, day, fill, lines, money, oneLine, partnerLocale, type WaLocale } from '../whatsapp/words.js'

/** What happened to a booking, told to the partner who holds it. */
export type PartnerNews = 'confirmed' | 'cancelled' | 'expired' | 'offerExpired' | 'offerAccepted' | 'offerRefused' | 'acceptedForYou' | 'declinedForYou'

type Words = {
  request: string
  reminder: string
  /** Under the lines of a request, then the links that answer it. */
  answer: string
  yes: string
  no: string
  other: string
  /** After he tapped "Modify": above the link, and under it. */
  change: string
  changeNote: string
  total: string
  onRequest: string
  nights: (n: number) => string
  days: (n: number) => string
  guest: string
  /** Where a private chef cooks. */
  cooksAt: string
  party: (adults: number, children: number) => string
  arrives: string
  unknown: string
  leaves: string
  ages: string
  driver: (age: number) => string
  news: Record<PartnerNews, string>
  /** One more line under some of them. */
  more: Partial<Record<PartnerNews, string>>
  see: string
  /** Above the link that takes a confirmation back. */
  cancel: string
  receipt: { already: string; confirmed: string; declined: string; closed: string; waiting: string; failed: string }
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
    request: '*New booking request*',
    reminder: '*Reminder: booking request*',
    answer: 'Tap a link to answer, within 24 hours.',
    yes: '✅ *Confirm*',
    no: '❌ *Decline*',
    other: '✏️ *Details or another price*',
    change: '*Propose a change*\nPrice, date or service:',
    changeNote: 'The booking is made only if the traveller accepts.',
    total: 'Total',
    onRequest: 'price on request',
    nights: (n) => `${n} night${s(n)}`,
    days: (n) => `${n} day${s(n)}`,
    guest: 'Guest',
    cooksAt: 'Cooks at',
    party: (adults, children) => `${adults} adult${s(adults)}${children > 0 ? `, ${children} ${children > 1 ? 'children' : 'child'}` : ''}`,
    arrives: 'Landing',
    unknown: 'time to confirm',
    leaves: 'Return flight',
    ages: 'ages',
    driver: (age) => `Driver: ${age} years old`,
    news: {
      confirmed: '*Booking confirmed*',
      cancelled: '*Booking cancelled*',
      expired: '*Request closed*',
      offerExpired: '*Proposal expired*',
      offerAccepted: '*Proposal accepted*',
      offerRefused: '*Proposal declined*',
      acceptedForYou: '*Booking confirmed by Safar*',
      declinedForYou: '*Request declined by Safar*',
    },
    more: { expired: 'No answer within 24 hours.', offerExpired: 'The request is closed.', offerRefused: 'The request is closed.' },
    see: 'Details:',
    cancel: 'To cancel, within 24 hours:',
    receipt: { confirmed: '*Booking confirmed*', declined: '*Request declined*\nThe traveller has been informed.', closed: 'This request is already closed.', waiting: 'Your proposal is awaiting the traveller’s answer.', failed: 'Your answer was not saved. Please answer here:', already: 'This booking is already confirmed.' },
    approved: '*{name}* is approved.',
    approvedSetup: 'Add your photos and prices to receive bookings:',
    approvedReady: 'Travellers can now book with you:',
    approvedAccount: 'Choose your password to open your account:',
    paused: '*{name}* is paused.\nNew bookings are stopped. Confirmed bookings remain valid.',
    review: 'Reply:',
  },
  fr: {
    request: '*Nouvelle demande de réservation*',
    reminder: '*Rappel : demande de réservation*',
    answer: 'Touchez un lien pour répondre, sous 24 h.',
    yes: '✅ *Confirmer*',
    no: '❌ *Refuser*',
    other: '✏️ *Détails ou autre prix*',
    change: '*Proposer une modification*\nPrix, date ou service :',
    changeNote: 'La réservation n’est faite qu’avec l’accord du voyageur.',
    total: 'Total',
    onRequest: 'prix sur demande',
    nights: (n) => `${n} nuit${s(n)}`,
    days: (n) => `${n} jour${s(n)}`,
    guest: 'Client',
    cooksAt: 'Lieu du dîner',
    party: (adults, children) => `${adults} adulte${s(adults)}${children > 0 ? `, ${children} enfant${s(children)}` : ''}`,
    arrives: 'Atterrissage',
    unknown: 'heure à confirmer',
    leaves: 'Vol retour',
    ages: 'âges',
    driver: (age) => `Conducteur : ${age} ans`,
    news: {
      confirmed: '*Réservation confirmée*',
      cancelled: '*Réservation annulée*',
      expired: '*Demande clôturée*',
      offerExpired: '*Proposition expirée*',
      offerAccepted: '*Proposition acceptée*',
      offerRefused: '*Proposition refusée*',
      acceptedForYou: '*Réservation confirmée par Safar*',
      declinedForYou: '*Demande refusée par Safar*',
    },
    more: { expired: 'Aucune réponse sous 24 h.', offerExpired: 'La demande est clôturée.', offerRefused: 'La demande est clôturée.' },
    see: 'Détails :',
    cancel: 'Pour annuler, sous 24 h :',
    receipt: { confirmed: '*Réservation confirmée*', declined: '*Demande refusée*\nLe voyageur est informé.', closed: 'Cette demande est déjà clôturée.', waiting: 'Votre proposition attend la réponse du voyageur.', failed: 'Votre réponse n’a pas été enregistrée. Répondez ici :', already: 'Cette réservation est déjà confirmée.' },
    approved: '*{name}* est validé.',
    approvedSetup: 'Ajoutez vos photos et vos prix pour recevoir des réservations :',
    approvedReady: 'Les voyageurs peuvent désormais réserver chez vous :',
    approvedAccount: 'Choisissez votre mot de passe pour ouvrir votre compte :',
    paused: '*{name}* est en pause.\nLes nouvelles réservations sont suspendues. Celles déjà confirmées restent valables.',
    review: 'Répondre :',
  },
  ar: {
    request: '*طلب حجز جديد*',
    reminder: '*تذكير: طلب حجز*',
    answer: 'اضغط على رابط للرد خلال 24 ساعة.',
    yes: '✅ *تأكيد*',
    no: '❌ *رفض*',
    other: '✏️ *التفاصيل أو سعر آخر*',
    change: '*اقتراح تعديل*\nالسعر أو التاريخ أو الخدمة:',
    changeNote: 'لا يتم الحجز إلا بعد موافقة المسافر.',
    total: 'المجموع',
    onRequest: 'السعر عند الطلب',
    nights: (n) => `الليالي: ${n}`,
    days: (n) => `الأيام: ${n}`,
    guest: 'الضيف',
    cooksAt: 'مكان الطهي',
    party: (adults, children) => `البالغون: ${adults}${children > 0 ? `، الأطفال: ${children}` : ''}`,
    arrives: 'وصول الطائرة',
    unknown: 'الوقت يُؤكَّد لاحقًا',
    leaves: 'رحلة العودة',
    ages: 'الأعمار',
    driver: (age) => `عمر السائق: ${age}`,
    news: {
      confirmed: '*تم تأكيد الحجز*',
      cancelled: '*أُلغي الحجز*',
      expired: '*أُغلق الطلب*',
      offerExpired: '*انتهت مهلة الاقتراح*',
      offerAccepted: '*قُبل الاقتراح*',
      offerRefused: '*رُفض الاقتراح*',
      acceptedForYou: '*أكدت سفر الحجز*',
      declinedForYou: '*رفضت سفر الطلب*',
    },
    more: { expired: 'لا رد خلال 24 ساعة.', offerExpired: 'أُغلق الطلب.', offerRefused: 'أُغلق الطلب.' },
    see: 'التفاصيل:',
    cancel: 'للإلغاء خلال 24 ساعة:',
    receipt: { confirmed: '*تم تأكيد الحجز*', declined: '*تم رفض الطلب*\nأُبلغ المسافر بذلك.', closed: 'هذا الطلب مغلق.', waiting: 'اقتراحك في انتظار رد المسافر.', failed: 'لم يُحفظ ردك. يرجى الرد من هنا:', already: 'هذا الحجز مؤكد من قبل.' },
    approved: 'تمت الموافقة على *{name}*.',
    approvedSetup: 'أضف صورك وأسعارك لاستقبال الحجوزات:',
    approvedReady: 'يمكن للمسافرين الحجز لديك الآن:',
    approvedAccount: 'اختر كلمة المرور لفتح حسابك:',
    paused: '*{name}* متوقف مؤقتًا.\nالحجوزات الجديدة موقوفة، وتبقى المؤكدة سارية.',
    review: 'للرد:',
  },
  es: {
    request: '*Nueva solicitud de reserva*',
    reminder: '*Recordatorio: solicitud de reserva*',
    answer: 'Toca un enlace para responder, en 24 h.',
    yes: '✅ *Confirmar*',
    no: '❌ *Rechazar*',
    other: '✏️ *Detalles u otro precio*',
    change: '*Proponer un cambio*\nPrecio, fecha o servicio:',
    changeNote: 'La reserva solo se hace si el viajero acepta.',
    total: 'Total',
    onRequest: 'precio a consultar',
    nights: (n) => `${n} noche${s(n)}`,
    days: (n) => `${n} día${s(n)}`,
    guest: 'Cliente',
    cooksAt: 'Lugar de la cena',
    party: (adults, children) => `${adults} adulto${s(adults)}${children > 0 ? `, ${children} niño${s(children)}` : ''}`,
    arrives: 'Aterrizaje',
    unknown: 'hora por confirmar',
    leaves: 'Vuelo de vuelta',
    ages: 'edades',
    driver: (age) => `Conductor: ${age} años`,
    news: {
      confirmed: '*Reserva confirmada*',
      cancelled: '*Reserva cancelada*',
      expired: '*Solicitud cerrada*',
      offerExpired: '*Propuesta caducada*',
      offerAccepted: '*Propuesta aceptada*',
      offerRefused: '*Propuesta rechazada*',
      acceptedForYou: '*Reserva confirmada por Safar*',
      declinedForYou: '*Solicitud rechazada por Safar*',
    },
    more: { expired: 'Sin respuesta en 24 h.', offerExpired: 'La solicitud está cerrada.', offerRefused: 'La solicitud está cerrada.' },
    see: 'Detalles:',
    cancel: 'Para cancelar, en 24 h:',
    receipt: { confirmed: '*Reserva confirmada*', declined: '*Solicitud rechazada*\nHemos informado al viajero.', closed: 'Esta solicitud ya está cerrada.', waiting: 'Tu propuesta espera la respuesta del viajero.', failed: 'Tu respuesta no se guardó. Responde aquí:', already: 'Esta reserva ya está confirmada.' },
    approved: '*{name}* está aprobado.',
    approvedSetup: 'Añade tus fotos y precios para recibir reservas:',
    approvedReady: 'Los viajeros ya pueden reservar contigo:',
    approvedAccount: 'Elige tu contraseña para abrir tu cuenta:',
    paused: '*{name}* está en pausa.\nLas nuevas reservas están suspendidas. Las confirmadas siguen vigentes.',
    review: 'Responder:',
  },
}

/** How long a partner may take his confirmation back. */
export const CANCEL_WINDOW_MS = 24 * 60 * 60 * 1000
/** Until when he may, or null when it is over. */
export const cancelUntil = (item: Pick<PlanItemRow, 'status' | 'answeredAt'>): Date | null => {
  const until = item.status === 'accepted' && item.answeredAt ? item.answeredAt.getTime() + CANCEL_WINDOW_MS : 0
  return until > Date.now() ? new Date(until) : null
}

const INBOX = '/partner/inbox'
const numberOf = (partner: Pick<PartnerRow, 'phone' | 'whatsapp'>) => partner.whatsapp || partner.phone

/** Who comes, with the number to reach him: tapped in WhatsApp, it calls or writes to him. */
const guest = (plan: PlanRow, locale: WaLocale) => {
  const contact = plan.whatsapp || plan.travellerContact
  return `${TEXT[locale].guest}: ${oneLine(plan.travellerName, 60)}${contact ? ` · ${oneLine(contact, 80)}` : ''}`
}

type Row = { item: PlanItemRow; service: ServiceRow; plan: PlanRow; partner: PartnerRow; /** Of a travelling chef; empty while nobody knows. */ kitchen?: string }

async function rowsOf(itemIds: string[]): Promise<Row[]> {
  if (itemIds.length === 0) return []
  const rows = await db
    .select({ item: planItems, service: services, plan: plans, partner: partners })
    .from(planItems)
    .innerJoin(services, eq(planItems.serviceId, services.id))
    .innerJoin(plans, eq(planItems.planId, plans.id))
    .innerJoin(partners, eq(planItems.partnerId, partners.id))
    .where(inArray(planItems.id, itemIds))
  const kitchens = await cookingPlaces(rows)
  return rows.map((row) => ({ ...row, kitchen: kitchens.get(row.item.id) })).sort((a, b) => a.item.dayIndex - b.item.dayIndex)
}

const kitchenOf = (rows: Row[], locale: WaLocale) => {
  const places = [...new Set(rows.flatMap(({ kitchen }) => (kitchen === undefined ? [] : [oneLine(kitchen, 120)])))]
  return places.length > 0 && `${TEXT[locale].cooksAt}: ${places.filter(Boolean).join(' · ') || TEXT[locale].unknown}`
}

/** One photo for a message: of the first of its services that has one. */
const photoIn = (rows: Row[]) => rows.map((row) => photoOf(row.service)).find(Boolean) ?? null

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
  const landing = rows.some((row) => row.item.dayIndex === 0)
  const leaving = (plan.departureClock || plan.departureAirport) && rows.some((row) => row.service.type === 'stay' || row.service.details?.car || row.item.dayIndex === plan.nights)
  const link = (what?: 'confirm' | 'decline') => answerLink(plan.id, rows[0]!.partner.id, locale, what)
  const ages = plan.childAges?.length ? ` (${t.ages}: ${plan.childAges.join(', ')})` : ''
  return blocks(
    reminder ? t.reminder : t.request,
    lines(
      ...rows.map((row) => booking(row, locale, row.item.proposedTotalCents)),
      rows.length > 1 && known.length > 0 && `*${t.total} ${money(total, locale)}*`,
    ),
    lines(
      guest(plan, locale),
      `${t.party(plan.people - plan.children, plan.children)}${ages}`,
      landing && `${t.arrives}: ${plan.arrivalClock ?? t.unknown}${plan.arrivalAirport ? ` (${plan.arrivalAirport})` : ''}${plan.flightNumber ? ` · ${plan.flightNumber}` : ''}`,
      leaving && `${t.leaves}: ${plan.departureClock ?? t.unknown}${plan.departureAirport ? ` (${plan.departureAirport})` : ''}${plan.returnFlightNumber ? ` · ${plan.returnFlightNumber}` : ''}`,
      plan.driverAge !== null && rows.some((row) => row.service.details?.car) && t.driver(plan.driverAge),
      plan.notes && `“${oneLine(plan.notes, 300)}”`,
    ),
    t.answer,
    // A booking without a price cannot be confirmed in one tap: he writes his price on the page.
    known.length === rows.length && `${t.yes}\n${link('confirm')}`,
    `${t.no}\n${link('decline')}`,
    `${t.other}\n${link()}`,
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

/** Asks every partner of these bookings to confirm, decline or change them: one message each, with a link for each answer. */
export const askPartners = (items: PlanItemRow[], reminder = false): Promise<void> =>
  quietly('partner request', async () => {
    for (const rows of grouped(await rowsOf(items.map((item) => item.id)))) {
      const { plan, partner } = rows[0]!
      const toNumber = numberOf(partner)
      if (!toNumber) continue
      await enqueueWhatsapp({ toNumber, message: requestMessage(rows, await partnerLocale(partner.id), reminder), imageUrl: photoIn(rows), kind: 'partner', mode: 'confirm', planId: plan.id, partnerId: partner.id })
    }
  })

/** Under every confirmation: the booking, and the link that takes it back for a day. */
const afterYes = (planId: string, partnerId: string, locale: WaLocale) =>
  lines(`${TEXT[locale].see} ${publicLink(INBOX)}`, `${TEXT[locale].cancel}\n${cancelLink(planId, partnerId, locale)}`)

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
      const booked = news === 'confirmed' || news === 'offerAccepted' || news === 'acceptedForYou'
      const message = blocks(
        t.news[news],
        lines(...rows.map((row) => booking(other ? { ...row, service: other } : row, locale, proposal?.priceCents ?? row.item.confirmedPriceCents ?? row.item.proposedTotalCents, proposal?.dayIndex ?? undefined)), (booked || news === 'cancelled') && guest(plan, locale), booked && kitchenOf(rows, locale), t.more[news]),
        booked && afterYes(plan.id, partner.id, locale),
      )
      await enqueueWhatsapp({ toNumber, message, imageUrl: booked ? (other ? photoOf(other) : photoIn(rows)) : null, kind: 'partner', planId: plan.id, partnerId: partner.id })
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
  const { receipt } = TEXT[locale]
  if (done === null) return { text: `${receipt.failed}\n${answerLink(planId, partnerId, locale)}`, open: true }
  if (done === 0) {
    const open = (await stillOpen(planId, partnerId)).length > 0
    return { text: open ? receipt.waiting : receipt.closed, open }
  }
  if (answer === 'declined') return { text: receipt.declined, open: false }
  const [plan] = await db.select().from(plans).where(eq(plans.id, planId)).limit(1)
  return { text: blocks(lines(receipt.confirmed, plan && guest(plan, locale)), afterYes(planId, partnerId, locale)), open: false }
}

/**
 * His first answer counts. Tapping the other answer later changes nothing, so he reads
 * where the booking stands, with the link to cancel while it still works.
 */
export async function lateAnswer(planId: string, partnerId: string): Promise<string> {
  const locale = await partnerLocale(partnerId)
  const { receipt, cancel } = TEXT[locale]
  const held = await db.select().from(planItems).where(and(eq(planItems.planId, planId), eq(planItems.partnerId, partnerId), eq(planItems.status, 'accepted')))
  if (held.length === 0) return receipt.closed
  return blocks(receipt.already, held.some((item) => cancelUntil(item)) && `${cancel}\n${cancelLink(planId, partnerId, locale)}`)
}

/** He asked to modify: the page where he writes what he can do instead. */
export async function changeInvitation(planId: string, partnerId: string): Promise<string> {
  const locale = await partnerLocale(partnerId)
  const t = TEXT[locale]
  if ((await stillOpen(planId, partnerId)).length === 0) return t.receipt.closed
  return blocks(`${t.change}\n${answerLink(planId, partnerId, locale, 'change')}`, t.changeNote)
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
    const message = blocks(lines(`*${rating}/5* · ${oneLine(row.plan.travellerName, 60)}`, oneLine(cleanServiceTitle(row.service.title), 70), comment && `“${oneLine(comment, 200)}”`), `${t.review}\n${publicLink('/partner/reviews')}`)
    await enqueueWhatsapp({ toNumber, message, kind: 'partner', planId: row.plan.id, partnerId: row.partner.id })
  })
