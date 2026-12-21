import { z } from 'zod'

export const citySlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and dashes')

/** Category key (slug) of a category created in admin. */
const categoryRef = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and dashes')

const cityFields = {
  slug: citySlugSchema.optional(),
  name: z.string().trim().min(2).max(120),
  tagline: z.string().trim().max(160),
  category: categoryRef,
  image: z.string().trim().max(500),
  focus: z.string().trim().max(40),
  rating: z.number().min(0).max(5),
  reviews: z.string().trim().max(40),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  description: z.string().trim().max(4000),
  active: z.boolean(),
  /** Coming soon cities are listed with a "coming soon" badge and cannot be booked yet. */
  comingSoon: z.boolean(),
}

export const cityInputSchema = z.object({
  slug: cityFields.slug,
  name: cityFields.name,
  tagline: cityFields.tagline.default(''),
  category: cityFields.category.default('cities'),
  image: cityFields.image.default(''),
  focus: cityFields.focus.default('50% 50%'),
  rating: cityFields.rating.default(0),
  reviews: cityFields.reviews.default(''),
  lat: cityFields.lat.default(0),
  lon: cityFields.lon.default(0),
  description: cityFields.description.default(''),
  active: cityFields.active.default(true),
  comingSoon: cityFields.comingSoon.default(false),
})

export const cityUpdateSchema = z.object({
  slug: cityFields.slug,
  name: cityFields.name.optional(),
  tagline: cityFields.tagline.optional(),
  category: cityFields.category.optional(),
  image: cityFields.image.optional(),
  focus: cityFields.focus.optional(),
  rating: cityFields.rating.optional(),
  reviews: cityFields.reviews.optional(),
  lat: cityFields.lat.optional(),
  lon: cityFields.lon.optional(),
  description: cityFields.description.optional(),
  active: cityFields.active.optional(),
  comingSoon: cityFields.comingSoon.optional(),
})

export type CityInput = z.infer<typeof cityInputSchema>
export type CityUpdateInput = z.infer<typeof cityUpdateSchema>
