'use client'

import { useRef } from 'react'
import type { HeroCopyDto, HeroSlideDto } from '@safar/shared'
import { useLanguage } from '../language'
import type { ActivityCard, CityRow } from '../types'
import { Activities } from './activities'
import { Closing, Footer } from './closing'
import { Faq } from './faq'
import { Hero } from './hero'
import { Journey } from './journey'
import type { Backdrop } from './layers'
import { useReveal } from './motion'
import { placeKey } from './names'
import { Nav } from './nav'
import { Partners } from './partners'
import { Pricing } from './pricing'
import { Story } from './story'
import { Why } from './why'
import './home.css'

export type HomeProps = {
  cities: CityRow[]
  slides: HeroSlideDto[]
  heroCopy: HeroCopyDto[]
  activities: ActivityCard[]
}

/** The slide of a place we want behind a section, or another one when the admin removed it. */
function backdrop(slides: HeroSlideDto[], wanted: string, fallback: number): Backdrop | null {
  const slide = slides.find((one) => placeKey(one.title) === wanted) ?? slides.at(fallback) ?? slides[0]
  return slide ? { photo: slide.backdropUrl, focus: slide.cardFocusX / 100 } : null
}

export function Home({ cities, slides, heroCopy, activities }: HomeProps) {
  const live = cities.find((city) => !city.comingSoon && city.serviceCount > 0) ?? null
  const services = cities.reduce((sum, city) => sum + city.serviceCount, 0)
  const { locale } = useLanguage()
  const root = useRef<HTMLDivElement>(null)
  useReveal(root, locale)
  return (
    <div ref={root} className="hm">
      <Nav />
      <main id="main">
        <Hero slides={slides} heroCopy={heroCopy} cities={cities} />
        <Story photo={live?.image ?? null} />
        <Pricing />
        <Faq />
        <Journey cities={cities} />
        <Activities activities={activities} city={live?.city ?? null} />
        <Why services={services} />
        <Partners backdrop={backdrop(slides, 'ouarzazate', -2)} />
        <Closing backdrop={backdrop(slides, 'sahara', -1)} live={live} />
      </main>
      <Footer />
    </div>
  )
}
