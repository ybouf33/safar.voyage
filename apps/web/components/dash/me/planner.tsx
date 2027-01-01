'use client'

import { useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import type { Airport, HeroSlideDto, InterestDto } from '@safar/shared'
import { LanguageProvider } from '@/components/landing/language'
import { TripPlanner } from '@/components/landing/planner/planner'
import { buildDestinations } from '@/components/landing/start-trip-page'
import type { CityRow } from '@/components/landing/types'
import { apiFetch, apiPath } from '@/lib/api'
import { useDash } from '../i18n'

const whole = (text: string | null, min: number, max: number) => {
  const value = Number(text)
  return text !== null && Number.isInteger(value) && value >= min && value <= max ? value : undefined
}

/** /me/new — the /start planner inside the dashboard. Name and phone come from the account. */
export function MePlanner() {
  const { locale } = useDash()
  const params = useSearchParams()
  const [data, setData] = useState<{ cities: CityRow[]; slides: HeroSlideDto[]; interests: InterestDto[]; airports: Airport[] } | null>(null)
  useEffect(() => {
    let gone = false
    Promise.all([apiFetch<CityRow[]>(apiPath('/catalog/cities')).catch(() => []), apiFetch<HeroSlideDto[]>(apiPath('/catalog/hero-slides')).catch(() => []), apiFetch<InterestDto[]>(apiPath('/catalog/interests')).catch(() => []), apiFetch<Airport[]>(apiPath('/catalog/airports')).catch(() => [])]).then(([cities, slides, interests, airports]) => {
      if (!gone) setData({ cities, slides, interests, airports })
    })
    return () => {
      gone = true
    }
  }, [])
  const destinations = useMemo(() => buildDestinations(data?.cities ?? [], true), [data])
  if (!data) return <div className="sd-planner sd-wait"><span /></div>
  return (
    <LanguageProvider key={locale}>
      <TripPlanner embedded destinations={destinations} photos={data.slides} interests={data.interests} airports={data.airports} prefill={{ city: params.get('city') ?? undefined, start: params.get('start') ?? undefined, nights: whole(params.get('nights'), 1, 60), people: whole(params.get('people'), 1, 20) }} />
    </LanguageProvider>
  )
}
