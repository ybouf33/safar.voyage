import { randomBytes, randomUUID } from 'node:crypto'
import { and, asc, eq, gt, gte, inArray, isNull, ne, or } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { addDaysIso, channelLinkSchema, channelOfUrl, directHotelSchema, directRoomsSchema, OUTSIDE_CHANNELS, outsideAnswerSchema, outsideReservationSchema, type ChannelError, type OutsideChannel, type PartnerChannelsDto } from '@safar/shared'
import { db } from '../../db/index.js'
import { calendarLinks, outsideReservations, services } from '../../db/schema.js'
import { env } from '../../env.js'
import { httpError } from '../../lib/http-error.js'
import { directSites, isOverbooked, moroccoDay, stayLoads, withoutTwins } from '../../lib/stay-nights.js'
import { guard } from '../../plugins/auth-guard.js'
import { partnerFor } from '../partner/own.js'
import { CalendarError, readCalendar, writeCalendar } from './ical.js'
import { airbnbLogin, answerGuest, connectRooms, directOf, disconnect, pullReservations, refreshDirect, roomsThere } from './direct.js'
import { closedNights, rememberServed, syncLink, syncPartner } from './sync.js'

/** Past reservations stay in the list that long. */
const KEEP_DAYS = 60
const WHY: Record<ChannelError, string> = {
  unreachable: 'This site does not answer now. Try again in a few minutes.',
  refused: 'This link does not work any more. Copy it again from your account.',
  not_calendar: 'There is no calendar behind this link. Copy the export link of your calendar.',
}
const origin = () => env.PUBLIC_API_ORIGIN.replace(/\/$/, '')

function siteParam(params: unknown): OutsideChannel {
  const { site } = params as { site: string }
  if (!OUTSIDE_CHANNELS.includes(site as OutsideChannel)) throw httpError(404, 'NotFound', 'This site is not connected.')
  return site as OutsideChannel
}

async function channelsOf(partnerId: string): Promise<PartnerChannelsDto> {
  const today = moroccoDay()
  const [links, all, direct] = await Promise.all([
    db.select({ link: calendarLinks, service: services }).from(calendarLinks).innerJoin(services, eq(calendarLinks.serviceId, services.id)).where(eq(calendarLinks.partnerId, partnerId)).orderBy(asc(calendarLinks.createdAt)),
    db
      .select({ row: outsideReservations, service: services })
      .from(outsideReservations)
      .innerJoin(services, eq(outsideReservations.serviceId, services.id))
      .where(and(eq(outsideReservations.partnerId, partnerId), ne(outsideReservations.status, 'echo'), gte(outsideReservations.endDate, addDaysIso(today, -KEEP_DAYS))))
      .orderBy(asc(outsideReservations.startDate)),
    directOf(partnerId),
  ])
  const sites = await directSites([...new Set(all.map(({ service }) => service.id))])
  const shown = new Set(withoutTwins(all.map(({ row }) => row), sites).map((row) => row.id))
  const found = all.filter(({ row }) => shown.has(row.id))
  const rooms = [...new Map(found.map(({ service }) => [service.id, service])).values()]
  const last = found.reduce((day, { row }) => (row.endDate > day ? row.endDate : day), today)
  const loads = await stayLoads(rooms, today, addDaysIso(last, 1))
  return {
    direct,
    links: links.map(({ link, service }) => ({
      id: link.id,
      serviceId: link.serviceId,
      serviceTitle: service.title,
      channel: link.channel,
      feedUrl: `${origin() || `http://localhost:${env.API_PORT}`}/v1/calendars/${link.feedToken}.ics`,
      feedReadAt: link.servedAt?.toISOString() ?? null,
      syncedAt: link.syncedAt?.toISOString() ?? null,
      error: link.error,
    })),
    reservations: found.map(({ row, service }) => {
      const load = loads.get(row.serviceId)
      const live = (row.status === 'new' || row.status === 'confirmed') && (row.linkId !== null || row.remoteId !== null)
      const from = row.startDate < today ? today : row.startDate
      const nights = load ? [from, ...load.taken.map((one) => one.from)].filter((night) => night >= from && night < row.endDate) : []
      return {
        id: row.id,
        serviceId: row.serviceId,
        serviceTitle: service.title,
        channel: row.channel,
        kind: row.kind,
        status: row.status === 'echo' ? 'new' : row.status,
        startDate: row.startDate,
        endDate: row.endDate,
        guestName: row.guestName,
        guestPhone: row.guestPhone,
        people: row.people,
        note: row.note,
        phoneEnd: row.phoneEnd,
        pageUrl: row.pageUrl,
        answerBy: row.asked && row.status === 'new' ? new Date(row.asked.getTime() + 24 * 60 * 60_000).toISOString() : null,
        conflict: live && nights.some((night) => isOverbooked(load!, night)),
      }
    }),
    feedReady: origin().startsWith('https://'),
  }
}

/** The rooms a partner also sells on Airbnb and Booking.com: with a login, or with calendar links. */
export async function channelsModule(app: FastifyInstance): Promise<void> {
  app.get('/partner/channels', { preHandler: guard('GET /v1/partner/channels') }, async (request) => channelsOf((await partnerFor(request)).id))

  app.post('/partner/channels', { preHandler: guard('POST /v1/partner/channels') }, async (request) => {
    const input = channelLinkSchema.parse(request.body)
    const partner = await partnerFor(request)
    const [service] = await db.select().from(services).where(and(eq(services.id, input.serviceId), eq(services.partnerId, partner.id))).limit(1)
    if (!service) throw httpError(404, 'NotFound', 'Service not found.')
    if (service.type !== 'stay') throw httpError(400, 'BadRequest', 'Only rooms can be linked.')
    const [same] = await db.select({ id: calendarLinks.id }).from(calendarLinks).where(eq(calendarLinks.url, input.url)).limit(1)
    if (same) throw httpError(409, 'Conflict', 'This calendar is already linked.')
    // A link that does not work is never saved: he would believe his dates are safe.
    try {
      await readCalendar(input.url)
    } catch (error) {
      if (error instanceof CalendarError) throw httpError(400, 'BadRequest', WHY[error.code])
      throw error
    }
    const id = randomUUID()
    await db.insert(calendarLinks).values({ id, partnerId: partner.id, serviceId: service.id, channel: channelOfUrl(input.url)!, url: input.url, feedToken: randomBytes(24).toString('hex') })
    const [link] = await db.select().from(calendarLinks).where(eq(calendarLinks.id, id)).limit(1)
    await syncLink(link!)
    return channelsOf(partner.id)
  })

  app.post('/partner/channels/sync', { preHandler: guard('POST /v1/partner/channels/sync') }, async (request) => {
    const partner = await partnerFor(request)
    await Promise.allSettled([syncPartner(partner.id), pullReservations(15_000)])
    return channelsOf(partner.id)
  })

  app.delete('/partner/channels/:id', { preHandler: guard('DELETE /v1/partner/channels/:id') }, async (request) => {
    const partner = await partnerFor(request)
    const { id } = request.params as { id: string }
    await db.transaction(async (tx) => {
      const [link] = await tx.select().from(calendarLinks).where(and(eq(calendarLinks.id, id), eq(calendarLinks.partnerId, partner.id))).for('update')
      if (!link) throw httpError(404, 'NotFound', 'Calendar not found.')
      // Nobody would tell Safar any more when one of these is cancelled. What is over stays as it was.
      await tx.delete(outsideReservations).where(and(eq(outsideReservations.linkId, id), gt(outsideReservations.endDate, moroccoDay())))
      await tx.delete(outsideReservations).where(and(eq(outsideReservations.linkId, id), eq(outsideReservations.status, 'echo')))
      await tx.delete(calendarLinks).where(eq(calendarLinks.id, id))
    })
    return channelsOf(partner.id)
  })

  app.patch('/partner/channels/reservations/:id', { preHandler: guard('PATCH /v1/partner/channels/reservations/:id') }, async (request) => {
    const partner = await partnerFor(request)
    const input = outsideReservationSchema.parse(request.body)
    const { id } = request.params as { id: string }
    const [done] = await db
      .update(outsideReservations)
      .set(input)
      .where(and(eq(outsideReservations.id, id), eq(outsideReservations.partnerId, partner.id), inArray(outsideReservations.status, ['new', 'confirmed', 'ignored']), or(isNull(outsideReservations.asked), eq(outsideReservations.status, 'confirmed'))))
    if (!done.affectedRows) throw httpError(409, 'Conflict', 'This reservation was cancelled in the meantime.')
    return channelsOf(partner.id)
  })

  /* Connected with a login */

  app.post('/partner/channels/direct/airbnb/login', { preHandler: guard('POST /v1/partner/channels/direct/airbnb/login') }, async (request) => ({ url: await airbnbLogin(await partnerFor(request)) }))

  app.post('/partner/channels/direct/refresh', { preHandler: guard('POST /v1/partner/channels/direct/refresh') }, async (request) => {
    const partner = await partnerFor(request)
    await refreshDirect(partner.id)
    return channelsOf(partner.id)
  })

  app.post('/partner/channels/direct/:site/list', { preHandler: guard('POST /v1/partner/channels/direct/:site/list') }, async (request) => {
    const site = siteParam(request.params)
    const hotelId = site === 'booking' ? directHotelSchema.parse(request.body).hotelId : undefined
    return roomsThere((await partnerFor(request)).id, site, hotelId)
  })

  app.post('/partner/channels/direct/:site/rooms', { preHandler: guard('POST /v1/partner/channels/direct/:site/rooms') }, async (request) => {
    const partner = await partnerFor(request)
    const { pairs, hotelId } = directRoomsSchema.parse(request.body)
    await connectRooms(partner, siteParam(request.params), pairs, hotelId)
    return channelsOf(partner.id)
  })

  app.delete('/partner/channels/direct/:site', { preHandler: guard('DELETE /v1/partner/channels/direct/:site') }, async (request) => {
    const partner = await partnerFor(request)
    await disconnect(partner.id, siteParam(request.params))
    return channelsOf(partner.id)
  })

  app.post('/partner/channels/reservations/:id/answer', { preHandler: guard('POST /v1/partner/channels/reservations/:id/answer') }, async (request) => {
    const partner = await partnerFor(request)
    const { accept, reason } = outsideAnswerSchema.parse(request.body)
    await answerGuest(partner.id, (request.params as { id: string }).id, accept, reason)
    return channelsOf(partner.id)
  })

  /** Read by Airbnb and Booking.com. The long token in the address is the only key, and it shows no names. */
  app.get('/calendars/:file', async (request, reply) => {
    const token = /^([0-9a-f]{48})\.ics$/.exec((request.params as { file: string }).file)?.[1]
    const [link] = token ? await db.select().from(calendarLinks).where(eq(calendarLinks.feedToken, token)).limit(1) : []
    if (!link) throw httpError(404, 'NotFound', 'Calendar not found.')
    const spans = await closedNights(link)
    await rememberServed(link.id, spans)
    return reply.header('content-type', 'text/calendar; charset=utf-8').header('cache-control', 'no-store').send(writeCalendar(link.id.slice(0, 8), spans))
  })
}
