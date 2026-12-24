import { CITY_PHOTOS, type PhotoCity } from '@safar/shared'
import { and, eq, inArray } from 'drizzle-orm'
import { db } from './index.js'
import { cities, heroSlides } from './schema.js'

const plain = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()

/**
 * Gives every city and hero slide its real photograph (CITY_PHOTOS). Only the pictures that came
 * with the project are replaced: a picture an admin uploaded or linked is left alone, so this can
 * run again at any time. Run it alone with `npm run db:photos -w @safar/api`.
 */
export async function ensureCityPhotos(): Promise<{ cities: number; slides: number }> {
  const done = { cities: 0, slides: 0 }
  const bundled = Object.keys(CITY_PHOTOS).map((slug) => `/media/destinations/${slug}.jpg`)
  for (const [slug, photo] of Object.entries(CITY_PHOTOS) as [PhotoCity, (typeof CITY_PHOTOS)[PhotoCity]][]) {
    const [changed] = await db
      .update(cities)
      .set({ image: photo.src, focus: `${photo.x}% ${photo.y}%` })
      .where(and(eq(cities.slug, slug), inArray(cities.image, bundled)))
    done.cities += changed.affectedRows
  }
  for (const slide of await db.select().from(heroSlides)) {
    const slug = plain(slide.title) as PhotoCity
    const photo = CITY_PHOTOS[slug]
    if (!photo || !slide.backdropUrl.endsWith(`/${slug}-slider.jpg`) || !slide.cardUrl.endsWith(`/${slug}-card.jpg`)) continue
    await db
      .update(heroSlides)
      .set({ backdropUrl: photo.src, cardUrl: photo.src, cardFocusX: photo.x, cardFocusY: photo.y, cardCropSize: 80 })
      .where(eq(heroSlides.id, slide.id))
    done.slides += 1
  }
  return done
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('/db/city-photos.ts')) {
  const { cities: places, slides } = await ensureCityPhotos()
  console.log(`Real photos set on ${places} cities and ${slides} hero slides.`)
  process.exit(0)
}
