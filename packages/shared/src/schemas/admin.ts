import { z } from 'zod'
import { PLAN_STATUSES, SERVICE_TYPES } from '../types.js'
import { PASSWORD_MIN_LENGTH } from './auth.js'
import { partnerProfileSchema } from './partners.js'

export const createPartnerSchema = partnerProfileSchema.extend({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(PASSWORD_MIN_LENGTH).max(128),
})

/**
 * A partner company without an account. The account is created later by
 * accepting an invite that links to this company.
 */
export const createPartnerCompanySchema = partnerProfileSchema
export const updatePartnerSchema = partnerProfileSchema.partial().extend({
  active: z.boolean().optional(),
})

export const dispatchSchema = z.object({
  partnerIds: z.array(z.string().uuid()).min(1),
})

export const adminPlansQuerySchema = z.object({
  status: z.enum(PLAN_STATUSES).optional(),
  city: z.string().trim().min(1).max(120).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').optional(),
})

export const adminServicesQuerySchema = z.object({
  city: z.string().trim().min(1).max(120).optional(),
  type: z.enum(SERVICE_TYPES).optional(),
  active: z.enum(['true', 'false']).optional(),
})

export type CreatePartnerInput = z.infer<typeof createPartnerSchema>
export type CreatePartnerCompanyInput = z.infer<typeof createPartnerCompanySchema>
export type UpdatePartnerInput = z.infer<typeof updatePartnerSchema>
export type AdminPlansQuery = z.infer<typeof adminPlansQuerySchema>
export type AdminServicesQuery = z.infer<typeof adminServicesQuerySchema>
