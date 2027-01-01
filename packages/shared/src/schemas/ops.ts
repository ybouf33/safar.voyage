import { z } from 'zod'
import type { Role } from '../types.js'

/** Browser settings that follow the account; the names are the localStorage keys the web app uses. */
export const PREF_KEYS = [
  'safar-locale',
  'safar-currency',
  'safar-admin-theme',
  'safar-admin-notif-seen',
  'safar-admin-notif-dismissed',
  'safar-wa-read',
  'safar-me-notif-seen',
  /** JSON map of trip id to the time its conversation was last read. */
  'safar-me-msg-seen',
] as const
export type PrefKey = (typeof PREF_KEYS)[number]
export type Prefs = Partial<Record<PrefKey, string>>
export const prefsSchema = z.partialRecord(z.enum(PREF_KEYS), z.string().max(120_000))

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')

export const messageInputSchema = z.object({ body: z.string().trim().min(1).max(2000) })
export const reviewInputSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).default(''),
})
export const reviewReplySchema = z.object({ reply: z.string().trim().min(1).max(1000) })
export const partnerBlockSchema = z
  .object({
    /** Null closes every service of the partner. */
    serviceId: z.string().uuid().nullish(),
    startDate: isoDate,
    endDate: isoDate,
    note: z.string().trim().max(200).default(''),
  })
  .refine((value) => value.endDate >= value.startDate, { message: 'The last day must be after the first day.' })
export const adminPlanUpdateSchema = z.object({
  adminNotes: z.string().trim().max(4000).optional(),
  cancel: z.literal(true).optional(),
  travellerName: z.string().trim().min(2).max(120).optional(),
  travellerContact: z.string().trim().min(3).max(255).optional(),
  whatsapp: z.string().trim().max(40).nullable().optional(),
})
/** Roles are not here on purpose: partner and admin accounts are created by invite only. */
export const adminUserUpdateSchema = z
  .object({
    active: z.boolean(),
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().toLowerCase().email().max(255),
    phone: z.string().trim().max(40).nullable(),
  })
  .partial()

export type TripMessageDto = {
  id: string
  planId: string
  author: 'traveller' | 'admin'
  authorName: string
  body: string
  createdAt: string
}
export type AdminTripMessageDto = TripMessageDto & { city: string }

/** Something that happened to a traveller's trip: a partner answer, a message from Safar, or a step of the trip itself. */
export type TravellerNoteDto = {
  id: string
  planId: string
  city: string
  kind: 'accepted' | 'declined' | 'expired' | 'price' | 'change' | 'message' | 'replacement' | 'created' | 'updated' | 'sent' | 'cancelled'
  /** The booking it is about, or null when it is about the whole trip. */
  itemId: string | null
  title: string
  detail: string
  at: string
}

export type ReviewDto = {
  id: string
  planItemId: string
  serviceTitle: string
  partnerName: string
  travellerName: string
  city: string
  rating: number
  comment: string
  reply: string | null
  createdAt: string
}

export type PartnerBlockDto = {
  id: string
  serviceId: string | null
  serviceTitle: string | null
  startDate: string
  endDate: string
  note: string
}

export type AdminUserDto = {
  id: string
  email: string
  name: string
  phone: string | null
  role: Role
  active: boolean
  tripsCount: number
  createdAt: string
  lastLoginAt: string | null
}
