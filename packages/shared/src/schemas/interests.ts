import { z } from 'zod'

/** Icon keys the admin can pick for an interest; the landing maps each to a lucide icon. */
export const INTEREST_ICONS = [
  'landmark', 'utensils', 'trees', 'bike', 'shopping-bag', 'flower', 'tent', 'users', 'compass',
  'camera', 'music', 'palette', 'waves', 'mountain', 'sun', 'moon', 'star', 'footprints', 'sailboat',
  'coffee', 'fish', 'flame', 'heart', 'sparkles', 'map', 'leaf', 'droplet', 'baby', 'gift',
] as const
export type InterestIcon = (typeof INTEREST_ICONS)[number]

/** How each icon is named in the admin picker. */
export const INTEREST_ICON_LABELS: Record<InterestIcon, string> = {
  landmark: 'Landmark',
  utensils: 'Utensils',
  trees: 'Trees',
  bike: 'Bike',
  'shopping-bag': 'Shopping bag',
  flower: 'Flower',
  tent: 'Tent',
  users: 'Users',
  compass: 'Compass',
  camera: 'Camera',
  music: 'Music',
  palette: 'Palette',
  waves: 'Waves',
  mountain: 'Mountain',
  sun: 'Sun',
  moon: 'Moon',
  star: 'Star',
  footprints: 'Footprints',
  sailboat: 'Sailboat',
  coffee: 'Coffee',
  fish: 'Fish',
  flame: 'Flame',
  heart: 'Heart',
  sparkles: 'Sparkles',
  map: 'Map',
  leaf: 'Leaf',
  droplet: 'Droplet',
  baby: 'Baby',
  gift: 'Gift',
}

const short = (max: number) => z.string().trim().max(max).default('')

export const interestInputSchema = z.object({
  key: z
    .string()
    .trim()
    .toLowerCase()
    .min(1)
    .max(40)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and dashes'),
  labelEn: z.string().trim().min(1).max(120),
  labelFr: short(120),
  labelEs: short(120),
  labelAr: short(120),
  hintEn: short(160),
  hintFr: short(160),
  hintEs: short(160),
  hintAr: short(160),
  icon: z.enum(INTEREST_ICONS).default('compass'),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
  active: z.boolean().default(true),
})

export const interestUpdateSchema = interestInputSchema.partial()

export type InterestInput = z.infer<typeof interestInputSchema>
export type InterestUpdateInput = z.infer<typeof interestUpdateSchema>

/** One interest as the planner and the admin see it. */
export type InterestDto = {
  key: string
  labelEn: string
  labelFr: string
  labelEs: string
  labelAr: string
  hintEn: string
  hintFr: string
  hintEs: string
  hintAr: string
  icon: string
  sortOrder: number
  active: boolean
}
