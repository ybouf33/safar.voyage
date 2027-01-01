import type { Metadata } from 'next'
import type { Airport, HeroCopyDto, HeroSlideDto } from '@safar/shared'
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
async function getActivities(): Promise<ActivityCard[]> {
  try {
    const response = await fetch(`${API_BASE}/v1/catalog/services?type=activity`, { cache: 'no-store' })
    if (!response.ok) return []
    const data = (await response.json()) as unknown
    if (!Array.isArray(data)) return []
    return data.flatMap((row): ActivityCard[] => {
      if (typeof row !== 'object' || row === null) return []
      const service = row as Record<string, unknown>
      const unit = service.unit
      if (
        typeof service.id !== 'string' ||
        typeof service.title !== 'string' ||
        typeof service.city !== 'string' ||
        typeof unit !== 'string' ||
        !UNITS.includes(unit as Unit)
      ) {
        return []
      }
      return [
        {
          id: service.id,
          title: service.title,
          city: service.city,
          priceCents: typeof service.priceCents === 'number' && service.priceCents > 0 ? service.priceCents : null,
          currency:
            typeof service.currency === 'string' && /^[A-Z]{3}$/.test(service.currency)
              ? service.currency
              : 'EUR',
          unit: unit as Unit,
          image: typeof service.imageUrl === 'string' && service.imageUrl ? service.imageUrl : null,
          imageSource: typeof service.imageSourceUrl === 'string' && /^https?:\/\//.test(service.imageSourceUrl) ? service.imageSourceUrl : null,
          location: typeof service.location === 'string' && service.location.trim() ? service.location.trim() : null,
          interests: Array.isArray(service.interests) ? service.interests.filter((one): one is string => typeof one === 'string') : [],
        },
      ]
    })
  } catch {
    return []
  }
}

/** Where a traveller can land; empty falls back to the built-in ones. */
async function getAirports(): Promise<Airport[]> {
  try {
    const response = await fetch(`${API_BASE}/v1/catalog/airports`, { cache: 'no-store', signal: AbortSignal.timeout(2500) })
    if (!response.ok) return []
    const rows = (await response.json()) as Airport[]
    return Array.isArray(rows) ? rows : []
  } catch {
    return []
  }
}

export default async function HomePage() {
  const [cities, slides, heroCopy, activities, airports] = await Promise.all([
    getCities(),
    getHeroSlides(),
    getHeroCopy(),
    getActivities(),
    getAirports(),
  ])
  return <Landing cities={cities} slides={slides} heroCopy={heroCopy} activities={activities} airports={airports} />
}
