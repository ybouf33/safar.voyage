import { asc, eq } from 'drizzle-orm'
import { buildTimeline, cleanServiceTitle, type ItemStatus, type TimelineSlot } from '@safar/shared'
import { db } from '../../db/index.js'
import { events, partners, planItems, plans, services, users, type PlanRow } from '../../db/schema.js'
import { env } from '../../env.js'
import { publicLink } from '../../lib/public-link.js'
import { serializeItem } from '../serialize.js'
import { sendWhatsappMessage } from '../whatsapp/openwa.js'

type Locale = 'en' | 'fr' | 'ar' | 'es'

const TEXT: Record<
  Locale,
  {
    hello: string
    created: string
    review: string
    confirmed: string
    progress: string
    groups: { accepted: string; declined: string; waiting: string; proposed: string }
    follow: string
    nights: string
    accepted: string
    declined: string
    allConfirmed: string
    /** Another price, the first price of a service without one, and what to do with it. */
    offer: string
    offerNew: string
    offerAsk: string
    price: string
    reason: string
    note: string
    replaced: string
    day: string
    arrival: string
    home: string
    free: string
    total: string
    airport: string
    people: string
    adults: string
    children: string
    ownStay: string
    slots: Record<TimelineSlot, string>
  }
> = {
  en: {
    hello: 'Hello {name} 👋',
    created: '🧳 Your trip to *{city}* has been created.',
    review: 'Open it to check it, change it and confirm it:',
    confirmed: '✅ You confirmed your trip to *{city}*. Here is your timeline:',
    progress: '📋 Progress of your trip to *{city}*: {done} of {all} bookings confirmed',
    groups: { accepted: '✅ Confirmed', declined: '❌ Rejected', waiting: '⏳ Waiting for an answer', proposed: '🆕 New, to confirm' },
    follow: 'View your trip and follow its progress:',
    nights: 'nights',
    accepted: '✅ *{title}* is confirmed by {partner}.',
    declined: '❌ *{title}* was rejected by {partner}.',
    offer: '💬 {partner} asks another price for *{title}*: *{new}* instead of {old}.',
    offerNew: '💬 {partner} gives a price for *{title}*: *{new}*.',
    offerAsk: 'Accept it or refuse it here, within 24 hours:',
    price: 'Confirmed price',
    reason: 'Reason',
    note: 'Message',
    replaced: '🔁 We suggest another service instead. Open your trip to confirm it.',
    allConfirmed: '🎉 Great news, every service of your trip to *{city}* is confirmed!',
    day: 'Day {n}',
    arrival: 'Arrival',
    home: 'Back home',
    free: 'Free time',
    total: 'Total (15% service fee included)',
    airport: 'Arrival airport',
    people: 'Travellers',
    adults: 'adults',
    children: 'children',
    ownStay: 'Your own accommodation',
    slots: { arrival: 'Arrival', checkin: 'Check-in', fullday: 'Full day', morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', checkout: 'Check-out', departure: 'Departure' },
  },
  fr: {
    hello: 'Bonjour {name} 👋',
    created: '🧳 Votre voyage à *{city}* a été créé.',
    review: 'Ouvrez-le pour le vérifier, le modifier et le confirmer :',
    confirmed: '✅ Vous avez confirmé votre voyage à *{city}*. Voici votre programme :',
    progress: '📋 Suivi de votre voyage à *{city}* : {done} réservations confirmées sur {all}',
    groups: { accepted: '✅ Confirmé', declined: '❌ Refusé', waiting: '⏳ En attente de réponse', proposed: '🆕 Nouveau, à confirmer' },
    follow: 'Voir votre voyage et suivre son avancement :',
    nights: 'nuits',
    accepted: '✅ *{title}* est confirmé par {partner}.',
    declined: '❌ *{title}* a été refusé par {partner}.',
    offer: '💬 {partner} propose un autre prix pour *{title}* : *{new}* au lieu de {old}.',
    offerNew: '💬 {partner} propose un prix pour *{title}* : *{new}*.',
    offerAsk: 'Acceptez-le ou refusez-le ici, sous 24 heures :',
    price: 'Prix confirmé',
    reason: 'Raison',
    note: 'Message',
    replaced: '🔁 Nous vous proposons un autre service. Ouvrez votre voyage pour le confirmer.',
    allConfirmed: '🎉 Bonne nouvelle, tous les services de votre voyage à *{city}* sont confirmés !',
    day: 'Jour {n}',
    arrival: 'Arrivée',
    home: 'Retour',
    free: 'Temps libre',
    total: 'Total (frais de service de 15 % inclus)',
    airport: 'Aéroport d’arrivée',
    people: 'Voyageurs',
    adults: 'adultes',
    children: 'enfants',
    ownStay: 'Votre propre hébergement',
    slots: { arrival: 'Arrivée', checkin: 'Installation', fullday: 'Journée', morning: 'Matin', afternoon: 'Après-midi', evening: 'Soir', checkout: 'Départ de l’hôtel', departure: 'Départ' },
  },
  es: {
    hello: 'Hola {name} 👋',
    created: '🧳 Tu viaje a *{city}* se ha creado.',
    review: 'Ábrelo para revisarlo, cambiarlo y confirmarlo:',
    confirmed: '✅ Has confirmado tu viaje a *{city}*. Este es tu programa:',
    progress: '📋 Progreso de tu viaje a *{city}*: {done} de {all} reservas confirmadas',
    groups: { accepted: '✅ Confirmado', declined: '❌ Rechazado', waiting: '⏳ Esperando respuesta', proposed: '🆕 Nuevo, por confirmar' },
    follow: 'Mira tu viaje y sigue su progreso:',
    nights: 'noches',
    accepted: '✅ *{title}* ha sido confirmado por {partner}.',
    declined: '❌ *{title}* ha sido rechazado por {partner}.',
    offer: '💬 {partner} propone otro precio para *{title}*: *{new}* en lugar de {old}.',
    offerNew: '💬 {partner} propone un precio para *{title}*: *{new}*.',
    offerAsk: 'Acéptalo o recházalo aquí, en 24 horas:',
    price: 'Precio confirmado',
    reason: 'Motivo',
    note: 'Mensaje',
    replaced: '🔁 Te sugerimos otro servicio en su lugar. Abre tu viaje para confirmarlo.',
    allConfirmed: '🎉 ¡Buenas noticias! Todos los servicios de tu viaje a *{city}* están confirmados.',
    day: 'Día {n}',
    arrival: 'Llegada',
    home: 'Vuelta a casa',
    free: 'Tiempo libre',
    total: 'Total (comisión de servicio del 15 % incluida)',
    airport: 'Aeropuerto de llegada',
    people: 'Viajeros',
    adults: 'adultos',
    children: 'niños',
    ownStay: 'Tu propio alojamiento',
    slots: { arrival: 'Llegada', checkin: 'Entrada al alojamiento', fullday: 'Día completo', morning: 'Mañana', afternoon: 'Tarde', evening: 'Noche', checkout: 'Salida del alojamiento', departure: 'Salida' },
  },
  ar: {
    hello: 'مرحبًا {name} 👋',
    created: '🧳 تم إنشاء رحلتك إلى *{city}*.',
    review: 'افتحها لمراجعتها وتعديلها وتأكيدها:',
    confirmed: '✅ لقد أكّدت رحلتك إلى *{city}*. هذا برنامجك:',
    progress: '📋 تقدّم رحلتك إلى *{city}*: تم تأكيد {done} من {all} حجوزات',
    groups: { accepted: '✅ مؤكد', declined: '❌ مرفوض', waiting: '⏳ في انتظار الرد', proposed: '🆕 جديد، بانتظار تأكيدك' },
    follow: 'اعرض رحلتك وتابع تقدّمها:',
    nights: 'ليالٍ',
    accepted: '✅ تم تأكيد *{title}* من طرف {partner}.',
    declined: '❌ تم رفض *{title}* من طرف {partner}.',
    offer: '💬 يقترح {partner} سعرًا آخر لـ *{title}*: *{new}* بدلًا من {old}.',
    offerNew: '💬 يقترح {partner} سعرًا لـ *{title}*: *{new}*.',
    offerAsk: 'اقبله أو ارفضه من هنا خلال 24 ساعة:',
    price: 'السعر المؤكد',
    reason: 'السبب',
    note: 'رسالة',
    replaced: '🔁 نقترح عليك خدمة أخرى بدلًا منها. افتح رحلتك لتأكيدها.',
    allConfirmed: '🎉 خبر رائع، تم تأكيد كل خدمات رحلتك إلى *{city}*!',
    day: 'اليوم {n}',
    arrival: 'الوصول',
    home: 'العودة',
    free: 'وقت حر',
    total: 'المجموع (شامل رسوم الخدمة 15٪)',
    airport: 'مطار الوصول',
    people: 'المسافرون',
    adults: 'البالغون',
    children: 'الأطفال',
    ownStay: 'مكان إقامتك المحجوز',
    slots: { arrival: 'الوصول', checkin: 'تسجيل الدخول', fullday: 'يوم كامل', morning: 'صباحًا', afternoon: 'بعد الظهر', evening: 'مساءً', checkout: 'المغادرة', departure: 'المغادرة' },
  },
}

const ICON: Record<ItemStatus, string> = { proposed: '•', sent: '⏳', accepted: '✅', declined: '❌', expired: '⌛' }

/** Placeholder number used by the demo plan and form hints: never message it. */
const PLACEHOLDER_NUMBER = '212612345678'

const fill = (text: string, vars: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? ''))
const textFor = (plan: PlanRow) => TEXT[(plan.locale as Locale) in TEXT ? (plan.locale as Locale) : 'en']
const euros = (cents: number) => `€${(cents / 100).toFixed(2)}`

/** The name is typed by an anonymous visitor: keep one plain word so it cannot carry links or text. */
const safeName = (name: string) => (name.trim().split(/\s+/)[0] ?? '').replace(/[^\p{L}\p{M}'’-]/gu, '').slice(0, 30)

async function loadPlan(planId: string) {
  const plan = (await db.select().from(plans).where(eq(plans.id, planId)).limit(1))[0]
  if (!plan) return null
  const rows = await db
    .select({ item: planItems, service: services })
    .from(planItems)
    .innerJoin(services, eq(planItems.serviceId, services.id))
    .where(eq(planItems.planId, planId))
    .orderBy(asc(planItems.dayIndex), asc(services.priceCents))
  return { plan, items: rows.map((row) => serializeItem(row.item, row.service)) }
}

type LoadedPlan = NonNullable<Awaited<ReturnType<typeof loadPlan>>>

const planLink = (plan: PlanRow) => publicLink(`/plan/${plan.id}`)

function itinerary({ plan, items: all }: LoadedPlan): string {
  const items = all.filter((item) => item.status !== 'declined' && item.status !== 'expired')
  const t = textFor(plan)
  const dateFormat = new Intl.DateTimeFormat(plan.locale === 'ar' ? 'ar-MA' : plan.locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
  const days = buildTimeline(items, plan.startDate, plan.nights).map((day) => {
    const label = day.kind === 'arrival' ? t.arrival : day.kind === 'return' ? t.home : fill(t.day, { n: day.dayIndex })
    const lines = day.entries.map(
      ({ item, slot }) => `${ICON[item.status]} ${t.slots[slot]}: ${cleanServiceTitle(item.service?.title)} · ${moneyOrRequest(item.confirmedPriceCents ?? item.proposedTotalCents)}${item.service?.location ? `\n   📍 ${item.service.location}` : ''}`,
    )
    if (day.kind === 'arrival' && plan.stayMode === 'booked') {
      const afterTransfer = day.entries.filter((entry) => entry.slot === 'arrival').length
      lines.splice(afterTransfer, 0, `🏨 ${t.slots.checkin}: ${t.ownStay}`)
    }
    const date = dateFormat.format(new Date(`${day.date}T00:00:00Z`))
    return `*${label}* · ${date}\n${lines.length > 0 ? lines.join('\n') : `– ${t.free}`}`
  })
  const base = items.reduce((sum, item) => sum + (item.confirmedPriceCents ?? item.proposedTotalCents ?? 0), 0)
  const head = [
    `👥 ${t.people}: ${party(plan, t)}`,
    plan.arrivalAirport ? `✈️ ${t.airport}: ${plan.arrivalAirport}${plan.arrivalClock ? ` · ${plan.arrivalClock}` : ''}` : null,
  ].filter(Boolean)
  return [
    head.join('\n'),
    days.join('\n\n'),
    `💶 ${t.total}: *${euros(Math.round(base * 1.15))}*`,
  ].join('\n\n')
}

/** "4", or "4 (adults: 2, children: 2)" when there are children among them. */
function party(plan: LoadedPlan['plan'], t: { adults: string; children: string }): string {
  return plan.children > 0 ? `${plan.people} (${t.adults}: ${plan.people - plan.children}, ${t.children}: ${plan.children})` : String(plan.people)
}

/** 1. Sent when the trip is created: short, with the link to review and confirm it. */
export function createdMessage({ plan }: LoadedPlan): string {
  const t = textFor(plan)
  return [
    fill(t.hello, { name: safeName(plan.travellerName) }),
    fill(t.created, { city: plan.city }),
    `📅 ${plan.startDate} · ${plan.nights} ${t.nights}\n👥 ${t.people}: ${party(plan, t)}`,
    `${t.review}\n${planLink(plan)}`,
  ].join('\n\n')
}

/** 2. Sent when the traveller confirms: the full timeline. */
export function confirmedMessage(loaded: LoadedPlan): string {
  return [fill(textFor(loaded.plan).confirmed, { city: loaded.plan.city }), itinerary(loaded)].join('\n\n')
}

/** 3. Where every booking stands, with the link to follow the trip. */
export function progressMessage({ plan, items }: LoadedPlan): string {
  const t = textFor(plan)
  const group = (label: string, statuses: ItemStatus[]) => {
    const rows = items.filter((item) => statuses.includes(item.status))
    return rows.length === 0 ? null : `*${label}* (${rows.length})\n${rows.map((item) => `• ${cleanServiceTitle(item.service?.title)}`).join('\n')}`
  }
  const active = items.filter((item) => item.status !== 'declined' && item.status !== 'expired')
  return [
    fill(t.progress, { city: plan.city, done: active.filter((item) => item.status === 'accepted').length, all: active.length }),
    group(t.groups.accepted, ['accepted']),
    group(t.groups.declined, ['declined', 'expired']),
    group(t.groups.waiting, ['sent']),
    group(t.groups.proposed, ['proposed']),
    `${t.follow}\n${planLink(plan)}`,
  ].filter(Boolean).join('\n\n')
}

/** Sent on each partner answer: what changed, then the progress. */
export type PartnerAnswer = {
  title: string
  partner: string
  answer: 'accepted' | 'declined'
  priceCents?: number | null
  /** The partner's message, or the reason of a rejection. */
  note?: string | null
  replaced?: boolean
}

export function answerMessage(loaded: LoadedPlan, { title, partner, answer, priceCents, note, replaced }: PartnerAnswer): string {
  const { plan, items } = loaded
  const t = textFor(plan)
  const details = [
    fill(t[answer], { title: cleanServiceTitle(title), partner }),
    answer === 'accepted' && priceCents ? `💶 ${t.price}: ${euros(priceCents)}` : null,
    note?.trim() ? `💬 ${answer === 'accepted' ? t.note : t.reason}: ${note.trim().slice(0, 300)}` : null,
  ].filter(Boolean)
  const lines = [details.join('\n')]
  if (answer === 'declined' && replaced) lines.push(t.replaced)
  const active = items.filter((item) => item.status !== 'declined' && item.status !== 'expired')
  if (active.length > 0 && active.every((item) => item.status === 'accepted')) lines.push(fill(t.allConfirmed, { city: plan.city }))
  return [...lines, progressMessage(loaded)].join('\n\n')
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms).unref?.())

/** What really happened to one WhatsApp message, written to the trip's event trail. */
type DeliveryOutcome = 'sent' | 'queued' | 'failed' | 'skipped'

const digitsOf = (number: string | null | undefined) => (number ?? '').replace(/\D/g, '')

/**
 * Sends one message and records one event saying what actually happened.
 *
 * `whatsapp_sent` is written only when WhatsApp returned the id of the message it
 * sent. A client that accepted the message without an id is `whatsapp_queued`, a
 * send that failed every attempt is `whatsapp_failed`, and nothing that never left
 * the server (no number, the demo number, a rate limit) is ever called sent: it is
 * `whatsapp_skipped` with the reason. `retries` holds the pauses before each new
 * attempt, for messages that must survive a short WhatsApp disconnection.
 */
async function deliver(
  plan: PlanRow,
  message: string,
  about: string,
  options: { retries?: number[]; skipReason?: string } = {},
): Promise<DeliveryOutcome> {
  const record = (type: string, payload: Record<string, unknown> = {}) =>
    db.insert(events).values({ planId: plan.id, type, payload: { about, ...payload } })

  const digits = digitsOf(plan.whatsapp)
  if (!digits) {
    await record('whatsapp_skipped', { reason: 'no_number' })
    return 'skipped'
  }
  if (digits === PLACEHOLDER_NUMBER) {
    await record('whatsapp_skipped', { reason: 'demo_number' })
    return 'skipped'
  }
  if (options.skipReason) {
    await record('whatsapp_skipped', { reason: options.skipReason })
    return 'skipped'
  }

  let lastError = 'WhatsApp send failed.'
  for (const pause of [0, ...(options.retries ?? [])]) {
    if (pause) await wait(pause)
    try {
      const sent = await sendWhatsappMessage({ toNumber: digits, message, kind: 'client' })
      if (sent.status === 'sent' && sent.externalId) {
        await record('whatsapp_sent', { messageId: sent.externalId })
        return 'sent'
      }
      // Accepted by the WhatsApp client but not confirmed with a message id.
      await record('whatsapp_queued', { reason: 'no_message_id' })
      return 'queued'
    } catch (error) {
      lastError = error instanceof Error ? error.message : lastError
      // Tried again below; the last failure is written to the trip's events.
    }
  }
  await record('whatsapp_failed', { error: lastError })
  return 'failed'
}

// Creating a plan needs no account, so cap how many messages one visitor or one phone number can trigger.
const WINDOW_MS = 60 * 60 * 1000
const recent = new Map<string, number[]>()

function allow(key: string, max: number): boolean {
  const now = Date.now()
  for (const [other, times] of recent) if (now - times[times.length - 1]! > WINDOW_MS) recent.delete(other)
  const times = (recent.get(key) ?? []).filter((at) => now - at < WINDOW_MS)
  if (times.length >= max) return false
  recent.set(key, [...times, now])
  return true
}

/** Tells the traveller the trip was created. Never throws: a WhatsApp problem must not break the plan. */
export async function notifyPlanCreated(planId: string, ip: string): Promise<void> {
  try {
    const loaded = await loadPlan(planId)
    if (!loaded) return
    const digits = digitsOf(loaded.plan.whatsapp)
    const rateLimited = digits ? !allow(`ip:${ip}`, 10) || !allow(`to:${digits}`, 3) : false
    await deliver(loaded.plan, createdMessage(loaded), 'plan_created', {
      skipReason: rateLimited ? 'rate_limited' : undefined,
    })
  } catch (error) {
    console.error('Plan WhatsApp notification failed', error)
  }
}

/** After the traveller confirms: the timeline, then the progress message with the link. */
export async function notifyPlanConfirmed(planId: string, ip: string): Promise<void> {
  try {
    const loaded = await loadPlan(planId)
    if (!loaded) return
    const digits = digitsOf(loaded.plan.whatsapp)
    const rateLimited = digits ? !allow(`confirm-ip:${ip}`, 10) || !allow(`confirm-to:${digits}`, 3) : false
    const skipReason = rateLimited ? 'rate_limited' : undefined
    await deliver(loaded.plan, confirmedMessage(loaded), 'plan_confirmed', { skipReason })
    await deliver(loaded.plan, progressMessage(loaded), 'plan_progress', { skipReason })
  } catch (error) {
    console.error('Plan confirmation WhatsApp notification failed', error)
  }
}

/** A trip without its own number uses the one saved in the traveller's account. */
async function withNumber(plan: PlanRow): Promise<PlanRow> {
  if (plan.whatsapp || !plan.userId) return plan
  const [owner] = await db.select({ phone: users.phone }).from(users).where(eq(users.id, plan.userId)).limit(1)
  return { ...plan, whatsapp: owner?.phone ?? null }
}

/** Asks the traveller whether another price suits him, with the link to answer. */
export async function notifyPriceOffer(planId: string, itemId: string): Promise<void> {
  try {
    const [row] = await db
      .select({ plan: plans, item: planItems, title: services.title, partner: partners.name })
      .from(planItems)
      .innerJoin(plans, eq(planItems.planId, plans.id))
      .innerJoin(services, eq(planItems.serviceId, services.id))
      .innerJoin(partners, eq(planItems.partnerId, partners.id))
      .where(eq(planItems.id, itemId))
      .limit(1)
    if (!row || row.item.offeredPriceCents === null) return
    const t = textFor(row.plan)
    const old = row.item.proposedTotalCents
    const message = [
      fill(t.hello, { name: safeName(row.plan.travellerName) }),
      [
        fill(old === null ? t.offerNew : t.offer, { partner: row.partner, title: cleanServiceTitle(row.title), new: euros(row.item.offeredPriceCents), old: old === null ? '' : euros(old) }),
        row.item.offerNote ? `📝 ${t.note}: ${row.item.offerNote.slice(0, 300)}` : null,
      ].filter(Boolean).join('\n'),
      `${t.offerAsk}\n${planLink(row.plan)}`,
    ].join('\n\n')
    await deliver(await withNumber(row.plan), message, 'price_offered', { retries: [30_000, 120_000] })
  } catch (error) {
    console.error('Price offer WhatsApp notification failed', error)
  }
}

/** Tells the traveller what a partner answered, with the progress of every booking. */
export async function notifyPartnerAnswer(planId: string, itemId: string, answer: 'accepted' | 'declined', note?: string | null, replaced = false): Promise<void> {
  try {
    const loaded = await loadPlan(planId)
    if (!loaded) return
    const [row] = await db
      .select({ title: services.title, partner: partners.name, priceCents: planItems.confirmedPriceCents })
      .from(planItems)
      .innerJoin(services, eq(planItems.serviceId, services.id))
      .innerJoin(partners, eq(planItems.partnerId, partners.id))
      .where(eq(planItems.id, itemId))
      .limit(1)
    if (!row) return
    await deliver(await withNumber(loaded.plan), answerMessage(loaded, { ...row, answer, note, replaced }), `item_${answer}`, {
      retries: [30_000, 120_000],
    })
  } catch (error) {
    console.error('Partner answer WhatsApp notification failed', error)
  }
}

/** A price on request reads as words, never as a number. */
const moneyOrRequest = (cents: number | null) => (cents === null ? 'prix sur demande' : euros(cents))
