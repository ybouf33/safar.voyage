'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Compass,
  Heart,
  MapPin,
  Plane,
  ShieldCheck,
  Zap,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useLanguage } from './language'
import type { Locale } from './dictionary'
import { formatMoney } from './format'
import type { ActivityCard } from './types'

type ActivitiesCopy = {
  badge: string
  titleBefore: string
  titleMiddle: string
  titleHighlight: string
  subtitle: string
  cta: string
  viewDetails: string
  previous: string
  next: string
  favorite: string
  /** Accessible name for a side card's own button, which brings the card forward. */
  showActivity: string
  /** Price suffix per catalogue unit, e.g. "/ person". */
  perUnit: Record<'night' | 'person' | 'group' | 'day' | 'trip', string>
  emptyTitle: string
  emptyBody: string
  pillars: readonly [string, string, string]
}

export const ACTIVITIES_COPY: Record<Locale, ActivitiesCopy> = {
  en: {
    badge: 'Discover Morocco',
    titleBefore: 'Discover',
    titleMiddle: 'unforgettable',
    titleHighlight: 'activities',
    subtitle: 'From cultural experiences to thrilling adventures, explore the best activities in your destination.',
    cta: 'Explore all activities',
    viewDetails: 'View details',
    previous: 'Previous activity',
    next: 'Next activity',
    favorite: 'Favorite',
    showActivity: 'Show this activity',
    perUnit: { night: '/ night', person: '/ person', group: '/ group', day: '/ day', trip: '/ trip' },
    emptyTitle: 'Activities are being added city by city',
    emptyBody:
      'We list an activity only when a local partner in that city can confirm it. Until then, tell us what you would like to do and we will plan around it.',
    pillars: ['Trusted\nReviews', 'Top Rated\nActivities', 'Instant\nBooking'],
  },
  es: {
    badge: 'Descubre Marruecos',
    titleBefore: 'Descubre',
    titleMiddle: 'actividades',
    titleHighlight: 'inolvidables',
    subtitle: 'De experiencias culturales a aventuras emocionantes, explora las mejores actividades de tu destino.',
    cta: 'Ver todas las actividades',
    viewDetails: 'Ver detalles',
    previous: 'Actividad anterior',
    next: 'Actividad siguiente',
    favorite: 'Añadir a favoritos',
    showActivity: 'Mostrar esta actividad',
    perUnit: { night: '/ noche', person: '/ persona', group: '/ grupo', day: '/ día', trip: '/ trayecto' },
    emptyTitle: 'Añadimos actividades ciudad por ciudad',
    emptyBody:
      'Solo publicamos una actividad cuando un socio local de esa ciudad puede confirmarla. Mientras tanto, cuéntanos qué te gustaría hacer y lo incluiremos en tu plan.',
    pillars: ['Reseñas\nfiables', 'Actividades\nmejor valoradas', 'Reserva\ninmediata'],
  },
  fr: {
    badge: 'Découvrez le Maroc',
    titleBefore: 'Découvrez',
    titleMiddle: 'des activités',
    titleHighlight: 'inoubliables',
    subtitle: 'Des expériences culturelles aux aventures palpitantes, découvrez les meilleures activités de votre destination.',
    cta: 'Voir toutes les activités',
    viewDetails: 'Voir les détails',
    previous: 'Activité précédente',
    next: 'Activité suivante',
    favorite: 'Ajouter aux favoris',
    showActivity: 'Afficher cette activité',
    perUnit: { night: '/ nuit', person: '/ personne', group: '/ groupe', day: '/ jour', trip: '/ trajet' },
    emptyTitle: 'Les activités arrivent ville par ville',
    emptyBody:
      'Nous ne publions une activité que lorsqu’un partenaire local de cette ville peut la confirmer. En attendant, dites-nous ce que vous aimeriez faire et nous le prévoirons dans votre plan.',
    pillars: ['Avis\nfiables', 'Activités les\nmieux notées', 'Réservation\ninstantanée'],
  },
  ar: {
    badge: 'اكتشف المغرب',
    titleBefore: 'اكتشف',
    titleMiddle: 'أنشطة',
    titleHighlight: 'لا تُنسى',
    subtitle: 'من التجارب الثقافية إلى المغامرات المثيرة، استكشف أفضل الأنشطة في وجهتك.',
    cta: 'استعرض جميع الأنشطة',
    viewDetails: 'عرض التفاصيل',
    previous: 'النشاط السابق',
    next: 'النشاط التالي',
    favorite: 'إضافة إلى المفضلة',
    showActivity: 'عرض هذا النشاط',
    perUnit: { night: '/ لليلة', person: '/ للشخص', group: '/ للمجموعة', day: '/ لليوم', trip: '/ للرحلة' },
    emptyTitle: 'نضيف الأنشطة مدينة بمدينة',
    emptyBody:
      'لا نعرض نشاطًا إلا عندما يستطيع شريك محلي في تلك المدينة تأكيده. إلى ذلك الحين، أخبرنا بما تودّ فعله وسنخطّط له.',
    pillars: ['تقييمات\nموثوقة', 'أنشطة\nالأعلى تقييماً', 'حجز\nفوري'],
  },
}

const TRUST_PILLARS = [
  { key: 'reviews', label: 'Trusted\nReviews', Icon: ShieldCheck },
  { key: 'rated', label: 'Top Rated\nActivities', Icon: MapPin },
  { key: 'instant', label: 'Instant\nBooking', Icon: Zap },
] as const

/** The deck shows the first few catalogue activities; the CTA opens the full list in the planner. */
const DECK_SIZE = 3

export function ActivitiesSection({ activities }: { activities: ActivityCard[] }) {
  const { locale } = useLanguage()
  const copy = ACTIVITIES_COPY[locale]
  const items = activities.slice(0, DECK_SIZE)
  const [centerIndex, setCenterIndex] = useState(0)
  const [liked, setLiked] = useState<Record<string, boolean>>({})
  const [fanned, setFanned] = useState(false)
  const [staggerEntrance, setStaggerEntrance] = useState(false)
  const sectionRef = useRef<HTMLElement>(null)

  const total = items.length
  const prevIndex = total > 0 ? (centerIndex - 1 + total) % total : 0
  const nextIndex = total > 0 ? (centerIndex + 1) % total : 0

  useEffect(() => {
    const el = sectionRef.current
    if (!el) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setFanned(true)
      return
    }
    let staggerTimer: number | undefined
    const clearStagger = () => {
      if (staggerTimer !== undefined) {
        window.clearTimeout(staggerTimer)
        staggerTimer = undefined
      }
    }
    // Replay the deck fan and stagger every time the section scrolls back in.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return
        if (entry.isIntersecting) {
          setStaggerEntrance(true)
          setFanned(true)
          clearStagger()
          staggerTimer = window.setTimeout(() => setStaggerEntrance(false), 700)
        } else {
          clearStagger()
          setStaggerEntrance(false)
          setFanned(false)
        }
      },
      // Start the deck entrance as soon as the section peeks into view.
      { threshold: 0.01 },
    )
    observer.observe(el)
    return () => {
      observer.disconnect()
      clearStagger()
    }
  }, [])

  function step(delta: number) {
    if (total < 2) return
    setCenterIndex((current) => (current + delta + total) % total)
  }

  function toggleLike(key: string) {
    setLiked((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  return (
    <section
      ref={sectionRef}
      id="activities"
      className="relative scroll-mt-24 overflow-hidden bg-gradient-to-br from-[#fffaf5] via-[#fdf3ea] to-[#faeae0] py-20 text-[#1b1f3b] sm:py-28"
    >
      {/* Subtle warm radial glows */}
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(168,67,26,0.10),_transparent_52%),radial-gradient(ellipse_at_bottom_left,_rgba(168,67,26,0.08),_transparent_50%)]"
        aria-hidden="true"
      />

      {/* Dashed flight curve + plane in upper right */}
      <svg
        viewBox="0 0 1200 180"
        className="pointer-events-none absolute inset-x-0 top-4 h-36 w-full opacity-55"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M420,95 C560,25 710,55 860,72 C935,80 990,72 1035,55"
          stroke="#e59a6f"
          strokeWidth="1.75"
          strokeDasharray="6 6"
        />
      </svg>
      <Plane
        className="pointer-events-none absolute end-14 top-10 hidden h-6 w-6 -rotate-12 text-[#1b1f3b]/75 sm:block"
        aria-hidden="true"
      />

      {/* Soft bottom-right Morocco silhouette wash */}
      <div
        className="pointer-events-none absolute bottom-0 end-0 h-56 w-full max-w-md opacity-20 [mask-image:radial-gradient(ellipse_80%_85%_at_80%_90%,black_20%,transparent_75%)]"
        aria-hidden="true"
      >
        <Image
          src="/media/destinations/marrakech.jpg"
          alt=""
          fill
          sizes="448px"
          className="object-cover object-[50%_28%] sepia-[0.2]"
        />
      </div>

      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-[0.82fr_1.18fr] lg:gap-8">
        {/* Left column */}
        <div>
          <div data-reveal>
            <span className="inline-flex items-center gap-2 rounded-full bg-[#fff1e6] px-3.5 py-1.5 text-xs font-semibold text-safar-orangeInk shadow-sm">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-safar-orange text-white">
                <Compass className="h-3 w-3" aria-hidden="true" />
              </span>
              {copy.badge}
            </span>

            <h2 className="mt-5 font-serif text-4xl font-bold leading-[1.06] tracking-tight text-[#1b1f3b] sm:text-5xl">
              {copy.titleBefore}
              <span className="block">{copy.titleMiddle}</span>
              <span className="relative inline-block text-safar-orangeInk">
                {copy.titleHighlight}
                <svg
                  viewBox="0 0 220 14"
                  className="absolute -bottom-2 start-0 w-full"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M3,10 C60,2 155,2 217,8"
                    stroke="#f06c21"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h2>
          </div>

          <p
            data-reveal
            style={{ '--reveal-delay': '40ms' } as CSSProperties}
            className="mt-6 max-w-md text-[15px] leading-relaxed text-[#4f5470]"
          >
            {copy.subtitle}
          </p>

          <Link
            href="/start"
            data-reveal
            style={{ '--reveal-delay': '80ms' } as CSSProperties}
            className="group mt-7 inline-flex h-12 items-center gap-2.5 rounded-full px-7 text-sm font-semibold text-white shadow-[0_18px_36px_-12px_rgba(168,67,26,0.65)] transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-safar-orange focus-visible:ring-offset-2 bg-safar-orange"
          >
            <Plane className="h-4 w-4 -rotate-12" aria-hidden="true" />
            <span>{copy.cta}</span>
            <ArrowRight
              className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
              aria-hidden="true"
            />
          </Link>

          {/* 3 Trust Pillars */}
          <div
            data-reveal
            style={{ '--reveal-delay': '120ms' } as CSSProperties}
            className="mt-9 grid max-w-sm grid-cols-3 divide-x divide-[#e8dcd2] rtl:divide-x-reverse"
          >
            {TRUST_PILLARS.map(({ key, Icon }, index) => (
              <div
                key={key}
                className="flex flex-col items-start px-3 first:ps-0 last:pe-0 sm:px-4"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#fff1e6] text-safar-orangeInk">
                  <Icon className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                </span>
                <p className="mt-2.5 whitespace-pre-line text-xs font-semibold leading-snug text-[#1b1f3b]">
                  {copy.pillars[index]}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Right column: catalogue activities, or the honest empty state */}
        <div>
          {total === 0 ? (
            <div className="mx-auto flex max-w-md flex-col items-center justify-center rounded-[1.6rem] border border-dashed border-[#e0d3c8] bg-white/80 px-7 py-12 text-center shadow-[0_24px_55px_-34px_rgba(30,33,57,0.28)]">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#fff1e6] text-safar-orangeInk">
                <Compass className="h-6 w-6" aria-hidden="true" />
              </span>
              <h3 className="mt-4 font-sans text-lg font-bold leading-snug text-[#1b1f3b]">
                {copy.emptyTitle}
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-[#4f5470]">{copy.emptyBody}</p>
              <Link
                href="/start"
                className="group mt-6 inline-flex h-11 items-center gap-2 rounded-full px-6 text-sm font-semibold text-white shadow-[0_16px_32px_-14px_rgba(168,67,26,0.6)] transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-safar-orange focus-visible:ring-offset-2 bg-safar-orange"
              >
                <span>{copy.cta}</span>
                <ArrowRight
                  className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
            </div>
          ) : (
            <>
              <div className="relative mx-auto flex h-[27rem] items-center justify-center sm:h-[28.5rem]">
                {items.map((item, index) => {
                  const isCenter = index === centerIndex
                  const isLeft = total > 1 && index === prevIndex
                  const isRight = total > 1 && index === nextIndex && !isLeft
                  const isLiked = Boolean(liked[item.id])

                  const slotTransform = !fanned
                    ? 'translate-x-0 translate-y-4 rotate-0 scale-90 opacity-0'
                    : isCenter
                      ? 'z-30 translate-x-0 translate-y-0 rotate-0 scale-100 opacity-100'
                      : isLeft
                        ? 'z-10 -translate-x-[58%] translate-y-3 -rotate-[6deg] scale-[0.88] opacity-95 hover:opacity-100 sm:-translate-x-[64%]'
                        : isRight
                          ? 'z-20 translate-x-[58%] translate-y-3 rotate-[6deg] scale-[0.88] opacity-95 hover:opacity-100 sm:translate-x-[64%]'
                          : 'z-0 translate-x-0 translate-y-6 scale-75 opacity-0'

                  return (
                    <article
                      key={item.id}
                      style={{
                        transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
                        transitionDelay: staggerEntrance ? `${index * 50}ms` : '0ms',
                      }}
                      className={cn(
                        'absolute flex w-[17rem] flex-col overflow-hidden rounded-[1.6rem] border border-white bg-white p-2.5 shadow-[0_30px_65px_-22px_rgba(30,33,57,0.2)] transition-all duration-500 will-change-transform motion-reduce:transition-none sm:w-[19.5rem] sm:p-3',
                        !isCenter && 'cursor-pointer',
                        slotTransform,
                      )}
                    >
                      {/* Card image: the city the activity runs in, when the catalogue has one */}
                      <div className="relative h-52 overflow-hidden rounded-[1.2rem] bg-gradient-to-br from-[#fff1e6] to-[#fae6da] sm:h-56">
                        {item.image ? (
                          <Image
                            src={item.image}
                            alt=""
                            fill
                            sizes="320px"
                            className="object-cover"
                            style={{ objectPosition: item.focus }}
                          />
                        ) : (
                          <span className="flex h-full items-center justify-center text-safar-orangeInk">
                            <Compass className="h-10 w-10" strokeWidth={1.6} aria-hidden="true" />
                          </span>
                        )}
                        <div
                          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-black/10"
                          aria-hidden="true"
                        />

                        {/* Favorite button, on the centre card only. The deck holds the
                            side cards at 0.88, which would shrink this 44px target to
                            38.7 while it sat there (finding 44). A side card is a peek:
                            tapping it brings it forward and the button returns at full
                            size, so nothing here is dead and nothing is under 44. */}
                        {isCenter ? (
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation()
                              toggleLike(item.id)
                            }}
                            aria-label={`${copy.favorite}: ${item.title}`}
                            className="absolute end-2.5 top-2.5 flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-[#1b1f3b]/65 shadow-sm transition-colors hover:text-safar-orangeInk"
                          >
                            <Heart
                              className={cn('h-4 w-4', isLiked && 'fill-safar-orangeInk text-safar-orangeInk')}
                              aria-hidden="true"
                            />
                          </button>
                        ) : (
                          <span
                            aria-hidden="true"
                            className="absolute end-2.5 top-2.5 flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-[#1b1f3b]/65 shadow-sm"
                          >
                            <Heart
                              className={cn('h-4 w-4', isLiked && 'fill-safar-orangeInk text-safar-orangeInk')}
                              aria-hidden="true"
                            />
                          </span>
                        )}
                      </div>

                      {/* Clean card body: every line comes from the catalogue */}
                      <div className="px-2 pb-1.5 pt-3.5">
                        <p className="flex items-center gap-1.5 text-xs font-medium text-[#6e738c]">
                          <MapPin className="h-3.5 w-3.5 text-safar-orangeInk" aria-hidden="true" />
                          <span>{item.city}</span>
                        </p>

                        <h3 className="mt-1 font-sans text-lg font-bold leading-snug text-[#1b1f3b]">
                          {item.title}
                        </h3>

                        <div className="mt-3.5 flex items-center justify-between gap-2 pt-1">
                          <p className="text-sm text-[#6e738c]">
                            <strong className="text-base font-extrabold text-[#1b1f3b]">
                              {formatMoney(item.priceCents, locale, item.currency)}
                            </strong>
                            <span className="text-xs"> {copy.perUnit[item.unit]}</span>
                          </p>

                          {/* Same reason as the heart: a 0.88 side card would put this
                              pill at 38.7, so the pill is only a link on the card that
                              is full size. It keeps its place, its size and its words on
                              the others, so the deck does not resize as it turns. */}
                          {isCenter ? (
                            <Link
                              href="/start"
                              onClick={(event) => event.stopPropagation()}
                              className="inline-flex min-h-[2.75rem] items-center gap-1 rounded-full bg-[#fff1e6] px-3.5 py-1.5 text-[12px] font-semibold text-safar-orangeInk transition-colors hover:bg-safar-orangeHover hover:text-white"
                            >
                              {copy.viewDetails}
                              <ArrowRight className="h-3 w-3 rtl:rotate-180" aria-hidden="true" />
                            </Link>
                          ) : (
                            <span
                              aria-hidden="true"
                              className="inline-flex min-h-[2.75rem] items-center gap-1 rounded-full bg-[#fff1e6] px-3.5 py-1.5 text-[12px] font-semibold text-safar-orangeInk"
                            >
                              {copy.viewDetails}
                              <ArrowRight className="h-3 w-3 rtl:rotate-180" aria-hidden="true" />
                            </span>
                          )}
                        </div>
                      </div>

                      {/* A side card is a peek, so the card face itself is the target
                          that brings it forward: a real button over the whole card, named
                          from the catalogue title, its box the card's box (about 239 by
                          378 at the deck's 0.88). The heart and the pill on a side card
                          are decoration only: spans, aria-hidden, not focusable. */}
                      {!isCenter && (
                        <button
                          type="button"
                          onClick={() => setCenterIndex(index)}
                          aria-label={`${copy.showActivity}: ${item.title}`}
                          className="absolute inset-0 z-10 rounded-[1.6rem] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-safar-orange"
                        />
                      )}
                    </article>
                  )
                })}
              </div>

              {/* Carousel controls below the cards */}
              {total > 1 && (
                <div className="mt-4 flex items-center justify-center gap-4">
                  <button
                    type="button"
                    onClick={() => step(-1)}
                    aria-label={copy.previous}
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-[#eadfd6] bg-white text-[#1b1f3b] shadow-sm transition-colors hover:border-safar-orange hover:text-safar-orangeInk"
                  >
                    <ChevronLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                  </button>

                  <div className="flex items-center gap-2">
                    {items.map((item, idx) => {
                      const active = idx === centerIndex
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setCenterIndex(idx)}
                          aria-label={item.title}
                          className="flex h-11 w-11 items-center justify-center"
                        >
                          <span
                            className={cn(
                              'block h-2.5 w-2.5 rounded-full transition-all',
                              active ? 'bg-safar-orange' : 'bg-[#d9d2cc] hover:bg-safar-orangeHover/50',
                            )}
                            aria-hidden="true"
                          />
                        </button>
                      )
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => step(1)}
                    aria-label={copy.next}
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-[#eadfd6] bg-white text-[#1b1f3b] shadow-sm transition-colors hover:border-safar-orange hover:text-safar-orangeInk"
                  >
                    <ChevronRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  )
}
