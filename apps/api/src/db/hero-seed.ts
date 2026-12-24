import { randomUUID } from 'node:crypto'
import { CITY_PHOTOS, type PhotoCity } from '@safar/shared'
import { eq } from 'drizzle-orm'
import { db } from './index.js'
import { heroSlides } from './schema.js'

type SeedHeroSlide = { title: string; slug: PhotoCity; description: string }

/** Marrakech opens the hero; the rest follow the destination showcase order. */
const SEED_HERO_SLIDES: SeedHeroSlide[] = [
  { title: 'Marrakech', slug: 'marrakech', description: 'The Red City' },
  { title: 'Casablanca', slug: 'casablanca', description: 'Coastal pulse' },
  { title: 'Chefchaouen', slug: 'chefchaouen', description: 'The blue pearl' },
  { title: 'Fès', slug: 'fes', description: 'The old medina' },
  { title: 'Tangier', slug: 'tangier', description: 'Gateway to the strait' },
  { title: 'Essaouira', slug: 'essaouira', description: 'Ocean breeze' },
  { title: 'Agadir', slug: 'agadir', description: 'Sunlit Atlantic' },
  { title: 'Merzouga', slug: 'merzouga', description: 'Golden dunes' },
  { title: 'Ouarzazate', slug: 'ouarzazate', description: 'The kasbah valley' },
  { title: 'Dakhla', slug: 'dakhla', description: 'Lagoon winds' },
  { title: 'Taghazout', slug: 'taghazout', description: 'Surf and sunset' },
  { title: 'Sahara', slug: 'sahara', description: 'Beyond the dunes' },
]

/**
 * Seeds the landing hero slides, each with the real photograph of its city. Idempotent: slides
 * that already exist by title are left untouched.
 */
export async function ensureHeroSlides(): Promise<number> {
  let created = 0
  for (const [index, slide] of SEED_HERO_SLIDES.entries()) {
    const [existing] = await db
      .select({ id: heroSlides.id })
      .from(heroSlides)
      .where(eq(heroSlides.title, slide.title))
      .limit(1)
    if (existing) continue

    const photo = CITY_PHOTOS[slide.slug]
    await db.insert(heroSlides).values({
      id: randomUUID(),
      title: slide.title,
      description: slide.description,
      backdropUrl: photo.src,
      cardUrl: photo.src,
      linkUrl: '',
      cardFocusX: photo.x,
      cardFocusY: photo.y,
      cardCropSize: 80,
      sortOrder: index,
      active: true,
    })
    created += 1
  }
  return created
}
