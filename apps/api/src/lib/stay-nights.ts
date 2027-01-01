import { and, eq, gt, inArray, isNotNull, lt, ne, or } from 'drizzle-orm'
import { addDaysIso, type OutsideChannel } from '@safar/shared'
import { db } from '../db/index.js'
import { calendarLinks, channelAccounts, channelRooms, outsideReservations, planItems, plans, type DirectSite, type NightSpan, type OutsideReservationRow, type ServiceRow } from '../db/schema.js'

type Reader = Pick<typeof db, 'select'>
export type Taken = NightSpan & { id: string }
/** `rooms` is null when nobody said how many there are and no other site sells them: it never runs out. */
export type StayLoad = { rooms: number | null; taken: Taken[]; echoes: NightSpan[] }

const meets = (span: NightSpan, from: string, to: string) => span.from < to && span.to > from

export const moroccoDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(new Date())

/** How long the reservations a site already had may take to arrive after it was connected. */
const SETTLE_MS = 45 * 60_000
type Direct = Map<string, Partial<Record<OutsideChannel, DirectSite>>>
/** The rooms sold over a connection with a login, and on which sites. */
export async function directSites(serviceIds: string[], reader: Reader = db): Promise<Direct> {
  if (serviceIds.length === 0) return new Map()
  const rows = await reader
    .select({ serviceId: channelRooms.serviceId, sites: channelAccounts.sites })
    .from(channelRooms)
    .innerJoin(channelAccounts, eq(channelRooms.partnerId, channelAccounts.partnerId))
    .where(inArray(channelRooms.serviceId, serviceIds))
  return new Map(
    rows.map(({ serviceId, sites }) => [serviceId, Object.fromEntries(Object.entries(sites).filter(([, site]) => site.active && site.rooms.includes(serviceId)))] as const).filter(([, sites]) => Object.keys(sites).length > 0),
  )
}

/**
 * A room can have a calendar link and the connection for the same site: its reservations then arrive
 * twice. The connection wins. Closed dates of that calendar are Safar's own, sent there and back.
 */
export function withoutTwins<T extends OutsideReservationRow>(rows: T[], direct: Direct): T[] {
  const key = (row: T) => [row.serviceId, row.channel, row.startDate, row.endDate].join()
  const arrived = new Map<string, number>()
  for (const row of rows) if (row.remoteId) arrived.set(key(row), (arrived.get(key(row)) ?? 0) + 1)
  return rows.filter((row) => {
    const site = direct.get(row.serviceId)?.[row.channel]
    if (row.remoteId || !site) return true
    const twins = arrived.get(key(row)) ?? 0
    if (twins > 0) {
      arrived.set(key(row), twins - 1)
      return false
    }
    return row.kind === 'reservation' || Date.now() - site.since < SETTLE_MS
  })
}

/**
 * Who sleeps in these rooms between two dates: Safar's confirmed bookings and the reservations read
 * from Airbnb and Booking.com. `exceptLink` leaves out what came from one listing, for the calendar
 * that listing reads.
 */
export async function stayLoads(rows: ServiceRow[], from: string, to: string, except: { item?: string; link?: string } = {}, reader: Reader = db): Promise<Map<string, StayLoad>> {
  const ids = rows.filter((row) => row.type === 'stay').map((row) => row.id)
  if (ids.length === 0) return new Map()
  const booked = await reader
    .select({ id: planItems.id, serviceId: planItems.serviceId, start: plans.startDate, day: planItems.dayIndex, nights: planItems.quantity })
    .from(planItems)
    .innerJoin(plans, eq(planItems.planId, plans.id))
    .where(and(inArray(planItems.serviceId, ids), eq(planItems.status, 'accepted'), ne(plans.status, 'cancelled'), lt(plans.startDate, to)))
  const direct = await directSites(ids, reader)
  const found = await reader
    .select()
    .from(outsideReservations)
    .where(and(inArray(outsideReservations.serviceId, ids), or(isNotNull(outsideReservations.linkId), isNotNull(outsideReservations.remoteId)), inArray(outsideReservations.status, ['new', 'confirmed', 'echo']), lt(outsideReservations.startDate, to), gt(outsideReservations.endDate, from)))
  const links = await reader.select({ serviceId: calendarLinks.serviceId }).from(calendarLinks).where(inArray(calendarLinks.serviceId, ids))
  const linked = new Set([...links.map((link) => link.serviceId), ...direct.keys()])
  const outside = withoutTwins(found, direct)

  return new Map(
    rows.filter((row) => row.type === 'stay').map((row) => {
      const taken: Taken[] = booked
        .filter((one) => one.serviceId === row.id && one.id !== except.item)
        .map((one) => ({ id: one.id, from: addDaysIso(one.start, one.day), to: addDaysIso(one.start, one.day + Math.max(1, one.nights)) }))
        .filter((one) => meets(one, from, to))
      const echoes: NightSpan[] = []
      for (const one of outside) {
        if (one.serviceId !== row.id || (except.link !== undefined && one.linkId === except.link)) continue
        if (one.status === 'echo') echoes.push({ from: one.startDate, to: one.endDate })
        else taken.push({ id: one.id, from: one.startDate, to: one.endDate })
      }
      return [row.id, { rooms: row.details?.rooms ?? (linked.has(row.id) ? 1 : null), taken, echoes }]
    }),
  )
}

const sleepers = (load: StayLoad, night: string) => load.taken.filter((one) => one.from <= night && night < one.to).length
/** Beyond the last room: somebody has no bed that night. */
export const isOverbooked = (load: StayLoad, night: string) => load.rooms !== null && sleepers(load, night) > load.rooms

/**
 * The number of guests only changes on the day somebody arrives, so those nights are enough to look at.
 * A night the other site still gives back as closed by Safar stays closed until that site opens it.
 */
export function hasRoom(load: StayLoad | undefined, from: string, to: string): boolean {
  if (!load || load.rooms === null) return true
  if (load.echoes.some((one) => meets(one, from, to))) return false
  const nights = [from, ...load.taken.map((one) => one.from).filter((day) => day > from && day < to)]
  return nights.every((night) => sleepers(load, night) < load.rooms!)
}
