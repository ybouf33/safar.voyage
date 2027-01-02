import { and, eq, inArray } from 'drizzle-orm'
import { dayTrips, addDaysIso, carPeriod, citiesOn, cleanServiceTitle, isChef, legOn, tripLegs, weekdayOf, type ChangeItemInput, type ChangeOptionDto, type RequestAnswer } from '@safar/shared'
import { db } from '../../db/index.js'
import { partnerBlocks, planItems, services, type PlanItemRow, type ServiceRow } from '../../db/schema.js'
import { bookable } from '../../lib/availability.js'
import { httpError } from '../../lib/http-error.js'
import { priceLine } from '../../lib/offer-price.js'
import { tellPartners } from '../partner/notify.js'
import { notifyOffers, notifyPartnerAnswer } from './notify.js'
import { freshen } from '../channels/sync.js'
import { acceptItem, addEvent, assertRoom, declineItem, expireStaleItems, factsAt, factsOf, getPlanRow, moroccoToday, NO_OFFER, proposeReplacement, recomputePlanStatus } from './planner.js'

/**
 * A partner who can take a booking, but not exactly like it was asked: at another price, on another
 * day, or with another of his own offers. Nothing changes on the trip before the traveller says yes.
 */

/** From this hour on, the day he lands has no room for an activity any more. */
const LATE_LANDING = 17

/**
 * What he may propose: the offer he was asked for, then his others of the same kind that fit the
 * group and are free. Only an activity can move to another day; a bed, a car or a ride follows the trip.
 */
export async function changeOptions(item: PlanItemRow): Promise<ChangeOptionDto[]> {
  const plan = await getPlanRow(item.planId)
  if (!plan) return []
  const [mine, blocks, inTrip] = await Promise.all([
    db.select().from(services).where(eq(services.partnerId, item.partnerId)),
    db.select().from(partnerBlocks).where(eq(partnerBlocks.partnerId, item.partnerId)),
    db.select({ serviceId: planItems.serviceId }).from(planItems).where(and(eq(planItems.planId, plan.id), inArray(planItems.status, ['proposed', 'sent', 'accepted']))),
  ])
  const asked = mine.find((service) => service.id === item.serviceId)
  if (!asked) return []
  const legs = tripLegs(plan)
  const rented = carPeriod(plan.nights, plan.carDays)
  const leg = asked.type === 'stay' ? legOn(legs, item.dayIndex) : asked.details?.car ? { from: rented.from, nights: rented.to - rented.from } : { from: 0, nights: plan.nights }
  const moves = asked.type === 'activity'
  const taken = new Set(inTrip.map((row) => row.serviceId))
  const alike = asked.details?.ride
    ? []
    : mine.filter(
        (service) =>
          service.active &&
          !taken.has(service.id) &&
          service.city === asked.city &&
          service.type === asked.type &&
          !service.details?.ride &&
          Boolean(service.details?.car) === Boolean(asked.details?.car) &&
          isChef(service) === isChef(asked) &&
          (moves || service.unit === asked.unit) &&
          service.minNights <= Math.max(leg.nights, 1) &&
          (service.capacity === null || service.capacity >= plan.people) &&
          (service.details?.minPeople ?? 0) <= plan.people,
      )
  // A room or a car has to be free for the whole trip, an activity only on its day.
  const free = moves ? await bookable(alike) : await bookable(alike, addDaysIso(plan.startDate, leg.from), leg.nights)

  const today = moroccoToday()
  const last = Math.max(plan.nights - 1, 0)
  const landsLate = plan.arrivalClock !== null && Number(plan.arrivalClock.slice(0, 2)) >= LATE_LANDING
  const isOpen = (service: ServiceRow, dayIndex: number) => {
    const date = addDaysIso(plan.startDate, dayIndex)
    const weekdays = service.details?.weekdays
    return (
      date >= today &&
      ((legs.length === 1 && dayTrips(plan).length === 0) || citiesOn(legs, dayIndex, dayTrips(plan)).includes(service.city)) &&
      !(dayIndex === 0 && landsLate) &&
      (!weekdays?.length || weekdays.includes(weekdayOf(date))) &&
      !blocks.some((block) => block.startDate <= date && date <= block.endDate && (!block.serviceId || block.serviceId === service.id))
    )
  }
  const daysOf = (service: ServiceRow) => {
    if (!moves) return [item.dayIndex]
    const days = Array.from({ length: last + 1 }, (_, index) => index).filter((index) => isOpen(service, index))
    // The day he was asked for always counts: only he knows whether it still works.
    return service.id === asked.id && !days.includes(item.dayIndex) ? [...days, item.dayIndex].sort((a, b) => a - b) : days
  }

  const facts = await factsAt(plan, await factsOf(plan, free), asked, item.dayIndex, [asked])
  return [asked, ...free]
    .map((service): ChangeOptionDto => {
      const line = service.id === asked.id ? item : priceLine(service, facts)
      return {
        serviceId: service.id,
        title: cleanServiceTitle(service.title) || service.title,
        imageUrl: service.imageUrl ?? null,
        quantity: line.quantity,
        totalCents: line.proposedTotalCents,
        days: daysOf(service),
      }
    })
    .filter((option) => option.days.length > 0)
}

type Checked = { priceCents: number; dayIndex: number | null; serviceId: string | null; message: string | null }

/** What is really different from the request, or why it cannot be proposed. */
async function checkChange(item: PlanItemRow, change: ChangeItemInput): Promise<Checked> {
  const dayIndex = change.dayIndex ?? item.dayIndex
  const serviceId = change.serviceId ?? item.serviceId
  if (dayIndex !== item.dayIndex || serviceId !== item.serviceId) {
    const option = (await changeOptions(item)).find((one) => one.serviceId === serviceId)
    if (!option) throw httpError(409, 'Conflict', 'This offer is not free for this trip. Choose another one.')
    if (!option.days.includes(dayIndex)) throw httpError(409, 'Conflict', 'This day is not possible. Choose another one.')
  }
  return {
    priceCents: change.priceCents,
    dayIndex: dayIndex === item.dayIndex ? null : dayIndex,
    serviceId: serviceId === item.serviceId ? null : serviceId,
    message: change.message?.trim() || null,
  }
}

async function saveChange(item: PlanItemRow, { priceCents, dayIndex, serviceId, message }: Checked, tell: boolean): Promise<'accepted' | 'offered' | null> {
  const onlyPrice = dayIndex === null && serviceId === null
  await freshen(serviceId ?? item.serviceId)
  await assertRoom(item, { serviceId: serviceId ?? undefined })
  // Exactly what the traveller read is no proposal: it is a yes.
  if (onlyPrice && priceCents === item.proposedTotalCents) return (await acceptItem(item.id, priceCents, message, tell)) ? 'accepted' : null
  const [result] = await db
    .update(planItems)
    .set({ offeredPriceCents: priceCents, offeredDayIndex: dayIndex, offeredServiceId: serviceId, offerNote: message, offeredAt: new Date() })
    .where(and(eq(planItems.id, item.id), eq(planItems.status, 'sent')))
  if (!result.affectedRows) return null
  await addEvent(item.planId, onlyPrice ? 'price_offered' : 'change_offered', { itemId: item.id, serviceId: item.serviceId, priceCents, insteadOf: item.proposedTotalCents, dayIndex, otherServiceId: serviceId, message })
  if (tell) void notifyOffers(item.planId, [item.id])
  return 'offered'
}

/** One proposal, from his dashboard. Null when the booking no longer waits for him. */
export const proposeChange = async (item: PlanItemRow, change: ChangeItemInput) => saveChange(item, await checkChange(item, change), true)

/**
 * The partner's yes. At the price the traveller already read it confirms the booking; any other
 * price is only an offer, and the booking waits until the traveller has said yes or no to it.
 */
export const answerWithPrice = (item: PlanItemRow, priceCents: number, message?: string | null) => proposeChange(item, { priceCents, message })

/**
 * His answers to one trip from the page behind the WhatsApp link. All of them are checked before the
 * first is saved, and the traveller gets one message for each kind of answer, not one for each line.
 */
export async function answerRequest(planId: string, partnerId: string, answers: RequestAnswer[]): Promise<void> {
  await expireStaleItems(planId)
  const rows = await db
    .select()
    .from(planItems)
    .where(and(eq(planItems.planId, planId), eq(planItems.partnerId, partnerId), eq(planItems.status, 'sent')))
  const open = new Map(rows.map((item) => [item.id, item]))
  const changed = () => httpError(409, 'Conflict', 'This request has changed in the meantime. Check it again.')
  const todo: { item: PlanItemRow; answer: RequestAnswer; change: Checked | null }[] = []
  for (const answer of answers) {
    const item = open.get(answer.itemId)
    if (!item) throw changed()
    open.delete(answer.itemId)
    if (answer.answer === 'accept' && item.proposedTotalCents === null) throw httpError(400, 'BadRequest', 'Write your price first.')
    todo.push({ item, answer, change: answer.answer === 'change' ? await checkChange(item, answer) : null })
  }

  for (const { item, answer, change } of todo) {
    if (answer.answer === 'decline') continue
    await freshen(change?.serviceId ?? item.serviceId)
    await assertRoom(item, { serviceId: change?.serviceId ?? undefined })
  }

  const accepted: string[] = []
  const offered: string[] = []
  const declined = new Map<string, { ids: string[]; replaced: boolean }>()
  for (const { item, answer, change } of todo) {
    if (answer.answer === 'decline') {
      const done = await declineItem(item.id, answer.reason, false)
      if (!done) continue
      const same = declined.get(answer.reason) ?? { ids: [], replaced: false }
      same.ids.push(item.id)
      same.replaced ||= done.replaced
      declined.set(answer.reason, same)
    } else {
      const state = change ? await saveChange(item, change, false) : (await acceptItem(item.id, item.proposedTotalCents, null, false)) && 'accepted'
      if (state) (state === 'offered' ? offered : accepted).push(item.id)
    }
  }
  if (accepted.length > 0) {
    void notifyPartnerAnswer(planId, accepted, 'accepted')
    void tellPartners(accepted, 'confirmed')
  }
  if (offered.length > 0) void notifyOffers(planId, offered)
  for (const [reason, { ids, replaced }] of declined) void notifyPartnerAnswer(planId, ids, 'declined', reason, replaced)
  if (accepted.length + offered.length + declined.size === 0) throw changed()
}

/** The traveller's answer to a proposal. A no looks for another service, like a refusal of the partner. */
export async function answerOffer(planId: string, itemId: string, { accept, priceCents, offeredAt }: { accept: boolean; priceCents: number; offeredAt?: string }): Promise<void> {
  const [item] = await db.select().from(planItems).where(and(eq(planItems.id, itemId), eq(planItems.planId, planId))).limit(1)
  if (!item) throw httpError(404, 'NotFound', 'Item not found.')
  const over = () => httpError(409, 'Conflict', 'This proposal is no longer waiting for an answer.')
  if (item.status !== 'sent' || item.offeredPriceCents === null) throw over()
  // He answers what he read: never something newer, not even when only the day moved.
  if (item.offeredPriceCents !== priceCents || (offeredAt && item.offeredAt?.getTime() !== Date.parse(offeredAt))) throw httpError(409, 'Conflict', 'The partner has just changed this proposal. Check it again.')
  const onlyPrice = item.offeredDayIndex === null && item.offeredServiceId === null
  const proposal = { priceCents, dayIndex: item.offeredDayIndex, serviceId: item.offeredServiceId }

  if (accept) {
    let quantity = item.quantity
    if (item.offeredServiceId) {
      const option = (await changeOptions(item)).find((one) => one.serviceId === item.offeredServiceId)
      if (!option) throw httpError(409, 'Conflict', 'This offer was taken in the meantime. Refuse it and choose something else.')
      quantity = option.quantity
    }
    const change = { quantity, unitPriceCents: Math.round(priceCents / quantity), dayIndex: item.offeredDayIndex ?? item.dayIndex, serviceId: item.offeredServiceId ?? item.serviceId }
    if (!(await acceptItem(itemId, priceCents, item.offerNote, true, change))) throw over()
    void tellPartners([itemId], 'offerAccepted')
    return
  }
  const [refused] = await db
    .update(planItems)
    .set({ status: 'declined', answeredAt: new Date(), declineReason: onlyPrice ? 'You did not accept the new price.' : 'You did not accept the change.', ...NO_OFFER })
    .where(and(eq(planItems.id, itemId), eq(planItems.status, 'sent')))
  if (!refused.affectedRows) throw over()
  await addEvent(planId, 'offer_refused', { itemId, ...proposal })
  await proposeReplacement(item)
  await recomputePlanStatus(planId)
  void tellPartners([itemId], 'offerRefused', proposal)
}
