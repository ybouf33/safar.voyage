'use client'

import { useMemo } from 'react'
import Image from 'next/image'
import {
  ArrowRight,
  Building2,
  Compass,
  Landmark,
  LayoutGrid,
  Mountain,
  MountainSnow,
  Plane,
  Sun,
  Umbrella,
  Waves,
  type LucideIcon,
} from 'lucide-react'
import type { CategoryRow, CityRow } from './types'
import { LanguageProvider, useLanguage } from './language'
import { useSt } from './start-i18n'
import { ScrollReveal } from './scroll-reveal'
import { SiteNav } from './site-nav'
import { SiteFooter } from './site-footer'
import { TripWizard, type TripPrefill } from './trip-wizard'

/* -------------------------------------------------------------------------- */
/*  Data                                                                      */
/* -------------------------------------------------------------------------- */

type CategoryKey = string

export type Destination = {
  key: string
  name: string
  tagline: string
  category: string
  image: string
  focus: string
  lat: number
  lon: number
  description: string
  /** Activity keys this destination is recommended for (empty for API rows). */
  activities?: string[]
  /** Not bookable yet: shown greyed out with a "Coming soon" badge. */
  comingSoon?: boolean
}

export const DESTINATIONS: Destination[] = [
  {
    key: 'marrakech',
    name: 'Marrakech',
    tagline: 'The Red City',
    category: 'cities',
    image: '/media/destinations/marrakech.jpg',
    focus: '50% 38%',
    lat: 31.6295,
    lon: -7.9811,
    description:
      'Rose-coloured walls, buzzing souks and the call to prayer over Jemaa el-Fna. Marrakech is the gateway to the south, with riads, gardens and the High Atlas on its doorstep.',
    activities: ['riad-craft', 'food-walk'],
  },
  {
    key: 'chefchaouen',
    name: 'Chefchaouen',
    tagline: 'The Blue Pearl',
    category: 'mountains',
    image: '/media/destinations/chefchaouen.jpg',
    focus: '50% 50%',
    lat: 35.1688,
    lon: -5.2636,
    description:
      'A hillside town washed in blue, tucked into the Rif mountains. Slow lanes, craft workshops and easy hikes into the surrounding peaks.',
    activities: ['hiking', 'medina-walk'],
  },
  {
    key: 'merzouga',
    name: 'Merzouga',
    tagline: 'The Golden Dunes',
    category: 'deserts',
    image: '/media/destinations/merzouga.jpg',
    focus: '50% 58%',
    lat: 31.0802,
    lon: -4.0134,
    description:
      'The edge of the Erg Chebbi dunes. Camel treks at sunset, desert camps under the stars and the quiet of the Sahara stretching in every direction.',
    activities: ['dune-safari', 'camel-trek'],
  },
  {
    key: 'agadir',
    name: 'Agadir',
    tagline: 'The Atlantic Coast',
    category: 'coast',
    image: '/media/destinations/agadir.jpg',
    focus: '50% 55%',
    lat: 30.4278,
    lon: -9.5981,
    description:
      'A wide crescent of sand, a palm-lined seafront promenade and year-round sun on the southern Atlantic coast — easy days and fresh seafood.',
    activities: ['surf', 'coastal-drive'],
  },
  {
    key: 'essaouira',
    name: 'Essaouira',
    tagline: 'The City of the Wind',
    category: 'coast',
    image: '/media/destinations/essaouira.jpg',
    focus: '50% 55%',
    lat: 31.5085,
    lon: -9.7595,
    description:
      'White-and-blue ramparts, a working fishing port and breezy squares. A favourite of artists, surfers and anyone who likes their coast calm.',
    activities: ['seafood-walk', 'wind-sport'],
  },
]

/**
 * Destinations shown in the trip planner, built from the cities table (managed in admin).
 * Missing fields fall back to the built-in destination with the same key/name so legacy
 * rows and cities created with only a name still render cleanly. When the API returned
 * nothing the built-in list is used as-is.
 */
export function buildDestinations(cities: CityRow[]): Destination[] {
  if (cities.length === 0) return DESTINATIONS
  return cities.map((row) => {
    const key =
      row.slug ||
      row.city
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') ||
      'city'
    const fallback = DESTINATIONS.find(
      (dest) => dest.key === key || dest.name.toLowerCase() === row.city.toLowerCase(),
    )
    return {
      key,
      name: row.city,
      tagline: row.tagline || fallback?.tagline || 'Morocco',
      category: row.category ?? fallback?.category ?? 'cities',
      image: row.image || fallback?.image || DESTINATIONS[0].image,
      focus: row.focus || fallback?.focus || '50% 50%',
      lat: row.lat || fallback?.lat || DESTINATIONS[0].lat,
      lon: row.lon || fallback?.lon || DESTINATIONS[0].lon,
      description: row.description || fallback?.description || '',
      activities: (row as { activities?: string[] }).activities ?? fallback?.activities ?? [],
      comingSoon: Boolean(row.comingSoon),
    }
  })
}

export const CATEGORIES: Array<{
  key: CategoryKey
  label: string
  Icon?: LucideIcon
  iconClass?: string
}> = [
    { key: 'all', label: 'All', Icon: LayoutGrid, iconClass: 'text-[#475569]' },
    { key: 'cities', label: 'Cities', Icon: Landmark, iconClass: 'text-[#475569]' },
    { key: 'deserts', label: 'Deserts', Icon: Sun, iconClass: 'text-[#b45309]' },
    { key: 'mountains', label: 'Mountains', Icon: Mountain, iconClass: 'text-[#3b82f6]' },
    { key: 'coast', label: 'Coast', Icon: Waves, iconClass: 'text-[#3b82f6]' },
  ]

const CATEGORY_ICON_GLYPHS: Record<string, LucideIcon> = {
  compass: Compass,
  building: Building2,
  mountain: Mountain,
  'mountain-snow': MountainSnow,
  waves: Waves,
  sun: Sun,
  landmark: Landmark,
  umbrella: Umbrella,
}

const CATEGORY_ICON_CLASSES: Record<string, string> = {
  compass: 'text-[#f97316]',
  building: 'text-[#475569]',
  mountain: 'text-[#b45309]',
  'mountain-snow': 'text-[#3b82f6]',
  waves: 'text-[#3b82f6]',
  sun: 'text-[#f59e0b]',
  landmark: 'text-[#0f766e]',
  umbrella: 'text-[#f97316]',
}

/**
 * The icon each filter wears. The admin's icon name is a generic shape (a mountain, a
 * wave), which cannot tell Deserts from Mountains, so the filters we know by slug get the
 * icon that says what they actually filter; anything else keeps the admin's icon.
 */
const CATEGORY_ICON_BY_SLUG: Record<string, { Icon: LucideIcon; iconClass: string }> = {
  cities: { Icon: Landmark, iconClass: 'text-[#475569]' },
  deserts: { Icon: Sun, iconClass: 'text-[#b45309]' },
  mountains: { Icon: Mountain, iconClass: 'text-[#3b82f6]' },
  coast: { Icon: Waves, iconClass: 'text-[#3b82f6]' },
}

/**
 * Filter pills built from the categories table (managed in admin). Falls back to the
 * built-in list when the API returned nothing so the explorer keeps working offline.
 */
export function buildCategoryPills(categories: CategoryRow[]): Array<{
  key: CategoryKey
  label: string
  Icon?: LucideIcon
  iconClass?: string
}> {
  if (categories.length === 0) return CATEGORIES
  return [
    { key: 'all', label: 'All', Icon: LayoutGrid, iconClass: 'text-[#475569]' },
    ...categories.map((category) => {
      const known = CATEGORY_ICON_BY_SLUG[category.slug]
      return {
        key: category.slug,
        label: category.name,
        Icon: known?.Icon ?? CATEGORY_ICON_GLYPHS[category.icon],
        iconClass: known?.iconClass ?? CATEGORY_ICON_CLASSES[category.icon],
      }
    }),
  ]
}

/** Display label of a city category key, using admin category names when available. */
export function categoryLabelFor(slug: string, categories: CategoryRow[] = []): string {
  const found = categories.find((category) => category.slug === slug)
  if (found) return found.name
  const builtIn = CATEGORIES.find((category) => category.key === slug)
  if (builtIn) return builtIn.label
  return slug.charAt(0).toUpperCase() + slug.slice(1)
}

export const FIELD_LABEL = 'mb-1.5 block text-[11px] font-bold uppercase tracking-[0.12em] text-[#6b7280] max-sm:mb-1 max-sm:text-[10px]'
export const FIELD_INPUT =
  'h-12 w-full rounded-[18px] border border-[#f0e4da] bg-[#fffdfb] px-4 text-sm font-semibold text-[#1e2139] outline-none transition placeholder:font-normal placeholder:text-[#b3b7c4] focus:border-[#f97316] focus:bg-white focus:ring-4 focus:ring-[#f97316]/10 max-sm:h-11'

export const PRIMARY_BUTTON =
  'group inline-flex h-12 items-center justify-center gap-2 rounded-full bg-gradient-to-b from-[#fb923c] to-[#ea580c] px-7 text-sm font-bold text-white shadow-[0_16px_30px_-12px_rgba(234,88,12,0.9)] transition-all hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f97316] focus-visible:ring-offset-2 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70'

/* -------------------------------------------------------------------------- */
/*  Small glyphs                                                              */
/* -------------------------------------------------------------------------- */

export function Sparkle({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M12 1.5c.9 5.6 4.9 9.6 10.5 10.5C16.9 12.9 12.9 16.9 12 22.5 11.1 16.9 7.1 12.9 1.5 12 7.1 11.1 11.1 7.1 12 1.5Z" />
    </svg>
  )
}

export function PinGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2a7.2 7.2 0 0 0-7.2 7.2c0 5.4 6.1 12 7.2 12.8 1.1-.8 7.2-7.4 7.2-12.8A7.2 7.2 0 0 0 12 2Zm0 9.6a2.4 2.4 0 1 1 0-4.8 2.4 2.4 0 0 1 0 4.8Z"
      />
    </svg>
  )
}

/* -------------------------------------------------------------------------- */
/*  Page                                                                      */
/* -------------------------------------------------------------------------- */

export function StartTripPage({
  cities,
  categories = [],
  prefill = {},
}: {
  cities: CityRow[]
  categories?: CategoryRow[]
  prefill?: TripPrefill
}) {
  return (
    <LanguageProvider>
      <StartTripContent cities={cities} categories={categories} prefill={prefill} />
    </LanguageProvider>
  )
}

function StartTripContent({ cities, categories, prefill }: { cities: CityRow[]; categories: CategoryRow[]; prefill: TripPrefill }) {
  const { locale, dir } = useLanguage()
  const st = useSt()
  const destinations = useMemo(() => buildDestinations(cities), [cities])

  function scrollToPlanner() {
    document.getElementById('start-planner')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div
      dir={dir}
      lang={locale}
      className="landing-page min-h-screen bg-[#fdf3ea] font-sans text-[#1e2139] antialiased max-sm:h-[100dvh] max-sm:min-h-0 max-sm:overflow-hidden"
    >
      <ScrollReveal />
      <div className="max-sm:hidden">
        <SiteNav variant="light" />
      </div>

      <main className="relative overflow-hidden max-sm:h-full">
        {/* ================================================================ */}
        {/*  HERO                                                            */}
        {/* ================================================================ */}
        <section className="relative overflow-hidden pb-12 pt-24 max-sm:hidden sm:pb-16 sm:pt-28">
          {/* Faded Marrakech photo on the right */}
          <div
            className="pointer-events-none absolute inset-y-0 right-0 w-[74%] sm:w-[68%] lg:w-[64%]"
            aria-hidden="true"
          >
            <Image
              src="/media/destinations/marrakech.jpg"
              alt=""
              fill
              priority
              sizes="(min-width: 1024px) 64vw, 74vw"
              className="object-cover object-[56%_42%] brightness-[1.1] saturate-[0.88] [mask-image:linear-gradient(to_right,transparent_0%,rgba(0,0,0,0.55)_26%,black_52%)]"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#fdf3ea] via-[#fdf3ea]/40 to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-b from-[#fbd0b4]/40 via-transparent to-[#fdf3ea]" />
            <div className="absolute inset-0 bg-[#f7b98f]/20 mix-blend-screen" />
          </div>

          {/* Soft clouds + birds + dashed flight path */}
          <div
            className="pointer-events-none absolute bottom-8 left-[30%] hidden h-16 w-56 rounded-full bg-white/60 blur-2xl lg:block"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute bottom-16 left-[42%] hidden h-12 w-40 rounded-full bg-white/50 blur-2xl lg:block"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute left-[38%] top-16 hidden h-32 w-[40%] max-w-[600px] lg:block"
            aria-hidden="true"
          >
            <svg viewBox="0 0 560 150" className="absolute inset-0 h-full w-full" fill="none">
              <path
                d="M6 104C118 18 306 8 474 58"
                stroke="#e08a5c"
                strokeWidth="2"
                strokeLinecap="round"
                strokeDasharray="7 9"
                opacity=".85"
              />
              <path d="M126 46c6-7 12-7 18 0 6-7 12-7 18 0" stroke="#d98e66" strokeWidth="2" strokeLinecap="round" />
              <path d="M182 66c5-6 10-6 15 0 5-6 10-6 15 0" stroke="#d98e66" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            <Plane
              className="absolute left-[84%] top-[39%] h-7 w-7 -translate-x-1/2 -translate-y-1/2 rotate-[18deg] text-[#f97316] drop-shadow-[0_6px_8px_rgba(234,88,12,0.35)]"
              aria-hidden="true"
            />
          </div>

          <div className="relative mx-auto max-w-[1380px] px-4 sm:px-8">
            <div className="max-w-[620px]">
              <p className="inline-flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.18em] text-[#f97316]">
                <Sparkle className="h-4 w-4" />
                {st('Plan your trip')}
              </p>
              <h1 className="mt-2.5 font-serif text-[2.45rem] font-bold leading-[1.02] tracking-[-0.02em] text-[#1e2139] sm:text-[3.1rem] xl:text-[3.55rem]">
                {st('Your next adventure')}
                <br />
                <span className="relative inline-block">
                  {st('starts here')}
                  <svg
                    viewBox="0 0 320 36"
                    fill="none"
                    className="absolute -bottom-2.5 left-0 h-[18px] w-[112%] max-w-none sm:-bottom-3 sm:h-[22px]"
                    aria-hidden="true"
                  >
                    <path
                      d="M8 13C72 34 192 36 296 12"
                      stroke="#f97316"
                      strokeWidth="7"
                      strokeLinecap="round"
                    />
                    <path
                      d="M272 3L302 11L278 29"
                      stroke="#f97316"
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
              </h1>
              <p className="mt-6 max-w-[430px] text-[15px] leading-relaxed text-[#4b5563] sm:text-base">
                {st('Choose your destination, explore activities, and create your perfect trip in Morocco.')}
              </p>
            </div>
          </div>
        </section>

        <TripWizard destinations={destinations} categories={categories} prefill={prefill} />

        <div className="h-14 max-sm:hidden sm:h-16" aria-hidden="true" />

        {/* ================================================================ */}
        {/*  READY TO GO BANNER                                              */}
        {/* ================================================================ */}
        <section className="mx-auto max-w-[1380px] px-4 pb-20 pt-2 max-sm:hidden sm:px-8">
          <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-r from-[#1e2139] via-[#22264a] to-[#171830] p-8 text-white shadow-[0_34px_66px_-32px_rgba(23,24,48,0.9)] sm:p-11">
            <div
              className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-[#f97316]/25 blur-3xl"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-[#fb923c]/10 blur-3xl"
              aria-hidden="true"
            />
            <div className="relative flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
              <div>
                <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-[#fdba74]">
                  <Sparkle className="h-3.5 w-3.5" />
                  {st('Ready to go?')}
                </p>
                <h2 className="mt-3 font-serif text-2xl font-bold tracking-[-0.01em] sm:text-3xl">
                  {st('Turn your plan into a real journey')}
                </h2>
                <p className="mt-2 max-w-md text-sm leading-relaxed text-white/70">
                  {st('Book your trip now and experience the magic of Morocco — every line confirmed by a partner before you pay.')}
                </p>
              </div>
              <button
                type="button"
                onClick={scrollToPlanner}
                className="group inline-flex h-12 shrink-0 items-center gap-2.5 rounded-full bg-gradient-to-b from-[#fb923c] to-[#ea580c] px-7 text-sm font-bold text-white shadow-[0_18px_36px_-14px_rgba(234,88,12,0.85)] transition-all hover:brightness-105 active:scale-[0.98]"
              >
                {st('Start booking')}
                <ArrowRight
                  className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>
        </section>
      </main>

      <div className="max-sm:hidden">
        <SiteFooter />
      </div>
    </div>
  )
}
