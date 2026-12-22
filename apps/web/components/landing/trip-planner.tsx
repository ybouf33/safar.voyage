'use client'

import { useState, type CSSProperties } from 'react'
import Image from 'next/image'
import { ArrowRight, Check, Compass, MapPin, Menu, Plane, SlidersHorizontal } from 'lucide-react'
import type { CityRow } from './types'
import { Eyebrow, StarMark } from './bits'
import { TripForm } from './trip-form'
import { useLanguage } from './language'

const MINI_DESTINATIONS = [
  { key: 'sahara', name: 'Sahara Desert', image: '/media/destinations/sahara.jpg' },
  { key: 'chefchaouen', name: 'Chefchaouen', image: '/media/destinations/chefchaouen.jpg' },
  { key: 'essaouira', name: 'Essaouira', image: '/media/destinations/essaouira.jpg' },
] as const

/**
 * The trip planner sits directly under the hero, pairing the interactive
 * Safar planner showcase with the live trip request form.
 */
export function TripPlanner({ cities }: { cities: CityRow[] }) {
  const { t } = useLanguage()
  const f = t.hero.form
  const s = t.hero.showcase
  const [budgetVal, setBudgetVal] = useState(900)
  const [travellersVal, setTravellersVal] = useState(2)

  function scrollToForm() {
    document.getElementById('trip-form-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  return (
    <section
      id="trip-form"
      className="relative scroll-mt-[4.25rem] overflow-hidden bg-safar-cream pb-10 pt-14 sm:scroll-mt-[4.75rem] sm:pb-14 sm:pt-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* Showcase card matching the "A Smarter Planner" design */}
        <div
          data-reveal
          className="relative overflow-hidden rounded-[2rem] border border-white/80 bg-gradient-to-br from-[#fdf8f4] via-[#faeadd] to-[#f4dbca] px-6 py-10 shadow-[0_32px_70px_-36px_rgba(143,63,31,0.28)] sm:px-10 sm:py-12 lg:px-12 lg:py-14"
        >
          {/* Decorative Moroccan rosette, dotted flight path & subtle planes */}
          <StarMark
            className="pointer-events-none -bottom-16 -start-16 absolute h-72 w-72 text-safar-clay/[0.08]"
            aria-hidden="true"
          />
          <svg
            viewBox="0 0 900 400"
            className="pointer-events-none absolute inset-0 h-full w-full opacity-35"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M210,360 C320,250 420,310 560,210 C690,120 790,140 870,60"
              stroke="#d48c68"
              strokeWidth="1.5"
              strokeDasharray="6 6"
            />
          </svg>
          <Plane
            className="pointer-events-none absolute end-8 top-7 h-5 w-5 rotate-12 text-safar-clay/65"
            aria-hidden="true"
          />
          <Plane
            className="pointer-events-none absolute bottom-6 end-10 h-5 w-5 rotate-45 text-safar-clay/50"
            aria-hidden="true"
          />
          <MapPin
            className="pointer-events-none absolute bottom-20 start-[42%] hidden h-6 w-6 text-safar-clay/35 lg:block"
            aria-hidden="true"
          />

          <div className="relative grid items-center gap-10 lg:grid-cols-[0.88fr_1.12fr] lg:gap-10">
            {/* Left copy column */}
            <div>
              <Eyebrow>{s.eyebrow}</Eyebrow>
              <h2 className="mt-4 font-serif text-4xl font-bold leading-[1.06] tracking-tight text-safar-ink sm:text-[2.75rem]">
                {s.title}
              </h2>
              <p className="mt-4 max-w-md text-[15px] leading-relaxed text-safar-ink/70">{s.subtitle}</p>

              <ul className="mt-6 space-y-3">
                {s.bullets.map((bullet) => (
                  <li key={bullet} className="flex items-center gap-3 text-sm font-medium text-safar-ink/85">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-safar-clay text-white">
                      <Check className="h-3 w-3" strokeWidth={2.6} aria-hidden="true" />
                    </span>
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>

              <button
                type="button"
                onClick={scrollToForm}
                className="group mt-7 inline-flex h-11 items-center gap-2.5 rounded-full bg-safar-clay px-6 text-sm font-semibold text-white shadow-[0_18px_36px_-14px_rgba(180,85,45,0.85)] transition-colors hover:bg-safar-clayDark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-safar-clay focus-visible:ring-offset-2"
              >
                {f.submit}
                <ArrowRight
                  className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
                  aria-hidden="true"
                />
              </button>
            </div>

            {/* Right twin-card app + filters UI */}
            <div className="relative mx-auto flex w-full max-w-[34rem] items-center justify-center lg:justify-end">
              {/* Main white app preview card */}
              <div className="relative z-10 w-full max-w-[23.5rem] rounded-[1.5rem] bg-white p-4 shadow-[0_30px_65px_-25px_rgba(28,25,23,0.28)] sm:-rotate-1 sm:p-5">
                {/* Mini app header */}
                <div className="flex items-center justify-between pb-3.5">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-safar-clay text-white">
                      <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="font-serif text-base font-bold tracking-tight text-safar-ink">Safar.</span>
                  </div>
                  <Menu className="h-4 w-4 text-safar-ink/55" aria-hidden="true" />
                </div>

                {/* Featured Marrakech card */}
                <div className="relative h-44 overflow-hidden rounded-[1.1rem] sm:h-48">
                  <Image
                    src="/media/destinations/hero-marrakech.jpg"
                    alt="Marrakech"
                    fill
                    sizes="380px"
                    className="object-cover object-[50%_40%]"
                  />
                  <div
                    className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent"
                    aria-hidden="true"
                  />
                  <div className="absolute inset-x-3.5 bottom-3 flex items-end justify-between gap-2 text-white">
                    <div>
                      <p className="font-serif text-xl font-bold leading-tight">Marrakech</p>
                      <p className="text-[12px] text-white/80">{t.hero.cityTaglines.marrakech}</p>
                    </div>
                    <button
                      type="button"
                      onClick={scrollToForm}
                      aria-label={f.submit}
                      className="relative flex h-8 w-8 items-center justify-center rounded-full bg-white text-safar-ink shadow-md transition-transform after:absolute after:-inset-1.5 after:content-[''] hover:scale-105"
                    >
                      <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Popular destinations row */}
                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-safar-ink">{s.popular}</span>
                    <a
                      href="#destinations"
                      className="inline-flex items-center gap-1 font-medium text-safar-ink/55 hover:text-safar-clay"
                    >
                      {s.seeAll}
                      <ArrowRight className="h-3 w-3 rtl:rotate-180" aria-hidden="true" />
                    </a>
                  </div>

                  <div className="mt-2.5 grid grid-cols-3 gap-2">
                    {MINI_DESTINATIONS.map((item) => (
                      <div key={item.key} className="relative h-24 overflow-hidden rounded-xl">
                        <Image
                          src={item.image}
                          alt={item.name}
                          fill
                          sizes="120px"
                          className="object-cover"
                        />
                        <div
                          className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent"
                          aria-hidden="true"
                        />
                        <span className="absolute inset-x-1.5 bottom-1.5 truncate text-[12px] font-semibold text-white">
                          {item.name}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Overlapping dark Filters card */}
              <div className="relative z-20 -ms-8 hidden w-56 shrink-0 translate-y-4 rotate-2 rounded-[1.35rem] bg-[#1f1714] p-4 text-white shadow-[0_28px_60px_-20px_rgba(0,0,0,0.55)] sm:block">
                <div className="flex items-center justify-between pb-3">
                  <span className="font-serif text-sm font-semibold">{s.filters}</span>
                  <SlidersHorizontal className="h-3.5 w-3.5 text-white/60" aria-hidden="true" />
                </div>

                <div className="space-y-4">
                  <div>
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="text-white/70">{s.budgetLabel}</span>
                      <span className="font-semibold text-white">200 – {budgetVal}</span>
                    </div>
                    <input
                      type="range"
                      min={200}
                      max={2500}
                      step={50}
                      value={budgetVal}
                      onChange={(e) => setBudgetVal(Number(e.target.value))}
                      aria-label={s.budgetLabel}
                      className="mt-2 h-1.5 w-full cursor-pointer accent-safar-clay"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="text-white/70">{s.travellersLabel}</span>
                      <span className="font-semibold text-white">1 – {travellersVal}</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={8}
                      step={1}
                      value={travellersVal}
                      onChange={(e) => setTravellersVal(Number(e.target.value))}
                      aria-label={s.travellersLabel}
                      className="mt-2 h-1.5 w-full cursor-pointer accent-safar-clay"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={scrollToForm}
                    className="mt-1 h-9 w-full rounded-xl bg-safar-clay text-xs font-semibold text-white transition-colors hover:bg-safar-clayDark"
                  >
                    {s.applyFilters}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Live trip request form */}
        <div
          id="trip-form-card"
          data-reveal
          style={{ '--reveal-delay': '60ms' } as CSSProperties}
          className="mt-8"
        >
          <TripForm cities={cities} />
        </div>
      </div>
    </section>
  )
}
