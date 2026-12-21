import { Compass, Landmark, Bike, Flower2, ShoppingBag, Tent, Trees, Users, UtensilsCrossed, type LucideIcon } from 'lucide-react'
import type { Interest } from '@safar/shared'

export const INTEREST_INFO: Record<Interest, { label: string; hint: string; Icon: LucideIcon }> = {
  culture: { label: 'Culture & history', hint: 'Palaces, museums, medina', Icon: Landmark },
  food: { label: 'Food', hint: 'Street food, cooking, dinners', Icon: UtensilsCrossed },
  nature: { label: 'Nature', hint: 'Mountains, waterfalls, gardens', Icon: Trees },
  adventure: { label: 'Adventure', hint: 'Quad, balloon, hiking', Icon: Bike },
  shopping: { label: 'Shopping & crafts', hint: 'Souks, pottery, spices', Icon: ShoppingBag },
  wellness: { label: 'Wellness', hint: 'Hammam, massage, calm', Icon: Flower2 },
  desert: { label: 'Desert', hint: 'Camels, camps, stars', Icon: Tent },
  family: { label: 'Family', hint: 'Easy for all ages', Icon: Users },
}
export const ANY_ICON: LucideIcon = Compass
