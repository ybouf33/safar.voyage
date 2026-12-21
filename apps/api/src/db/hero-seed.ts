import { randomUUID } from 'node:crypto'
import { copyFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { eq } from 'drizzle-orm'
import { db } from './index.js'
import { heroSlides } from './schema.js'

const here = path.dirname(fileURLToPath(import.meta.url))

/** Same location the media module serves from (`apps/api/storage/media`). */
const MEDIA_ROOT = process.env.MEDIA_DIR
  ? path.resolve(process.env.MEDIA_DIR)
  : path.resolve(here, '../../storage/media')

const DESTINATIONS_DIR = path.join(MEDIA_ROOT, 'destinations')
const HERO_DIR = path.join(MEDIA_ROOT, 'hero')

type SeedHeroSlide = {
  title: string
  slug: string
  description: string
  /** Bundled destination photo used as the card image. */
  card: string
  /** Bundled destination photo used as the full-bleed hero slider image. */
  slider: string
  focusX: number
  focusY: number
}

/** Marrakech opens the hero; the rest follow the destination showcase order. */
const SEED_HERO_SLIDES: SeedHeroSlide[] = [
  { title: 'Marrakech', slug: 'marrakech', description: 'The Red City', card: 'marrakech.jpg', slider: 'hero-marrakech.jpg', focusX: 50, focusY: 45 },
  { title: 'Casablanca', slug: 'casablanca', description: 'Coastal pulse', card: 'casablanca.jpg', slider: 'casablanca.jpg', focusX: 55, focusY: 45 },
  { title: 'Chefchaouen', slug: 'chefchaouen', description: 'The blue pearl', card: 'chefchaouen.jpg', slider: 'chefchaouen.jpg', focusX: 50, focusY: 45 },
  { title: 'Fès', slug: 'fes', description: 'The old medina', card: 'fes.jpg', slider: 'fes.jpg', focusX: 50, focusY: 45 },
  { title: 'Tangier', slug: 'tangier', description: 'Gateway to the strait', card: 'tangier.jpg', slider: 'tangier.jpg', focusX: 50, focusY: 45 },
  { title: 'Essaouira', slug: 'essaouira', description: 'Ocean breeze', card: 'essaouira.jpg', slider: 'essaouira.jpg', focusX: 50, focusY: 45 },
  { title: 'Agadir', slug: 'agadir', description: 'Sunlit Atlantic', card: 'agadir.jpg', slider: 'agadir.jpg', focusX: 50, focusY: 45 },
  { title: 'Merzouga', slug: 'merzouga', description: 'Golden dunes', card: 'merzouga.jpg', slider: 'merzouga.jpg', focusX: 50, focusY: 50 },
  { title: 'Ouarzazate', slug: 'ouarzazate', description: 'The kasbah valley', card: 'ouarzazate.jpg', slider: 'ouarzazate.jpg', focusX: 50, focusY: 45 },
  { title: 'Dakhla', slug: 'dakhla', description: 'Lagoon winds', card: 'dakhla.jpg', slider: 'dakhla.jpg', focusX: 60, focusY: 45 },
  { title: 'Taghazout', slug: 'taghazout', description: 'Surf and sunset', card: 'taghazout.jpg', slider: 'taghazout.jpg', focusX: 50, focusY: 45 },
  { title: 'Sahara', slug: 'sahara', description: 'Beyond the dunes', card: 'sahara.jpg', slider: 'sahara.jpg', focusX: 50, focusY: 50 },
]

/**
 * Seeds the landing hero slides from the bundled destination photos. Each slide
 * gets its own storage folder named `<slug>-<id>` containing its card image and
 * its slider image (`<slug>-card.jpg`, `<slug>-slider.jpg`). Idempotent: slides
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

    const id = randomUUID()
    const folder = `${slide.slug}-${id}`
    const dir = path.join(HERO_DIR, folder)
    await mkdir(dir, { recursive: true })
    const cardFile = `${slide.slug}-card.jpg`
    const sliderFile = `${slide.slug}-slider.jpg`
    await copyFile(path.join(DESTINATIONS_DIR, slide.card), path.join(dir, cardFile))
    await copyFile(path.join(DESTINATIONS_DIR, slide.slider), path.join(dir, sliderFile))

    await db.insert(heroSlides).values({
      id,
      title: slide.title,
      description: slide.description,
      backdropUrl: `/media/hero/${folder}/${sliderFile}`,
      cardUrl: `/media/hero/${folder}/${cardFile}`,
      linkUrl: '',
      cardFocusX: slide.focusX,
      cardFocusY: slide.focusY,
      cardCropSize: 60,
      sortOrder: index,
      active: true,
    })
    created += 1
  }
  return created
}
