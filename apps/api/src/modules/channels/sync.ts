import { and, asc, eq, gte, inArray, isNull, lt, or } from 'drizzle-orm'
import type { FastifyBaseLogger } from 'fastify'
import { addDaysIso } from '@safar/shared'
import { db } from '../../db/index.js'
import { calendarLinks, outsideReservations, partnerBlocks, services, type NightSpan, type OutsideReservationRow } from '../../db/schema.js'
import { hasRoom, moroccoDay, stayLoads } from '../../lib/stay-nights.js'
import { pullReservations } from './direct.js'
import { CalendarError, parseCalendar, readCalendar, type CalendarEvent } from './ical.js'

export type CalendarLinkRow = typeof calendarLinks.$inferSelect

/** How far ahead the other sites are told what is closed. */
const AHEAD_DAYS = 540
/** A site reads the links it was given every few hours; that long its copy of ours may be an old one. */
const ECHO_MS = 48 * 60 * 60 * 1000

/**
 * The nights one listing has to close: no room is left once everything but its own reservations is
 * counted, or the partner closed them. Its own ones are left out, or it would keep them closed for ever.
 */
export async function closedNights(link: CalendarLinkRow): Promise<NightSpan[]> {
  const [service] = await db.select().from(services).where(eq(services.id, link.serviceId)).limit(1)
  if (!service) return []
  const from = moroccoDay()
  const to = addDaysIso(from, AHEAD_DAYS)
  const [loads, blocks] = await Promise.all([
    stayLoads([service], from, to, { link: link.id }),
    db.select().from(partnerBlocks).where(and(eq(partnerBlocks.partnerId, link.partnerId), or(isNull(partnerBlocks.serviceId), eq(partnerBlocks.serviceId, service.id)), gte(partnerBlocks.endDate, from))),
  ])
  const load = loads.get(service.id)
  // What a site only gives back is never passed on: two sites would keep each other closed.
  const real = load && { ...load, echoes: [] }
  const spans: NightSpan[] = []
  for (let night = from; night < to; night = addDaysIso(night, 1)) {
    const next = addDaysIso(night, 1)
    if (hasRoom(real, night, next) && !blocks.some((block) => block.startDate <= night && night <= block.endDate)) continue
    const last = spans.at(-1)
    if (last?.to === night) last.to = next
    else spans.push({ from: night, to: next })
  }
  return spans
}

/** Remembers what the site has just read, to recognise it when it comes back. */
export async function rememberServed(linkId: string, spans: NightSpan[]): Promise<void> {
  const now = Date.now()
  await db.transaction(async (tx) => {
    const [link] = await tx.select().from(calendarLinks).where(eq(calendarLinks.id, linkId)).for('update')
    if (!link) return
    const same = (a: NightSpan, b: NightSpan) => a.from === b.from && a.to === b.to
    const older = link.served.filter((one) => now - one.at < ECHO_MS && !spans.some((span) => same(span, one)))
    await tx.update(calendarLinks).set({ served: [...spans.map((span) => ({ ...span, at: now })), ...older].slice(0, 400), servedAt: new Date(now) }).where(eq(calendarLinks.id, linkId))
  })
}

/** A closed period with exactly the dates Safar gave. Sites cut the days that are over from the front. */
function isEcho(event: CalendarEvent, served: CalendarLinkRow['served'], today: string): boolean {
  if (event.kind === 'reservation') return false
  return served.some((one) => Date.now() - one.at < ECHO_MS && one.to === event.to && (one.from === event.from || (one.from < event.from && event.from <= today)))
}

async function store(linkId: string, events: CalendarEvent[]): Promise<void> {
  const today = moroccoDay()
  await db.transaction(async (tx) => {
    const [link] = await tx.select().from(calendarLinks).where(eq(calendarLinks.id, linkId)).for('update')
    if (!link) return
    const rows = await tx.select().from(outsideReservations).where(eq(outsideReservations.linkId, linkId))
    const uids = new Set(events.map((event) => event.uid))
    const left = new Map(rows.map((row) => [row.id, row]))
    // A guest who is already there: the site only shows the nights to come.
    const sameStay = (row: OutsideReservationRow, event: CalendarEvent) => row.endDate === event.to && (row.startDate === event.from || (row.startDate < event.from && event.from <= today))

    // The site's own number finds a reservation first; some sites write a new one every time.
    const byUid = new Map(rows.map((row) => [row.uid, row]))
    const known = new Map<string, OutsideReservationRow>()
    for (const event of events) {
      const row = byUid.get(event.uid)
      if (row && left.delete(row.id)) known.set(event.uid, row)
    }
    for (const event of events) {
      if (known.has(event.uid)) continue
      const row = [...left.values()].find((one) => !uids.has(one.uid) && one.status !== 'cancelled' && sameStay(one, event))
      if (row && left.delete(row.id)) known.set(event.uid, row)
    }

    for (const event of events) {
      const row = known.get(event.uid)
      const facts = { uid: event.uid, kind: event.kind, phoneEnd: event.phoneEnd, pageUrl: event.pageUrl }
      const echo = isEcho(event, link.served, today)
      if (!row) {
        if (event.to <= today) continue
        await tx.insert(outsideReservations).values({ ...facts, linkId, partnerId: link.partnerId, serviceId: link.serviceId, channel: link.channel, status: echo ? 'echo' : 'new', startDate: event.from, endDate: event.to })
        continue
      }
      const unchanged = sameStay(row, event)
      const real = row.status === 'new' || row.status === 'confirmed' || row.status === 'ignored'
      // What he already answered only asks again when the dates moved.
      const status = real && unchanged && row.kind === event.kind ? row.status : echo ? 'echo' : 'new'
      await tx.update(outsideReservations).set({ ...facts, status, ...(unchanged ? {} : { startDate: event.from, endDate: event.to }) }).where(eq(outsideReservations.id, row.id))
    }

    // No longer in the calendar: cancelled there. What is over simply leaves the calendar.
    const gone = [...left.values()].filter((row) => row.endDate > today && row.status !== 'cancelled')
    const silent = gone.filter((row) => row.status === 'echo' || row.kind === 'closed').map((row) => row.id)
    const cancelled = gone.filter((row) => !silent.includes(row.id)).map((row) => row.id)
    if (silent.length > 0) await tx.delete(outsideReservations).where(inArray(outsideReservations.id, silent))
    if (cancelled.length > 0) await tx.update(outsideReservations).set({ status: 'cancelled' }).where(inArray(outsideReservations.id, cancelled))
    await tx.update(calendarLinks).set({ syncedAt: new Date(), triedAt: new Date(), error: null }).where(eq(calendarLinks.id, linkId))
  })
}

const running = new Map<string, Promise<void>>()
/** Reads one calendar. When the site does not answer, what was known stays: nothing opens by mistake. */
export function syncLink(link: CalendarLinkRow): Promise<void> {
  const busy = running.get(link.id)
  if (busy) return busy
  const work = (async () => {
    try {
      await store(link.id, parseCalendar(await readCalendar(link.url), link.channel))
    } catch (error) {
      if (!(error instanceof CalendarError)) throw error
      await db.update(calendarLinks).set({ triedAt: new Date(), error: error.code }).where(eq(calendarLinks.id, link.id))
    }
  })().finally(() => running.delete(link.id))
  running.set(link.id, work)
  return work
}

const olderThan = (ms: number) => or(isNull(calendarLinks.triedAt), lt(calendarLinks.triedAt, new Date(Date.now() - ms)))

/** Before a room is promised, the other sites are asked once more unless they just were. */
export async function freshen(serviceId: string, maxAgeMs = 60_000): Promise<void> {
  const links = await db.select().from(calendarLinks).where(and(eq(calendarLinks.serviceId, serviceId), olderThan(maxAgeMs)))
  await Promise.allSettled([...links.map(syncLink), pullReservations(20_000)])
}

/** His "sync now" button; twenty seconds apart at least, so that no site blocks Safar. */
export async function syncPartner(partnerId: string): Promise<void> {
  const links = await db.select().from(calendarLinks).where(and(eq(calendarLinks.partnerId, partnerId), olderThan(20_000)))
  await Promise.allSettled(links.map(syncLink))
}

const EVERY_MS = 10 * 60_000
const TICK_MS = 60_000
const AT_ONCE = 5
export function startCalendarSync(log: FastifyBaseLogger): void {
  let busy = false
  const run = async () => {
    if (busy) return
    busy = true
    try {
      const due = await db.select().from(calendarLinks).where(olderThan(EVERY_MS)).orderBy(asc(calendarLinks.triedAt)).limit(200)
      for (let at = 0; at < due.length; at += AT_ONCE) {
        for (const done of await Promise.allSettled(due.slice(at, at + AT_ONCE).map(syncLink))) if (done.status === 'rejected') log.error(done.reason, 'An outside calendar was not stored')
      }
    } catch (error) {
      log.error(error, 'The outside calendars were not read')
    } finally {
      busy = false
    }
  }
  void run()
  setInterval(() => void run(), TICK_MS).unref?.()
}
