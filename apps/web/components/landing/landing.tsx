'use client'

import { LanguageProvider, useLanguage } from './language'
import { Splash } from '@/components/brand/splash'
import { Home } from './home/home'
import type { HeroCopyDto, HeroSlideDto } from '@safar/shared'
import type { ActivityCard, CityRow } from './types'

export function Landing({
  cities,
  slides,
  heroCopy,
  activities,
}: {
  cities: CityRow[]
  slides: HeroSlideDto[]
  heroCopy: HeroCopyDto[]
  activities: ActivityCard[]
}) {
  return (
    <LanguageProvider>
      <LandingContent cities={cities} slides={slides} heroCopy={heroCopy} activities={activities} />
    </LanguageProvider>
  )
}

function LandingContent({
  cities,
  slides,
  heroCopy,
  activities,
}: {
  cities: CityRow[]
  slides: HeroSlideDto[]
  heroCopy: HeroCopyDto[]
  activities: ActivityCard[]
}) {
  const { locale, dir } = useLanguage()

  return (
    <div dir={dir} lang={locale} className="landing-page font-sans antialiased">
      <Splash />
      {/* Order set by the audit: what Safar is, how it works, what a plan looks like,
          what it costs, the questions people ask before they trust it - and only then
          the destination wall. */}
      <Home cities={cities} slides={slides} heroCopy={heroCopy} activities={activities} />
    </div>
  )
}
