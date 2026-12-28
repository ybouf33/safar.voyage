import type { Metadata } from 'next'
import { INTERESTS, type HeroCopyDto, type HeroSlideDto } from '@safar/shared'
import { Landing } from '@/components/landing/landing'
import type { ActivityCard, CityRow } from '@/components/landing/types'

export const metadata: Metadata = {
  title: 'Safar — Morocco trips planned from partners who confirm every line',
  description:
    'Tell us the city, dates, nights, travellers and budget. Safar builds a day-by-day plan from partners we work with, at their own prices with nothing added on top, and nothing is confirmed until the partner confirms it.',
}

const API_BASE = (process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000').replace(/\/$/, '')

async function getCities(): Promise<CityRow[]> {
  try {
    const response = await fetch(`${API_BASE}/v1/catalog/cities`, { cache: 'no-store' })
    if (!response.ok) return []
    const data = (await response.json()) as unknown
    if (!Array.isArray(data)) return []
    return data
      .filter(
        (row) =>
          typeof row === 'object' &&
          row !== null &&
          typeof (row as CityRow).city === 'string' &&
          typeof (row as CityRow).serviceCount === 'number',
      )
      .map((row) => {
        const city = row as CityRow
        return { ...city, comingSoon: city.comingSoon === true }
      })
  } catch {
    return []
  }
}

/**
 * Active hero slides, managed from the admin panel. The hero is empty by default:
 * when no slide is active (or the API is unreachable) it renders its plain fallback.
 */
async function getHeroSlides(): Promise<HeroSlideDto[]> {
  try {
    const response = await fetch(`${API_BASE}/v1/catalog/hero-slides`, { cache: 'no-store' })
    if (!response.ok) return []
    const data = (await response.json()) as unknown
    if (!Array.isArray(data)) return []
    return data.filter((row): row is HeroSlideDto => {
      if (typeof row !== 'object' || row === null) return false
      const slide = row as HeroSlideDto
      return (
        typeof slide.id === 'string' &&
        typeof slide.title === 'string' &&
        typeof slide.description === 'string' &&
        typeof slide.backdropUrl === 'string' &&
        typeof slide.cardUrl === 'string' &&
        typeof slide.linkUrl === 'string'
      )
    })
  } catch {
    return []
  }
}

async function getHeroCopy(): Promise<HeroCopyDto[]> {
  try {
    const response = await fetch(`${API_BASE}/v1/catalog/hero-copy`, { cache: 'no-store' })
    if (!response.ok) return []
    const data = (await response.json()) as unknown
    if (!Array.isArray(data)) return []
    return data.filter((row): row is HeroCopyDto => {
      if (typeof row !== 'object' || row === null) return false
      const copy = row as HeroCopyDto
      return (
        typeof copy.id === 'string' &&
        typeof copy.locale === 'string' &&
        typeof copy.title === 'string' &&
        typeof copy.subtitle === 'string'
      )
    })
  } catch {
    return []
  }
}

const UNITS = ['night', 'person', 'group', 'day', 'trip'] as const
type Unit = (typeof UNITS)[number]

/**
 * Active activities from the catalogue, shown on the landing page exactly as the
 * partners listed them. Nothing is invented here: when the catalogue has no
 * activity, the section shows its "being added city by city" state instead.
 */
async function getActivities(cities: CityRow[]): Promise<ActivityCard[]> {
  try {
    const response = await fetch(`${API_BASE}/v1/catalog/services?type=activity`, { cache: 'no-store' })
    if (!response.ok) return []
    const data = (await response.json()) as unknown
    if (!Array.isArray(data)) return []
    const photo = new Map(cities.map((city) => [city.city.toLowerCase(), city]))
    return data.flatMap((row): ActivityCard[] => {
      if (typeof row !== 'object' || row === null) return []
      const service = row as Record<string, unknown>
      const unit = service.unit
      if (
        typeof service.id !== 'string' ||
        typeof service.title !== 'string' ||
        typeof service.city !== 'string' ||
        typeof service.priceCents !== 'number' ||
        !Number.isFinite(service.priceCents) ||
        typeof unit !== 'string' ||
        !UNITS.includes(unit as Unit)
      ) {
        return []
      }
      const city = photo.get(service.city.toLowerCase())
      return [
        {
          id: service.id,
          title: service.title,
          city: service.city,
          priceCents: service.priceCents,
          currency:
            typeof service.currency === 'string' && /^[A-Z]{3}$/.test(service.currency)
              ? service.currency
              : 'EUR',
          unit: unit as Unit,
          image: city?.image || null,
          focus: city?.focus || '50% 50%',
          location: typeof service.location === 'string' && service.location.trim() ? service.location.trim() : null,
          interests: Array.isArray(service.interests) ? INTERESTS.filter((one) => (service.interests as unknown[]).includes(one)).sort((a, b) => (service.interests as string[]).indexOf(a) - (service.interests as string[]).indexOf(b)) : [],
        },
      ]
    })
  } catch {
    return []
  }
}

export default async function HomePage() {
  const [cities, slides, heroCopy] = await Promise.all([
    getCities(),
    getHeroSlides(),
    getHeroCopy(),
  ])
  const activities = await getActivities(cities)
  return <Landing cities={cities} slides={slides} heroCopy={heroCopy} activities={activities} />
}
