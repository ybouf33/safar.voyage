import { and, asc, avg, count, eq, gte, inArray, isNull, ne, or } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { isHighSeason, servicesQuerySchema, type CatalogCityDto } from '@safar/shared'
import { db } from '../../db/index.js'
import { airportRows, toAirport } from '../../lib/airports.js'
import { bookable } from '../../lib/availability.js'
import { cities, categories, heroCopy, heroSlides, interests, partners, reviews, services } from '../../db/schema.js'
import { getMapSettings } from '../../lib/map-settings.js'
import { placeNamed } from '../../lib/places.js'
import { serializeHeroCopy, serializeHeroSlide, serializeOffer, toCatalogCategory, toCatalogCity } from '../serialize.js'

export { isHighSeason }

function citySlug(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120)
  return slug || 'city'
}

export async function catalogModule(app: FastifyInstance): Promise<void> {
  // Active cities from the cities table (managed in admin), each with the number of
  // active services in it. Services whose city has no table row yet are still listed
  // so legacy rows never disappear from the landing pages.
  app.get('/catalog/cities', async () => {
    const [cityRows, countRows, ratingRows] = await Promise.all([
      db.select().from(cities).where(eq(cities.active, true)).orderBy(asc(cities.name)),
      db
        .select({ city: services.city, serviceCount: count() })
        .from(services)
        .where(eq(services.active, true))
        .groupBy(services.city),
      // Real traveller reviews only, grouped by the partner's city. No reviews, no rating.
      db
        .select({ city: partners.city, average: avg(reviews.rating), total: count() })
        .from(reviews)
        .innerJoin(partners, eq(reviews.partnerId, partners.id))
        .groupBy(partners.city),
    ])

    const counts = new Map(countRows.map((row) => [row.city, Number(row.serviceCount)]))
    const ratings = new Map(
      ratingRows.map((row) => [row.city, { average: Number(row.average ?? 0), count: Number(row.total) }]),
    )
    const result: CatalogCityDto[] = cityRows.map((row) =>
      toCatalogCity(row, counts.get(row.name) ?? 0, ratings.get(row.name)),
    )
    const known = new Set(cityRows.map((row) => row.name))

    for (const row of countRows) {
      if (known.has(row.city)) continue
      const point = placeNamed(row.city)
      result.push({
        city: row.city,
        serviceCount: Number(row.serviceCount),
        slug: citySlug(row.city),
        tagline: '',
        category: 'cities',
        image: '',
        focus: '50% 50%',
        rating: ratings.get(row.city)?.count ? Math.round(ratings.get(row.city)!.average * 10) / 10 : 0,
        reviews: ratings.get(row.city)?.count ? String(ratings.get(row.city)!.count) : '',
        lat: point?.lat ?? 0,
        lon: point?.lon ?? 0,
        description: '',
        comingSoon: false,
        planner: 'none',
      })
    }

    return result.sort((a, b) => a.city.localeCompare(b.city))
  })

  // Active destination categories in the order the admin arranged them, each with
  // the number of active cities in it.
  app.get('/catalog/categories', async () => {
    const [categoryRows, cityRows] = await Promise.all([
      db
        .select()
        .from(categories)
        .where(eq(categories.active, true))
        .orderBy(asc(categories.sortOrder), asc(categories.name)),
      db
        .select({ category: cities.category, value: count() })
        .from(cities)
        .where(eq(cities.active, true))
        .groupBy(cities.category),
    ])
    const counts = new Map(cityRows.map((row) => [row.category, Number(row.value)]))
    return categoryRows.map((row) => toCatalogCategory(row, counts.get(row.slug) ?? 0))
  })

  // Where a traveller can land, in the admin's order. `all` adds the hidden ones, which older trips may still name.
  app.get('/catalog/airports', async (request) => {
    const { all } = request.query as { all?: string }
    return (await airportRows()).filter((row) => all === '1' || row.active).map(toAirport)
  })

  // What a traveller can ask for, in the order the admin arranged it.
  app.get('/catalog/interests', async () => {
    const rows = await db
      .select()
      .from(interests)
      .where(eq(interests.active, true))
      .orderBy(asc(interests.sortOrder), asc(interests.key))
    return rows.map((row) => ({
      key: row.key,
      labelEn: row.labelEn,
      labelFr: row.labelFr,
      labelEs: row.labelEs,
      labelAr: row.labelAr,
      hintEn: row.hintEn,
      hintFr: row.hintFr,
      hintEs: row.hintEs,
      hintAr: row.hintAr,
      icon: row.icon,
      sortOrder: row.sortOrder,
      active: row.active,
    }))
  })

  // Global hero headline/subtitle per locale, seeded from the current copy.
  app.get('/catalog/hero-copy', async () => {
    const rows = await db.select().from(heroCopy).orderBy(asc(heroCopy.locale))
    return rows.map(serializeHeroCopy)
  })

  // Landing hero slides in the order the admin arranged them, joined with their
  // linked city. Empty until an admin adds slides.
  app.get('/catalog/hero-slides', async () => {
    const [rows, countRows] = await Promise.all([
      db
        .select({ slide: heroSlides, city: cities })
        .from(heroSlides)
        .leftJoin(cities, eq(heroSlides.cityId, cities.id))
        .where(eq(heroSlides.active, true))
        .orderBy(asc(heroSlides.sortOrder), asc(heroSlides.createdAt)),
      db
        .select({ city: services.city, serviceCount: count() })
        .from(services)
        .where(eq(services.active, true))
        .groupBy(services.city),
    ])
    const counts = new Map(countRows.map((row) => [row.city, Number(row.serviceCount)]))
    return rows.map(({ slide, city }) =>
      serializeHeroSlide(slide, city, city ? (counts.get(city.name) ?? 0) : undefined),
    )
  })

  // Which basemap the trip planner loads. The MapTiler key is a public browser key.
  app.get('/catalog/map', async () => getMapSettings())

  app.get('/catalog/services', async (request) => {
    const query = servicesQuerySchema.parse(request.query)
    const conditions = [eq(services.active, true)]

    if (query.city) conditions.push(eq(services.city, query.city))
    if (query.type) conditions.push(eq(services.type, query.type))
    if (query.people) conditions.push(or(isNull(services.capacity), gte(services.capacity, query.people))!)
    if (query.date && !isHighSeason(query.date)) {
      conditions.push(ne(services.season, 'high'))
    }

    const rows = await db
      .select()
      .from(services)
      .where(and(...conditions))
      .orderBy(asc(services.priceCents))
    const open = await bookable(rows, query.date, query.nights)
    const ids = [...new Set(open.map((row) => row.partnerId))]
    const hosts = new Map((ids.length > 0 ? await db.select().from(partners).where(inArray(partners.id, ids)) : []).map((row) => [row.id, row]))
    return open.map((row) => serializeOffer(row, hosts.get(row.partnerId)))
  })
}
