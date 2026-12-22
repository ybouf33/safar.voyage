import type { Metadata } from 'next'
import { INTERESTS } from '@safar/shared'
import { StartTripPage } from '@/components/landing/start-trip-page'
import type { CategoryRow, CityRow } from '@/components/landing/types'

export const metadata: Metadata = {
  title: 'Plan your Morocco trip — Safar',
  description:
    'Pick a city, your dates, nights, travellers and budget. Safar builds a day-by-day plan from partners in the catalogue and sends each line to its partner to confirm.',
}

const API_BASE = (process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000').replace(/\/$/, '')

async function getCities(): Promise<CityRow[]> {
  try {
    const response = await fetch(`${API_BASE}/v1/catalog/cities`, { cache: 'no-store' })
    if (!response.ok) return []
    const data = (await response.json()) as unknown
    if (!Array.isArray(data)) return []
    return data.filter(
      (row): row is CityRow =>
        typeof row === 'object' &&
        row !== null &&
        typeof (row as CityRow).city === 'string' &&
        typeof (row as CityRow).serviceCount === 'number',
    )
  } catch {
    return []
  }
}

async function getCategories(): Promise<CategoryRow[]> {
  try {
    const response = await fetch(`${API_BASE}/v1/catalog/categories`, { cache: 'no-store' })
    if (!response.ok) return []
    const data = (await response.json()) as unknown
    if (!Array.isArray(data)) return []
    return data.filter(
      (row): row is CategoryRow =>
        typeof row === 'object' &&
        row !== null &&
        typeof (row as CategoryRow).slug === 'string' &&
        typeof (row as CategoryRow).name === 'string',
    )
  } catch {
    return []
  }
}

/** Values handed over by the landing trip form. Anything out of range is ignored. */
function readPrefill(params: Record<string, string | string[] | undefined>) {
  const text = (key: string) => (typeof params[key] === 'string' ? (params[key] as string) : undefined)
  const whole = (key: string, min: number, max: number) => {
    const value = Number(text(key))
    return Number.isInteger(value) && value >= min && value <= max ? value : undefined
  }
  const start = text('start')
  const interests = INTERESTS.filter((interest) => text('interests')?.split(',').includes(interest))
  return {
    city: text('city'),
    start: start && /^\d{4}-\d{2}-\d{2}$/.test(start) ? start : undefined,
    nights: whole('nights', 1, 60),
    people: whole('people', 1, 20),
    budget: whole('budget', 10, 1_000_000),
    interests: interests.length ? interests : undefined,
  }
}

export default async function StartPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const [cities, categories, params] = await Promise.all([getCities(), getCategories(), searchParams])
  return <StartTripPage cities={cities} categories={categories} prefill={readPrefill(params)} />
}
