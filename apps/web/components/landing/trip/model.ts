import {
  arrivalTimeOf,
  citiesOn,
  dayTrips,
  faresBetween,
  fillsDay,
  type Journey,
  chefServes,
  isChef,
  isEvening,
  isFullDayTitle,
  isMorningTitle,
  LEVELS,
  ownStayIn,
  tripLegs,
  type Level,
  type PlanDto,
  type PlanItemDto,
  type PlanResponse,
  type ServiceDto,
  type ServiceType,
  type TimelineDay,
  type TimelineSlot,
} from '@safar/shared'

/** The free part of a day an idea can fill. "day" is a whole day with nothing planned before the evening. */
export type FreePart = 'day' | 'afternoon' | 'evening'
export type Day = TimelineDay<PlanItemDto>

export type Row =
  | { kind: 'land' | 'home' | 'no-stay'; at: number }
  /** The place he booked himself; its name is empty on a shared page. */
  | { kind: 'own-stay'; at: number; name: string }
  | { kind: 'item'; at: number; item: PlanItemDto; slot: TimelineSlot }
  | { kind: 'free'; at: number; part: FreePart }
  /** The road to the next city when no driver is booked for it. */
  | { kind: 'journey'; at: number; journey: Journey }
  | { kind: 'car-back'; at: number; item: PlanItemDto }

export type PlanEdit = {
  items?: { id: string; serviceId: string; dayIndex?: number }[]
  addItems?: { serviceId: string; dayIndex: number }[]
  startDate?: string
  nights?: number
  people?: number
  children?: number
}

export const SLOT_LABEL: Record<TimelineSlot, string> = {
  arrival: 'Arrival transfer',
  transfer: 'Transfer between cities',
  checkin: 'Accommodation',
  fullday: 'Full day',
  morning: 'Morning',
  afternoon: 'Afternoon',
  evening: 'Evening',
  checkout: 'Check-out',
  departure: 'Departure transfer',
}
/** What a line is, in his own day: a car he drives is picked up, it does not take him from the airport. */
export const lineLabel = (item: { service?: ServiceDto | null }, slot: TimelineSlot) => (item.service?.details?.car ? 'Car pick-up' : SLOT_LABEL[slot])
export const LEVEL_LABEL: Record<Level, string> = { essential: 'Essential', comfort: 'Comfort', vip: 'VIP' }
export const TYPE_LABEL: Record<ServiceType, string> = { activity: 'Activity', stay: 'Accommodation', transport: 'Transport' }

const FEE = 0.15
const AT: Record<TimelineSlot, number> = { checkout: 0, arrival: 2, transfer: 2, checkin: 3, fullday: 5, morning: 5, afternoon: 7, evening: 9, departure: 11 }

export const isLocked = (item: PlanItemDto) => item.status === 'sent' || item.status === 'accepted'
/** The partner proposed something else, and he has not said yes or no. */
export const isOffer = (item: PlanItemDto) => item.status === 'sent' && item.offeredPriceCents !== null
/** The proposal is about more than the price: another day, or another offer of the same partner. */
export const isChange = (item: PlanItemDto) => isOffer(item) && (item.offeredDayIndex !== null || item.offeredService !== null)
export const isOff = (item: PlanItemDto) => item.status === 'declined' || item.status === 'expired'
export const cleanText = (text: string | null | undefined) =>
  (text ?? '').replace(/^DEMO DATA\s*-\s*not a real partner\.\s*For local development only\.\s*/i, '').trim()

type Group = Pick<PlanDto, 'people' | 'nights'> & Partial<Pick<PlanDto, 'city' | 'cities' | 'cityNights'>>
/** Nights spent in the city of a service: the whole trip when it stays in one. */
const nightsAt = (plan: Group, city: string) => {
  const legs = tripLegs({ ...plan, city: plan.city ?? city })
  return (legs.find((leg) => leg.city === city) ?? legs[0]!).nights
}
export const quantityOf = (service: ServiceDto, plan: Group) =>
  service.unit === 'person' ? plan.people : service.unit === 'night' ? Math.max(nightsAt(plan, service.city), service.minNights) : 1
/** What a service costs this group, or null when its price is on request. */
export const costOf = (service: ServiceDto, plan: Group): number | null =>
  service.priceCents > 0 ? service.priceCents * quantityOf(service, plan) : null
export const paidFor = (item: PlanItemDto): number | null => item.confirmedPriceCents ?? item.proposedTotalCents
/** The same amount on the trip total, service fee included. */
export const withFee = (cents: number) => Math.round(cents * (1 + FEE))
/** Some catalogue rows have no group limit yet. */
export const fits = (service: ServiceDto, people: number) => service.capacity == null || service.capacity >= people

/** Everything on a day in the order it happens, with the moments that are still free. */
export function rowsOf(day: Day, plan: PlanDto, suggest: boolean, items: PlanItemDto[] = []): Row[] {
  const live = day.entries.filter(({ item }) => !isOff(item))
  const has = (...slots: TimelineSlot[]) => live.some(({ slot }) => slots.includes(slot))
  const rows: Row[] = day.entries.map(({ item, slot }) => ({ kind: 'item', at: AT[slot], item, slot }))
  /** The way back from a day trip closes the day. */
  const back = (journey: Journey) => dayTrips(plan).some((one) => one.day === journey.day && one.city === journey.from)
  const roads = (plan.journeys ?? []).filter((one) => one.day === day.dayIndex)
  for (const journey of roads) if (journey.mode !== 'driver') rows.push({ kind: 'journey', at: day.kind === 'return' ? 11 : back(journey) ? 10 : 2, journey })
  for (const item of items) if (item.service?.details?.car && !isOff(item) && item.dayIndex + item.quantity === day.dayIndex) rows.push({ kind: 'car-back', at: 10, item })
  /** On the day he changes city only the evening is free, and not after a long road. */
  const travels = day.kind === 'day' && roads.length > 0
  const long = roads.some((one) => fillsDay(one, null) || faresBetween(one.from, one.to).some((fare) => fare.minutes >= 300))
  const reached = tripLegs(plan).find((leg) => leg.from === day.dayIndex)
  const own = reached && day.kind !== 'return' ? ownStayIn(plan, reached.city) : null
  if (own !== null) rows.push({ kind: 'own-stay', at: 3, name: own })
  if (day.kind === 'arrival') {
    rows.push({ kind: 'land', at: 1 })
    if (own !== null) {
      // He has his bed.
    } else if (!has('checkin') && suggest) rows.push({ kind: 'no-stay', at: 3 })
  }
  if (day.kind === 'return') rows.push({ kind: 'home', at: 12 })
  if (suggest && day.kind !== 'return' && !(roads.length > 0 && long)) {
    const landing = plan.arrivalClock ? arrivalTimeOf(plan.arrivalClock) : 'afternoon'
    if (day.kind === 'arrival') {
      if (landing === 'morning' && !has('afternoon', 'fullday', 'morning')) rows.push({ kind: 'free', at: 6, part: 'afternoon' })
      if (landing !== 'evening' && !has('evening')) rows.push({ kind: 'free', at: 8, part: 'evening' })
    } else {
      if (travels) {
        // He is on the road until the afternoon.
      } else if (!has('fullday', 'morning', 'afternoon')) rows.push({ kind: 'free', at: 4, part: 'day' })
      else if (!has('fullday', 'afternoon')) rows.push({ kind: 'free', at: 6, part: 'afternoon' })
      if (!has('evening')) rows.push({ kind: 'free', at: 8, part: 'evening' })
    }
  }
  return rows.sort((a, b) => a.at - b.at)
}

/** A chef cooks where he sleeps: one who travels, or the one of his own stay. */
const cooksFor = (service: ServiceDto, { items }: PlanResponse) => !isChef(service) || chefServes(service, items.find((one) => one.service?.type === 'stay' && !isOff(one) && one.service.city === service.city)?.service)

const suits = (service: ServiceDto, part: FreePart) => {
  const evening = isChef(service) || (isEvening(service) && !isFullDayTitle(service.title))
  if (part === 'evening') return evening
  if (part === 'day') return !evening
  return !evening && !isFullDayTitle(service.title) && !isMorningTitle(service.title)
}

/** Activities not in the trip yet, the traveller's interests first, then the closest comfort level and price. */
export function ideasFor(catalog: ServiceDto[], data: PlanResponse, part: FreePart | null): ServiceDto[] {
  const { plan, items } = data
  const taken = new Set(items.map((item) => item.serviceId))
  const score = (service: ServiceDto) => service.interests.filter((one) => plan.interests.includes(one)).length
  const gap = (service: ServiceDto) => (service.level ? Math.abs(LEVELS.indexOf(service.level) - LEVELS.indexOf(plan.level)) : 0)
  return catalog
    .filter((one) => one.type === 'activity' && !taken.has(one.id) && fits(one, plan.people) && cooksFor(one, data) && (part === null || suits(one, part)))
    .sort((a, b) => score(b) - score(a) || gap(a) - gap(b) || a.priceCents - b.priceCents)
}

/** What can stand in for an item: the same kind of service, nearest in price first. */
export function swapsFor(catalog: ServiceDto[], data: PlanResponse, item: PlanItemDto): ServiceDto[] {
  const service = item.service
  if (!service) return []
  const taken = new Set(data.items.map((one) => one.serviceId))
  const evening = isEvening(service)
  const same = (one: ServiceDto) =>
    one.type !== 'activity' || (isEvening(one) === evening && isFullDayTitle(one.title) === isFullDayTitle(service.title)) ? 0 : 1
  const now = paidFor(item) ?? 0
  const far = (one: ServiceDto) => Math.abs((costOf(one, data.plan) ?? now) - now)
  return catalog
    .filter((one) => one.type === service.type && one.city === service.city && !taken.has(one.id) && fits(one, data.plan.people) && isChef(one) === isChef(service) && cooksFor(one, data) && (one.type !== 'stay' || one.minNights <= nightsAt(data.plan, one.city)))
    .sort((a, b) => same(a) - same(b) || far(a) - far(b))
}

/** Whether he is in the city of this service that day. */
export function isIn(plan: PlanDto, service: ServiceDto, day: number): boolean {
  const legs = tripLegs(plan)
  const trips = dayTrips(plan)
  return (legs.length === 1 && trips.length === 0) || citiesOn(legs, day, trips).includes(service.city)
}

/** The days an activity can move to: a full-day trip needs a full day, and nothing fits after a late landing. */
export function canMoveTo(day: Day, item: PlanItemDto, plan: PlanDto): boolean {
  if (day.dayIndex === item.dayIndex) return false
  if (item.service && !isIn(plan, item.service, day.dayIndex)) return false
  if (day.kind !== 'day' && isFullDayTitle(item.service?.title ?? '')) return false
  return !(day.kind === 'arrival' && plan.arrivalClock && arrivalTimeOf(plan.arrivalClock) === 'evening')
}

/** The change that puts the trip back the way it was before an edit. */
export function undoOf(before: PlanResponse, after: PlanResponse): PlanEdit {
  const now = new Set(after.items.map((item) => item.id))
  const edit: PlanEdit = { items: before.items.filter((item) => now.has(item.id)).map(({ id, serviceId, dayIndex }) => ({ id, serviceId, dayIndex })) }
  const gone = before.items.filter((item) => !now.has(item.id))
  if (gone.length > 0) edit.addItems = gone.map(({ serviceId, dayIndex }) => ({ serviceId, dayIndex }))
  if (before.plan.startDate !== after.plan.startDate) edit.startDate = before.plan.startDate
  if (before.plan.nights !== after.plan.nights) edit.nights = before.plan.nights
  if (before.plan.people !== after.plan.people || before.plan.children !== after.plan.children) {
    edit.people = before.plan.people
    edit.children = before.plan.children
  }
  return edit
}
