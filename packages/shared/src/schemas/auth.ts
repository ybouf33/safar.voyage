import { z } from 'zod'
import { ROLES } from '../types.js'
import { intlPhoneSchema } from './phone.js'

export const PASSWORD_MIN_LENGTH = 10

const passwordSchema = z.string().min(PASSWORD_MIN_LENGTH).max(128)
const tokenSchema = z.string().min(16).max(256)
const emailSchema = z.string().trim().toLowerCase().email()

/** Step 1 of sign-up: ask for a WhatsApp code on this number. */
export const phoneCodeRequestSchema = z.object({
  phone: intlPhoneSchema,
  /** Checked first so a taken email is reported before a code is sent. */
  email: emailSchema.optional(),
  locale: z.enum(['en', 'fr', 'ar', 'es']).optional(),
})

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  name: z.string().trim().min(2).max(120),
  /** Step 2: the number and the 6-digit code received on WhatsApp. The code is only
   *  optional when the API cannot send WhatsApp messages at all (it enforces that). */
  phone: intlPhoneSchema,
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code.').optional(),
  /** Language of the welcome message. */
  locale: z.enum(['en', 'fr', 'ar', 'es']).optional(),
})

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
})

const siteLocale = z.enum(['en', 'fr', 'ar', 'es']).optional()
const codeSchema = z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code.')

export const forgotPasswordSchema = z.object({
  email: emailSchema,
  /** Language of the WhatsApp message with the code. */
  locale: siteLocale,
})

/** The code from WhatsApp is exchanged for the token that `resetPasswordSchema` asks for. */
export const resetCodeSchema = z.object({ email: emailSchema, code: codeSchema })

export const resetPasswordSchema = z.object({
  token: tokenSchema,
  password: passwordSchema,
  /** Language of the message that tells him about the change. */
  locale: siteLocale,
})

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: passwordSchema,
})

export const acceptInviteSchema = z.object({
  token: tokenSchema,
  name: z.string().trim().min(2).max(120),
  password: passwordSchema,
})

/** What an invite link opens, before it is used. In the body, so the token stays out of the logs. */
export const lookInviteSchema = acceptInviteSchema.pick({ token: true })

// Partner and admin accounts are created by invite only: a partner gets his link on WhatsApp when he
// applies, or from an admin. Travellers self-register.
export const inviteCreateSchema = z.object({
  email: emailSchema,
  role: z.enum(['partner', 'admin']),
  partnerId: z.string().uuid().optional(),
})

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().max(40).optional(),
  })
  .refine((value) => value.name !== undefined || value.phone !== undefined, {
    message: 'At least one field must be provided',
  })

export const roleSchema = z.enum(ROLES)

export type RegisterInput = z.infer<typeof registerSchema>
export type PhoneCodeRequestInput = z.infer<typeof phoneCodeRequestSchema>
export type LoginInput = z.infer<typeof loginSchema>
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>
export type AcceptInviteInput = z.infer<typeof acceptInviteSchema>
export type InviteCreateInput = z.infer<typeof inviteCreateSchema>
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>
