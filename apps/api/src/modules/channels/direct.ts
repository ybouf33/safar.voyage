import { randomUUID } from 'node:crypto'
import { and, eq, gt, gte, inArray, isNotNull, lt, ne, or } from 'drizzle-orm'
import type { FastifyBaseLogger } from 'fastify'
import { addDaysIso, nightCents, type DirectDto, type DirectRoomDto, type OutsideChannel } from '@safar/shared'
import { db } from '../../db/index.js'
import {
  channelAccounts,
  channelRooms,
  outsideReservations,
  partnerBlocks,
  services,
  type ChannelAccountRow,
  type ChannelRoomRow,
  type DirectSite,
  type PartnerRow,
  type SentSpan,
  type ServiceRow,
} from '../../db/schema.js'
import { env } from '../../env.js'
import { channex, channexAccess, ChannexError, type ChannexAccess } from '../../lib/channex.js'
import { httpError } from '../../lib/http-error.js'
import { isOverbooked, moroccoDay, stayLoads } from '../../lib/stay-nights.js'

/**
 * Airbnb and Booking.com connected with a login, through Channex.
 * Out: free rooms, prices and the shortest stay, only where they changed.
 * In: every reservation, change and cancellation, and the Airbnb guests who wait for an answer.
 */

/** Nights sent ahead. Channex keeps 500. */
const AHEAD_DAYS = 365
/** An Airbnb guest gets his answer within a day, then a day to pay. */
const ANSWER_MS = 24 * 60 * 60_000

type Resource<T> = { id: string; attributes: T; relationships?: { groups?: { data?: { id: string }[] } } }
type One<T> = { data: Resource<T> }
type Many<T> = { data: Resource<T>[] }
type Channel = { channel: string; is_active: boolean; properties: string[]; rate_plans: { id: string; rate_plan_id: string; settings?: Record<string, unknown> | null }[] }
type Revision = {
  property_id: string
  booking_id?: string | null
  ota_reservation_code?: string | null
  ota_name?: string | null
  status?: string
  rooms?: { checkin_date?: string; checkout_date?: string; room_type_id?: string | null; occupancy?: { adults?: number; children?: number; infants?: number } }[]
  customer?: { name?: string | null; surname?: string | null; phone?: string | null } | null
  arrival_date?: string
  departure_date?: string
  notes?: string | null
}
type FeedEvent = { property_id: string; inserted_at: string; payload?: { bms?: Revision; resolved?: boolean; resolution?: unknown } }

const siteOf = (name: string | null | undefined): OutsideChannel | null => (/airbnb/i.test(name ?? '') ? 'airbnb' : /booking/i.test(name ?? '') ? 'booking' : null)
const isDay = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
/** Channex writes UTC without saying so. */
const utc = (value: string) => new Date(/[zZ]$|[+-]\d\d:?\d\d$/.test(value) ? value : `${value}Z`)

/** One thing at a time per partner: two clicks must not make two houses at Channex. */
const queue = new Map<string, Promise<unknown>>()
function inTurn<T>(partnerId: string, work: () => Promise<T>): Promise<T> {
  const turn = (queue.get(partnerId) ?? Promise.resolve()).catch(() => undefined).then(work)
  const kept = turn.catch(() => undefined).finally(() => queue.get(partnerId) === kept && queue.delete(partnerId))
  queue.set(partnerId, kept)
  return turn
}

async function accessOrStop(): Promise<ChannexAccess> {
  const access = await channexAccess()
  if (!access) throw httpError(409, 'Conflict', 'This connection is not ready yet. Ask the Safar team.')
  return access
}
/** What a partner reads when Channex or the site behind it says no. The details are on the admin page. */
async function orExplain<T>(work: Promise<T>, text: string): Promise<T> {
  try {
    return await work
  } catch (error) {
    if (!(error instanceof ChannexError)) throw error
    if (error.status === 0 || error.status === 429 || error.status >= 500) throw httpError(503, 'Unavailable', 'The connection does not answer now. Try again in a few minutes.')
    if (error.status === 401 || error.status === 403) throw httpError(503, 'Unavailable', 'This connection is not ready yet. Ask the Safar team.')
    throw httpError(400, 'BadRequest', text)
  }
}

async function accountOf(partnerId: string, access: ChannexAccess): Promise<ChannelAccountRow | null> {
  const [account] = await db.select().from(channelAccounts).where(and(eq(channelAccounts.partnerId, partnerId), eq(channelAccounts.server, access.server))).limit(1)
  return account ?? null
}
const bookable = (service: ServiceRow) => service.type === 'stay' && service.active && (service.priceCents ?? 0) > 0

/* ---------- His house at Channex ---------- */

const PROPERTY_TYPE: Record<string, string> = { riad: 'riad', hotel: 'hotel', villa: 'villa' }

async function ensureAccount(partner: PartnerRow, access: ChannexAccess): Promise<ChannelAccountRow> {
  const known = await accountOf(partner.id, access)
  if (known) {
    try {
      await channex(access, 'GET', `/properties/${known.propertyId}`)
      return known
    } catch (error) {
      // The key now belongs to another Channex account, which does not know this house.
      if (!(error instanceof ChannexError) || (error.status !== 404 && error.status !== 403)) throw error
    }
  }
  const place = partner.details?.place
  const email = partner.details?.email
  const { data } = await channex<One<unknown>>(access, 'POST', '/properties', {
    property: {
      title: partner.name.slice(0, 255),
      currency: 'EUR',
      country: 'MA',
      city: partner.city,
      address: partner.details?.address || partner.city,
      phone: partner.phone.slice(0, 32),
      ...(email ? { email } : {}),
      ...(place ? { latitude: place.lat.toFixed(6), longitude: place.lon.toFixed(6) } : {}),
      timezone: 'Africa/Casablanca',
      property_type: PROPERTY_TYPE[partner.kind ?? ''] ?? 'guest_house',
      settings: { min_stay_type: 'arrival' },
    },
  })
  const groupId = data.relationships?.groups?.data?.[0]?.id ?? (await channex<Many<unknown>>(access, 'GET', '/groups')).data[0]?.id
  if (!groupId) throw new ChannexError(502, 'the new property has no group')
  const fresh = { server: access.server, propertyId: data.id, groupId, sites: {}, problem: null, syncedAt: null }
  await db.transaction(async (tx) => {
    await tx.delete(channelRooms).where(eq(channelRooms.partnerId, partner.id))
    await tx.insert(channelAccounts).values({ partnerId: partner.id, ...fresh }).onDuplicateKeyUpdate({ set: fresh })
  })
  return (await accountOf(partner.id, access))!
}

/** Every room he sells on Safar gets its room and its price list there. */
async function ensureRooms(account: ChannelAccountRow, access: ChannexAccess): Promise<void> {
  const [mine, made] = await Promise.all([db.select().from(services).where(eq(services.partnerId, account.partnerId)), db.select().from(channelRooms).where(eq(channelRooms.partnerId, account.partnerId))])
  for (const service of mine.filter((one) => bookable(one) && !made.some((room) => room.serviceId === one.id))) {
    const sleeps = Math.min(20, Math.max(1, service.capacity ?? 2))
    const title = `${service.title.slice(0, 200)} (${service.id.slice(0, 4)})`
    const room = await channex<One<unknown>>(access, 'POST', '/room_types', {
      room_type: { property_id: account.propertyId, title, count_of_rooms: service.details?.rooms ?? 1, occ_adults: sleeps, occ_children: 0, occ_infants: 0, default_occupancy: sleeps, facilities: [], room_kind: 'room', capacity: null },
    })
    const rate = await channex<One<unknown>>(access, 'POST', '/rate_plans', {
      rate_plan: { title, property_id: account.propertyId, room_type_id: room.data.id, options: [{ occupancy: sleeps, is_primary: true, rate: 0 }], currency: 'EUR', sell_mode: 'per_room', rate_mode: 'manual' },
    })
    await db.insert(channelRooms).values({ serviceId: service.id, partnerId: account.partnerId, roomTypeId: room.data.id, ratePlanId: rate.data.id })
  }
}

/* ---------- Out: free rooms and prices ---------- */

/** Neighbouring nights with the same value as one line, last night included. */
export function toSpans(nights: [day: string, value: number][]): SentSpan[] {
  const spans: SentSpan[] = []
  for (const [day, value] of nights) {
    const last = spans.at(-1)
    if (last && last[2] === value && addDaysIso(last[1], 1) === day) last[1] = day
    else spans.push([day, day, value])
  }
  return spans
}
/** Only the nights whose value is not the one already sent. */
export function changedNights(nights: [day: string, value: number][], sent: SentSpan[]): [string, number][] {
  return nights.filter(([day, value]) => sent.find(([from, to]) => from <= day && day <= to)?.[2] !== value)
}

async function wanted(partnerId: string, rooms: ChannelRoomRow[]) {
  const today = moroccoDay()
  const until = addDaysIso(today, AHEAD_DAYS)
  const rows = await db.select().from(services).where(inArray(services.id, rooms.map((room) => room.serviceId)))
  const [loads, blocks] = await Promise.all([stayLoads(rows, today, until), db.select().from(partnerBlocks).where(and(eq(partnerBlocks.partnerId, partnerId), gte(partnerBlocks.endDate, today)))])
  return rooms.flatMap((room) => {
    const service = rows.find((one) => one.id === room.serviceId)
    if (!service) return []
    const taken = loads.get(service.id)?.taken ?? []
    const shut = blocks.filter((block) => block.serviceId === null || block.serviceId === service.id)
    const count = bookable(service) ? (service.details?.rooms ?? 1) : 0
    const free: [string, number][] = []
    const rates: [string, number][] = []
    for (let day = today; day < until; day = addDaysIso(day, 1)) {
      const closed = shut.some((block) => block.startDate <= day && day <= block.endDate)
      free.push([day, closed ? 0 : Math.max(0, count - taken.filter((one) => one.from <= day && day < one.to).length)])
      const cents = nightCents(service, day)
      if (cents > 0) rates.push([day, cents])
    }
    return [{ room, free, rates, minNights: Math.max(1, service.minNights) }]
  })
}

/** 200 with warnings means some nights were not taken. */
async function sendValues(access: ChannexAccess, path: '/availability' | '/restrictions', values: unknown[]): Promise<void> {
  const answer = await channex<{ meta?: { warnings?: unknown[] } }>(access, 'POST', path, { values })
  if (answer?.meta?.warnings?.length) throw new ChannexError(422, JSON.stringify(answer.meta.warnings).slice(0, 400))
}

async function pushAccount(account: ChannelAccountRow, access: ChannexAccess): Promise<void> {
  const rooms = await db.select().from(channelRooms).where(eq(channelRooms.partnerId, account.partnerId))
  if (rooms.length === 0) return
  const plans = await wanted(account.partnerId, rooms)
  const property_id = account.propertyId
  const availability = plans.flatMap(({ room, free }) => toSpans(changedNights(free, room.sent.free)).map(([date_from, date_to, value]) => ({ property_id, room_type_id: room.roomTypeId, date_from, date_to, availability: value })))
  const restrictions = plans.flatMap(({ room, rates, minNights }) =>
    toSpans(room.sent.minNights === minNights ? changedNights(rates, room.sent.rates) : rates).map(([date_from, date_to, rate]) => ({ property_id, rate_plan_id: room.ratePlanId, date_from, date_to, rate, min_stay_arrival: minNights })),
  )
  try {
    if (availability.length > 0) {
      await sendValues(access, '/availability', availability)
      for (const { room, free } of plans) {
        room.sent = { ...room.sent, free: toSpans(free) }
        await db.update(channelRooms).set({ sent: room.sent }).where(eq(channelRooms.serviceId, room.serviceId))
      }
    }
    if (restrictions.length > 0) {
      await sendValues(access, '/restrictions', restrictions)
      for (const { room, rates, minNights } of plans) await db.update(channelRooms).set({ sent: { ...room.sent, rates: toSpans(rates), minNights } }).where(eq(channelRooms.serviceId, room.serviceId))
    }
    await db.update(channelAccounts).set({ syncedAt: new Date() }).where(eq(channelAccounts.partnerId, account.partnerId))
    await db.update(channelAccounts).set({ problem: null }).where(and(eq(channelAccounts.partnerId, account.partnerId), eq(channelAccounts.problem, 'sending')))
  } catch (error) {
    if (error instanceof ChannexError) await db.update(channelAccounts).set({ problem: 'sending' }).where(eq(channelAccounts.partnerId, account.partnerId))
    throw error
  }
}

/* ---------- What he connected ---------- */

async function listChannels(account: ChannelAccountRow, access: ChannexAccess) {
  const { data } = await channex<Many<Channel>>(access, 'GET', `/channels?filter[property_id]=${account.propertyId}&pagination[page]=1&pagination[limit]=100`)
  return data.filter((one) => one.attributes.properties.includes(account.propertyId))
}

/** Reads at Channex which sites are connected, so nothing a browser says has to be believed. */
async function refreshSites(account: ChannelAccountRow, access: ChannexAccess): Promise<ChannelAccountRow> {
  const [channels, rooms] = await Promise.all([listChannels(account, access), db.select().from(channelRooms).where(eq(channelRooms.partnerId, account.partnerId))])
  const sites: ChannelAccountRow['sites'] = {}
  for (const { id, attributes } of channels) {
    const site = siteOf(attributes.channel)
    if (!site || (sites[site]?.active && !attributes.is_active)) continue
    const plans = new Set((attributes.rate_plans ?? []).map((one) => one.rate_plan_id))
    const before = account.sites[site]
    sites[site] = { id, active: attributes.is_active, rooms: rooms.filter((room) => plans.has(room.ratePlanId)).map((room) => room.serviceId), since: before?.active && before.id === id ? before.since : Date.now() } satisfies DirectSite
  }
  await db.update(channelAccounts).set({ sites }).where(eq(channelAccounts.partnerId, account.partnerId))
  return { ...account, sites }
}

export async function directOf(partnerId: string): Promise<DirectDto | null> {
  const access = await channexAccess()
  if (!access) return null
  const account = await accountOf(partnerId, access)
  return {
    sites: (['airbnb', 'booking'] as const).map((channel) => {
      const site = account?.sites[channel]
      return { channel, state: !site ? 'off' : site.active && site.rooms.length > 0 ? 'on' : 'rooms', rooms: site?.rooms ?? [] }
    }),
    syncedAt: account?.syncedAt?.toISOString() ?? null,
    problem: account?.problem ?? null,
  }
}

const NOT_SAVED = 'Your rooms could not be prepared for this connection. Ask the Safar team.'
/** The house, its rooms, free nights and prices are there before any site is opened: nothing sells at a wrong price. */
async function prepare(partner: PartnerRow, access: ChannexAccess): Promise<ChannelAccountRow> {
  const account = await orExplain(ensureAccount(partner, access), NOT_SAVED)
  await orExplain(ensureRooms(account, access), NOT_SAVED)
  const rooms = await db.select({ id: channelRooms.serviceId }).from(channelRooms).where(eq(channelRooms.partnerId, partner.id)).limit(1)
  if (rooms.length === 0) throw httpError(409, 'Conflict', 'Add a room with a price first.')
  await orExplain(pushAccount(account, access), NOT_SAVED)
  return account
}

/** The address of Airbnb's own login page. He comes back to Safar when he has agreed. */
export async function airbnbLogin(partner: PartnerRow): Promise<string> {
  const access = await accessOrStop()
  return inTurn(partner.id, async () => {
    const account = await refreshSites(await prepare(partner, access), access)
    const back = `${env.WEB_ORIGIN.replace(/\/$/, '')}/partner/channels`
    const { data } = await orExplain(
      channex<{ data: { attributes: { url: string } } }>(access, 'POST', '/meta/airbnb/connection_link', {
        connection_link: {
          group_id: account.groupId,
          properties: [account.propertyId],
          ...(account.sites.airbnb ? { channel_id: account.sites.airbnb.id } : {}),
          redirect_uri: back,
          failure_redirect_uri: back,
          token: randomUUID(),
          title: `${partner.name} (Airbnb)`.slice(0, 200),
          settings: { min_stay_type: 'Arrival' },
        },
      }),
      'Airbnb cannot be opened now. Try again in a few minutes.',
    )
    const url = new URL(data.attributes.url)
    if (url.protocol !== 'https:') throw httpError(502, 'BadGateway', 'Airbnb cannot be opened now. Try again in a few minutes.')
    return url.toString()
  })
}

export async function refreshDirect(partnerId: string): Promise<void> {
  const access = await accessOrStop()
  const account = await accountOf(partnerId, access)
  if (account) await orExplain(inTurn(partnerId, () => refreshSites(account, access)), NOT_SAVED)
}

type BookingRoom = { id: number | string; title: string; rates?: { id: number | string; max_persons?: number | null; occupancies?: number[]; pricing?: string; readonly?: boolean }[] }
type BookingHotel = { pricing_type?: string; rooms: BookingRoom[] }
const NO_HOTEL = 'Booking.com does not let Safar in yet. Choose Channex in your Booking.com account first, then check the hotel number.'
async function readHotel(access: ChannexAccess, hotelId: string): Promise<BookingHotel> {
  const body = { channel: 'BookingCom', settings: { hotel_id: hotelId } }
  const test = await orExplain(channex<{ data: { success: boolean } }>(access, 'POST', '/channels/test_connection', body), NO_HOTEL)
  if (!test.data.success) throw httpError(400, 'BadRequest', NO_HOTEL)
  return (await orExplain(channex<{ data: BookingHotel }>(access, 'POST', '/channels/mapping_details', body), NO_HOTEL)).data
}

/** The rooms he has on that site, to say which is which. */
export async function roomsThere(partnerId: string, site: OutsideChannel, hotelId?: string): Promise<DirectRoomDto[]> {
  const access = await accessOrStop()
  if (site === 'booking') {
    if (!hotelId) throw httpError(400, 'BadRequest', 'The hotel number only has digits.')
    return (await readHotel(access, hotelId)).rooms.map((room) => ({ id: String(room.id), title: room.title }))
  }
  const channel = (await accountOf(partnerId, access))?.sites.airbnb
  if (!channel) throw httpError(409, 'Conflict', 'Log in to Airbnb first.')
  const { data } = await orExplain(channex<{ data: { listing_id_dictionary: { values: { id: string; title: string }[] } } }>(access, 'GET', `/channels/${channel.id}/action/listings`), 'Airbnb does not show your listings. Log in to Airbnb again.')
  return data.listing_id_dictionary.values.map((one) => ({ id: String(one.id), title: one.title }))
}

type Pair = { roomId: string; serviceId: string }
export async function connectRooms(partner: PartnerRow, site: OutsideChannel, pairs: Pair[], hotelId?: string): Promise<void> {
  const access = await accessOrStop()
  await inTurn(partner.id, async () => {
    const account = await refreshSites(await prepare(partner, access), access)
    const rooms = new Map((await db.select().from(channelRooms).where(eq(channelRooms.partnerId, partner.id))).map((room) => [room.serviceId, room]))
    if (pairs.some((pair) => !rooms.has(pair.serviceId))) throw httpError(400, 'BadRequest', 'Only rooms with a price can be connected.')
    if (new Set(pairs.map((pair) => pair.roomId)).size !== pairs.length) throw httpError(400, 'BadRequest', 'Each room can only be chosen once.')
    const refused = site === 'airbnb' ? 'Airbnb refused this connection. Check that no other channel manager is connected to your account.' : 'Booking.com refused this connection. Check that this hotel is not connected to another system.'

    let channelId = account.sites[site]?.id
    if (site === 'airbnb') {
      if (!channelId) throw httpError(409, 'Conflict', 'Log in to Airbnb first.')
      const channel = (await listChannels(account, access)).find((one) => one.id === channelId)
      const mapped = new Set((channel?.attributes.rate_plans ?? []).map((one) => String(one.settings?.listing_id ?? '')))
      for (const pair of pairs.filter((one) => !mapped.has(one.roomId))) {
        await orExplain(channex(access, 'POST', `/channels/${channelId}/mappings`, { mapping: { rate_plan_id: rooms.get(pair.serviceId)!.ratePlanId, settings: { listing_id: pair.roomId } } }), refused)
      }
    } else {
      if (!hotelId) throw httpError(400, 'BadRequest', 'The hotel number only has digits.')
      if (channelId) throw httpError(409, 'Conflict', 'Booking.com is already connected. Disconnect it first to change the rooms.')
      const hotel = await readHotel(access, hotelId)
      const rate_plans = pairs.flatMap((pair) => {
        const room = hotel.rooms.find((one) => String(one.id) === pair.roomId)
        return (room?.rates ?? []).flatMap((rate) => {
          const pricing = rate.pricing ?? hotel.pricing_type ?? 'Standard'
          const most = Math.max(1, rate.max_persons ?? 0, ...(rate.occupancies ?? []))
          // One price for the room, however many sleep in it. The first line also carries the free rooms.
          const people = pricing === 'OBP' && rate.occupancies?.length ? [...rate.occupancies].sort((a, b) => b - a) : [most]
          return people.map((occupancy, at) => ({
            rate_plan_id: rooms.get(pair.serviceId)!.ratePlanId,
            settings: { room_type_code: room!.id, rate_plan_code: rate.id, occupancy, pricing_type: pricing, primary_occ: at === 0, readonly: rate.readonly ?? false },
          }))
        })
      })
      if (rate_plans.length === 0) throw httpError(400, 'BadRequest', 'These rooms have no price on Booking.com. Add one there first.')
      const made = await orExplain(
        channex<One<Channel>>(access, 'POST', '/channels', { channel: { channel: 'BookingCom', group_id: account.groupId, title: `${partner.name} (Booking.com)`.slice(0, 200), properties: [account.propertyId], settings: { hotel_id: hotelId }, rate_plans } }),
        refused,
      )
      channelId = made.data.id
    }
    try {
      await orExplain(channex(access, 'POST', `/channels/${channelId}/activate`), refused)
    } finally {
      await refreshSites(account, access).catch(() => undefined)
    }
    // What was already booked there before today. The feed brings it within minutes.
    for (const body of site === 'airbnb' ? pairs.map((pair) => ({ listing_id: pair.roomId })) : [undefined]) await channex(access, 'POST', `/channels/${channelId}/execute/load_future_reservations`, body).catch(() => undefined)
  })
  await pullReservations(0).catch(() => undefined)
}

export async function disconnect(partnerId: string, site: OutsideChannel): Promise<void> {
  const access = await accessOrStop()
  await inTurn(partnerId, async () => {
    const account = await accountOf(partnerId, access)
    if (!account) throw httpError(404, 'NotFound', 'This site is not connected.')
    const channel = (await orExplain(listChannels(account, access), NOT_SAVED)).find((one) => siteOf(one.attributes.channel) === site)
    if (channel) {
      const text = 'The connection could not be ended. Try again in a few minutes.'
      if (site === 'airbnb') for (const mapping of channel.attributes.rate_plans ?? []) await orExplain(channex(access, 'DELETE', `/channels/${channel.id}/mappings/${mapping.id}`), text)
      if (channel.attributes.is_active) await orExplain(channex(access, 'POST', `/channels/${channel.id}/deactivate`), text)
      await orExplain(channex(access, 'DELETE', `/channels/${channel.id}`), text)
    }
    const { [site]: _gone, ...sites } = account.sites
    await db.transaction(async (tx) => {
      await tx.update(channelAccounts).set({ sites }).where(eq(channelAccounts.partnerId, partnerId))
      // Nobody would say any more when one of these is cancelled. What is over stays.
      await tx.delete(outsideReservations).where(and(eq(outsideReservations.partnerId, partnerId), eq(outsideReservations.channel, site), isNotNull(outsideReservations.remoteId), gt(outsideReservations.endDate, moroccoDay())))
    })
  })
  markChanged()
}

/* ---------- In: reservations ---------- */

type Stay = { uid: string; serviceId: string; startDate: string; endDate: string; people: number | null }
/** The rooms of one booking, or null when Safar cannot tell which room it is for. */
function staysOf(revision: Revision, remoteId: string, rooms: ChannelRoomRow[]): Stay[] | null {
  const stays = (revision.rooms ?? []).map((one, at): Stay | null => {
    const room = rooms.find((known) => known.roomTypeId === one.room_type_id) ?? (rooms.length === 1 ? rooms[0] : undefined)
    const startDate = one.checkin_date ?? revision.arrival_date
    const endDate = one.checkout_date ?? revision.departure_date
    if (!room || !isDay(startDate) || !isDay(endDate) || endDate <= startDate) return null
    return { uid: `${remoteId}:${at}`, serviceId: room.serviceId, startDate, endDate, people: (one.occupancy?.adults ?? 0) + (one.occupancy?.children ?? 0) || null }
  })
  return stays.length > 0 && stays.every((stay) => stay !== null) ? stays : null
}
function guestOf(revision: Revision) {
  const name = [revision.customer?.name, revision.customer?.surname].filter(Boolean).join(' ').trim()
  return { ...(name ? { guestName: name.slice(0, 120) } : {}), ...(revision.customer?.phone ? { guestPhone: revision.customer.phone.slice(0, 60) } : {}) }
}

/** Saves one booking as it is now. False: not for a room Safar knows, so it stays in the feed. */
async function storeRevision(revision: Revision, remoteId: string, account: ChannelAccountRow, asked: Date | null): Promise<boolean> {
  const channel = siteOf(revision.ota_name)
  if (!channel) return false
  const code = revision.ota_reservation_code?.slice(0, 60) ?? null
  return db.transaction(async (tx) => {
    const before = await tx.select().from(outsideReservations).where(and(eq(outsideReservations.partnerId, account.partnerId), eq(outsideReservations.remoteId, remoteId))).for('update')
    const left = new Map(before.map((row) => [row.uid, row]))
    if (revision.status !== 'cancelled') {
      const stays = staysOf(revision, remoteId, await tx.select().from(channelRooms).where(eq(channelRooms.partnerId, account.partnerId)))
      if (!stays) return false
      // The guest he said yes to: the booking takes the place of the request.
      const waiting = asked || !code ? [] : await tx.select().from(outsideReservations).where(and(eq(outsideReservations.partnerId, account.partnerId), eq(outsideReservations.channel, channel), eq(outsideReservations.code, code), isNotNull(outsideReservations.asked)))
      const agreed = waiting.some((row) => row.status === 'confirmed')
      if (waiting.length > 0) await tx.delete(outsideReservations).where(inArray(outsideReservations.id, waiting.map((row) => row.id)))
      for (const stay of stays) {
        const row = left.get(stay.uid)
        left.delete(stay.uid)
        const facts = { ...stay, ...guestOf(revision), channel, code, kind: 'reservation' as const, asked }
        if (!row) {
          await tx.insert(outsideReservations).values({ ...facts, partnerId: account.partnerId, remoteId, note: revision.notes?.slice(0, 300) ?? null, status: agreed ? 'confirmed' : 'new' })
          continue
        }
        const same = row.startDate === stay.startDate && row.endDate === stay.endDate && row.serviceId === stay.serviceId
        await tx.update(outsideReservations).set({ ...facts, status: same && row.status !== 'cancelled' ? row.status : 'new' }).where(eq(outsideReservations.id, row.id))
      }
    }
    if (left.size > 0) await tx.update(outsideReservations).set({ status: 'cancelled' }).where(inArray(outsideReservations.id, [...left.values()].map((row) => row.id)))
    return true
  })
}

async function readBookings(access: ChannexAccess, accounts: Map<string, ChannelAccountRow>): Promise<void> {
  const { data } = await channex<Many<Revision>>(access, 'GET', '/booking_revisions/feed?order[inserted_at]=asc&pagination[page]=1&pagination[limit]=100')
  const stuck = new Set<string>()
  const held = new Set<string>()
  for (const { id, attributes } of data) {
    const account = accounts.get(attributes.property_id)
    const bookingId = attributes.booking_id ?? id
    // Another program may use the same Channex account: what is not ours stays for it.
    if (!account || held.has(bookingId)) continue
    if (!(await storeRevision(attributes, bookingId, account, null))) {
      // A later change of the same booking must not overtake this one.
      held.add(bookingId)
      stuck.add(account.partnerId)
      continue
    }
    // Only once it is saved: Channex forgets the guest's name and number after this.
    await channex(access, 'POST', `/booking_revisions/${id}/ack`)
  }
  if (stuck.size > 0) await db.update(channelAccounts).set({ problem: 'room' }).where(inArray(channelAccounts.partnerId, [...stuck]))
  const fine = [...accounts.values()].filter((one) => one.problem === 'room' && !stuck.has(one.partnerId)).map((one) => one.partnerId)
  if (fine.length > 0) await db.update(channelAccounts).set({ problem: null }).where(and(inArray(channelAccounts.partnerId, fine), eq(channelAccounts.problem, 'room')))
}

/** Airbnb guests who ask first. Newest first, and none is older than two days. */
async function readRequests(access: ChannexAccess, accounts: Map<string, ChannelAccountRow>): Promise<void> {
  const { data } = await channex<Many<FeedEvent>>(access, 'GET', '/live_feed?filter[event]=reservation_request&pagination[page]=1&pagination[limit]=100')
  for (const { id, attributes } of data) {
    const account = accounts.get(attributes.property_id)
    const asked = utc(attributes.inserted_at)
    const wish = attributes.payload?.bms
    if (!account || !wish || Date.now() - asked.getTime() > 2 * ANSWER_MS) continue
    if (!attributes.payload?.resolved) {
      const [known] = await db.select({ id: outsideReservations.id }).from(outsideReservations).where(eq(outsideReservations.remoteId, id)).limit(1)
      if (!known && Date.now() - asked.getTime() < ANSWER_MS) await storeRevision({ ...wish, ota_name: 'Airbnb', status: 'new' }, id, account, asked)
      continue
    }
    // Answered here or on Airbnb. A yes holds the nights until the guest has paid.
    const yes = attributes.payload.resolution === 'accepted'
    await db.update(outsideReservations).set({ status: yes ? 'confirmed' : 'cancelled' }).where(and(eq(outsideReservations.remoteId, id), isNotNull(outsideReservations.asked), ne(outsideReservations.status, 'cancelled')))
  }
  const now = Date.now()
  await db
    .update(outsideReservations)
    .set({ status: 'cancelled' })
    .where(
      and(
        isNotNull(outsideReservations.asked),
        or(and(eq(outsideReservations.status, 'new'), lt(outsideReservations.asked, new Date(now - ANSWER_MS))), and(eq(outsideReservations.status, 'confirmed'), lt(outsideReservations.asked, new Date(now - 3 * ANSWER_MS)))),
      ),
    )
}

let pulling: Promise<void> | null = null
let pulledAt = 0
/** Every partner's news in one go. `maxAgeMs`: not when it was just read. */
export function pullReservations(maxAgeMs: number): Promise<void> {
  if (pulling) return pulling
  if (Date.now() - pulledAt < maxAgeMs) return Promise.resolve()
  pulling = (async () => {
    const access = await channexAccess()
    if (!access) return
    const rows = await db.select().from(channelAccounts).where(eq(channelAccounts.server, access.server))
    if (rows.length === 0) return
    const accounts = new Map(rows.map((row) => [row.propertyId, row]))
    await readBookings(access, accounts)
    if (rows.some((row) => row.sites.airbnb?.active)) await readRequests(access, accounts)
    pulledAt = Date.now()
    markChanged()
  })().finally(() => {
    pulling = null
  })
  return pulling
}

/** His yes or no to an Airbnb guest. It is final there. */
export async function answerGuest(partnerId: string, reservationId: string, accept: boolean, reason?: string): Promise<void> {
  const access = await accessOrStop()
  const [row] = await db.select().from(outsideReservations).where(and(eq(outsideReservations.id, reservationId), eq(outsideReservations.partnerId, partnerId))).limit(1)
  if (!row?.remoteId || !row.asked || row.status !== 'new') throw httpError(409, 'Conflict', 'This request no longer waits for an answer.')
  if (accept) {
    const [service] = await db.select().from(services).where(eq(services.id, row.serviceId)).limit(1)
    const load = service && (await stayLoads([service], row.startDate, row.endDate)).get(service.id)
    const nights = load ? [row.startDate, ...load.taken.map((one) => one.from)].filter((night) => night >= row.startDate && night < row.endDate) : []
    if (nights.some((night) => isOverbooked(load!, night))) throw httpError(409, 'Conflict', 'No room is left on these dates. They are already booked on Safar, Airbnb or Booking.com.')
  }
  const answer = await orExplain(channex<One<FeedEvent>>(access, 'POST', `/live_feed/${row.remoteId}/resolve`, { resolution: accept ? { accept: true } : { accept: false, reason: reason ?? 'not_a_good_fit' } }), 'Airbnb did not take this answer. Answer on Airbnb.')
  // Already answered on Airbnb: that answer counts.
  const said = answer.data.attributes.payload?.resolution
  const yes = typeof said === 'string' ? said === 'accepted' : accept
  await db.update(outsideReservations).set({ status: yes ? 'confirmed' : 'cancelled' }).where(eq(outsideReservations.remoteId, row.remoteId))
  markChanged()
}

/* ---------- The clock ---------- */

let changed = true
/** Something was booked, closed or repriced: what the sites show is compared within seconds. */
export function markChanged(): void {
  changed = true
}

export async function pushChanges(log?: FastifyBaseLogger): Promise<void> {
  const access = await channexAccess()
  if (!access) return
  const accounts = await db.select().from(channelAccounts).where(eq(channelAccounts.server, access.server))
  for (const account of accounts.filter((one) => Object.keys(one.sites).length > 0)) {
    await inTurn(account.partnerId, () => pushAccount(account, access)).catch((error) => {
      log?.error(error, 'Free nights and prices did not reach Airbnb or Booking.com')
      if (!(error instanceof ChannexError)) throw error
    })
  }
}

/** At most one message of each kind per house in this time: Channex takes ten a minute. */
const PUSH_MS = 8_000
const PULL_MS = 60_000
export function startDirectSync(log: FastifyBaseLogger): void {
  let busy = false
  let retryAt = 0
  setInterval(() => {
    if (busy || (!changed && Date.now() < retryAt)) return
    busy = true
    changed = false
    // Once a minute at least: a new day to sell, or something that did not leave the last time.
    retryAt = Date.now() + PULL_MS
    void pushChanges(log)
      .catch((error) => log.error(error, 'Airbnb and Booking.com were not updated'))
      .finally(() => {
        busy = false
      })
  }, PUSH_MS).unref?.()
  const pull = () => void pullReservations(0).catch((error) => log.error(error, 'The reservations of Airbnb and Booking.com were not read'))
  pull()
  setInterval(pull, PULL_MS).unref?.()
}
