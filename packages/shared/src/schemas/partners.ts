import { z } from 'zod'
import { CURRENCIES } from '../currency.js'
import { SEASONS, UNITS } from '../types.js'
import { INTERESTS, LEVELS, STAY_KINDS } from '../interests.js'
import { partnerPhotoSchema } from '../characteristics.js'
import { ALL_PARTNER_KINDS, partnerDetailsSchema, serviceDetailsSchema } from '../modules.js'
import { serviceTypeSchema } from './catalog.js'
import { mediaUploadSchema } from './hero.js'
import { intlPhoneSchema } from './phone.js'

export const partnerProfileSchema = z.object({
  name: z.string().trim().min(2).max(200),
  type: serviceTypeSchema,
  // Chosen once, like the type: the API refuses a change afterwards.
  kind: z.enum(ALL_PARTNER_KINDS).nullish(),
  city: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(1).max(60),
  whatsapp: z.string().trim().min(1).max(60),
  notes: z.string().trim().max(2000).nullish(),
  // Hours the partner aims to answer within. The column defaults to 24.
  responseTargetHours: z.number().int().min(1).max(168).optional(),
  /** What a new service of this partner is tagged with before anyone changes it. */
  defaultInterests: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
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
  /** What `priceCents` is written in. The prices inside `details` are in euros; `details.quote` has his own. */
  currency: z.enum(CURRENCIES).default('EUR'),
  unit: z.enum(UNITS),
  capacity: z.number().int().positive(),
  minNights: z.number().int().min(1).default(1),
  season: z.enum(SEASONS).default('all'),
  active: z.boolean().default(true),
  // No defaults here: a partial update must leave these untouched when they are not sent.
  location: z.string().trim().max(200).nullish(),
  lat: z.number().min(-90).max(90).nullish(),
  lon: z.number().min(-180).max(180).nullish(),
  // Checked against the interests table when it is written, so a key added in the admin is accepted.
  interests: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  stayKind: z.enum(STAY_KINDS).nullish(),
  level: z.enum(LEVELS).nullish(),
  details: serviceDetailsSchema.nullish(),
  /** His own photo of it: one he uploaded, or its address on the web. */
  imageUrl: z.union([partnerPhotoSchema, z.string().trim().url().max(500).startsWith('https://')]).nullish(),
})

export const acceptItemSchema = z.object({
  confirmedPriceCents: z.number().int().positive(),
  message: z.string().trim().max(1000).nullish(),
})

/** The traveller's answer to another price. The price he read comes back with it, so a newer one is never accepted by mistake. */
export const priceAnswerSchema = z.object({
  accept: z.boolean(),
  priceCents: z.number().int().positive(),
  /** When the proposal he read was made. */
  offeredAt: z.string().datetime().optional(),
})

export const declineItemSchema = z.object({
  reason: z.string().trim().min(1).max(500),
})

/** A partner who can take the booking, but not exactly like this: the whole price, and what else is different. */
export const changeItemSchema = z.object({
  priceCents: z.number().int().positive().max(100_000_000),
  dayIndex: z.number().int().min(0).max(90).nullish(),
  serviceId: z.string().uuid().nullish(),
  message: z.string().trim().max(300).nullish(),
})
export type ChangeItemInput = z.infer<typeof changeItemSchema>

/** His answers from the page behind the WhatsApp link, all at once: the traveller hears about them once. */
export const requestAnswersSchema = z.object({
  answers: z
    .array(
      z.discriminatedUnion('answer', [
        z.object({ itemId: z.string().uuid(), answer: z.literal('accept') }),
        z.object({ itemId: z.string().uuid(), answer: z.literal('decline'), reason: declineItemSchema.shape.reason }),
        z.object({ itemId: z.string().uuid(), answer: z.literal('change'), ...changeItemSchema.shape }),
      ]),
    )
    .min(1)
    .max(60),
})
/** One confirmed booking he takes back. */
export const cancelConfirmedSchema = z.object({ itemId: z.string().uuid() })
export type RequestAnswer = z.infer<typeof requestAnswersSchema>['answers'][number]

/** Language of the message with the link to his account. */
const applicantLocale = z.enum(['en', 'fr', 'ar', 'es']).default('fr')

/**
 * Public "Become a partner" application, from the landing page and from the partner sign-up.
 * The answer is a link on his WhatsApp, where he chooses his password: his number is proved by
 * opening it. Nothing is offered to travellers before an admin has approved the business.
 */
export const partnerApplicationSchema = z.object({
  name: z.string().trim().min(2).max(200),
  type: serviceTypeSchema,
  kind: z.enum(ALL_PARTNER_KINDS).optional(),
  // Photos need an account, and how far the first sign-in is belongs to the server.
  details: partnerDetailsSchema.omit({ photos: true, setup: true }).optional(),
  city: z.string().trim().min(1).max(120),
  phone: intlPhoneSchema,
  // He signs in with it.
  email: z.string().trim().toLowerCase().email().max(255),
  notes: z.string().trim().max(2000).optional(),
  locale: applicantLocale,
  /** Given back by a first try: the same application is corrected instead of written twice. */
  ticket: z.string().max(200).optional(),
})

/** The link once more, for the application this ticket belongs to. */
export const applicationLinkSchema = z.object({ ticket: z.string().max(200), locale: applicantLocale })

export type PartnerProfileInput = z.infer<typeof partnerProfileSchema>
export type PartnerApplicationInput = z.infer<typeof partnerApplicationSchema>
export type ServiceInput = z.infer<typeof serviceInputSchema>
export type PartnerItemsQuery = z.infer<typeof partnerItemsQuerySchema>

/** One photo of a partner, compressed in his browser. */
export const partnerMediaSchema = mediaUploadSchema.pick({ dataUrl: true })
