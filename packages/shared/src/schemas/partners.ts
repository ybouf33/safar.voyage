import { z } from 'zod'
import { SEASONS, UNITS } from '../types.js'
import { INTERESTS, LEVELS, STAY_KINDS } from '../interests.js'
import { serviceTypeSchema } from './catalog.js'

export const partnerProfileSchema = z.object({
  name: z.string().trim().min(2).max(200),
  type: serviceTypeSchema,
  city: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(1).max(60),
  whatsapp: z.string().trim().min(1).max(60),
  notes: z.string().trim().max(2000).nullish(),
  // Hours the partner aims to answer within. The column defaults to 24.
  responseTargetHours: z.number().int().min(1).max(168).optional(),
})

export const partnerItemsQuerySchema = z.object({
  status: z.enum(['proposed', 'sent', 'accepted', 'declined', 'expired']).optional(),
})

export const serviceInputSchema = z.object({
  type: serviceTypeSchema,
  title: z.string().trim().min(2).max(200),
  city: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).nullish(),
  priceCents: z.number().int().positive(),
  currency: z.string().trim().length(3).default('EUR'),
  unit: z.enum(UNITS),
  capacity: z.number().int().positive(),
  minNights: z.number().int().min(1).default(1),
  season: z.enum(SEASONS).default('all'),
  active: z.boolean().default(true),
  // No defaults here: a partial update must leave these untouched when they are not sent.
  location: z.string().trim().max(200).nullish(),
  lat: z.number().min(-90).max(90).nullish(),
  lon: z.number().min(-180).max(180).nullish(),
  interests: z.array(z.enum(INTERESTS)).max(INTERESTS.length).optional(),
  stayKind: z.enum(STAY_KINDS).nullish(),
  level: z.enum(LEVELS).nullish(),
})

export const acceptItemSchema = z.object({
  confirmedPriceCents: z.number().int().positive(),
  message: z.string().trim().max(1000).nullish(),
})

export const declineItemSchema = z.object({
  reason: z.string().trim().min(1).max(500),
})

// Public "Become a partner" application. No account is created: an admin reviews it first.
export const partnerApplicationSchema = z.object({
  name: z.string().trim().min(2).max(200),
  type: serviceTypeSchema,
  city: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(5).max(60),
  whatsapp: z.string().trim().max(60).optional(),
  email: z.email().max(255).optional(),
  notes: z.string().trim().max(2000).optional(),
})

export type PartnerProfileInput = z.infer<typeof partnerProfileSchema>
export type PartnerApplicationInput = z.infer<typeof partnerApplicationSchema>
export type ServiceInput = z.infer<typeof serviceInputSchema>
export type PartnerItemsQuery = z.infer<typeof partnerItemsQuerySchema>
