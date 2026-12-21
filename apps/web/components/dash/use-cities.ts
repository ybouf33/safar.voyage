'use client'

import { useEffect, useState } from 'react'
import type { CatalogCityDto } from '@safar/shared'
import { apiFetch, apiPath } from '@/lib/api'

/** Active cities from the cities table, for partner and admin city pickers. */
export function useCities(): { cities: CatalogCityDto[]; loading: boolean } {
  const [cities, setCities] = useState<CatalogCityDto[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    apiFetch<CatalogCityDto[]>(apiPath('/catalog/cities'))
      .then((rows) => {
        if (!cancelled) setCities(Array.isArray(rows) ? rows : [])
      })
      .catch(() => {
        if (!cancelled) setCities([])
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  return { cities, loading }
}

/** City names for a select, keeping the current value selectable even if it left the list. */
export function cityOptions(cities: CatalogCityDto[], current: string): string[] {
  const names = cities.map((row) => row.city)
  if (current && !names.includes(current)) names.unshift(current)
  return names
}
