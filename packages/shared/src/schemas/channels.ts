import { z } from 'zod'

/** The sites a partner may also sell a room on, read through their calendar links. */
export const OUTSIDE_CHANNELS = ['airbnb', 'booking'] as const
export type OutsideChannel = (typeof OUTSIDE_CHANNELS)[number]
/** `unsure`: Booking.com writes the same words for a reservation and for dates the host closed. */
export type OutsideKind = 'reservation' | 'closed' | 'unsure'
export type ChannelError = 'unreachable' | 'refused' | 'not_calendar'

const AIRBNB_HOST = /^(www\.)?airbnb\.([a-z]{2,3}|com?\.[a-z]{2})$/
/** The site a calendar link belongs to, or null when it is not one Safar may read. */
export function channelOfUrl(value: string): OutsideChannel | null {
  let url: URL
  try {
    url = new URL(value.trim())
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.port || url.username || url.password) return null
  const host = url.hostname.toLowerCase()
  if (AIRBNB_HOST.test(host)) return url.pathname.includes('/ical/') ? 'airbnb' : null
  if (host.endsWith('.booking.com')) return /ical/i.test(host + url.pathname) ? 'booking' : null
  return null
}

export const channelLinkSchema = z.object({
  serviceId: z.string().uuid(),
  url: z.string().trim().max(700).refine((value) => channelOfUrl(value) !== null, { message: 'Paste the calendar link of Airbnb or Booking.com.' }),
})
const optionalText = (max: number) => z.string().trim().max(max).nullish().transform((value) => value || null)
export const outsideReservationSchema = z.object({
  status: z.enum(['new', 'confirmed', 'ignored']),
  guestName: optionalText(120),
  guestPhone: optionalText(60),
  people: z.number().int().min(1).max(50).nullish().transform((value) => value ?? null),
  note: optionalText(300),
})

/** Testing and live are two separate Channex servers, each with its own account and keys. */
export const CHANNEX_SERVERS = ['staging', 'live'] as const
export type ChannexServer = (typeof CHANNEX_SERVERS)[number]
export const channexKeySchema = z.object({
  server: z.enum(CHANNEX_SERVERS),
  key: z.string().trim().min(12).max(200).regex(/^[\x21-\x7e]+$/, { message: 'That does not look like a Channex API key.' }),
})
/** The key itself never leaves the server. */
export type ChannexStateDto = {
  configured: boolean
  masked: string
  source: 'database' | 'environment' | 'none'
  server: ChannexServer
  /** What Channex answered just now. Null without a key. */
  check: 'ok' | 'refused' | 'unreachable' | null
  /** Partners with Airbnb or Booking.com connected. */
  partners: number
  /** The last call Channex refused, to find out what is wrong. */
  problem: { at: string; call: string; text: string } | null
}

/** Which room of Safar each room of the other site is. */
export const directRoomsSchema = z.object({
  hotelId: z.string().trim().regex(/^\d{3,15}$/, { message: 'The hotel number only has digits.' }).optional(),
  pairs: z.array(z.object({ roomId: z.string().min(1).max(80), serviceId: z.string().uuid() })).min(1, { message: 'Choose at least one room.' }).max(60),
})
export const directHotelSchema = z.object({ hotelId: z.string().trim().regex(/^\d{3,15}$/, { message: 'The hotel number only has digits.' }) })
export const DECLINE_REASONS = ['dates_not_available', 'not_a_good_fit', 'waiting_for_better_reservation', 'not_comfortable'] as const
export const outsideAnswerSchema = z.object({ accept: z.boolean(), reason: z.enum(DECLINE_REASONS).optional() })

export type DirectRoomDto = { id: string; title: string }
export type DirectSiteDto = {
  channel: OutsideChannel
  /** `rooms`: he logged in and still has to say which room is which. */
  state: 'off' | 'rooms' | 'on'
  /** The Safar rooms sold there. */
  rooms: string[]
}
export type DirectDto = {
  sites: DirectSiteDto[]
  syncedAt: string | null
  /** `room`: a reservation came for a room that is not matched. `sending`: prices or dates did not leave. */
  problem: 'room' | 'sending' | null
}

export type ChannelLinkDto = {
  id: string
  serviceId: string
  serviceTitle: string
  channel: OutsideChannel
  /** The link the partner pastes on that site, so that it closes what Safar sold. */
  feedUrl: string
  /** When that site last read it. Null: never, so it does not know Safar's bookings yet. */
  feedReadAt: string | null
  syncedAt: string | null
  error: ChannelError | null
}
export type OutsideReservationDto = {
  id: string
  serviceId: string
  serviceTitle: string
  channel: OutsideChannel
  kind: OutsideKind
  status: 'new' | 'confirmed' | 'ignored' | 'cancelled'
  startDate: string
  /** The morning he leaves. */
  endDate: string
  guestName: string | null
  guestPhone: string | null
  people: number | null
  note: string | null
  phoneEnd: string | null
  pageUrl: string | null
  /** A guest of Airbnb who waits for a yes or a no, until this moment. */
  answerBy: string | null
  /** More guests than rooms on one of these nights. */
  conflict: boolean
}
export type PartnerChannelsDto = {
  /** The connection with a login. Null while the Safar team has not set it up. */
  direct: DirectDto | null
  links: ChannelLinkDto[]
  reservations: OutsideReservationDto[]
  /** False while this Safar has no address on the internet that the other sites could read. */
  feedReady: boolean
}
