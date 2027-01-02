import { isChef } from './chef.js'
import type { PlanItemDto, ServiceDto } from './types.js'

export type TimelineSlot =
  | 'arrival'
  | 'transfer'
  | 'checkin'
  | 'fullday'
  | 'morning'
  | 'afternoon'
  | 'evening'
  | 'checkout'
  | 'departure'
export type TimelineEntry<T> = { item: T; slot: TimelineSlot }
export type TimelineDay<T> = {
  dayIndex: number
  date: string
  kind: 'arrival' | 'day' | 'return'
  entries: TimelineEntry<T>[]
}

const SLOT_ORDER: TimelineSlot[] = [
  'checkout',
  'arrival',
  'transfer',
  'checkin',
  'fullday',
  'morning',
  'afternoon',
  'evening',
  'departure',
]

/** Activities that take the whole day (nothing else should be planned next to them). */
export function isFullDayTitle(title: string): boolean {
  return /day trip|full[- ]day|excursion/i.test(title)
}
export const isEveningTitle = (title: string) => /dinner|sunset|evening|night|stargaz/i.test(title)
/** A chef cooks dinner, whatever he calls his menu. */
export const isEvening = (service: Pick<ServiceDto, 'type' | 'title' | 'details'>) => isChef(service) || isEveningTitle(service.title)
export const isMorningTitle = (title: string) => /balloon|sunrise|morning|breakfast/i.test(title)

export function addDaysIso(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return iso
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/** Drops the "DEMO " label from seeded titles for traveller-facing text. */
export function cleanServiceTitle(title: string | null | undefined): string {
  return (title ?? '').replace(/^DEMO\s+/i, '').trim()
}

/** Orders plan items into days and parts of the day. Shared by the plan page and the WhatsApp messages. */
export function buildTimeline<T extends Pick<PlanItemDto, 'dayIndex' | 'service'>>(
  items: T[],
  startDate: string,
  nights: number,
): TimelineDay<T>[] {
  return Array.from({ length: nights + 1 }, (_, dayIndex) => {
    const kind = dayIndex === 0 ? 'arrival' : dayIndex === nights ? 'return' : 'day'
    const today = items.filter((item) => item.dayIndex === dayIndex)
    // A sunrise balloon already takes the morning, so the next activity goes to the afternoon.
    const early = today.some((item) => {
      const title = item.service?.title ?? ''
      return item.service?.type === 'activity' && !isChef(item.service) && isMorningTitle(title) && !isEveningTitle(title) && !isFullDayTitle(title)
    })
    let daytime = early ? 1 : 0
    const entries = today
      .map((item): TimelineEntry<T> => {
        const title = item.service?.title ?? ''
        if (item.service?.type === 'stay') return { item, slot: 'checkin' }
        // The car he drives is picked up before anything else that day.
        if (item.service?.details?.car) return { item, slot: 'arrival' }
        if (item.service?.type === 'transport') {
          // A fare on a day in between is the road from one city to the next.
          if (kind === 'day' && item.service.details?.ride === 'fare') return { item, slot: 'transfer' }
          return { item, slot: kind === 'arrival' ? 'arrival' : kind === 'return' ? 'departure' : 'fullday' }
        }
        if (isChef(item.service)) return { item, slot: 'evening' }
        if (isFullDayTitle(title)) return { item, slot: 'fullday' }
        if (isEveningTitle(title)) return { item, slot: 'evening' }
        if (isMorningTitle(title)) return { item, slot: 'morning' }
        daytime += 1
        return { item, slot: kind !== 'arrival' && daytime === 1 ? 'morning' : 'afternoon' }
      })
      .sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot))
    return { dayIndex, date: addDaysIso(startDate, dayIndex), kind, entries }
  })
}
