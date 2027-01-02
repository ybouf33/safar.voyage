import { and, eq, gte, isNull, lt, lte, notInArray, or, sql } from 'drizzle-orm'
import type { FastifyBaseLogger } from 'fastify'
import { z } from 'zod'
import { buildTimeline, cleanServiceTitle, legOn, tripLegs, type PlanItemDto } from '@safar/shared'
import { db } from '../../db/index.js'
import { planItems, plans, pushSubscriptions, services, type PlanRow } from '../../db/schema.js'
import { sha256Hex } from '../../lib/crypto.js'
import { isPushService, sendPush } from '../../lib/web-push.js'
import { asLocale, fill, lines, oneLine, type WaLocale } from '../whatsapp/words.js'

/** What the browser hands over when he allows notifications. */
const KEY64 = /^[A-Za-z0-9_-]+$/
export const subscribeSchema = z.object({
  endpoint: z.string().max(1000).refine(isPushService, 'This browser cannot receive trip updates.'),
  // An uncompressed P-256 point (65 bytes) and a 16-byte secret.
  p256dh: z.string().length(87).regex(KEY64),
  auth: z.string().length(22).regex(KEY64),
})
export const unsubscribeSchema = z.object({ endpoint: z.string().max(1000) })

/** A trip is followed by a family, not by a crowd. */
const PER_PLAN = 10
const FROM_HOUR = 7
const TO_HOUR = 12
const SWEEP_MS = 5 * 60_000

const TEXT: Record<WaLocale, { on: string; onBody: string; day: string; first: string; travel: string; home: string; free: string }> = {
  en: { on: 'Notifications are on', onBody: 'We will tell you here when your trip changes.', day: 'Day {n} · {city}', first: 'Today: {list}', travel: 'Travel day: {from} → {to}', home: 'Flight home today{at}', free: 'Free day. Enjoy {city}.' },
  fr: { on: 'Notifications activées', onBody: 'Nous vous préviendrons ici si votre voyage change.', day: 'Jour {n} · {city}', first: "Aujourd'hui : {list}", travel: 'Jour de trajet : {from} → {to}', home: "Vol retour aujourd'hui{at}", free: 'Journée libre. Profitez de {city}.' },
  es: { on: 'Notificaciones activadas', onBody: 'Te avisaremos aquí cuando cambie tu viaje.', day: 'Día {n} · {city}', first: 'Hoy: {list}', travel: 'Día de traslado: {from} → {to}', home: 'Vuelo de regreso hoy{at}', free: 'Día libre. Disfruta de {city}.' },
  ar: { on: 'تم تفعيل الإشعارات', onBody: 'سنخبرك هنا عند أي تغيير في رحلتك.', day: 'اليوم {n} · {city}', first: 'اليوم: {list}', travel: 'يوم تنقّل: من {from} إلى {to}', home: 'رحلة العودة اليوم{at}', free: 'يوم حر. استمتع بـ{city}.' },
}

const CLOCK = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
function moroccoNow() {
  const part = Object.fromEntries(CLOCK.formatToParts(new Date()).map(({ type, value }) => [type, value]))
  return { today: `${part.year}-${part.month}-${part.day}`, hour: Number(part.hour) }
}

type Subscription = typeof pushSubscriptions.$inferSelect
async function deliver(rows: Subscription[], plan: PlanRow, tag: string, title: string, body: string): Promise<void> {
  const message = { title, body, tag: `${plan.id}:${tag}`, url: `/plan/${plan.publicToken}`, lang: plan.locale, dir: plan.locale === 'ar' ? 'rtl' : 'ltr' }
  await Promise.all(
    rows.map(async (row) => {
      const result = await sendPush(row, message).catch(() => 'failed' as const)
      if (result === 'gone') await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, row.id))
    }),
  )
}

export async function subscribe(plan: PlanRow, input: z.infer<typeof subscribeSchema>): Promise<boolean> {
  const endpointHash = sha256Hex(input.endpoint)
  const held = await db.select({ hash: pushSubscriptions.endpointHash }).from(pushSubscriptions).where(eq(pushSubscriptions.planId, plan.id))
  const known = held.some((row) => row.hash === endpointHash)
  if (!known && held.length >= PER_PLAN) return false
  const { today, hour } = moroccoNow()
  // Turned on after breakfast: he is looking at his day already.
  const row = { planId: plan.id, endpointHash, ...input, lastDay: hour >= FROM_HOUR ? today : null }
  await db.insert(pushSubscriptions).values(row).onDuplicateKeyUpdate({ set: { p256dh: input.p256dh, auth: input.auth } })
  if (known) return true
  const t = TEXT[asLocale(plan.locale)]
  const saved = await db.select().from(pushSubscriptions).where(and(eq(pushSubscriptions.planId, plan.id), eq(pushSubscriptions.endpointHash, endpointHash)))
  void deliver(saved, plan, 'on', t.on, t.onBody).catch(() => undefined)
  return true
}

export const unsubscribe = (planId: string, endpoint: string) =>
  db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.planId, planId), eq(pushSubscriptions.endpointHash, sha256Hex(endpoint))))

/** The WhatsApp message as a notification: its first line on top, no stars, and no link, as a tap opens the trip. */
export function asNotification(message: string): { title: string; body: string } {
  const [title = '', ...rest] = message
    .split('\n')
    .filter((line) => line.trim() && !/https?:\/\//.test(line))
    .map((line) => line.replace(/[*~]/g, '').replace(/\s*:$/, '').trim())
  return { title: oneLine(title, 90), body: rest.join('\n').slice(0, 400) }
}

/** What he did himself a moment ago is no news to him. */
const OWN_ACTS = new Set(['plan_created', 'plan_confirmed'])

/** The same news as on WhatsApp, in every browser that follows the trip. Never throws. */
export async function pushToPlan(plan: PlanRow, about: string, message: string): Promise<void> {
  if (OWN_ACTS.has(about)) return
  try {
    const rows = await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.planId, plan.id))
    if (rows.length === 0) return
    const { title, body } = asNotification(message)
    await deliver(rows, plan, `${about}:${Date.now()}`, title, body)
  } catch (error) {
    console.error(`Browser notification (${about}) could not be sent`, error)
  }
}

/** What a day holds, in one or two short lines. */
export function dayMessage(plan: PlanRow, items: Pick<PlanItemDto, 'dayIndex' | 'service'>[], today: string): { title: string; body: string } | null {
  const day = buildTimeline(items, plan.startDate, plan.nights).find((one) => one.date === today)
  if (!day) return null
  const t = TEXT[asLocale(plan.locale)]
  const legs = tripLegs(plan)
  const leg = legOn(legs, day.dayIndex)
  const at = legs.indexOf(leg)
  const names = day.entries.filter(({ item }) => item.service?.type === 'activity').map(({ item }) => cleanServiceTitle(item.service!.title))
  const travels = at > 0 && leg.from === day.dayIndex && day.kind === 'day'
  const body = lines(
    travels && fill(t.travel, { from: legs[at - 1]!.city, to: leg.city }),
    day.kind === 'return' && fill(t.home, { at: plan.departureClock ? ` · ${plan.departureClock}` : '' }),
    names.length > 0 && fill(t.first, { list: oneLine(names.join(', '), 260) }),
  )
  return { title: fill(t.day, { n: day.dayIndex + 1, city: leg.city }), body: body || fill(t.free, { city: leg.city }) }
}

/** Every morning of the trip, once per browser: what the day holds. */
export async function sendMornings(now = moroccoNow()): Promise<void> {
  const { today, hour } = now
  if (hour < FROM_HOUR || hour >= TO_HOUR) return
  const due = await db
    .select({ subscription: pushSubscriptions, plan: plans })
    .from(pushSubscriptions)
    .innerJoin(plans, eq(pushSubscriptions.planId, plans.id))
    .where(
      and(
        lte(plans.startDate, today),
        gte(sql`date_add(${plans.startDate}, interval ${plans.nights} day)`, today),
        notInArray(plans.status, ['draft', 'planned', 'expired', 'cancelled']),
        or(isNull(pushSubscriptions.lastDay), lt(pushSubscriptions.lastDay, today)),
      ),
    )
    .limit(200)
  const byPlan = new Map<string, typeof due>()
  for (const one of due) byPlan.set(one.plan.id, [...(byPlan.get(one.plan.id) ?? []), one])
  for (const [planId, group] of byPlan) {
    const plan = group[0]!.plan
    // Written first: a morning missed is better than one told twice.
    await db.update(pushSubscriptions).set({ lastDay: today }).where(eq(pushSubscriptions.planId, planId))
    const rows = await db.select({ dayIndex: planItems.dayIndex, service: services }).from(planItems).innerJoin(services, eq(planItems.serviceId, services.id)).where(and(eq(planItems.planId, planId), notInArray(planItems.status, ['declined', 'expired'])))
    const message = dayMessage(plan, rows as unknown as Pick<PlanItemDto, 'dayIndex' | 'service'>[], today)
    if (message) await deliver(group.map(({ subscription }) => subscription), plan, `day:${today}`, message.title, message.body)
  }
}

export function startMornings(log: FastifyBaseLogger): void {
  setInterval(() => void sendMornings().catch((error) => log.error(error)), SWEEP_MS).unref?.()
}
