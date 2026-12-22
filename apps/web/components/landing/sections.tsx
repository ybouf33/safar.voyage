'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import {
  ArrowRight,
  Building2,
  Check,
  Clock,
  Compass,
  Handshake,
  Landmark,
  Link2,
  MapPin,
  Mountain,
  Plane,
  Radio,
  ShieldCheck,
  Tag,
  Umbrella,
  UserCheck,
  Users,
  Waves,
  Wind,
  X,
} from 'lucide-react'
import { Eyebrow, StarMark, ZelligePattern } from './bits'
import type { CityRow } from './types'
import type { Locale } from './dictionary'
import { countUnit } from './format'
import { PartnerForm } from './partner-form'
import { useLanguage } from './language'

const WHY_ICONS = [Handshake, Tag, Link2, UserCheck]

/** Bento spans keep the 2×2 grid asymmetric like the Destinations showcase. */
const WHY_CARD_SPANS = ['lg:col-span-7', 'lg:col-span-5', 'lg:col-span-5', 'lg:col-span-7']

const WHY_CLOSING: Record<Locale, string> = {
  en: 'A plan you can check line by line — confirmed by partners before you commit.',
  es: 'Un plan que puedes revisar línea por línea, confirmado por los socios antes de que te comprometas.',
  fr: 'Un plan vérifiable ligne par ligne, confirmé par les partenaires avant de vous engager.',
  ar: 'خطة تراجعها بنداً ببند، ويؤكدها الشركاء قبل أن تلتزم.',
}

type FeaturedSoonId = 'sahara' | 'chefchaouen' | 'essaouira' | 'agadir'
type StripCityId = 'taghazout' | 'ouarzazate' | 'fes' | 'tangier' | 'casablanca' | 'merzouga' | 'dakhla'
type CityIconName = 'waves' | 'mountain' | 'landmark' | 'building' | 'umbrella' | 'wind' | 'compass'

type DestinationsCopy = {
  kicker: string
  line1: string
  /** Same sentence with no live city: the heading follows the data, never a fixed claim. */
  line1Empty: string
  line2Before: string
  line2Highlight: string
  line2After: string
  subtextLine1: string
  subtextLine2: string
  live: string
  comingSoon: string
  marrakechTitle: string
  marrakechSubtitle: string
  reviews: string
  duration: string
  startMarrakech: string
  comingSoonLabel: string
  seeAll: string
  exploreMore: string
  notifyNote: string
  close: string
  notifyCta: string
  featured: Record<FeaturedSoonId, { name: string; subtitle: string; cta: string }>
  strip: Record<StripCityId, { name: string; subtitle: string }>
}

const DESTINATIONS_COPY: Record<Locale, DestinationsCopy> = {
  en: {
    kicker: 'DESTINATIONS',
    line1: 'One city live. The rest when',
    line1Empty: 'No city live yet. The rest when',
    line2Before: 'we can',
    line2Highlight: 'actually deliver',
    line2After: ' them.',
    subtextLine1: 'We make a city live only when partners there are active',
    subtextLine2: 'and can confirm items. Everything else is listed as coming soon with no partners behind it yet.',
    live: 'Live now',
    comingSoon: 'COMING SOON',
    marrakechTitle: 'Marrakech',
    marrakechSubtitle: 'The Red City',
    reviews: 'New. No traveller reviews yet.',
    duration: '1–7 days',
    startMarrakech: 'Start a trip in Marrakech',
    comingSoonLabel: 'COMING SOON:',
    seeAll: 'See all',
    exploreMore: 'Explore more',
    notifyNote: 'Local partner onboarding is underway for this city.',
    close: 'Close',
    notifyCta: 'Start a trip in Marrakech instead',
    featured: {
      sahara: { name: 'Sahara Desert', subtitle: 'Erg Chebbi · Merzouga', cta: 'Explore adventure' },
      chefchaouen: { name: 'Chefchaouen', subtitle: 'The Blue Pearl', cta: 'Explore more' },
      essaouira: { name: 'Essaouira', subtitle: 'Ocean Breeze', cta: 'Explore more' },
      agadir: { name: 'Agadir', subtitle: 'Golden Bay & Kasbah', cta: 'Explore more' },
    },
    strip: {
      taghazout: { name: 'Taghazout', subtitle: 'Surf & Coastal Cliffs' },
      ouarzazate: { name: 'Ouarzazate', subtitle: 'Ait Benhaddou & Kasbahs' },
      fes: { name: 'Fès', subtitle: 'Imperial Medina & Artisans' },
      tangier: { name: 'Tanger', subtitle: 'Gateway to the Strait' },
      casablanca: { name: 'Casablanca', subtitle: 'Hassan II & Oceanfront' },
      merzouga: { name: 'Merzouga', subtitle: 'Oasis & Erg Chebbi Dunes' },
      dakhla: { name: 'Dakhla', subtitle: 'Lagoon & Desert Winds' },
    },
  },
  es: {
    kicker: 'DESTINOS',
    line1: 'Una ciudad activa. Las demás,',
    line1Empty: 'Ninguna ciudad activa aún. Las demás,',
    line2Before: 'cuando podamos',
    line2Highlight: 'ofrecerlas de verdad',
    line2After: '.',
    subtextLine1: 'Solo activamos una ciudad cuando sus socios están activos',
    subtextLine2: 'y pueden confirmar. Las demás aparecen como próximamente, todavía sin socios.',
    live: 'Ya disponible',
    comingSoon: 'PRÓXIMAMENTE',
    marrakechTitle: 'Marrakech',
    marrakechSubtitle: 'La Ciudad Roja',
    reviews: 'Nuevo. Aún no hay opiniones de viajeros.',
    duration: '1–7 días',
    startMarrakech: 'Empezar un viaje a Marrakech',
    comingSoonLabel: 'PRÓXIMAMENTE:',
    seeAll: 'Ver todo',
    exploreMore: 'Descubrir más',
    notifyNote: 'Estamos incorporando socios locales en esta ciudad.',
    close: 'Cerrar',
    notifyCta: 'Mejor empezar un viaje a Marrakech',
    featured: {
      sahara: { name: 'Desierto del Sáhara', subtitle: 'Erg Chebbi · Merzouga', cta: 'Ver la aventura' },
      chefchaouen: { name: 'Chefchaouen', subtitle: 'La Perla Azul', cta: 'Descubrir' },
      essaouira: { name: 'Essaouira', subtitle: 'Brisa del océano', cta: 'Descubrir' },
      agadir: { name: 'Agadir', subtitle: 'Bahía dorada y kasbah', cta: 'Descubrir' },
    },
    strip: {
      taghazout: { name: 'Taghazout', subtitle: 'Surf y acantilados' },
      ouarzazate: { name: 'Ouarzazate', subtitle: 'Aït Ben Haddou y kasbahs' },
      fes: { name: 'Fez', subtitle: 'Medina imperial y artesanos' },
      tangier: { name: 'Tánger', subtitle: 'La puerta del Estrecho' },
      casablanca: { name: 'Casablanca', subtitle: 'Hassan II y paseo marítimo' },
      merzouga: { name: 'Merzouga', subtitle: 'Oasis y dunas de Erg Chebbi' },
      dakhla: { name: 'Dajla', subtitle: 'Laguna y vientos del desierto' },
    },
  },
  fr: {
    kicker: 'DESTINATIONS',
    line1: 'Une ville en ligne. Les autres',
    line1Empty: 'Aucune ville en ligne pour l’instant. Les autres',
    line2Before: 'quand on peut',
    line2Highlight: 'vraiment les livrer',
    line2After: '\u00A0.',
    subtextLine1: 'Une ville n’est ouverte que lorsque des partenaires actifs',
    subtextLine2: 'peuvent confirmer vos demandes. Toutes les autres sont annoncées bientôt.',
    live: 'Disponible maintenant',
    comingSoon: 'BIENTÔT',
    marrakechTitle: 'Marrakech',
    marrakechSubtitle: 'La Ville Rouge',
    reviews: 'Nouveau. Pas encore d’avis de voyageurs.',
    duration: '1–7 jours',
    startMarrakech: 'Créer un voyage à Marrakech',
    comingSoonLabel: 'BIENTÔT :',
    seeAll: 'Voir tout',
    exploreMore: 'Découvrir',
    notifyNote: 'Les partenaires locaux de cette ville sont en cours de sélection.',
    close: 'Fermer',
    notifyCta: 'Planifier un voyage à Marrakech',
    featured: {
      sahara: { name: 'Désert du Sahara', subtitle: 'Erg Chebbi · Merzouga', cta: 'Voir l’aventure' },
      chefchaouen: { name: 'Chefchaouen', subtitle: 'La Perle Bleue', cta: 'Découvrir' },
      essaouira: { name: 'Essaouira', subtitle: 'Brise océane', cta: 'Découvrir' },
      agadir: { name: 'Agadir', subtitle: 'Baie dorée & kasbah', cta: 'Découvrir' },
    },
    strip: {
      taghazout: { name: 'Taghazout', subtitle: 'Surf & falaises' },
      ouarzazate: { name: 'Ouarzazate', subtitle: 'Aït Benhaddou & kasbahs' },
      fes: { name: 'Fès', subtitle: 'Médina impériale' },
      tangier: { name: 'Tanger', subtitle: 'Porte du détroit' },
      casablanca: { name: 'Casablanca', subtitle: 'Hassan II & corniche' },
      merzouga: { name: 'Merzouga', subtitle: 'Oasis & dunes de l’Erg Chebbi' },
      dakhla: { name: 'Dakhla', subtitle: 'Lagune & vents du désert' },
    },
  },
  ar: {
    kicker: 'الوجهات',
    line1: 'مدينة واحدة متاحة الآن. والباقي',
    line1Empty: 'لا توجد مدينة متاحة بعد. والباقي',
    line2Before: 'عندما نستطيع',
    line2Highlight: 'تأكيده فعلياً',
    line2After: '.',
    subtextLine1: 'نفتح المدينة فقط عندما يكون الشركاء المحليون نشطين',
    subtextLine2: 'وقادرين على تأكيد الحجوزات. أما بقية المدن فمدرجة كـ«قريباً» دون شركاء بعد.',
    live: 'متاح الآن',
    comingSoon: 'قريباً',
    marrakechTitle: 'مراكش',
    marrakechSubtitle: 'المدينة الحمراء',
    reviews: 'جديد. لا توجد تقييمات من المسافرين بعد.',
    duration: '1–7 أيام',
    startMarrakech: 'ابدأ رحلتك في مراكش',
    comingSoonLabel: 'قريباً:',
    seeAll: 'عرض الكل',
    exploreMore: 'اكتشف المزيد',
    notifyNote: 'يجري حالياً اعتماد الشركاء المحليين في هذه المدينة.',
    close: 'إغلاق',
    notifyCta: 'ابدأ رحلتك في مراكش الآن',
    featured: {
      sahara: { name: 'الصحراء الكبرى', subtitle: 'عرق الشبي · مرزوقة', cta: 'استكشف المغامرة' },
      chefchaouen: { name: 'شفشاون', subtitle: 'الجوهرة الزرقاء', cta: 'اكتشف المزيد' },
      essaouira: { name: 'الصويرة', subtitle: 'نسيم المحيط', cta: 'اكتشف المزيد' },
      agadir: { name: 'أكادير', subtitle: 'الخليج الذهبي والقصبة', cta: 'اكتشف المزيد' },
    },
    strip: {
      taghazout: { name: 'تاغازوت', subtitle: 'ركوب الأمواج والساحل' },
      ouarzazate: { name: 'ورزازات', subtitle: 'آيت بن حدو والقصبات' },
      fes: { name: 'فاس', subtitle: 'المدينة العتيقة والحرف' },
      tangier: { name: 'طنجة', subtitle: 'بوابة المضيق' },
      casablanca: { name: 'الدار البيضاء', subtitle: 'مسجد الحسن الثاني' },
      merzouga: { name: 'مرزوقة', subtitle: 'واحة وكثبان عرق الشبي' },
      dakhla: { name: 'الداخلة', subtitle: 'البحيرة ورياح الصحراء' },
    },
  },
}

const FEATURED_COMING_SOON: { id: FeaturedSoonId; image: string }[] = [
  { id: 'sahara', image: '/media/destinations/sahara.jpg' },
  { id: 'chefchaouen', image: '/media/destinations/chefchaouen.jpg' },
  { id: 'essaouira', image: '/media/destinations/essaouira.jpg' },
  { id: 'agadir', image: '/media/destinations/agadir.jpg' },
]

const UPCOMING_CITIES: { id: StripCityId; image: string; icon: CityIconName }[] = [
  { id: 'taghazout', image: '/media/destinations/taghazout.jpg', icon: 'umbrella' },
  { id: 'ouarzazate', image: '/media/destinations/ouarzazate.jpg', icon: 'mountain' },
  { id: 'fes', image: '/media/destinations/fes.jpg', icon: 'landmark' },
  { id: 'tangier', image: '/media/destinations/tangier.jpg', icon: 'waves' },
  { id: 'casablanca', image: '/media/destinations/casablanca.jpg', icon: 'building' },
  { id: 'merzouga', image: '/media/destinations/merzouga.jpg', icon: 'compass' },
  { id: 'dakhla', image: '/media/destinations/dakhla.jpg', icon: 'wind' },
]

function MoroccanRosette({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
      <g stroke="#F0D2BA" strokeWidth="1.6" strokeOpacity="0.65">
        <rect x="26" y="26" width="68" height="68" rx="14" transform="rotate(0 60 60)" />
        <rect x="26" y="26" width="68" height="68" rx="14" transform="rotate(30 60 60)" />
        <rect x="26" y="26" width="68" height="68" rx="14" transform="rotate(60 60 60)" />
        <circle cx="60" cy="60" r="22" />
      </g>
    </svg>
  )
}

function CityIcon({ icon }: { icon: CityIconName }) {
  const cls = 'h-3.5 w-3.5 shrink-0'
  switch (icon) {
    case 'waves':
      return <Waves className={`${cls} text-[#2D7FB8]`} aria-hidden="true" />
    case 'mountain':
      return <Mountain className={`${cls} text-safar-orangeInk`} aria-hidden="true" />
    case 'landmark':
      return <Landmark className={`${cls} text-[#2A8A78]`} aria-hidden="true" />
    case 'building':
      return <Building2 className={`${cls} text-safar-orangeInk`} aria-hidden="true" />
    case 'umbrella':
      return <Umbrella className={`${cls} text-safar-orangeInk`} aria-hidden="true" />
    case 'wind':
      return <Wind className={`${cls} text-[#2E82B4]`} aria-hidden="true" />
    default:
      return <Compass className={`${cls} text-safar-orangeInk`} aria-hidden="true" />
  }
}

type PreviewCity = { name: string; subtitle: string; image: string }

export function Destinations({ cities }: { cities: CityRow[] }) {
  const { locale, t } = useLanguage()
  const copy = DESTINATIONS_COPY[locale]
  const isRtl = locale === 'ar'
  const [previewCity, setPreviewCity] = useState<PreviewCity | null>(null)
  const previewOpenerRef = useRef<HTMLElement | null>(null)
  const previewDialogRef = useRef<HTMLDivElement | null>(null)

  const openPreview = (city: PreviewCity) => {
    previewOpenerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setPreviewCity(city)
  }

  // Live cities have at least one active service and are not flagged coming soon in the
  // cities table; the rest of the active cities flagged coming soon fill the 2×2 cards.
  // A city is live when the catalogue does not flag it as coming soon. Requiring services
  // as well made Marrakech read as coming soon under a heading that said one city is live.
  const live = cities.filter((row) => !row.comingSoon)
  const featuredLive = live[0]

  const comingSoonCities = cities.filter((row) => row.comingSoon)
  const comingSoonCards =
    comingSoonCities.length > 0
      ? comingSoonCities.map((city) => ({
          id: city.slug,
          name: city.city,
          subtitle: city.tagline || city.description,
          image: city.image || FEATURED_COMING_SOON[0].image,
          cta: copy.exploreMore,
        }))
      : FEATURED_COMING_SOON.map((city) => ({
          id: city.id as string,
          name: copy.featured[city.id].name,
          subtitle: copy.featured[city.id].subtitle,
          image: city.image,
          cta: copy.featured[city.id].cta,
        }))

  // Close the preview lightbox on Escape, keep page focus inside it while open,
  // lock background scroll and hand focus back to the card that opened it.
  useEffect(() => {
    if (!previewCity) return
    const opener = previewOpenerRef.current
    const dialog = previewDialogRef.current

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPreviewCity(null)
        return
      }
      if (event.key !== 'Tab' || !dialog) return
      const focusables = dialog.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')
      if (focusables.length === 0) return
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
      previewOpenerRef.current = null
      opener?.focus({ preventScroll: true })
    }
  }, [previewCity])

  const backdropMask = `linear-gradient(${isRtl ? 'to left' : 'to right'}, transparent 0%, rgba(0,0,0,0.06) 26%, rgba(0,0,0,0.62) 62%, black 100%)`

  return (
    <section
      id="destinations"
      className="relative w-full scroll-mt-24 overflow-hidden bg-[#FFF8F2] pb-20 pt-20 text-[#162332] sm:pb-24 sm:pt-24"
    >
      {/* Subtle geometric Moroccan rosettes matching How It Works without top clipping */}
      <MoroccanRosette className="pointer-events-none absolute -start-14 top-10 h-44 w-44 opacity-60 sm:h-56 sm:w-56" />
      <MoroccanRosette className="pointer-events-none absolute -bottom-10 -end-10 h-44 w-44 opacity-60 sm:h-56 sm:w-56" />

      {/* Airy Marrakech backdrop faded smoothly from the top & inner edge into #FFF8F2 */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/media/destinations/hero-marrakech.jpg"
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className={`absolute end-0 top-0 hidden h-[78%] w-[58%] object-cover object-[86%_22%] opacity-65 brightness-[1.08] saturate-[0.9] md:block ${
            isRtl ? '-scale-x-100' : ''
          }`}
          style={{ WebkitMaskImage: backdropMask, maskImage: backdropMask }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, #FFF8F2 0%, rgba(255,248,242,0.92) 9%, rgba(255,248,242,0.34) 26%, rgba(255,248,242,0.12) 44%, rgba(255,248,242,0.9) 74%, #FFF8F2 100%)',
          }}
        />

        {/* Delicate dashed flight trajectory curves across the upper sky */}
        <svg
          viewBox="0 0 1440 240"
          fill="none"
          className={`absolute inset-x-0 top-12 hidden h-56 w-full opacity-65 lg:block ${
            isRtl ? '-scale-x-100' : ''
          }`}
        >
          <path
            d="M0 175 C110 170, 195 110, 300 72"
            stroke="#F2A46D"
            strokeWidth="2"
            strokeDasharray="6 8"
            strokeLinecap="round"
          />
          <path
            d="M990 120 C1105 116, 1185 68, 1275 30"
            stroke="#F2A46D"
            strokeWidth="2"
            strokeDasharray="6 8"
            strokeLinecap="round"
          />
        </svg>
      </div>

      {/* Bottom soft peach cloud wash */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-44"
        style={{
          background:
            'radial-gradient(60% 100% at 50% 100%, rgba(246,195,154,0.28) 0%, rgba(255,248,242,0) 75%)',
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 mx-auto max-w-[1220px] px-6 sm:px-10">
        {/* Centered header */}
        <div className="mx-auto mb-12 max-w-3xl text-center sm:mb-14" data-reveal>
          <div className="mb-4 inline-flex items-center justify-center gap-3 text-safar-orangeInk">
            <span className="h-px w-10 bg-gradient-to-r from-transparent to-[#F09A5E]" aria-hidden="true" />
            <span className="h-2 w-2 rotate-45 bg-safar-orange" aria-hidden="true" />
            <span className="text-[12px] font-bold uppercase tracking-[0.14em] rtl:tracking-normal">
              {copy.kicker}
            </span>
            <span className="h-px w-10 bg-gradient-to-l from-transparent to-[#F09A5E]" aria-hidden="true" />
          </div>

          <h2
            className={`font-display font-bold text-[#162332] ${
              isRtl
                ? 'text-[34px] leading-[1.22] sm:text-[46px] lg:text-[52px]'
                : 'text-[34px] leading-[1.08] tracking-[-0.022em] sm:text-[46px] lg:text-[52px]'
            }`}
          >
            <span className="block">{live.length > 0 ? copy.line1 : copy.line1Empty}</span>
            <span className="mt-1 block">
              {copy.line2Before}{' '}
              <span className="relative inline-block text-safar-orangeInk">
                {copy.line2Highlight}
                <svg
                  viewBox="0 0 280 18"
                  fill="none"
                  preserveAspectRatio="none"
                  className="absolute -bottom-2 left-0 h-3.5 w-full text-safar-orange"
                  aria-hidden="true"
                >
                  <path
                    d="M3 13 C74 3, 186 2, 276 12"
                    stroke="currentColor"
                    strokeWidth="4.6"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
              {copy.line2After}
            </span>
          </h2>

          <p className="mx-auto mt-6 max-w-[540px] text-[14.5px] leading-[1.6] text-[#4D5968] sm:text-[15.5px]">
            {copy.subtextLine1}
            <br className="hidden sm:block" /> {copy.subtextLine2}
          </p>
        </div>

        {/* Asymmetric Destinations Bento Showcase */}
        <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12 lg:gap-6">
          {/* Featured Live Card: Marrakech */}
          <Link
            href={`/destinations/${featuredLive?.slug ?? 'marrakech'}`}
            data-reveal
            style={{ '--reveal-delay': '20ms' } as CSSProperties}
            className="group relative flex min-h-[380px] cursor-pointer flex-col justify-between overflow-hidden rounded-[26px] border-[3px] border-white ring-1 ring-[#F4C49B]/55 shadow-[0_24px_58px_rgba(195,120,70,0.2)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:shadow-[0_32px_72px_rgba(168,67,26,0.26)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-safar-orange sm:min-h-[416px] lg:col-span-6"
          >
            <Image
              src="/media/destinations/hero-marrakech.jpg"
              alt={copy.marrakechTitle}
              fill
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-cover object-center transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.05]"
            />

            {/* Measured dark gradient scrim for razor-sharp contrast */}
            <div
              className="pointer-events-none absolute inset-0"
              aria-hidden="true"
              style={{
                background:
                  'linear-gradient(180deg, rgba(16,20,26,0.24) 0%, rgba(16,20,26,0.04) 40%, rgba(16,14,12,0.58) 72%, rgba(14,12,10,0.88) 100%)',
              }}
            />

            {/* Top badges. Live is a teal statement, not a red alarm; the red pill read as
                a warning on the one city a traveller can actually book. */}
            <div className="relative z-10 flex flex-wrap items-start justify-between gap-3 p-5 sm:p-6">
              <span
                className={
                  featuredLive
                    ? 'inline-flex items-center gap-1.5 rounded-full bg-[#0f766e] px-3 py-1.5 text-[12px] font-bold uppercase tracking-[0.08em] text-white shadow-md rtl:tracking-normal'
                    : 'inline-flex items-center gap-1.5 rounded-full bg-[#f6e7d6]/95 px-3 py-1.5 text-[12px] font-bold uppercase tracking-[0.08em] text-[#8a5a3c] shadow-md rtl:tracking-normal'
                }
              >
                <Radio className="h-3.5 w-3.5" strokeWidth={2.3} aria-hidden="true" />
                <span>{featuredLive ? copy.live : copy.comingSoon}</span>
              </span>

              {/* No catalogue counts on the card: a visitor cannot tell what "services in the
                  catalogue" means, and the number is not what sells the trip. */}

            </div>

            {/* Bottom content row */}
            <div className="relative z-10 flex flex-col justify-between gap-5 p-6 sm:flex-row sm:items-end sm:p-7">
              <div className="text-white">
                <h3 className="font-display text-[40px] font-bold leading-none tracking-[-0.02em] drop-shadow-[0_2px_14px_rgba(0,0,0,0.3)] sm:text-[48px]">
                  {copy.marrakechTitle}
                </h3>
                <div className="mt-2.5 flex items-center gap-1.5 text-[15px] font-medium text-white/95">
                  <MapPin className="h-4 w-4 shrink-0 text-safar-orangeTint" strokeWidth={2.4} aria-hidden="true" />
                  <span>{copy.marrakechSubtitle}</span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-white/90">
                  {/* No star row until there is a review: an empty star beside "no reviews"
                      read as a zero-star rating. */}
                  <span>{copy.reviews}</span>
                  <span className="text-white/40" aria-hidden="true">
                    |
                  </span>
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <Clock className="h-3.5 w-3.5 text-[#F29C63]" aria-hidden="true" />
                    <span>{copy.duration}</span>
                  </span>
                </div>
              </div>

              <span className="inline-flex shrink-0 items-center gap-2.5 self-start whitespace-nowrap rounded-full bg-white px-5 py-3 text-[13.5px] font-semibold text-safar-orangeInk shadow-[0_12px_28px_rgba(0,0,0,0.22)] transition-all duration-200 group-hover:bg-[#FFF0E5] sm:self-end">
                <span>{copy.startMarrakech}</span>
                <ArrowRight
                  className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
                    isRtl ? 'rotate-180 group-hover:-translate-x-1' : 'group-hover:translate-x-1'
                  }`}
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              </span>
            </div>
          </Link>

          {/* Right 2×2 Coming Soon Cards */}
          {/* Phones get one horizontal strip instead of a stacked 2x2 wall: the same four
              cards, reachable with a swipe, a thousand pixels shorter. */}
          <div className="grid grid-cols-1 gap-4 max-sm:-mx-1 max-sm:flex max-sm:flex-nowrap max-sm:gap-3 max-sm:overflow-x-auto max-sm:px-1 max-sm:pb-1 max-sm:snap-x max-sm:snap-mandatory max-sm:[scrollbar-width:none] max-sm:[mask-image:linear-gradient(to_right,black_calc(100%-28px),transparent)] max-sm:rtl:[mask-image:linear-gradient(to_left,black_calc(100%-28px),transparent)] sm:grid-cols-2 sm:gap-5 max-sm:[&::-webkit-scrollbar]:hidden lg:col-span-6">
            {comingSoonCards.map((city, index) => {
              return (
                <article
                  key={city.id}
                  data-reveal
                  style={{ '--reveal-delay': `${40 + index * 40}ms` } as CSSProperties}
                  className="group relative flex min-h-[192px] cursor-pointer flex-col justify-between overflow-hidden rounded-[22px] border-[3px] border-white shadow-[0_16px_38px_rgba(195,120,70,0.12)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:shadow-[0_24px_52px_rgba(168,67,26,0.2)] max-sm:w-[76%] max-sm:shrink-0 max-sm:snap-start sm:min-h-[198px]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={city.image}
                    alt={city.name}
                    loading="lazy"
                    decoding="async"
                    className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.07]"
                  />
                  <div
                    className="pointer-events-none absolute inset-0"
                    aria-hidden="true"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(16,24,34,0.26) 0%, rgba(16,24,34,0.06) 44%, rgba(14,18,24,0.8) 100%)',
                    }}
                  />

                  {/* Top pill badge */}
                  <div className="relative z-10 p-3.5 sm:p-4">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#162332]/60 px-2.5 py-1 text-[12px] font-semibold uppercase tracking-[0.07em] text-white backdrop-blur-md rtl:tracking-normal">
                      <Clock className="h-3 w-3 opacity-90" strokeWidth={2.2} aria-hidden="true" />
                      <span>{copy.comingSoon}</span>
                    </span>
                  </div>

                  {/* Bottom title + explore link */}
                  <div className="relative z-10 flex flex-col items-start gap-1 px-4 pb-3.5">
                    <h3 className="line-clamp-2 font-display text-[19px] font-bold leading-[1.15] text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.35)] sm:text-[21px]">
                      {city.name}
                    </h3>
                    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[12px] font-semibold text-white/95">
                      <span>{city.cta}</span>
                      <ArrowRight
                        className={`h-3.5 w-3.5 transition-transform duration-200 ${
                          isRtl ? 'rotate-180 group-hover:-translate-x-1' : 'group-hover:translate-x-1'
                        }`}
                        strokeWidth={2.2}
                        aria-hidden="true"
                      />
                    </span>
                  </div>

                  {/* Whole card opens the preview lightbox */}
                  <button
                    type="button"
                    onClick={() => openPreview({ name: city.name, subtitle: city.subtitle, image: city.image })}
                    aria-label={`${city.name} — ${copy.comingSoon}`}
                    className="absolute inset-0 z-20 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-safar-orange"
                  />
                </article>
              )
            })}
          </div>
        </div>

        {/* Bottom Upcoming Cities Strip */}
        <div
          data-reveal
          style={{ '--reveal-delay': '120ms' } as CSSProperties}
          className="mt-7 flex flex-col justify-between gap-4 rounded-[24px] border border-[#F2DEC9] bg-white/95 px-4 py-3 shadow-[0_14px_34px_rgba(195,120,70,0.1)] backdrop-blur-sm sm:px-5 lg:flex-row lg:items-center lg:rounded-full"
        >
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-3 gap-y-2 py-0.5">
            <span className="shrink-0 whitespace-nowrap text-[12px] font-bold uppercase tracking-[0.12em] text-safar-orangeInk rtl:tracking-normal">
              {copy.comingSoonLabel}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {UPCOMING_CITIES.map((city) => {
                const cityCopy = copy.strip[city.id]
                return (
                  <button
                    key={city.id}
                    type="button"
                    onClick={() => openPreview({ name: cityCopy.name, subtitle: cityCopy.subtitle, image: city.image })}
                    className="inline-flex min-h-[2.75rem] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[#F3DFCC] bg-[#FFF7F0] px-3.5 py-2 text-[12.5px] font-semibold text-[#1E2C3B] transition-colors hover:bg-[#FFE9D6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-safar-orange"
                  >
                    <CityIcon icon={city.icon} />
                    <span>{cityCopy.name}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <Link
            href="/destinations"
            className="inline-flex shrink-0 items-center gap-2 self-end whitespace-nowrap rounded-full bg-safar-orange min-h-[2.75rem] px-5 py-2.5 text-[13px] font-semibold text-white shadow-md shadow-safar-orange transition-colors hover:bg-safar-orangeHover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-safar-orange focus-visible:ring-offset-2 lg:self-auto"
          >
            <span>{copy.seeAll}</span>
            <ArrowRight className={`h-4 w-4 ${isRtl ? 'rotate-180' : ''}`} strokeWidth={2.2} aria-hidden="true" />
          </Link>
        </div>

      </div>

      {/* Lightweight City Preview Lightbox */}
      {previewCity && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#111821]/80 p-4 backdrop-blur-md sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={previewCity.name}
          onClick={() => setPreviewCity(null)}
        >
          <div
            ref={previewDialogRef}
            className="relative w-full max-w-2xl overflow-hidden rounded-3xl border-2 border-white bg-[#FFF8F2] text-[#162332] shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="relative aspect-[16/9] bg-[#1B3046]">
              <Image
                src={previewCity.image}
                alt={previewCity.name}
                fill
                sizes="(max-width: 768px) 100vw, 672px"
                className="object-cover"
              />
              <button
                type="button"
                onClick={() => setPreviewCity(null)}
                aria-label={copy.close}
                autoFocus
                className="absolute end-4 top-4 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-black/45 text-white transition-colors hover:bg-black/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
              <span className="absolute start-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-[#162332]/65 px-3 py-1 text-[12px] font-semibold uppercase tracking-[0.08em] text-white backdrop-blur-md rtl:tracking-normal">
                <Clock className="h-3 w-3" aria-hidden="true" />
                <span>{copy.comingSoon}</span>
              </span>
            </div>
            <div className="flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-center">
              <div>
                <h3 className="font-display text-2xl font-bold text-[#162332]">{previewCity.name}</h3>
                <p className="mt-0.5 text-sm text-[#52606F]">
                  {previewCity.subtitle} · {copy.notifyNote}
                </p>
              </div>
              <Link
                href="/destinations"
                onClick={() => {
                  previewOpenerRef.current = null
                  setPreviewCity(null)
                }}
                className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-safar-orange min-h-[2.75rem] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-safar-orangeHover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-safar-orange focus-visible:ring-offset-2 sm:text-sm"
              >
                <span>{copy.exploreMore}</span>
                <ArrowRight className={`h-4 w-4 ${isRtl ? 'rotate-180' : ''}`} strokeWidth={2.2} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

export function WhySafar() {
  const { locale, t } = useLanguage()
  const w = t.why
  const isRtl = locale === 'ar'

  // Split the headline from the dictionary at its commas so the final clause
  // gets the same hand-drawn underline treatment as the top sections.
  const titleParts = w.title.split(/\s*[,،]\s*/).filter(Boolean)
  const titleLeadParts = titleParts.slice(0, -1)
  const titleTailRaw = titleParts[titleParts.length - 1] ?? w.title
  const titleTail = titleTailRaw.replace(/\.+$/, '')
  const titleEnd = titleTailRaw.slice(titleTail.length)
  const titleLead = titleLeadParts.length
    ? `${titleLeadParts.join(locale === 'ar' ? '، ' : ', ')}${locale === 'ar' ? '،' : ','}`
    : ''

  return (
    <section
      id="why"
      className="relative w-full scroll-mt-24 overflow-hidden bg-[#FFF8F2] pb-20 pt-12 text-[#162332] sm:pb-24 sm:pt-16"
    >
      {/* Subtle geometric rosettes echoing How It Works / Destinations */}
      <MoroccanRosette className="pointer-events-none absolute -start-14 top-10 h-44 w-44 opacity-60 sm:h-56 sm:w-56" />
      <MoroccanRosette className="pointer-events-none absolute -bottom-12 -end-12 h-48 w-48 opacity-60 sm:h-60 sm:w-60" />

      {/* Warm sky glows and dashed flight arcs matching the top sections */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute inset-x-0 top-0 h-[420px]"
          style={{
            background:
              'radial-gradient(60% 85% at 50% 0%, rgba(255,226,202,0.55) 0%, rgba(255,248,242,0) 72%)',
          }}
        />
        <div className="absolute -bottom-24 start-[8%] h-72 w-72 rounded-full bg-[#F8C9A5]/25 blur-3xl" />
        <div className="absolute end-[6%] top-1/3 h-64 w-64 rounded-full bg-[#FBE0CA]/40 blur-3xl" />
        <svg
          viewBox="0 0 1440 240"
          fill="none"
          className={`absolute inset-x-0 top-14 hidden h-52 w-full opacity-55 lg:block ${
            isRtl ? '-scale-x-100' : ''
          }`}
        >
          <path
            d="M80 186 C230 168, 300 96, 440 64"
            stroke="#F2A46D"
            strokeWidth="2"
            strokeDasharray="6 8"
            strokeLinecap="round"
          />
          <path
            d="M1000 66 C1130 92, 1230 148, 1360 174"
            stroke="#F2A46D"
            strokeWidth="2"
            strokeDasharray="6 8"
            strokeLinecap="round"
          />
        </svg>
      </div>

      {/* Bottom soft peach cloud wash */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-44"
        style={{
          background:
            'radial-gradient(60% 100% at 50% 100%, rgba(246,195,154,0.26) 0%, rgba(255,248,242,0) 75%)',
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 mx-auto max-w-[1220px] px-6 sm:px-10">
        {/* Centered header matching the Destinations section */}
        <div className="mx-auto mb-12 max-w-4xl text-center sm:mb-14" data-reveal>
          <div className="mb-4 inline-flex items-center justify-center gap-3 text-safar-orangeInk">
            <span className="h-px w-10 bg-gradient-to-r from-transparent to-[#F09A5E]" aria-hidden="true" />
            <span className="h-2 w-2 rotate-45 bg-safar-orange" aria-hidden="true" />
            <span className="text-[12px] font-bold uppercase tracking-[0.14em] rtl:tracking-normal">
              {w.eyebrow}
            </span>
            <span className="h-px w-10 bg-gradient-to-l from-transparent to-[#F09A5E]" aria-hidden="true" />
          </div>

          <h2
            className={`font-display font-bold text-[#162332] ${
              isRtl
                ? 'text-[30px] leading-[1.25] sm:text-[40px] lg:text-[48px]'
                : 'text-[32px] leading-[1.08] tracking-[-0.022em] sm:text-[42px] lg:text-[48px]'
            }`}
          >
            {titleLead && <span className="block">{titleLead}</span>}
            <span className={titleLead ? 'mt-1 block' : 'block'}>
              <span className="relative inline-block text-safar-orangeInk">
                {titleTail}
                <svg
                  viewBox="0 0 280 18"
                  fill="none"
                  preserveAspectRatio="none"
                  className="absolute -bottom-2 left-0 h-3.5 w-full text-safar-orange"
                  aria-hidden="true"
                >
                  <path
                    d="M3 13 C74 3, 186 2, 276 12"
                    stroke="currentColor"
                    strokeWidth="4.6"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
              {titleEnd}
            </span>
          </h2>

          <p className="mx-auto mt-6 max-w-[700px] text-[14.5px] leading-[1.65] text-[#4D5968] sm:text-[15.5px]">
            {w.intro}
          </p>
        </div>

        {/* Asymmetric 2×2 promise cards */}
        <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-12 lg:gap-6">
          {w.points.map((point, index) => {
            const Icon = WHY_ICONS[index] ?? Handshake

            return (
              <li
                key={point.title}
                data-reveal
                style={{ '--reveal-delay': `${40 + index * 40}ms` } as CSSProperties}
                className={`group relative flex flex-col overflow-hidden rounded-[26px] border-2 border-white bg-white/95 p-7 shadow-[0_20px_48px_rgba(195,120,70,0.12)] backdrop-blur-sm transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1.5 hover:border-[#F7C8A4] hover:shadow-[0_30px_62px_rgba(168,67,26,0.2)] sm:p-8 ${
                  WHY_CARD_SPANS[index] ?? 'lg:col-span-6'
                }`}
              >
                {/* Soft radial apricot highlight sheen on hover */}
                <div
                  className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:opacity-100"
                  style={{
                    background:
                      'radial-gradient(320px circle at 12% 0%, rgba(255,228,207,0.6) 0%, rgba(255,248,242,0) 72%)',
                  }}
                  aria-hidden="true"
                />

                {/* Top warm hairline reveal accent */}
                <div
                  className="pointer-events-none absolute inset-x-7 top-0 h-[2.5px] origin-center scale-x-0 rounded-b-full bg-gradient-to-r from-[#F6A165] via-safar-orange to-[#F6A165] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-x-100"
                  aria-hidden="true"
                />

                {/* Faint corner rosette watermark */}
                <MoroccanRosette className="pointer-events-none absolute -bottom-12 -end-10 h-44 w-44 opacity-70 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-1 group-hover:rotate-12" />

                <div className="relative z-10">
                  {/* Top row: soft peach icon tile + number pill */}
                  <div className="mb-6 flex items-start justify-between gap-4">
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFEFE3] text-safar-orangeInk shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-rotate-3 group-hover:scale-105 group-hover:bg-safar-orangeHover group-hover:text-white group-hover:shadow-[0_12px_24px_rgba(168,67,26,0.3)]">
                      <Icon className="h-6 w-6" strokeWidth={2} aria-hidden="true" />
                    </span>
                    <span
                      dir="ltr"
                      aria-hidden="true"
                      className="inline-flex items-center justify-center rounded-full bg-[#FFF1E6] px-3.5 py-1 text-[13.5px] font-extrabold tabular-nums text-safar-orangeInk transition-colors duration-300 group-hover:bg-[#FFE4D1]"
                    >
                      {String(index + 1).padStart(2, '0')}
                    </span>
                  </div>

                  <h3 className="font-display text-[22px] font-bold leading-tight text-[#162332] transition-colors duration-200 group-hover:text-[#111C28] sm:text-[24px] lg:text-[26px]">
                    {point.title}
                  </h3>
                  <p className="mt-3 max-w-[520px] text-[14.5px] leading-[1.65] text-[#4D5968] sm:text-[15px]">
                    {point.body}
                  </p>
                </div>
              </li>
            )
          })}
        </ul>

        {/* Closing white pill strip with CTA, echoing Destinations */}
        <div
          data-reveal
          style={{ '--reveal-delay': '120ms' } as CSSProperties}
          className="mt-7 flex flex-col items-start justify-between gap-4 rounded-[24px] border border-[#F2DEC9] bg-white/95 px-5 py-4 shadow-[0_14px_34px_rgba(195,120,70,0.1)] backdrop-blur-sm sm:flex-row sm:items-center sm:px-6 lg:rounded-full"
        >
          <div className="flex items-center gap-3.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FFEFE3] text-safar-orangeInk">
              <ShieldCheck className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
            </span>
            <p className="text-[13.5px] font-medium leading-snug text-[#162332] sm:text-sm">
              {WHY_CLOSING[locale]}
            </p>
          </div>

          <Link
            href="/start"
            className="inline-flex shrink-0 items-center gap-2 self-start whitespace-nowrap rounded-full bg-safar-orange min-h-[2.75rem] px-5 py-2.5 text-[13px] font-semibold text-white shadow-md shadow-safar-orange transition-colors hover:bg-safar-orangeHover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-safar-orange focus-visible:ring-offset-2 sm:self-auto"
          >
            <span>{t.nav.cta}</span>
            <ArrowRight className={`h-4 w-4 ${isRtl ? 'rotate-180' : ''}`} strokeWidth={2.2} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  )
}

export function ForPartners() {
  const { locale, t } = useLanguage()
  const p = t.partners
  const isRtl = locale === 'ar'

  // Every locale's headline splits at its colon: the lead names the audience,
  // the closing clause carries the same hand-drawn underline as the sections
  // above.
  const titleParts = p.title.split(/\s*[:：]\s*/).filter(Boolean)
  const hasLead = titleParts.length > 1
  const titleLead = hasLead ? `${titleParts[0]}${locale === 'fr' ? ' :' : ':'}` : ''
  const titleTailRaw = hasLead ? titleParts.slice(1).join(': ') : p.title
  const titleTail = titleTailRaw.replace(/\.+$/, '')
  const titleEnd = titleTailRaw.slice(titleTail.length)

  return (
    <section
      id="partners"
      className="relative w-full scroll-mt-24 overflow-hidden bg-[#FFF8F2] pb-20 pt-12 text-[#162332] sm:pb-24 sm:pt-16"
    >
      {/* Subtle geometric rosettes echoing the sections above */}
      <MoroccanRosette className="pointer-events-none absolute -start-14 top-10 h-44 w-44 opacity-60 sm:h-56 sm:w-56" />
      <MoroccanRosette className="pointer-events-none absolute -bottom-12 -end-12 h-48 w-48 opacity-60 sm:h-60 sm:w-60" />

      {/* Warm sky glows and dashed flight arcs matching the top sections */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute inset-x-0 top-0 h-[420px]"
          style={{
            background:
              'radial-gradient(60% 85% at 50% 0%, rgba(255,226,202,0.55) 0%, rgba(255,248,242,0) 72%)',
          }}
        />
        <div className="absolute -bottom-24 start-[8%] h-72 w-72 rounded-full bg-[#F8C9A5]/25 blur-3xl" />
        <div className="absolute end-[6%] top-1/3 h-64 w-64 rounded-full bg-[#FBE0CA]/40 blur-3xl" />
        <svg
          viewBox="0 0 1440 240"
          fill="none"
          className={`absolute inset-x-0 top-14 hidden h-52 w-full opacity-55 lg:block ${
            isRtl ? '-scale-x-100' : ''
          }`}
        >
          <path
            d="M80 186 C230 168, 300 96, 440 64"
            stroke="#F2A46D"
            strokeWidth="2"
            strokeDasharray="6 8"
            strokeLinecap="round"
          />
          <path
            d="M1000 66 C1130 92, 1230 148, 1360 174"
            stroke="#F2A46D"
            strokeWidth="2"
            strokeDasharray="6 8"
            strokeLinecap="round"
          />
        </svg>
      </div>

      {/* Bottom soft peach cloud wash */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-44"
        style={{
          background:
            'radial-gradient(60% 100% at 50% 100%, rgba(246,195,154,0.26) 0%, rgba(255,248,242,0) 75%)',
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 mx-auto max-w-[1220px] px-6 sm:px-10">
        {/* Centered header matching Destinations / Why Safar / Pricing */}
        <div className="mx-auto mb-12 max-w-4xl text-center sm:mb-14" data-reveal>
          <div className="mb-4 inline-flex items-center justify-center gap-3 text-safar-orangeInk">
            <span className="h-px w-10 bg-gradient-to-r from-transparent to-[#F09A5E]" aria-hidden="true" />
            <span className="h-2 w-2 rotate-45 bg-safar-orange" aria-hidden="true" />
            <span className="text-[12px] font-bold uppercase tracking-[0.14em] rtl:tracking-normal">
              {p.eyebrow}
            </span>
            <span className="h-px w-10 bg-gradient-to-l from-transparent to-[#F09A5E]" aria-hidden="true" />
          </div>

          <h2
            className={`font-display font-bold text-[#162332] ${
              isRtl
                ? 'text-[30px] leading-[1.25] sm:text-[40px] lg:text-[48px]'
                : 'text-[32px] leading-[1.08] tracking-[-0.022em] sm:text-[42px] lg:text-[48px]'
            }`}
          >
            {titleLead && <span className="block">{titleLead}</span>}
            <span className={titleLead ? 'mt-1 block' : 'block'}>
              <span className="relative inline-block text-balance text-safar-orangeInk">
                {titleTail}
                <svg
                  viewBox="0 0 280 18"
                  fill="none"
                  preserveAspectRatio="none"
                  className="absolute -bottom-2 left-0 h-3.5 w-full text-safar-orange"
                  aria-hidden="true"
                >
                  <path
                    d="M3 13 C74 3, 186 2, 276 12"
                    stroke="currentColor"
                    strokeWidth="4.6"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
              {titleEnd}
            </span>
          </h2>

          <p className="mx-auto mt-6 max-w-[700px] text-[14.5px] leading-[1.65] text-[#4D5968] sm:text-[15.5px]">
            {p.intro}
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-12 lg:gap-6">
          {/* What partners get + what we ask */}
          <div className="flex flex-col gap-5 lg:col-span-5 lg:gap-6">
            <article
              data-reveal
              style={{ '--reveal-delay': '40ms' } as CSSProperties}
              className="group relative flex flex-1 flex-col overflow-hidden rounded-[26px] border-2 border-white bg-white/95 p-7 shadow-[0_20px_48px_rgba(195,120,70,0.12)] backdrop-blur-sm transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1.5 hover:border-[#F7C8A4] hover:shadow-[0_30px_62px_rgba(168,67,26,0.2)] sm:p-8"
            >
              {/* Soft apricot highlight sheen on hover */}
              <div
                className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:opacity-100"
                style={{
                  background:
                    'radial-gradient(320px circle at 12% 0%, rgba(255,228,207,0.6) 0%, rgba(255,248,242,0) 72%)',
                }}
                aria-hidden="true"
              />
              <div
                className="pointer-events-none absolute inset-x-7 top-0 h-[2.5px] origin-center scale-x-0 rounded-b-full bg-gradient-to-r from-[#F6A165] via-safar-orange to-[#F6A165] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-x-100"
                aria-hidden="true"
              />
              <MoroccanRosette className="pointer-events-none absolute -bottom-12 -end-10 h-44 w-44 opacity-70 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-1 group-hover:rotate-12" />

              <div className="relative z-10 mb-6 flex items-start justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FFEFE3] text-safar-orangeInk shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-rotate-3 group-hover:scale-105 group-hover:bg-safar-orangeHover group-hover:text-white group-hover:shadow-[0_12px_24px_rgba(168,67,26,0.3)]">
                    <Handshake className="h-6 w-6" strokeWidth={2} aria-hidden="true" />
                  </span>
                  <h3 className="font-display text-[22px] font-bold leading-tight text-[#162332] sm:text-[25px]">
                    {p.getsTitle}
                  </h3>
                </div>
                <span
                  dir="ltr"
                  aria-hidden="true"
                  className="inline-flex items-center justify-center rounded-full bg-[#FFF1E6] px-3.5 py-1 text-[13.5px] font-extrabold tabular-nums text-safar-orangeInk transition-colors duration-300 group-hover:bg-[#FFE4D1]"
                >
                  01
                </span>
              </div>

              <ul className="relative z-10 space-y-3.5">
                {p.gets.map((line) => (
                  <li key={line} className="flex gap-3.5 text-[14.5px] leading-[1.6] text-[#4D5968]">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FFEFE3] text-safar-orangeInk">
                      <Check className="h-3 w-3" strokeWidth={2.8} aria-hidden="true" />
                    </span>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </article>

            <article
              data-reveal
              style={{ '--reveal-delay': '80ms' } as CSSProperties}
              className="relative overflow-hidden rounded-[26px] border-[3px] border-white bg-[#162332] p-7 text-white shadow-[0_24px_58px_rgba(195,120,70,0.2)] sm:p-8"
            >
              <div
                className="pointer-events-none absolute -end-16 -top-20 h-64 w-64 rounded-full bg-safar-orange/35 blur-3xl"
                aria-hidden="true"
              />
              <div
                className="pointer-events-none absolute -bottom-24 -start-16 h-64 w-64 rounded-full bg-[#2D7FB8]/25 blur-3xl"
                aria-hidden="true"
              />
              <ZelligePattern
                id="partners-ask-zellige"
                className="pointer-events-none absolute inset-y-0 end-0 h-full w-1/2 text-white/[0.05] [mask-image:linear-gradient(to_left,black,transparent)] rtl:[mask-image:linear-gradient(to_right,black,transparent)]"
              />
              <MoroccanRosette className="pointer-events-none absolute -bottom-12 -end-12 h-52 w-52 opacity-40" />

              <div className="relative z-10">
                <div className="mb-5 flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-[#F8A46C] backdrop-blur-md">
                      <Clock className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
                    </span>
                    <h3 className="font-display text-[22px] font-bold leading-tight text-white sm:text-[25px]">
                      {p.askTitle}
                    </h3>
                  </div>
                  <span
                    dir="ltr"
                    aria-hidden="true"
                    className="inline-flex items-center justify-center rounded-full border border-white/10 bg-white/10 px-3.5 py-1 text-[13.5px] font-extrabold tabular-nums text-[#F8B58A]"
                  >
                    02
                  </span>
                </div>

                <p className="text-[14.5px] leading-[1.65] text-white/80">{p.ask}</p>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                  <p className="text-[13.5px] text-white/65">
                    {p.existing}{' '}
                    <Link
                      href="/partner"
                      className="inline-flex min-h-[2.75rem] items-center align-middle font-semibold text-[#F8B58A] underline decoration-[#F8B58A]/40 underline-offset-4 transition-colors hover:text-white hover:decoration-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F8B58A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#162332]"
                    >
                      {p.existingLink}
                    </Link>
                  </p>
                  <Link
                    href="/partner"
                    aria-label={p.existingLink}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-safar-orange text-white shadow-md shadow-safar-orange transition-colors hover:bg-safar-orangeHover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F8B58A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#162332]"
                  >
                    <ArrowRight
                      className={`h-4 w-4 ${isRtl ? 'rotate-180' : ''}`}
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                  </Link>
                </div>
              </div>
            </article>
          </div>

          {/* Application form styled as the white bento card of the set */}
          <div
            data-reveal
            style={{ '--reveal-delay': '80ms' } as CSSProperties}
            className="flex lg:col-span-7"
          >
            <PartnerForm />
          </div>
        </div>
      </div>
    </section>
  )
}

export function FinalCta() {
  const { t } = useLanguage()
  const c = t.finalCta

  return (
    <section
      id="cta"
      className="relative bg-[#fdf8f3] px-4 pb-24 pt-16 sm:px-6 sm:pb-32 sm:pt-20"
    >
      {/* Top peach dune wave. It belongs to this section (no overflow clipping)
          and reaches up over the FAQ's bottom padding, so the full wave renders
          and its layers fade into the section cream instead of being cut. */}
      <svg
        viewBox="0 0 1440 160"
        fill="none"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-x-0 -top-16 h-28 w-full sm:-top-20 sm:h-36"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="cta-wave-back" x1="0" y1="52" x2="0" y2="160" gradientUnits="userSpaceOnUse">
            <stop stopColor="#FCEAD9" stopOpacity="1" />
            <stop offset="0.5" stopColor="#FCEAD9" stopOpacity="0.62" />
            <stop offset="1" stopColor="#FDF8F3" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="cta-wave-left" x1="0" y1="88" x2="0" y2="160" gradientUnits="userSpaceOnUse">
            <stop stopColor="#F6C39A" stopOpacity="0.9" />
            <stop offset="0.55" stopColor="#F6C39A" stopOpacity="0.5" />
            <stop offset="1" stopColor="#FDF8F3" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="cta-wave-right" x1="0" y1="76" x2="0" y2="160" gradientUnits="userSpaceOnUse">
            <stop stopColor="#F9C9A2" stopOpacity="0.9" />
            <stop offset="0.55" stopColor="#F9C9A2" stopOpacity="0.48" />
            <stop offset="1" stopColor="#FDF8F3" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M0 96 C180 58, 360 124, 560 100 C780 74, 980 130, 1200 78 C1310 52, 1380 62, 1440 68 L1440 160 L0 160 Z"
          fill="url(#cta-wave-back)"
        />
        <path d="M0 112 C170 80, 340 140, 540 156 L540 160 L0 160 Z" fill="url(#cta-wave-left)" />
        <path d="M900 160 C1080 114, 1280 78, 1440 84 L1440 160 L900 160 Z" fill="url(#cta-wave-right)" />
      </svg>

      <div
        data-reveal
        className="relative mx-auto max-w-6xl overflow-hidden rounded-[2.25rem] bg-[#1e1512] px-6 py-14 text-white shadow-[0_40px_80px_-45px_rgba(28,25,23,0.9)] sm:px-12 sm:py-16 lg:px-16"
      >
        <Image
          src="/media/destinations/marrakech.jpg"
          alt=""
          fill
          sizes="1152px"
          className="object-cover object-[60%_40%] opacity-45"
        />
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#1e1512]/95 via-[#2a1d17]/80 to-[#1e1512]/45"
          aria-hidden="true"
        />
        <ZelligePattern
          id="cta-zellige"
          className="pointer-events-none absolute inset-y-0 end-0 h-full w-1/2 text-white/[0.05] [mask-image:linear-gradient(to_left,black,transparent)] rtl:[mask-image:linear-gradient(to_right,black,transparent)]"
        />

        <div className="relative flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <Eyebrow tone="light">Ready to start?</Eyebrow>
            <h2 className="mt-4 font-serif text-3xl font-bold leading-[1.1] tracking-tight sm:text-4xl lg:text-[2.75rem]">
              {c.title}
            </h2>
            <p className="mt-4 text-base text-white/75">{c.body}</p>
          </div>
          <Link
            href="/start"
            className="group inline-flex h-12 shrink-0 items-center gap-2.5 rounded-full bg-safar-clay px-7 text-sm font-semibold text-white shadow-[0_18px_40px_-14px_rgba(180,85,45,0.85)] transition-colors hover:bg-safar-clayDark sm:h-14 sm:px-8 sm:text-base"
          >
            <Plane className="h-4 w-4 -rotate-12 transition-transform group-hover:rotate-0 rtl:-scale-x-100" aria-hidden="true" />
            {c.button}
            <ArrowRight
              className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
              aria-hidden="true"
            />
          </Link>
        </div>
      </div>
    </section>
  )
}
