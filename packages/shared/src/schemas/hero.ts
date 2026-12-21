import { z } from 'zod'

/**
 * Image reference for a hero slide: a file uploaded through the admin media endpoint
 * (`/media/hero/...`), a bundled media photo (`/media/destinations/...`) or a full https URL.
 */
const imageRef = z
  .string()
  .trim()
  .min(1, 'An image is required')
  .max(500)
  .refine((value) => value.startsWith('/media/') || /^https?:\/\//i.test(value), {
    message: 'Use an uploaded image or a full https:// URL',
  })

/** Optional arrow target: a site path (/start), an anchor (#destinations) or a full URL. */
const linkRef = z
  .string()
  .trim()
  .max(500)
  .refine(
    (value) =>
      value === '' || value.startsWith('/') || value.startsWith('#') || /^https?:\/\//i.test(value),
    { message: 'Use a path like /start, an anchor like #destinations or a full https:// link' },
  )

export const heroSlideInputSchema = z.object({
  /** Optional client-generated id so the slide's upload folder already matches the row. */
  id: z.string().uuid().optional(),
  title: z.string().trim().min(1, 'A title is required').max(120),
  description: z.string().trim().max(240).default(''),
  backdropUrl: imageRef,
  cardUrl: imageRef,
  linkUrl: linkRef.default(''),
  /** Center of the square card crop, in percent (0-100) of the image width and height. */
  cardFocusX: z.coerce.number().int().min(0).max(100).default(50),
  cardFocusY: z.coerce.number().int().min(0).max(100).default(50),
  /**
   * Side of the square card crop as a percent (1-100) of the image height.
   * The cropped square fills the card height; the portrait card shows the
   * middle vertical strip of it, so 60 is a moderately tight crop.
   */
  cardCropSize: z.coerce.number().int().min(1).max(100).default(60),
  /** Created city this slide is linked to; null for a custom slide. */
  cityId: z.string().uuid().nullable().default(null),
  active: z.boolean().default(true),
})

export const heroSlideUpdateSchema = z
  .object({
    title: z.string().trim().min(1, 'A title is required').max(120).optional(),
    description: z.string().trim().max(240).optional(),
    backdropUrl: imageRef.optional(),
    cardUrl: imageRef.optional(),
    linkUrl: linkRef.optional(),
    cardFocusX: z.coerce.number().int().min(0).max(100).optional(),
    cardFocusY: z.coerce.number().int().min(0).max(100).optional(),
    cardCropSize: z.coerce.number().int().min(1).max(100).optional(),
    cityId: z.string().uuid().nullable().optional(),
    active: z.boolean().optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'At least one field must be provided',
  })

export const heroSlideOrderSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(60),
})

/**
 * Admin image upload: the browser compresses the file and sends it as a data URL.
 *
 * `slideId` and `slideSlug` place the file in its own folder
 * (`storage/media/hero/<slug>-<id>/`) so each slide keeps its card image and
 * its slider image side by side. `kind` names the file inside that folder.
 */
export const mediaUploadSchema = z.object({
  dataUrl: z
    .string()
    .min(32)
    .max(12 * 1024 * 1024)
    .regex(
      /^data:image\/(jpeg|png|webp|avif);base64,[A-Za-z0-9+/=]+$/,
      'Upload a JPEG, PNG, WebP or AVIF image',
    ),
  slideId: z.string().uuid().optional(),
  slideSlug: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase words separated by dashes')
    .optional(),
  kind: z.enum(['card', 'slider']).default('card'),
})

export type HeroSlideInput = z.infer<typeof heroSlideInputSchema>
export type HeroSlideUpdateInput = z.infer<typeof heroSlideUpdateSchema>
export type HeroSlideOrderInput = z.infer<typeof heroSlideOrderSchema>
export type MediaUploadInput = z.infer<typeof mediaUploadSchema>
