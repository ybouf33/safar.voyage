'use client'

import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { apiFetch, apiPath } from '@/lib/api'
import { LanguageProvider } from '@/components/landing/language'
import { buildDestinations } from '@/components/landing/start-trip-page'
import { TripWizard } from '@/components/landing/trip-wizard'
import type { CategoryRow, CityRow } from '@/components/landing/types'
import { Skeleton } from './ui'

/**
 * The /start planner inside the traveller dashboard. Signed in, the traveller's name and
 * WhatsApp number come from the account, so the "Your details" step is skipped, and the
 * new plan opens in the dashboard.
 */
export function DashTripPlanner() {
  const [cities, setCities] = useState<CityRow[] | null>(null)
  const [categories, setCategories] = useState<CategoryRow[]>([])

  useEffect(() => {
    let cancelled = false
    Promise.all([
      apiFetch<CityRow[]>(apiPath('/catalog/cities')).catch(() => []),
      apiFetch<CategoryRow[]>(apiPath('/catalog/categories')).catch(() => []),
    ]).then(([cityRows, categoryRows]) => {
      if (cancelled) return
      setCities(Array.isArray(cityRows) ? cityRows : [])
      setCategories(Array.isArray(categoryRows) ? categoryRows : [])
    })
    return () => {
      cancelled = true
    }
  }, [])

  // Phone: the planner sits right under the dashboard's bars, whatever their height.
  const [dashTop, setDashTop] = useState(118)
  useEffect(() => {
    const header = document.querySelector('header')
    if (!header) return
    const measure = () => setDashTop(Math.round(header.getBoundingClientRect().height))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(header)
    return () => observer.disconnect()
  }, [cities])

  // Pop-ups (calendar, country picker) open on <body>: this lets them follow dark mode too.
  useEffect(() => {
    document.body.classList.add('tw-planner-open')
    return () => document.body.classList.remove('tw-planner-open')
  }, [])

  const destinations = useMemo(() => (cities ? buildDestinations(cities) : []), [cities])

  if (!cities)
    return (
      <div
        style={{ '--dash-top': `${dashTop}px` } as CSSProperties}
        className="max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-[var(--dash-top)] max-sm:z-30 max-sm:bg-[#e8f1f8]"
      >
        <Skeleton className="h-[620px] w-full rounded-[30px] max-sm:h-full max-sm:rounded-none" />
      </div>
    )

  return (
    <LanguageProvider>
      <div style={{ '--dash-top': `${dashTop}px` } as CSSProperties}>
        {/* Phone: covers the page under the bars, so nothing shows through while the map loads. */}
        <div className="fixed inset-x-0 bottom-0 top-[var(--dash-top)] z-[29] bg-[#e8f1f8] sm:hidden" aria-hidden="true" />
        <TripWizard destinations={destinations} categories={categories} prefill={{}} embedded />
      </div>
    </LanguageProvider>
  )
}
