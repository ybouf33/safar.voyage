import { randomBytes, randomUUID } from 'node:crypto'
import { and, asc, eq, gte, inArray, isNull, lt, ne, or } from 'drizzle-orm'
import type { Interest, PlanDto, PlanResponse, ServiceType, TotalsDto } from '@safar/shared'
import { ANSWER_TARGET_DISCLAIMER, airportServes, distanceKm, isEveningTitle, isFullDayTitle, LEVELS, type CreatePlanInput, type EstimatePlanInput, type Level, type PlanEstimateDto, type UpdatePlanInput } from '@safar/shared'
import { db } from '../../db/index.js'
import { bookable } from '../../lib/availability.js'
import { cities, events, partners, planItems, plans, services } from '../../db/schema.js'
import type { PlanItemRow, PlanRow, ServiceRow } from '../../db/schema.js'
import { isHighSeason } from '../catalog/index.js'
import { notifyPartnerAnswer } from './notify.js'
import { publicLink } from '../../lib/public-link.js'
import { enqueueWhatsapp } from '../whatsapp/outbox.js'
import { serializeEvent, serializeItem, serializePlan, toPublicPlan } from '../serialize.js'

const SERVICE_FEE_RATE = 0.15
/** A stay above this share of the budget is only taken when nothing cheaper exists. */
const STAY_BUDGET_SHARE = 0.6
const ANSWER_WINDOW_MS = 24 * 60 * 60 * 1000

type DraftItem = {
  serviceId: string
  partnerId: string
  dayIndex: number
  quantity: number
  unitPriceCents: number
  proposedTotalCents: number
  kind: ServiceType
  title: string
}

/** A service with a real price. A null price means "price on request" and never enters a budget. */
export type PricedService = ServiceRow & { priceCents: number }

const priced = (rows: ServiceRow[]): PricedService[] =>
  rows.filter((row): row is PricedService => row.priceCents !== null)

export function isOutsideCentre(service: ServiceRow): boolean {
  if (/transport included/i.test(service.description ?? '')) return false
  return /outside|atlas|desert|sahara/i.test(`${service.title} ${service.description ?? ''}`)
}

export function computeTotals(
  lines: { kind: ServiceType; amount: number | null }[],
  budgetCents: number,
  droppedActivities: string[] = [],
  messages: string[] = [],
): TotalsDto {
  // A line whose price is on request adds nothing to the total rather than counting as free.
  const known = lines.filter((line): line is { kind: ServiceType; amount: number } => line.amount !== null)
  const stayCents = known.filter((line) => line.kind === 'stay').reduce((sum, line) => sum + line.amount, 0)
  const activitiesCents = known
    .filter((line) => line.kind === 'activity')
    .reduce((sum, line) => sum + line.amount, 0)
  const transportCents = known
    .filter((line) => line.kind === 'transport')
    .reduce((sum, line) => sum + line.amount, 0)
  const baseCents = stayCents + activitiesCents + transportCents
  const serviceFeeCents = Math.round(baseCents * SERVICE_FEE_RATE)
  const totalCents = baseCents + serviceFeeCents

  return {
    stayCents,
    activitiesCents,
    transportCents,
    baseCents,
    serviceFeeCents,
    totalCents,
    budgetCents,
    remainingCents: budgetCents - totalCents,
    droppedActivities,
    messages,
  }
}

function serviceMatchesRequest(service: ServiceRow, requested: string[]): boolean {
  const haystack = `${service.title} ${service.description ?? ''}`.toLowerCase()
  return requested.some((name) => {
    const needle = name.toLowerCase()
    return haystack.includes(needle) || needle.includes(service.title.toLowerCase())
  })
}

const costFor = (service: PricedService, people: number) => service.priceCents * (service.unit === 'person' ? people : 1)

/** Kilometres between two services, or null when one has no map position. */
function kmBetween(a: ServiceRow | undefined, b: ServiceRow | undefined): number | null {
  if (a?.lat == null || a.lon == null || b?.lat == null || b.lon == null) return null
  return distanceKm(a.lat, a.lon, b.lat, b.lon)
}

/** How far a service is from the wanted level; services without a level suit everyone. */
const levelGap = (service: ServiceRow, wanted: Level) =>
  service.level ? Math.abs(LEVELS.indexOf(service.level) - LEVELS.indexOf(wanted)) : 0

/** Longer words of a title, to notice two versions of the same experience (two hammams, two cooking classes). */
const keyWords = (title: string) =>
  (title.toLowerCase().match(/\p{L}{6,}/gu) ?? []).filter((word) => !['private', 'luxury', 'traditional'].includes(word))

type PlannerInput = EstimatePlanInput & Pick<CreatePlanInput, 'level' | 'budgetMode' | 'budgetCents'>

type DayPlan = { index: number; daytime: number; evening: number; picks: PricedService[]; fullDay: boolean }

/** False when the traveller lands at an airport that does not serve the city, where its transfer cannot collect them. */
async function landsNearby(airport: string | undefined, city: string): Promise<boolean> {
  if (!airport) return true
  const [row] = await db.select({ lat: cities.lat, lon: cities.lon }).from(cities).where(eq(cities.name, city)).limit(1)
  return !row || airportServes(airport, city, row.lat, row.lon)
}

/**
 * Builds a day-by-day plan from the catalogue: stay, airport transfers both ways, then activities.
 * Every day gets one activity before any day gets a second one, so a trip is never front-loaded.
 */
export async function generatePlan(input: PlannerInput) {
  const messages: string[] = []
  const conditions = [eq(services.city, input.city), eq(services.active, true), or(isNull(services.capacity), gte(services.capacity, input.people))!]
  if (!isHighSeason(input.startDate)) conditions.push(ne(services.season, 'high'))
  const found = await db.select().from(services).where(and(...conditions)).orderBy(asc(services.priceCents))
  const rows = priced(await bookable(found, input.startDate, input.nights))
  const ofType = (type: ServiceType) => rows.filter((service) => service.type === type)

  // The 15% fee is part of the traveller's budget, so everything is chosen against the amount before the fee.
  // In automatic mode nothing is capped: the level and the pace decide, and the total becomes the budget.
  const auto = input.budgetMode === 'auto'
  let left = auto ? Number.MAX_SAFE_INTEGER : Math.floor((input.budgetCents ?? 0) / (1 + SERVICE_FEE_RATE))
  const chosen: PricedService[] = []
  const drafts: DraftItem[] = []
  const add = (service: PricedService, dayIndex: number, quantity: number) => {
    const amount = service.priceCents * quantity
    drafts.push({
      serviceId: service.id,
      partnerId: service.partnerId,
      dayIndex,
      quantity,
      unitPriceCents: service.priceCents,
      proposedTotalCents: amount,
      kind: service.type,
      title: service.title,
    })
    left -= amount
    chosen.push(service)
  }

  // Stay: skipped when the traveller already booked one.
  let nights = input.nights
  let stay: PricedService | undefined
  let picked: PricedService | undefined
  if (input.stayMode === 'recommend') {
    const stayCost = (s: PricedService) => s.priceCents * Math.max(input.nights, s.minNights)
    const affordable = ofType('stay').filter((s) => stayCost(s) <= left)
    // Right kind first, then stays that leave money for activities, then the wanted level, then the price.
    const comfortable = left * STAY_BUDGET_SHARE
    const kindGap = (s: PricedService) => Number(input.stayKind !== undefined && s.stayKind !== input.stayKind)
    picked = affordable.find((s) => s.id === input.stayServiceId)
    stay = picked ?? [...affordable].sort((a, b) => {
      const overA = Number(stayCost(a) > comfortable)
      const overB = Number(stayCost(b) > comfortable)
      return (
        kindGap(a) - kindGap(b) ||
        overA - overB ||
        (overA ? 0 : levelGap(a, input.level) - levelGap(b, input.level)) ||
        a.priceCents - b.priceCents
      )
    })[0]
    if (stay) {
      nights = Math.max(input.nights, stay.minNights)
      add(stay, 0, nights)
      if (input.stayServiceId && !picked) {
        messages.push('The stay you chose does not fit your dates, group or budget, so we suggest another one.')
      } else if (!picked && kindGap(stay) > 0) {
        messages.push('No stay of the type you chose fits your group and budget, so we suggest another one.')
      }
    } else {
      messages.push('No stay in our catalogue fits this budget and group, so the plan has no accommodation yet.')
    }
  }

  // Airport to stay on day one, and back on the last day, when that airport is the city's own.
  const nearby = await landsNearby(input.arrivalAirport, input.city)
  const transport = ofType('transport')
  const transfers = transport
    .filter((s) => /transfer|airport/i.test(`${s.title} ${s.description ?? ''}`))
    .sort((a, b) => levelGap(a, input.level) - levelGap(b, input.level) || a.priceCents - b.priceCents)
  // Best level that fits both ways within a quarter of what is left, otherwise the cheapest.
  const transfer = nearby
    ? (transfers.find((s) => s.priceCents * 2 <= left * 0.25) ?? [...transfers].sort((a, b) => (a.priceCents ?? Number.MAX_SAFE_INTEGER) - (b.priceCents ?? Number.MAX_SAFE_INTEGER))[0])
    : undefined
  const canArrive = transfer !== undefined && transfer.priceCents <= left
  if (transfer && canArrive) add(transfer, 0, 1)
  const canLeave = transfer !== undefined && canArrive && transfer.priceCents <= left
  if (transfer && canLeave) add(transfer, nights, 1)
  if (!nearby) messages.push('You land at an airport of another city, so the journey between the two is not in this plan.')
  else if (!canLeave) messages.push('An airport transfer is missing because none fits your group and budget.')

  // Activities.
  const vehicle = transport.find((s) => s.unit === 'day' && !transfers.includes(s))
  const interests = new Set<Interest>(input.interests)
  const requested = input.activities
  const daytimeSlots = input.pace === 'relaxed' ? 1 : 2
  const dayTotal = input.pace === 'full' ? 3 : daytimeSlots
  const days: Array<DayPlan & { daytimeSlots: number; total: number }> = []
  const addDay = (index: number, slots: number, total: number) =>
    days.push({ index, daytime: 0, evening: 0, picks: [], fullDay: false, daytimeSlots: slots, total })
  // The arrival day only has room after landing; the last day is for the way home.
  if (nights > 1 && input.arrivalTime !== 'evening') addDay(0, input.arrivalTime === 'morning' ? 1 : 0, 1)
  // A one-night trip only has its departure day, so keep it light.
  if (nights === 1) addDay(1, 1, 1)
  for (let index = 1; index < nights; index += 1) addDay(index, daytimeSlots, dayTotal)

  const used = new Set<string>()
  const usedWords = new Set<string>()
  const interestUses = new Map<Interest, number>()
  const matches = (service: ServiceRow) => (service.interests ?? []).filter((interest) => interests.has(interest))
  const fits = (service: ServiceRow, day: (typeof days)[number]) => {
    if (day.picks.length >= day.total) return false
    // After a full-day trip the evening stays free, unless the traveller asked for full days.
    if (isEveningTitle(service.title)) return day.evening === 0 && (!day.fullDay || input.pace === 'full')
    if (isFullDayTitle(service.title)) return day.index > 0 && day.daytime === 0 && day.daytimeSlots > 0
    return !day.fullDay && day.daytime < day.daytimeSlots
  }

  function bestFor(day: (typeof days)[number], ceiling: number, onlyMatching: boolean): PricedService | undefined {
    const previousWasFull = days.find((other) => other.index === day.index - 1)?.fullDay ?? false
    let best: { service: PricedService; score: number } | undefined
    for (const service of ofType('activity')) {
      if (used.has(service.id) || !fits(service, day)) continue
      if (isOutsideCentre(service) && !vehicle) continue
      const cost = costFor(service, input.people) + (isOutsideCentre(service) ? (vehicle?.priceCents ?? 0) : 0)
      if (cost > ceiling) continue
      const matched = matches(service)
      const asked = requested.length > 0 && serviceMatchesRequest(service, requested)
      if (onlyMatching && matched.length === 0 && !asked) continue

      // Interests that have not been served yet weigh most, so the trip covers all of them.
      let score = asked ? 20 : 0
      for (const interest of matched) score += 4 / (1 + (interestUses.get(interest) ?? 0))
      score -= levelGap(service, input.level) * 2
      if (keyWords(service.title).some((word) => usedWords.has(word))) score -= 4
      if (input.level === 'vip' && service.level === 'vip') score += 3
      // At the same level, careful spenders get the cheaper option.
      const perPerson = cost / input.people / 100
      if (input.level === 'essential') score -= perPerson / 25
      else if (input.level === 'comfort') score -= perPerson / 100
      if (isFullDayTitle(service.title) && previousWasFull) score -= 3
      // On the same day prefer places close to each other, otherwise close to the stay.
      const km = kmBetween(service, day.picks[0] ?? stay)
      if (day.index === 0 && km !== null && km > 15) continue
      if (km !== null && !isFullDayTitle(service.title)) score -= Math.min(km, 40) * 0.05
      if (!best || score > best.score) best = { service, score }
    }
    return best?.service
  }

  function place(service: PricedService, day: (typeof days)[number]) {
    add(service, day.index, service.unit === 'person' ? input.people : 1)
    if (isOutsideCentre(service) && vehicle) add(vehicle, day.index, 1)
    used.add(service.id)
    keyWords(service.title).forEach((word) => usedWords.add(word))
    day.picks.push(service)
    if (isEveningTitle(service.title)) day.evening += 1
    else day.daytime += 1
    if (isFullDayTitle(service.title)) day.fullDay = true
    for (const interest of matches(service)) interestUses.set(interest, (interestUses.get(interest) ?? 0) + 1)
  }

  const anyInterest = interests.size === 0 && requested.length === 0
  let outsideInterests = false
  // First round: one activity per day, each day limited to 1.5 times its share of what is left.
  const fullDaysFirst = [...days].sort((a, b) => Number(a.index === 0) - Number(b.index === 0))
  fullDaysFirst.forEach((day, position) => {
    const waiting = fullDaysFirst.length - position
    const share = waiting > 1 ? Math.floor((left / waiting) * 1.5) : left
    let service = bestFor(day, share, !anyInterest)
    if (!service && !anyInterest && day.index > 0) {
      service = bestFor(day, share, false)
      if (service) outsideInterests = true
    }
    if (service) place(service, day)
  })
  // Next rounds: fill the remaining slots with matching activities only.
  for (let round = 2; round <= dayTotal; round += 1) {
    for (const day of days) {
      if (day.picks.length !== round - 1) continue
      const service = bestFor(day, left, !anyInterest)
      if (service) place(service, day)
    }
  }

  if (outsideInterests) messages.push('Some activities are outside your interests. We added them so no day stays empty.')
  if (days.some((day) => day.index > 0 && day.picks.length === 0)) {
    messages.push('Some days are free: nothing else in the catalogue fits your group and budget.')
  }

  if (chosen.some((service) => service !== picked && levelGap(service, input.level) > 0)) {
    messages.push('Some services are from another level: the one you chose has no option there for your group or budget.')
  }

  const lines = drafts.map((item) => ({ kind: item.kind, amount: item.proposedTotalCents }))
  const budgetCents = auto ? computeTotals(lines, 0).totalCents : (input.budgetCents ?? 0)
  const totals = computeTotals(lines, budgetCents, [], messages)
  return { drafts, nights, totals, messages, publicToken: randomBytes(16).toString('hex') }
}

/** Price of the same trip at each level, without saving anything. */
export async function estimatePlan(input: EstimatePlanInput): Promise<PlanEstimateDto> {
  const totals = await Promise.all(
    LEVELS.map(async (level) => (await generatePlan({ ...input, level, budgetMode: 'auto' })).totals.totalCents),
  )
  return { essential: totals[0]!, comfort: totals[1]!, vip: totals[2]! }
}

export async function createPlan(input: CreatePlanInput, ownerId: string | null = null) {
  const generated = await generatePlan(input)

  return db.transaction(async (tx) => {
    const planId = randomUUID()
    await tx.insert(plans).values({
      id: planId,
      userId: ownerId,
      publicToken: generated.publicToken,
      travellerName: input.travellerName,
      travellerContact: input.travellerContact,
      whatsapp: input.whatsapp?.trim() ? input.whatsapp.trim() : null,
      city: input.city,
      // The list as sent, or just the one city when an older client sends no list.
      cities: input.cities.length > 0 ? input.cities : [input.city],
      startDate: input.startDate,
      nights: generated.nights,
      people: input.people,
      children: input.children,
      activities: input.activities,
      budgetCents: generated.totals.budgetCents,
      budgetMode: input.budgetMode,
      level: input.level,
      arrivalAirport: input.arrivalAirport ?? null,
      arrivalClock: input.arrivalClock ?? null,
      interests: input.interests,
      stayMode: input.stayMode,
      stayName: input.stayMode === 'booked' ? input.stayName || null : null,
      locale: input.locale,
      status: 'planned',
    })

    if (generated.drafts.length > 0) {
      await tx.insert(planItems).values(
        generated.drafts.map((item) => ({
          planId,
          serviceId: item.serviceId,
          partnerId: item.partnerId,
          dayIndex: item.dayIndex,
          quantity: item.quantity,
          unitPriceCents: item.unitPriceCents,
          proposedTotalCents: item.proposedTotalCents,
          status: 'proposed' as const,
        })),
      )
    }

    await tx.insert(events).values({
      planId,
      type: 'plan_created',
      payload: {
        messages: generated.messages,
        catalogueOnly: true,
      },
    })

    const inserted = await tx.select().from(plans).where(eq(plans.id, planId)).limit(1)
    return inserted[0]!
  })
}

export async function getPlanRow(id: string): Promise<PlanRow | undefined> {
  const rows = await db.select().from(plans).where(eq(plans.id, id)).limit(1)
  return rows[0]
}

export async function getItemsWithServices(planId: string) {
  return db
    .select({ item: planItems, service: services })
    .from(planItems)
    .innerJoin(services, eq(planItems.serviceId, services.id))
    .where(eq(planItems.planId, planId))
    .orderBy(planItems.dayIndex, services.priceCents)
}

export async function getEvents(planId: string) {
  return db.select().from(events).where(eq(events.planId, planId)).orderBy(events.createdAt)
}

export async function addEvent(planId: string, type: string, payload: Record<string, unknown>) {
  await db.insert(events).values({ planId, type, payload })
}

export async function recomputePlanStatus(planId: string): Promise<void> {
  const plan = await getPlanRow(planId)
  if (!plan || ['cancelled', 'expired', 'draft'].includes(plan.status)) return

  const items = await db.select().from(planItems).where(eq(planItems.planId, planId))
  if (items.length === 0) {
    await db.update(plans).set({ status: 'planned' }).where(eq(plans.id, planId))
    return
  }

  const accepted = items.filter((item) => item.status === 'accepted').length
  const nextStatus =
    accepted === items.length
      ? 'confirmed'
      : accepted > 0
        ? 'partially_confirmed'
        : items.some((item) => item.status === 'sent')
          ? 'sent'
          : 'planned'
  await db.update(plans).set({ status: nextStatus }).where(eq(plans.id, planId))
}

/** Today on Morocco's calendar, where the trip happens. */
const moroccoToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(new Date())

/**
 * Applies the traveller's edits: swap, move, remove, add, and new dates or group size.
 * All or nothing. Returns why it was refused, or null when it is saved.
 * What a partner is answering or has accepted is never changed behind their back.
 */
export async function updatePlan(plan: PlanRow, input: UpdatePlanInput): Promise<string | null> {
  if (plan.status === 'cancelled') return 'This trip is cancelled.'
  const nights = input.nights ?? plan.nights
  const people = input.people ?? plan.people
  // Fewer people than before: the children among them can never be everyone.
  const children = Math.min(input.children ?? plan.children, people - 1)
  const startDate = input.startDate ?? plan.startDate
  const reshaped = nights !== plan.nights || people !== plan.people || children !== plan.children || startDate !== plan.startDate
  if (startDate !== plan.startDate && startDate < moroccoToday()) return 'Choose a start date for your trip.'

  const current = await db.select().from(planItems).where(eq(planItems.planId, plan.id))
  const locked = (item: PlanItemRow) => item.status === 'sent' || item.status === 'accepted'
  if (reshaped && current.some(locked)) return 'Partners already have these dates, so they cannot change here.'

  const wanted = input.items ? new Map(input.items.map((item) => [item.id, item])) : null
  if (input.items?.some((item) => !current.some((row) => row.id === item.id))) return 'This trip has changed. Reload the page and try again.'

  const ids = [...new Set([...current.map((row) => row.serviceId), ...(input.items ?? []).map((row) => row.serviceId), ...(input.addItems ?? []).map((row) => row.serviceId)])]
  const rows = ids.length > 0 ? await db.select().from(services).where(inArray(services.id, ids)) : []
  const byId = new Map(rows.map((row) => [row.id, row]))
  const quantityOf = (service: ServiceRow) => (service.unit === 'person' ? people : service.unit === 'night' ? Math.max(nights, service.minNights) : 1)
  const line = (service: ServiceRow) => ({
    serviceId: service.id,
    partnerId: service.partnerId,
    quantity: quantityOf(service),
    unitPriceCents: service.priceCents,
    proposedTotalCents: service.priceCents === null ? null : service.priceCents * quantityOf(service),
  })
  const tooSmall = (service: ServiceRow) => service.capacity !== null && service.capacity < people
  const bookableHere = (service: ServiceRow | undefined): service is ServiceRow => Boolean(service?.active && service.city === plan.city)
  const GONE = 'This is no longer available. Choose something else.'
  const FULL = 'Something in this trip is too small for your group. Swap it first.'

  const drop: string[] = []
  const change: { id: string; set: Partial<typeof planItems.$inferInsert> }[] = []
  for (const item of current) {
    const ask = wanted?.get(item.id)
    const before = byId.get(item.serviceId)
    if (wanted && !ask) {
      if (locked(item)) return 'A partner already has this booking, so it cannot change here.'
      drop.push(item.id)
      continue
    }
    const service = ask ? byId.get(ask.serviceId) : before
    if (!service) return GONE
    const swapped = service.id !== item.serviceId
    let dayIndex = ask?.dayIndex ?? item.dayIndex
    if (ask?.dayIndex === undefined && nights !== plan.nights) {
      // The ride home follows the last day; activities on days that no longer exist come off.
      if (service.type === 'transport' && item.dayIndex === plan.nights) dayIndex = nights
      else if (service.type !== 'stay' && nights < plan.nights && item.dayIndex >= nights) {
        drop.push(item.id)
        continue
      }
    }
    if (dayIndex > nights) return 'This trip has changed. Reload the page and try again.'
    const moved = dayIndex !== item.dayIndex
    if (locked(item)) {
      if (swapped || moved) return 'A partner already has this booking, so it cannot change here.'
      continue
    }
    if (swapped && !bookableHere(service)) return GONE
    if ((swapped || people !== plan.people) && tooSmall(service)) return FULL
    if (!swapped && !moved && !reshaped) continue
    const resized = quantityOf(service) !== item.quantity
    change.push({
      id: item.id,
      set: {
        dayIndex,
        ...(swapped || resized ? line(service) : {}),
        // A new choice is a new question for its partner.
        ...(swapped ? { status: 'proposed' as const, confirmedPriceCents: null, declineReason: null, sentAt: null, answeredAt: null } : {}),
      },
    })
  }

  const extra: (typeof planItems.$inferInsert)[] = []
  for (const ask of input.addItems ?? []) {
    const service = byId.get(ask.serviceId)
    if (!bookableHere(service)) return GONE
    if (tooSmall(service)) return FULL
    if (ask.dayIndex > nights) return 'This trip has changed. Reload the page and try again.'
    extra.push({ planId: plan.id, dayIndex: ask.dayIndex, status: 'proposed', ...line(service) })
  }

  await db.transaction(async (tx) => {
    if (reshaped || input.budgetCents) {
      await tx.update(plans).set({ startDate, nights, people, children, budgetCents: input.budgetCents ?? plan.budgetCents }).where(eq(plans.id, plan.id))
    }
    if (drop.length > 0) await tx.delete(planItems).where(inArray(planItems.id, drop))
    for (const one of change) await tx.update(planItems).set(one.set).where(eq(planItems.id, one.id))
    if (extra.length > 0) await tx.insert(planItems).values(extra)
  })
  return null
}

/** Cancels a plan and closes every item that is not answered yet. */
export async function cancelPlan(id: string, reason: string): Promise<void> {
  await db.update(plans).set({ status: 'cancelled' }).where(eq(plans.id, id))
  await db
    .update(planItems)
    .set({ status: 'declined', declineReason: reason, answeredAt: new Date() })
    .where(and(eq(planItems.planId, id), inArray(planItems.status, ['proposed', 'sent'])))
  await addEvent(id, 'plan_cancelled', {})
}

export async function proposeReplacement(item: PlanItemRow): Promise<PlanItemRow | null> {
  const plan = await getPlanRow(item.planId)
  if (!plan || plan.status === 'cancelled') return null

  const current = await db.select().from(services).where(eq(services.id, item.serviceId)).limit(1)
  const currentService = current[0]
  if (!currentService) return null

  const candidates = await db
    .select()
    .from(services)
    .where(
      and(
        eq(services.active, true),
        eq(services.city, plan.city),
        eq(services.type, currentService.type),
        ne(services.id, currentService.id),
        or(isNull(services.capacity), gte(services.capacity, plan.people))!,
      ),
    )
    .orderBy(asc(services.priceCents))

  // Same kind of service, not already in the plan, closest to the traveller's interests, then cheapest.
  const inPlan = await db.select({ serviceId: planItems.serviceId }).from(planItems).where(eq(planItems.planId, plan.id))
  const taken = new Set(inPlan.map((row) => row.serviceId))
  const wanted = new Set(plan.interests ?? [])
  const interestCount = (service: ServiceRow) => (service.interests ?? []).filter((interest) => wanted.has(interest)).length
  const candidate = priced(await bookable(candidates, plan.startDate, plan.nights))
    .filter((service) => !taken.has(service.id) && (service.type === 'activity' || service.unit === currentService.unit))
    .sort((a, b) => interestCount(b) - interestCount(a) || levelGap(a, plan.level) - levelGap(b, plan.level) || a.priceCents - b.priceCents)[0]
  if (!candidate) {
    await addEvent(plan.id, 'replacement_unavailable', {
      itemId: item.id,
      type: currentService.type,
      city: plan.city,
      message: 'No active catalogue replacement is available. No item was invented.',
    })
    return null
  }

  const itemId = randomUUID()
  const quantity = candidate.unit === 'person' ? plan.people : candidate.unit === 'night' ? plan.nights : 1
  await db.insert(planItems).values({
    id: itemId,
    planId: plan.id,
    serviceId: candidate.id,
    partnerId: candidate.partnerId,
    dayIndex: item.dayIndex,
    quantity,
    unitPriceCents: candidate.priceCents,
    proposedTotalCents: candidate.priceCents === null ? null : candidate.priceCents * quantity,
    status: 'proposed',
  })
  const inserted = await db.select().from(planItems).where(eq(planItems.id, itemId)).limit(1)

  await addEvent(plan.id, 'replacement_proposed', {
    originalItemId: item.id,
    replacementItemId: itemId,
    serviceId: candidate.id,
    note: `Proposed from the catalogue after ${item.status} status.`,
  })
  await recomputePlanStatus(plan.id)
  return inserted[0]!
}

export async function expireStaleItems(planId?: string): Promise<void> {
  const cutoff = new Date(Date.now() - ANSWER_WINDOW_MS)
  const conditions = [eq(planItems.status, 'sent'), lt(planItems.sentAt, cutoff)]
  const stale = await db
    .select()
    .from(planItems)
    .where(planId ? and(...conditions, eq(planItems.planId, planId)) : and(...conditions))

  for (const item of stale) {
    await db
      .update(planItems)
      .set({
        status: 'expired',
        answeredAt: new Date(),
        declineReason: 'No answer within the 24 hour target.',
      })
      .where(eq(planItems.id, item.id))
    await addEvent(item.planId, 'item_expired', {
      itemId: item.id,
      note: ANSWER_TARGET_DISCLAIMER,
    })
    await proposeReplacement(item)
    await recomputePlanStatus(item.planId)
  }
}

export async function sendPlan(planId: string, onlyPartnerIds?: string[]): Promise<void> {
  const items = await db.select().from(planItems).where(eq(planItems.planId, planId))
  const targets = items.filter(
    (item) => item.status === 'proposed' && (!onlyPartnerIds || onlyPartnerIds.includes(item.partnerId)),
  )
  if (targets.length === 0) return

  for (const item of targets) {
    await db
      .update(planItems)
      .set({ status: 'sent', sentAt: new Date() })
      .where(eq(planItems.id, item.id))
  }

  await addEvent(planId, 'plan_sent', {
    itemIds: targets.map((item) => item.id),
    note: 'Partners are asked to answer within 24 hours. ' + ANSWER_TARGET_DISCLAIMER,
  })
  await recomputePlanStatus(planId)
  await queuePartnerRequests(planId, targets)
}

const euros = (cents: number) => `${(cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} €`

function dayDate(startDate: string, dayIndex: number): string {
  const date = new Date(`${startDate}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + dayIndex)
  return date.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
}

/**
 * One WhatsApp per partner with every line of this trip that is theirs. The messages go
 * into the outbox, which sends them one at a time with a pause between each, so several
 * trips sent at once never fire a burst.
 */
async function queuePartnerRequests(planId: string, items: PlanItemRow[]): Promise<void> {
  try {
    const [plan] = await db.select().from(plans).where(eq(plans.id, planId)).limit(1)
    if (!plan) return
    const partnerIds = [...new Set(items.map((item) => item.partnerId))]
    const serviceIds = [...new Set(items.map((item) => item.serviceId))]
    const partnerRows = await db.select().from(partners).where(inArray(partners.id, partnerIds))
    const serviceRows = serviceIds.length ? await db.select().from(services).where(inArray(services.id, serviceIds)) : []
    const titleOf = new Map(serviceRows.map((row) => [row.id, row.title]))

    for (const partner of partnerRows) {
      const number = partner.whatsapp || partner.phone
      if (!number) continue
      const mine = items
        .filter((item) => item.partnerId === partner.id)
        .sort((a, b) => a.dayIndex - b.dayIndex)
      const lines = mine.map(
        (item) =>
          `• ${dayDate(plan.startDate, item.dayIndex)} — ${titleOf.get(item.serviceId) ?? 'Service'} — x${item.quantity} — ${item.proposedTotalCents === null ? 'prix sur demande' : euros(item.proposedTotalCents)}`,
      )
      const total = mine.reduce((sum, item) => sum + (item.proposedTotalCents ?? 0), 0)
      const contactLine = plan.travellerContact && plan.travellerContact !== plan.whatsapp ? plan.travellerContact : null
      const message = [
        `🧭 *Safar — Nouvelle demande de réservation*`,
        `Réf. ${plan.id.slice(0, 8).toUpperCase()}`,
        ``,
        `Bonjour ${partner.name},`,
        `Un voyageur souhaite réserver chez vous.`,
        ``,
        `👤 *Voyageur*`,
        `Nom : ${plan.travellerName}`,
        ...(plan.whatsapp ? [`Téléphone : ${plan.whatsapp}`] : []),
        ...(contactLine ? [`Contact : ${contactLine}`] : []),
        `Personnes : ${plan.people}${plan.children > 0 ? ` (${plan.people - plan.children} adulte${plan.people - plan.children > 1 ? 's' : ''}, ${plan.children} enfant${plan.children > 1 ? 's' : ''})` : ''}`,
        ``,
        `🗓️ *Séjour*`,
        `Arrivée : ${dayDate(plan.startDate, 0)}${plan.arrivalClock ? ` à ${plan.arrivalClock}` : ''}${plan.arrivalAirport ? ` (aéroport ${plan.arrivalAirport})` : ''}`,
        `Départ : ${dayDate(plan.startDate, plan.nights)} · ${plan.nights} nuit${plan.nights > 1 ? 's' : ''}`,
        `Ville : ${plan.city}`,
        ``,
        `📋 *Votre réservation*`,
        ...lines,
        `Total : *${euros(total)}*`,
        ``,
        `👉 Merci de répondre au sondage ci-dessous : *✅ Confirm* pour accepter, *❌ Decline* pour refuser (sous 24 h).`,
        `Vous pouvez aussi répondre depuis votre espace partenaire :`,
        publicLink('/partner/inbox'),
      ].join('\n')
      await enqueueWhatsapp({ toNumber: number, message, kind: 'partner', mode: 'confirm', planId, partnerId: partner.id })
    }
  } catch (error) {
    // A message that could not be queued must never undo sending the trip to partners.
    console.error('partner WhatsApp queue failed', error)
  }
}

export async function acceptItem(itemId: string, confirmedPriceCents: number | null, message?: string | null) {
  const found = await db.select().from(planItems).where(eq(planItems.id, itemId)).limit(1)
  const item = found[0]
  if (!item) return undefined
  if (item.status !== 'sent') return undefined

  await db
    .update(planItems)
    .set({ status: 'accepted', confirmedPriceCents, answeredAt: new Date(), declineReason: null })
    .where(eq(planItems.id, itemId))
  await addEvent(item.planId, 'item_accepted', {
    itemId,
    confirmedPriceCents,
    message: message ?? null,
  })
  await recomputePlanStatus(item.planId)
  void notifyPartnerAnswer(item.planId, itemId, 'accepted', message)
  return item
}

export async function declineItem(itemId: string, reason: string) {
  const found = await db.select().from(planItems).where(eq(planItems.id, itemId)).limit(1)
  const item = found[0]
  if (!item) return undefined
  if (item.status !== 'sent') return undefined

  await db
    .update(planItems)
    .set({ status: 'declined', answeredAt: new Date(), declineReason: reason })
    .where(eq(planItems.id, itemId))
  await addEvent(item.planId, 'item_declined', { itemId, reason })
  const replacement = await proposeReplacement(item)
  await recomputePlanStatus(item.planId)
  void notifyPartnerAnswer(item.planId, itemId, 'declined', reason, replacement !== null)
  return item
}

export function totalsFromJoined(
  rows: { item: PlanItemRow; service: ServiceRow }[],
  plan: PlanRow,
): TotalsDto {
  const dropped: string[] = []
  const messages: string[] = []
  for (const row of rows) {
    if (row.item.status === 'declined' || row.item.status === 'expired') {
      dropped.push(row.service.title)
    }
  }
  if (dropped.length > 0) {
    messages.push(`Declined or unanswered catalogue items: ${dropped.join(', ')}. Replacement proposals are shown where available.`)
  }
  const lines = rows
    .filter((row) => row.item.status !== 'declined' && row.item.status !== 'expired')
    .map((row) => ({ kind: row.service.type, amount: row.item.proposedTotalCents }))
  // An automatic budget follows the plan when items are added or removed.
  const budgetCents = plan.budgetMode === 'auto' ? computeTotals(lines, 0).totalCents : plan.budgetCents
  return computeTotals(lines, budgetCents, dropped, messages)
}

/** Full plan response shared by the public plan page, the traveller dashboard and the admin. */
export async function buildPlanResponse(planId: string, isPublic = false): Promise<PlanResponse | null> {
  await expireStaleItems(planId)
  const plan = await getPlanRow(planId)
  if (!plan) return null

  const rows = await getItemsWithServices(planId)
  const eventRows = await getEvents(planId)
  const serializedPlan = serializePlan(plan)
  const totals = totalsFromJoined(rows, plan)

  const creation = eventRows.find((event) => event.type === 'plan_created')
  const creationMessages = (creation?.payload as { messages?: string[] } | null)?.messages ?? []
  totals.messages = [...creationMessages, ...totals.messages]

  return {
    plan: isPublic ? (toPublicPlan(serializedPlan) as PlanDto) : serializedPlan,
    items: rows.map((row) => serializeItem(row.item, row.service)),
    totals,
    events: eventRows.map(serializeEvent),
  }
}
