import { z } from 'zod'
import { SERVICE_TYPES } from '../types.js'

export const serviceTypeSchema = z.enum(SERVICE_TYPES)

export const servicesQuerySchema = z.object({
  city: z.string().trim().min(1).optional(),
  type: serviceTypeSchema.optional(),
  people: z.coerce.number().int().min(1).optional(),
  // With a date: only what is free on every one of these nights.
  nights: z.coerce.number().int().min(0).max(60).default(0),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').optional(),
})

export type ServicesQuery = z.infer<typeof servicesQuerySchema>
