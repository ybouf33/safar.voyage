'use client'

import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, MapPin, Plane } from 'lucide-react'
import { CITY_NAMES_AR, type Destination } from './destinations-data'
import { LanguageProvider, useLanguage } from './language'
import { useSt } from './start-i18n'
import { SiteNav } from './site-nav'
import { SiteFooter } from './site-footer'

/** The city's name and tagline in the reader's language. */
function useCityWords() {
  const { locale, t } = useLanguage()
  return {
    name: (city: Destination) => (locale === 'ar' ? CITY_NAMES_AR[city.key] ?? city.name : city.name),
    tagline: (city: Destination) => t.hero.cityTaglines[city.key as keyof typeof t.hero.cityTaglines] ?? city.tagline,
  }
}

/** "Live now" and "Coming soon" are the two honest states a city can be in. */
function StatusPill({ live }: { live: boolean }) {
  const st = useSt()
  return (
    <span
      className={
        live
          ? 'inline-flex items-center gap-1.5 rounded-full bg-[#0f766e] px-3 py-1.5 text-[12px] font-bold uppercase tracking-[0.08em] text-white'
          : 'inline-flex items-center gap-1.5 rounded-full bg-[#f6e7d6] px-3 py-1.5 text-[12px] font-bold uppercase tracking-[0.08em] text-[#8a5a3c]'
      }
    >
      <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
      {live ? st('Live now') : st('Coming soon')}
    </span>
  )
}

function CityLinks({ cities }: { cities: Destination[] }) {
  const st = useSt()
  const words = useCityWords()
  if (cities.length === 0) return null
  return (
    <ul className="mt-5 grid gap-2 sm:grid-cols-2">
      {cities.map((city) => (
        <li key={city.key}>
          <Link
            href={`/destinations/${city.key}`}
            className="flex items-center justify-between gap-3 rounded-[16px] border border-[#f2e3d6] bg-white px-4 py-3 transition-colors hover:border-[#f7c7a4]"
          >
            <span className="min-w-0">
              <span className="block truncate text-[14px] font-bold text-[#1e2139]">{words.name(city)}</span>
              <span className="block truncate text-[12px] text-[#6b7280]">{city.comingSoon ? st('Coming soon') : st('Live now')}</span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-safar-orangeInk rtl:rotate-180" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** One city's page: what it is, whether we run trips there, and what to do next. */
export function DestinationView({ city, others }: { city: Destination; others: Destination[] }) {
  return (
    <LanguageProvider>
      <DestinationBody city={city} others={others} />
    </LanguageProvider>
  )
}

function DestinationBody({ city, others }: { city: Destination; others: Destination[] }) {
  const st = useSt()
  const { locale, dir } = useLanguage()
  const words = useCityWords()
  const live = !city.comingSoon
  const liveCity = others.find((other) => !other.comingSoon)
  return (
    <div dir={dir} lang={locale} className="min-h-screen bg-[#FFF8F2] font-sans text-[#1e2139] antialiased">
      <SiteNav variant="light" />
      <main className="mx-auto max-w-[1100px] px-4 pb-16 pt-24 sm:px-8 sm:pt-28">
        <nav aria-label={st('Breadcrumb')} className="mb-4 text-[12px] font-semibold text-[#6b7280]">
          <Link href="/destinations" className="inline-flex min-h-[2.75rem] items-center hover:text-safar-orangeInk">
            {st('Destinations')}
          </Link>
          <span aria-hidden="true"> / </span>
          <span className="text-[#1e2139]">{words.name(city)}</span>
        </nav>

        <div className="relative overflow-hidden rounded-[26px] border-[3px] border-white shadow-[0_24px_58px_rgba(195,120,70,0.18)]">
          <div className="relative h-[300px] w-full sm:h-[380px]">
            <Image
              src={city.image}
              alt={words.name(city)}
              fill
              priority
              sizes="(max-width: 1100px) 100vw, 1100px"
              className="object-cover"
              style={{ objectPosition: city.focus }}
            />
            <div
              className="absolute inset-0"
              aria-hidden="true"
              style={{ background: 'linear-gradient(180deg, rgba(16,20,26,0.18) 0%, rgba(16,20,26,0.06) 42%, rgba(14,12,10,0.86) 100%)' }}
            />
            <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7">
              <StatusPill live={live} />
              <h1 className="mt-2 font-display text-[38px] font-bold leading-none tracking-[-0.02em] text-white sm:text-[52px]">{words.name(city)}</h1>
              {words.tagline(city) ? <p className="mt-2 text-[15px] font-medium text-white/90">{words.tagline(city)}</p> : null}
            </div>
          </div>
        </div>

        <div className="mt-8 grid gap-8 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div>
            <h2 className="font-display text-[22px] font-bold text-[#162332]">{st('What it is')}</h2>
            <p className="mt-2 max-w-[60ch] text-[14.5px] leading-relaxed text-[#4D5968]">
              {city.description || st('We have not written this city up yet.')}
            </p>

            <h2 className="mt-8 font-display text-[22px] font-bold text-[#162332]">
              {live ? st('Do we run trips here?') : st('Not yet.')}
            </h2>
            {live ? (
              <p className="mt-2 max-w-[60ch] text-[14.5px] leading-relaxed text-[#4D5968]">
                {st('Yes. We plan trips to {city} today. Every stay, activity and transfer in a plan comes from a partner we work with there, and nothing is booked until that partner confirms it.', { city: words.name(city) })}
              </p>
            ) : (
              <p className="mt-2 max-w-[60ch] text-[14.5px] leading-relaxed text-[#4D5968]">
                {st('We are still signing partners in {city}. A city goes live on this site when we can confirm every line of a plan in it, so we do not sell trips here yet and we will not pretend otherwise.', { city: words.name(city) })}
              </p>
            )}

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href={live ? `/start?city=${encodeURIComponent(city.name)}` : `/start${liveCity ? `?city=${encodeURIComponent(liveCity.name)}` : ''}`}
                className="inline-flex h-12 items-center gap-2 rounded-full px-6 text-[14px] font-bold text-white shadow-[0_16px_30px_-12px_rgba(168,67,26,0.9)] transition-all hover:brightness-105 active:scale-[0.98] bg-safar-orange"
              >
                <Plane className="h-4 w-4" aria-hidden="true" />
                {live ? st('Start a trip in {city}', { city: words.name(city) }) : st('Start a trip in {city}', { city: liveCity ? words.name(liveCity) : 'Marrakech' })}
              </Link>
              <Link
                href="/destinations"
                className="inline-flex h-12 items-center gap-2 rounded-full border border-[#f2e3d6] bg-white px-5 text-[14px] font-bold text-[#1e2139] transition-colors hover:border-[#f7c7a4]"
              >
                {st('All destinations')}
              </Link>
            </div>
          </div>

          <aside className="rounded-[22px] border border-[#f2e3d6] bg-white p-5">
            <h2 className="font-display text-[18px] font-bold text-[#162332]">{st('Other cities')}</h2>
            <CityLinks cities={others} />
          </aside>
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}

/** The index behind "See all": every city the site knows, each with its own page. */
export function DestinationsIndex({ cities }: { cities: Destination[] }) {
  return (
    <LanguageProvider>
      <IndexBody cities={cities} />
    </LanguageProvider>
  )
}

function IndexBody({ cities }: { cities: Destination[] }) {
  const st = useSt()
  const { locale, dir } = useLanguage()
  const words = useCityWords()
  const live = cities.filter((city) => !city.comingSoon)
  const soon = cities.filter((city) => city.comingSoon)
  return (
    <div dir={dir} lang={locale} className="min-h-screen bg-[#FFF8F2] font-sans text-[#1e2139] antialiased">
      <SiteNav variant="light" />
      <main className="mx-auto max-w-[1100px] px-4 pb-16 pt-24 sm:px-8 sm:pt-28">
        <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-safar-orangeInk">{st('Destinations')}</p>
        <h1 className="mt-2 font-display text-[34px] font-bold leading-tight text-[#162332] sm:text-[44px]">{st('Where we run trips')}</h1>
        <p className="mt-3 max-w-[60ch] text-[14.5px] leading-relaxed text-[#4D5968]">
          {live.length > 0
            ? st('{live} live, {soon} coming soon. A city is live only when partners there can confirm what we plan.', { live: live.length, soon: soon.length })
            : st('Nothing is live right now. We are signing partners before we sell anything.')}
        </p>

        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cities.map((city) => (
            <li key={city.key}>
              <Link
                href={`/destinations/${city.key}`}
                className="group block overflow-hidden rounded-[22px] border-[3px] border-white bg-white shadow-[0_16px_38px_rgba(195,120,70,0.12)] transition-all hover:-translate-y-1 hover:shadow-[0_24px_52px_rgba(168,67,26,0.2)]"
              >
                <span className="relative block h-[180px] w-full">
                  <Image src={city.image} alt="" fill sizes="(max-width: 640px) 100vw, 360px" className="object-cover" style={{ objectPosition: city.focus }} />
                  <span className="absolute start-3 top-3">
                    <StatusPill live={!city.comingSoon} />
                  </span>
                </span>
                <span className="block p-4">
                  <span className="block font-display text-[19px] font-bold text-[#162332]">{words.name(city)}</span>
                  <span className="mt-0.5 block text-[13px] text-[#52606F]">{words.tagline(city)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </main>
      <SiteFooter />
    </div>
  )
}
