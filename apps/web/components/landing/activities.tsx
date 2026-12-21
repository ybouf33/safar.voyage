'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Heart,
  MapPin,
  Plane,
  ShieldCheck,
  Star,
  Zap,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useLanguage } from './language'
import type { Locale } from './dictionary'

type ActivityItem = {
  key: string
  title: string
  location: string
  duration: string
  rating: string
  price: string
  image: string
}

const ACTIVITIES: readonly ActivityItem[] = [
  {
    key: 'quad',
    title: 'Quad Biking Adventure',
    location: 'Sahara Desert',
    duration: '2 hours',
    rating: '4.6',
    price: '$75',
    image: '/media/destinations/sahara.jpg',
  },
  {
    key: 'balloon',
    title: 'Hot Air Balloon Ride',
    location: 'Marrakech',
    duration: '1–2 hours',
    rating: '4.8',
    price: '$120',
    image: '/media/destinations/marrakech.jpg',
  },
  {
    key: 'walking',
    title: 'Guided Walking Tour',
    location: 'Chefchaouen',
    duration: '2 hours',
    rating: '4.7',
    price: '$60',
    image: '/media/destinations/chefchaouen.jpg',
  },
]

type ActivitiesCopy = {
  badge: string
  titleBefore: string
  titleMiddle: string
  titleHighlight: string
  subtitle: string
  cta: string
  perPerson: string
  viewDetails: string
  previous: string
  next: string
  favorite: string
  pillars: readonly [string, string, string]
  items: readonly [
    { title: string; location: string; duration: string },
    { title: string; location: string; duration: string },
    { title: string; location: string; duration: string },
  ]
}

const ACTIVITIES_COPY: Record<Locale, ActivitiesCopy> = {
  en: {
    badge: 'Discover Morocco',
    titleBefore: 'Discover',
    titleMiddle: 'unforgettable',
    titleHighlight: 'activities',
    subtitle: 'From cultural experiences to thrilling adventures, explore the best activities in your destination.',
    cta: 'Explore all activities',
    perPerson: '/ person',
    viewDetails: 'View details',
    previous: 'Previous activity',
    next: 'Next activity',
    favorite: 'Favorite',
    pillars: ['Trusted\nReviews', 'Top Rated\nActivities', 'Instant\nBooking'],
    items: [
      { title: 'Quad Biking Adventure', location: 'Sahara Desert', duration: '2 hours' },
      { title: 'Hot Air Balloon Ride', location: 'Marrakech', duration: '1–2 hours' },
      { title: 'Guided Walking Tour', location: 'Chefchaouen', duration: '2 hours' },
    ],
  },
  es: {
    badge: 'Descubre Marruecos',
    titleBefore: 'Descubre',
    titleMiddle: 'actividades',
    titleHighlight: 'inolvidables',
    subtitle: 'De experiencias culturales a aventuras emocionantes, explora las mejores actividades de tu destino.',
    cta: 'Ver todas las actividades',
    perPerson: '/ persona',
    viewDetails: 'Ver detalles',
    previous: 'Actividad anterior',
    next: 'Actividad siguiente',
    favorite: 'Añadir a favoritos',
    pillars: ['Reseñas\nfiables', 'Actividades\nmejor valoradas', 'Reserva\ninmediata'],
    items: [
      { title: 'Aventura en quad', location: 'Desierto del Sáhara', duration: '2 horas' },
      { title: 'Paseo en globo aerostático', location: 'Marrakech', duration: '1–2 horas' },
      { title: 'Visita guiada a pie', location: 'Chefchaouen', duration: '2 horas' },
    ],
  },
  fr: {
    badge: 'Découvrez le Maroc',
    titleBefore: 'Découvrez',
    titleMiddle: 'des activités',
    titleHighlight: 'inoubliables',
    subtitle: 'Des expériences culturelles aux aventures palpitantes, découvrez les meilleures activités de votre destination.',
    cta: 'Voir toutes les activités',
    perPerson: '/ personne',
    viewDetails: 'Voir les détails',
    previous: 'Activité précédente',
    next: 'Activité suivante',
    favorite: 'Ajouter aux favoris',
    pillars: ['Avis\nfiables', 'Activités les\nmieux notées', 'Réservation\ninstantanée'],
    items: [
      { title: 'Aventure en quad', location: 'Désert du Sahara', duration: '2 heures' },
      { title: 'Vol en montgolfière', location: 'Marrakech', duration: '1 à 2 heures' },
      { title: 'Visite guidée à pied', location: 'Chefchaouen', duration: '2 heures' },
    ],
  },
  ar: {
    badge: 'اكتشف المغرب',
    titleBefore: 'اكتشف',
    titleMiddle: 'أنشطة',
    titleHighlight: 'لا تُنسى',
    subtitle: 'من التجارب الثقافية إلى المغامرات المثيرة، استكشف أفضل الأنشطة في وجهتك.',
    cta: 'استعرض جميع الأنشطة',
    perPerson: '/ للشخص',
    viewDetails: 'عرض التفاصيل',
    previous: 'النشاط السابق',
    next: 'النشاط التالي',
    favorite: 'إضافة إلى المفضلة',
    pillars: ['تقييمات\nموثوقة', 'أنشطة\nالأعلى تقييماً', 'حجز\nفوري'],
    items: [
      { title: 'مغامرة ركوب الدراجات الرباعية', location: 'الصحراء الكبرى', duration: 'ساعتان' },
      { title: 'رحلة منطاد هوائي', location: 'مراكش', duration: 'ساعة إلى ساعتين' },
      { title: 'جولة مشي مصحوبة بمرشد', location: 'شفشاون', duration: 'ساعتان' },
    ],
  },
}

const TRUST_PILLARS = [
  { key: 'reviews', label: 'Trusted\nReviews', Icon: ShieldCheck },
  { key: 'rated', label: 'Top Rated\nActivities', Icon: MapPin },
  { key: 'instant', label: 'Instant\nBooking', Icon: Zap },
] as const

export function ActivitiesSection() {
  const { locale } = useLanguage()
  const copy = ACTIVITIES_COPY[locale]
  const [centerIndex, setCenterIndex] = useState(1)
  const [liked, setLiked] = useState<Record<string, boolean>>({})
  const [fanned, setFanned] = useState(false)
  const [staggerEntrance, setStaggerEntrance] = useState(false)
  const sectionRef = useRef<HTMLElement>(null)

  const total = ACTIVITIES.length
  const prevIndex = (centerIndex - 1 + total) % total
  const nextIndex = (centerIndex + 1) % total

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
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(240,108,33,0.10),_transparent_52%),radial-gradient(ellipse_at_bottom_left,_rgba(240,108,33,0.08),_transparent_50%)]"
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
            <span className="inline-flex items-center gap-2 rounded-full bg-[#fff1e6] px-3.5 py-1.5 text-xs font-semibold text-[#e86c25] shadow-sm">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#f06c21] text-white">
                <Compass className="h-3 w-3" aria-hidden="true" />
              </span>
              {copy.badge}
            </span>

            <h2 className="mt-5 font-serif text-4xl font-bold leading-[1.06] tracking-tight text-[#1b1f3b] sm:text-5xl">
              {copy.titleBefore}
              <span className="block">{copy.titleMiddle}</span>
              <span className="relative inline-block text-[#f06c21]">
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
            className="group mt-7 inline-flex h-12 items-center gap-2.5 rounded-full bg-gradient-to-r from-[#ff7e29] to-[#f05d19] px-7 text-sm font-semibold text-white shadow-[0_18px_36px_-12px_rgba(240,93,25,0.65)] transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f06c21] focus-visible:ring-offset-2"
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
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#fff1e6] text-[#f06c21]">
                  <Icon className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                </span>
                <p className="mt-2.5 whitespace-pre-line text-xs font-semibold leading-snug text-[#1b1f3b]">
                  {copy.pillars[index]}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Right column: solitaire-style fanned 3-card deck */}
        <div>
          <div className="relative mx-auto flex h-[27rem] items-center justify-center sm:h-[28.5rem]">
            {ACTIVITIES.map((item, index) => {
              const isCenter = index === centerIndex
              const isLeft = index === prevIndex
              const isRight = index === nextIndex
              const isLiked = Boolean(liked[item.key])
              const localized = copy.items[index]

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
                  key={item.key}
                  onClick={() => {
                    if (!isCenter) setCenterIndex(index)
                  }}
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
                  {/* Card image */}
                  <div className="relative h-52 overflow-hidden rounded-[1.2rem] sm:h-56">
                    <Image
                      src={item.image}
                      alt={localized.title}
                      fill
                      sizes="320px"
                      className="object-cover"
                    />
                    <div
                      className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-black/10"
                      aria-hidden="true"
                    />

                    {/* Rating pill */}
                    <span className="absolute start-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-[#1b1f3b] shadow-sm">
                      <Star className="h-3 w-3 fill-[#f59e0b] text-[#f59e0b]" aria-hidden="true" />
                      {item.rating}
                    </span>

                    {/* Favorite button */}
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation()
                        toggleLike(item.key)
                      }}
                      aria-label={`${copy.favorite}: ${localized.title}`}
                      className="absolute end-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-[#1b1f3b]/65 shadow-sm transition-colors hover:text-[#f06c21]"
                    >
                      <Heart
                        className={cn('h-4 w-4', isLiked && 'fill-[#f06c21] text-[#f06c21]')}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  {/* Clean card body */}
                  <div className="px-2 pb-1.5 pt-3.5">
                    <p className="flex items-center gap-1.5 text-xs font-medium text-[#6e738c]">
                      <MapPin className="h-3.5 w-3.5 text-[#f06c21]" aria-hidden="true" />
                      <span>{localized.location}</span>
                    </p>

                    <h3 className="mt-1 font-sans text-lg font-bold leading-snug text-[#1b1f3b]">
                      {localized.title}
                    </h3>

                    <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-[#6e738c]">
                      <Clock className="h-3.5 w-3.5 text-[#f06c21]" aria-hidden="true" />
                      {localized.duration}
                    </p>

                    <div className="mt-3.5 flex items-center justify-between gap-2 pt-1">
                      <p className="text-sm text-[#6e738c]">
                        <strong className="text-base font-extrabold text-[#1b1f3b]">{item.price}</strong>
                        <span className="text-xs"> {copy.perPerson}</span>
                      </p>

                      <Link
                        href="/start"
                        onClick={(event) => event.stopPropagation()}
                        className="inline-flex items-center gap-1 rounded-full bg-[#fff1e6] px-3.5 py-1.5 text-[11px] font-semibold text-[#e86c25] transition-colors hover:bg-[#f06c21] hover:text-white"
                      >
                        {copy.viewDetails}
                        <ArrowRight className="h-3 w-3 rtl:rotate-180" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>

          {/* Carousel controls below the cards */}
          <div className="mt-4 flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => step(-1)}
              aria-label={copy.previous}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#eadfd6] bg-white text-[#1b1f3b] shadow-sm transition-colors hover:border-[#f06c21] hover:text-[#f06c21]"
            >
              <ChevronLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            </button>

            <div className="flex items-center gap-2">
              {ACTIVITIES.map((item, idx) => {
                const active = idx === centerIndex
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setCenterIndex(idx)}
                    aria-label={copy.items[idx].title}
                    className={cn(
                      'h-2.5 w-2.5 rounded-full transition-all',
                      active ? 'bg-[#f06c21]' : 'bg-[#d9d2cc] hover:bg-[#f06c21]/50',
                    )}
                  />
                )
              })}
            </div>

            <button
              type="button"
              onClick={() => step(1)}
              aria-label={copy.next}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#eadfd6] bg-white text-[#1b1f3b] shadow-sm transition-colors hover:border-[#f06c21] hover:text-[#f06c21]"
            >
              <ChevronRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
