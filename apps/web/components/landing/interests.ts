import {
  Baby,
  Bike,
  Camera,
  Coffee,
  Compass,
  Droplet,
  Fish,
  Flame,
  Flower2,
  Footprints,
  Gift,
  Heart,
  Landmark,
  Leaf,
  Map as MapIcon,
  Moon,
  Mountain,
  Music,
  Palette,
  Sailboat,
  ShoppingBag,
  Sparkles,
  Star,
  Sun,
  Tent,
  Trees,
  Users,
  UtensilsCrossed,
  Waves,
  type LucideIcon,
} from 'lucide-react'
import type { Interest } from '@safar/shared'

export const INTEREST_INFO: Record<string, { label: string; hint: string; Icon: LucideIcon }> = {
  culture: { label: 'Culture & history', hint: 'Palaces, museums, medina', Icon: Landmark },
  food: { label: 'Food & drink', hint: 'Street food, cooking classes, dinners', Icon: UtensilsCrossed },
  nature: { label: 'Nature', hint: 'Mountains, waterfalls, gardens', Icon: Trees },
  adventure: { label: 'Adventure', hint: 'Quad biking, hot-air balloon, hiking', Icon: Bike },
  shopping: { label: 'Shopping & crafts', hint: 'Souks, pottery, spices', Icon: ShoppingBag },
  wellness: { label: 'Wellness', hint: 'Hammam, massage, relaxation', Icon: Flower2 },
  desert: { label: 'Desert', hint: 'Camels, camps, stars', Icon: Tent },
  family: { label: 'Family', hint: 'Suitable for all ages', Icon: Users },
}
export const ANY_ICON: LucideIcon = Compass

/** The icons an interest row can name, so a list kept in the database still draws. */
export const INTEREST_ICON_BY_NAME: Record<string, LucideIcon> = {
  landmark: Landmark,
  utensils: UtensilsCrossed,
  trees: Trees,
  bike: Bike,
  'shopping-bag': ShoppingBag,
  flower: Flower2,
  tent: Tent,
  users: Users,
  compass: Compass,
  camera: Camera,
  music: Music,
  palette: Palette,
  waves: Waves,
  mountain: Mountain,
  sun: Sun,
  moon: Moon,
  star: Star,
  footprints: Footprints,
  sailboat: Sailboat,
  coffee: Coffee,
  fish: Fish,
  flame: Flame,
  heart: Heart,
  sparkles: Sparkles,
  map: MapIcon,
  leaf: Leaf,
  droplet: Droplet,
  baby: Baby,
  gift: Gift,
}

/** The component for a stored icon name; an unknown name draws the compass rather than nothing. */
export function interestIcon(name: string | undefined): LucideIcon {
  return (name && INTEREST_ICON_BY_NAME[name]) || ANY_ICON
}
