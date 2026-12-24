import {
  arrivalTimeOf,
  isEveningTitle,
  isFullDayTitle,
  isMorningTitle,
  LEVELS,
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
  | { kind: 'land' | 'home' | 'own-stay' | 'no-stay'; at: number }
  | { kind: 'item'; at: number; item: PlanItemDto; slot: TimelineSlot }
  | { kind: 'free'; at: number; part: FreePart }

export type PlanEdit = {
  items?: { id: string; serviceId: string; dayIndex?: number }[]
  addItems?: { serviceId: string; dayIndex: number }[]
  startDate?: string
  nights?: number
  people?: number
  children?: number
}

export const SLOT_LABEL: Record<TimelineSlot, string> = {
  arrival: 'Airport pick-up',
  checkin: 'Your stay',
  fullday: 'All day',
  morning: 'Morning',
  afternoon: 'Afternoon',
  evening: 'Evening',
  checkout: 'Check-out',
  departure: 'Ride to the airport',
}
export const LEVEL_LABEL: Record<Level, string> = { essential: 'Essential', comfort: 'Comfort', vip: 'VIP' }
export const TYPE_LABEL: Record<ServiceType, string> = { activity: 'Activity', stay: 'Stay', transport: 'Transport' }

const FEE = 0.15
const AT: Record<TimelineSlot, number> = { checkout: 0, arrival: 2, checkin: 3, fullday: 5, morning: 5, afternoon: 7, evening: 9, departure: 11 }

export const isLocked = (item: PlanItemDto) => item.status === 'sent' || item.status === 'accepted'
/** The partner proposed something else, and he has not said yes or no. */
export const isOffer = (item: PlanItemDto) => item.status === 'sent' && item.offeredPriceCents !== null
/** The proposal is about more than the price: another day, or another offer of the same partner. */
export const isChange = (item: PlanItemDto) => isOffer(item) && (item.offeredDayIndex !== null || item.offeredService !== null)
export const isOff = (item: PlanItemDto) => item.status === 'declined' || item.status === 'expired'
export const cleanText = (text: string | null | undefined) =>
  (text ?? '').replace(/^DEMO DATA\s*-\s*not a real partner\.\s*For local development only\.\s*/i, '').trim()

export const quantityOf = (service: ServiceDto, plan: Pick<PlanDto, 'people' | 'nights'>) =>
  service.unit === 'person' ? plan.people : service.unit === 'night' ? Math.max(plan.nights, service.minNights) : 1
/** What a service costs this group, or null when its price is on request. */
export const costOf = (service: ServiceDto, plan: Pick<PlanDto, 'people' | 'nights'>): number | null =>
  service.priceCents > 0 ? service.priceCents * quantityOf(service, plan) : null
export const paidFor = (item: PlanItemDto): number | null => item.confirmedPriceCents ?? item.proposedTotalCents
/** The same amount on the trip total, service fee included. */
export const withFee = (cents: number) => Math.round(cents * (1 + FEE))
/** Some catalogue rows have no group limit yet. */
export const fits = (service: ServiceDto, people: number) => service.capacity == null || service.capacity >= people

/** Everything on a day in the order it happens, with the moments that are still free. */
export function rowsOf(day: Day, plan: PlanDto, suggest: boolean): Row[] {
  const live = day.entries.filter(({ item }) => !isOff(item))
  const has = (...slots: TimelineSlot[]) => live.some(({ slot }) => slots.includes(slot))
  const rows: Row[] = day.entries.map(({ item, slot }) => ({ kind: 'item', at: AT[slot], item, slot }))
  if (day.kind === 'arrival') {
    rows.push({ kind: 'land', at: 1 })
    if (plan.stayMode === 'booked') rows.push({ kind: 'own-stay', at: 3 })
    else if (!has('checkin') && suggest) rows.push({ kind: 'no-stay', at: 3 })
  }
  if (day.kind === 'return') rows.push({ kind: 'home', at: 12 })
  if (suggest && day.kind !== 'return') {
    const landing = plan.arrivalClock ? arrivalTimeOf(plan.arrivalClock) : 'afternoon'
    if (day.kind === 'arrival') {
      if (landing === 'morning' && !has('afternoon', 'fullday', 'morning')) rows.push({ kind: 'free', at: 6, part: 'afternoon' })
      if (landing !== 'evening' && !has('evening')) rows.push({ kind: 'free', at: 8, part: 'evening' })
    } else {
      if (!has('fullday', 'morning', 'afternoon')) rows.push({ kind: 'free', at: 4, part: 'day' })
      else if (!has('fullday', 'afternoon')) rows.push({ kind: 'free', at: 6, part: 'afternoon' })
      if (!has('evening')) rows.push({ kind: 'free', at: 8, part: 'evening' })
    }
  }
  return rows.sort((a, b) => a.at - b.at)
}

const suits = (service: ServiceDto, part: FreePart) => {
  const evening = isEveningTitle(service.title) && !isFullDayTitle(service.title)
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
    .filter((one) => one.type === 'activity' && !taken.has(one.id) && fits(one, plan.people) && (part === null || suits(one, part)))
    .sort((a, b) => score(b) - score(a) || gap(a) - gap(b) || a.priceCents - b.priceCents)
}

/** What can stand in for an item: the same kind of service, nearest in price first. */
export function swapsFor(catalog: ServiceDto[], data: PlanResponse, item: PlanItemDto): ServiceDto[] {
  const service = item.service
  if (!service) return []
  const taken = new Set(data.items.map((one) => one.serviceId))
  const evening = isEveningTitle(service.title)
  const same = (one: ServiceDto) =>
    one.type !== 'activity' || (isEveningTitle(one.title) === evening && isFullDayTitle(one.title) === isFullDayTitle(service.title)) ? 0 : 1
  const now = paidFor(item) ?? 0
  const far = (one: ServiceDto) => Math.abs((costOf(one, data.plan) ?? now) - now)
  return catalog
    .filter((one) => one.type === service.type && !taken.has(one.id) && fits(one, data.plan.people) && (one.type !== 'stay' || one.minNights <= data.plan.nights))
    .sort((a, b) => same(a) - same(b) || far(a) - far(b))
}

/** The days an activity can move to: a full-day trip needs a full day, and nothing fits after a late landing. */
export function canMoveTo(day: Day, item: PlanItemDto, plan: PlanDto): boolean {
  if (day.dayIndex === item.dayIndex) return false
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
