import type { Metadata } from 'next'
import { INTERESTS, type Airport, type HeroSlideDto, type InterestDto } from '@safar/shared'
import { LanguageProvider } from '@/components/landing/language'
import { TripPlanner } from '@/components/landing/planner/planner'
import { buildDestinations } from '@/components/landing/destinations-data'
import type { CityRow } from '@/components/landing/types'

export const metadata: Metadata = {
  title: 'Plan your Morocco trip — Safar',
  description:
    'Pick a city, your dates, nights, travellers and budget. Safar builds a tailor-made day-by-day itinerary and sends your request to local partners to confirm — free to send, no payment now.',
}

const API_BASE = (process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000').replace(/\/$/, '')

async function getCities(): Promise<CityRow[]> {
  try {
    const response = await fetch(`${API_BASE}/v1/catalog/cities`, { cache: 'no-store', signal: AbortSignal.timeout(2500) })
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

async function getHeroSlides(): Promise<HeroSlideDto[]> {
  try {
    const response = await fetch(`${API_BASE}/v1/catalog/hero-slides`, { cache: 'no-store', signal: AbortSignal.timeout(2500) })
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

/** Values handed over by the landing trip form. Anything out of range is ignored. */
function readPrefill(params: Record<string, string | string[] | undefined>, rows: InterestDto[]) {
  const text = (key: string) => (typeof params[key] === 'string' ? (params[key] as string) : undefined)
  const whole = (key: string, min: number, max: number) => {
    const value = Number(text(key))
    return Number.isInteger(value) && value >= min && value <= max ? value : undefined
  }
  const start = text('start')
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(new Date())
  const known: readonly string[] = rows.length ? rows.map((row) => row.key) : INTERESTS
  const clock = (key: string) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(text(key) ?? '') ? text(key) : undefined)
  const interests = known.filter((interest) => text('interests')?.split(',').includes(interest))
  return {
    city: text('city'),
    // A past arrival day is ignored like any other out-of-range value.
    start: start && /^\d{4}-\d{2}-\d{2}$/.test(start) && start >= today ? start : undefined,
    nights: whole('nights', 1, 60),
    airport: text('airport'),
    arrive: clock('arrive'),
    leave: clock('leave'),
    home: text('home'),
    people: whole('people', 1, 20),
    children: whole('children', 1, 19),
    budget: whole('budget', 10, 1_000_000),
    interests: interests.length ? interests : undefined,
  }
}

/** What a traveller can ask for, in the order the admin arranged it; empty falls back to the code list. */
async function getInterests(): Promise<InterestDto[]> {
  try {
    const response = await fetch(`${API_BASE}/v1/catalog/interests`, { cache: 'no-store', signal: AbortSignal.timeout(2500) })
    if (!response.ok) return []
    const rows = (await response.json()) as InterestDto[]
    return Array.isArray(rows) ? rows : []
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

export default async function StartPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const [cities, slides, rows, airports, params] = await Promise.all([getCities(), getHeroSlides(), getInterests(), getAirports(), searchParams])
  return (
    <LanguageProvider>
      <TripPlanner destinations={buildDestinations(cities, true)} prefill={readPrefill(params, rows)} photos={slides} interests={rows} airports={airports} />
    </LanguageProvider>
  )
}
