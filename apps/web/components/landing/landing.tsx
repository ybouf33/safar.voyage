'use client'

import { LanguageProvider, useLanguage } from './language'
import { Splash } from '@/components/brand/splash'
import { Home } from './home/home'
import type { Airport, HeroCopyDto, HeroSlideDto } from '@safar/shared'
import type { ActivityCard, CityRow } from './types'

export function Landing({
  cities,
  slides,
  heroCopy,
  activities,
  airports,
}: {
  cities: CityRow[]
  slides: HeroSlideDto[]
  heroCopy: HeroCopyDto[]
  activities: ActivityCard[]
  airports: Airport[]
}) {
  return (
    <LanguageProvider>
      <LandingContent cities={cities} slides={slides} heroCopy={heroCopy} activities={activities} airports={airports} />
    </LanguageProvider>
  )
}

function LandingContent({
  cities,
  slides,
  heroCopy,
  activities,
  airports,
}: {
  cities: CityRow[]
  slides: HeroSlideDto[]
  heroCopy: HeroCopyDto[]
  activities: ActivityCard[]
  airports: Airport[]
}) {
  const { locale, dir } = useLanguage()

  return (
    <div dir={dir} lang={locale} className="landing-page font-sans antialiased">
      <Splash />
      {/* Order set by the audit: what Safar is, how it works, what a plan looks like,
          what it costs, the questions people ask before they trust it - and only then
          the destination wall. */}
      <Home cities={cities} slides={slides} heroCopy={heroCopy} activities={activities} airports={airports} />
    </div>
  )
}
