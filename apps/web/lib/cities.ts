import type { CityRow } from '@/components/landing/types'

/**
 * Cities for the server-rendered pages, straight from the catalogue. A failed request
 * returns an empty list rather than throwing: the callers fall back to the built-in
 * destinations, so a page still renders when the API is briefly unreachable.
 */
const API_BASE = (process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000').replace(/\/$/, '')

export async function getCities(): Promise<CityRow[]> {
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
