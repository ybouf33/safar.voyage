import { z } from 'zod'
import { CATEGORY_ICONS } from '../types.js'

export const categorySlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and dashes')

const categoryFields = {
  slug: categorySlugSchema.optional(),
  name: z.string().trim().min(2).max(120),
  icon: z.enum(CATEGORY_ICONS),
  sortOrder: z.coerce.number().int().min(0).max(999),
  active: z.boolean(),
}

export const categoryInputSchema = z.object({
  slug: categoryFields.slug,
  name: categoryFields.name,
  icon: categoryFields.icon.default('compass'),
  sortOrder: categoryFields.sortOrder.default(0),
  active: categoryFields.active.default(true),
})

export const categoryUpdateSchema = z.object({
  slug: categoryFields.slug,
  name: categoryFields.name.optional(),
  icon: categoryFields.icon.optional(),
  sortOrder: categoryFields.sortOrder.optional(),
  active: categoryFields.active.optional(),
})

export type CategoryInput = z.infer<typeof categoryInputSchema>
export type CategoryUpdateInput = z.infer<typeof categoryUpdateSchema>
