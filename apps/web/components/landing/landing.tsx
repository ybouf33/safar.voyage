'use client'

import { LandingIntro } from './landing-intro'
import { LanguageProvider, useLanguage } from './language'
import { ScrollReveal } from './scroll-reveal'
import { LandingInteractions } from './landing-interactions'
import { SiteNav } from './site-nav'
import { SiteFooter } from './site-footer'
import { Hero } from './hero'
import { ActivitiesSection } from './activities'
import { PlanPreview } from './plan-preview'
import { Pricing } from './pricing'
import { Destinations, FinalCta, ForPartners, WhySafar } from './sections'
import { Faq } from './faq'
import { HowItWorks } from './how-it-works'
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
    <div dir={dir} lang={locale} className="landing-page scroll-smooth bg-safar-cream font-sans text-safar-ink antialiased">
      <LandingIntro />
      <ScrollReveal />
      <LandingInteractions />
      <SiteNav />
      <main>
        {/* Order set by the audit: what Safar is, how it works, what a plan looks like,
            what it costs, the questions people ask before they trust it - and only then
            the destination wall. Nothing was removed, only moved. */}
        <Hero slides={slides} heroCopy={heroCopy} />
        <HowItWorks />
        <PlanPreview />
        <Pricing />
        <Faq />
        <Destinations cities={cities} />
        <ActivitiesSection activities={activities} />
        <WhySafar />
        <ForPartners />
        <FinalCta />
      </main>
      <SiteFooter />
    </div>
  )
}
