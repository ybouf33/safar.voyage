import { z } from 'zod'
import type { RentalStatus } from '../modules.js'
import type { ItemStatus, PlanStatus, ServiceType } from '../types.js'
import type { PartnerBlockDto, ReviewDto } from './ops.js'
import { serviceInputSchema } from './partners.js'

/* The admin's own tools: bookings, conversations, money, the WhatsApp queue, the log. */

/** What an admin can do to one booking. Accept and decline are said for the partner, after a phone call for instance. */
export const bookingActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('send') }),
  z.object({ action: z.literal('remind') }),
  z.object({ action: z.literal('replace') }),
  /** Another price than the one the traveller read is only an offer, as when the partner asks for it. */
  z.object({ action: z.literal('accept'), priceCents: z.number().int().positive().max(100_000_000) }),
  z.object({ action: z.literal('decline'), reason: z.string().trim().min(2).max(500) }),
])
export type BookingAction = z.infer<typeof bookingActionSchema>

export const adminServiceSchema = serviceInputSchema.extend({ partnerId: z.string().uuid() })

export type AdminBookingDto = {
  id: string
  planId: string
  status: ItemStatus
  planStatus: PlanStatus
  serviceId: string
  title: string
  type: ServiceType
  unit: string
  quantity: number
  /** The day it is used, YYYY-MM-DD. */
  day: string
  proposedTotalCents: number | null
  confirmedPriceCents: number | null
  offeredPriceCents: number | null
  /** The other day and the other offer he proposes with it, when they change. */
  offeredDay: string | null
  offeredTitle: string | null
  offerNote: string | null
  declineReason: string | null
  sentAt: string | null
  answeredAt: string | null
  partnerId: string
  partnerName: string
  partnerWhatsapp: string
  travellerName: string
  travellerWhatsapp: string | null
  city: string
  startDate: string
  nights: number
  people: number
}

export type AdminActivityDto = {
  id: string
  /** `trip`: a step of a trip. `admin`: something an admin did here. */
  source: 'trip' | 'admin'
  /** The name of the step, or "PATCH /partners/:id". */
  type: string
  who: string
  /** What it was about: a traveller, a company, an account. */
  about: string | null
  planId: string | null
  at: string
}

export type AdminDeskDto = {
  todo: {
    partners: number
    toSend: number
    waiting: number
    late: number
    offers: number
    unanswered: number
    failed: number
    queued: number
  }
  whatsapp: 'disconnected' | 'connecting' | 'qr_ready' | 'connected' | 'error'
  requests7: number
  requestsBefore: number
  /** Twelve months, this one last. Money counts in the month the partner said yes. */
  months: { month: string; requests: number; confirmedCents: number }[]
  states: Record<ItemStatus | 'offered', number>
  arrivals: { planId: string; travellerName: string; city: string; startDate: string; nights: number; people: number; status: PlanStatus }[]
  activity: AdminActivityDto[]
}

export type AdminThreadDto = {
  planId: string
  travellerName: string
  city: string
  startDate: string
  lastBody: string
  lastAuthor: 'traveller' | 'admin'
  lastAt: string
  count: number
}

export type AdminRentalDto = {
  id: string
  partnerId: string
  partnerName: string
  city: string
  car: string
  clientName: string
  clientPhone: string | null
  startAt: string
  endAt: string
  status: RentalStatus
  totalCents: number
  depositCents: number
  depositBack: boolean
}

export type AdminFinanceDto = {
  year: number
  years: number[]
  feeRate: number
  months: { month: string; bookings: number; confirmedCents: number; feeCents: number }[]
  partners: { partnerId: string; name: string; type: ServiceType; city: string; bookings: number; confirmedCents: number; feeCents: number }[]
}

export type AdminQueueDto = {
  id: string
  toNumber: string
  message: string
  kind: 'test' | 'partner' | 'client'
  status: 'pending' | 'sending' | 'sent' | 'failed'
  attempts: number
  notBefore: string
  error: string | null
  planId: string | null
  partnerName: string | null
  createdAt: string
  sentAt: string | null
}

export type AdminPartnerFileDto = {
  account: { id: string; email: string; active: boolean; lastLoginAt: string | null } | null
  bookings: AdminBookingDto[]
  blocks: PartnerBlockDto[]
  reviews: ReviewDto[]
  /** Average time he takes to answer, null before his first answer. */
  answerHours: number | null
}

export type AdminSystemDto = {
  startedAt: string
  node: string
  databaseMs: number
  websiteUrl: string
  /** False while links in WhatsApp messages only open on this computer or network. */
  websitePublic: boolean
  whatsapp: AdminDeskDto['whatsapp']
  whatsappNumber: string | null
  queue: { pending: number; failed: number; sentToday: number }
  placesKey: boolean
  counts: Record<'travellers' | 'partners' | 'admins' | 'businesses' | 'services' | 'trips' | 'bookings' | 'reviews' | 'sessions', number>
}
