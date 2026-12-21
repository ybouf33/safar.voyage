import { z } from 'zod'
import { SERVICE_TYPES } from '../types.js'

export const serviceTypeSchema = z.enum(SERVICE_TYPES)

export const servicesQuerySchema = z.object({
  city: z.string().trim().min(1).optional(),
  type: serviceTypeSchema.optional(),
  people: z.coerce.number().int().min(1).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').optional(),
})

export type ServicesQuery = z.infer<typeof servicesQuerySchema>
