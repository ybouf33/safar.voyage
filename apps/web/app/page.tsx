import type { HeroCopyDto, HeroSlideDto } from '@safar/shared'
import { Landing } from '@/components/landing/landing'
import type { CityRow } from '@/components/landing/types'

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

export default async function HomePage() {
  const [cities, slides, heroCopy] = await Promise.all([
    getCities(),
    getHeroSlides(),
    getHeroCopy(),
  ])
  return <Landing cities={cities} slides={slides} heroCopy={heroCopy} />
}
