'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { useLanguage } from './language'
import type { Locale } from './dictionary'

type StepIcon = 'search' | 'calendar' | 'shield'

const CONTENT: Record<
  Locale,
  {
    kicker: string
    titleLine1: string
    titleLine2: string
    steps: {
      num: string
      title: string
      body: string
      /** Where the card leads. A step that happens to the traveller has no link and no cta. */
      href?: string
      cta?: string
      status?: string
      icon: StepIcon
      accent: boolean
    }[]
    assurance: string
    assuranceDetails: { title: string; detail: string }[]
  }
> = {
  en: {
    kicker: 'HOW IT WORKS',
    titleLine1: 'Three steps, no surprises in',
    titleLine2: 'between.',
    steps: [
      {
        num: '01',
        title: 'Tell us the trip',
        body: 'Pick your destination, number of days, and your travel preferences to plan the perfect trip.',
        cta: 'Get started',
        href: '/start',
        icon: 'search',
        accent: true,
      },
      {
        num: '02',
        title: 'Plan your journey',
        body: 'We’ll create a personalized itinerary with activities, hotels, and a budget estimate.',
        cta: 'See a sample plan',
        href: '#plan',
        icon: 'calendar',
        accent: false,
      },
      {
        num: '03',
        title: 'Partners confirm',
        body: 'Each item goes to its partner on WhatsApp. They confirm with a final price, and you approve the plan before anything is charged.',
        status: 'After you create your plan',
        icon: 'shield',
        accent: false,
      },
    ],
    assurance: 'Nothing is booked until a partner confirms it. You approve every change.',
    assuranceDetails: [
      {
        title: 'Direct riad & camp verification',
        detail: 'Every property checks live room availability before we send your quote.',
      },
      {
        title: 'Named driver & guide sign-off',
        detail: 'Private transfers and licensed local guides are reserved in advance.',
      },
      {
        title: 'Clear, locked-in pricing',
        detail: 'No hidden fees or surprise swaps once your local partners confirm.',
      },
    ],
  },
  es: {
    kicker: 'CÓMO FUNCIONA',
    titleLine1: 'Tres pasos, sin sorpresas por el',
    titleLine2: 'camino.',
    steps: [
      {
        num: '01',
        title: 'Cuéntanos el viaje',
        body: 'Elige tu destino, el número de días y tus preferencias para planificar el viaje perfecto.',
        cta: 'Empezar',
        href: '/start',
        icon: 'search',
        accent: true,
      },
      {
        num: '02',
        title: 'Planifica tu recorrido',
        body: 'Creamos un itinerario personalizado con actividades, hoteles y un presupuesto estimado.',
        cta: 'Ver un plan de ejemplo',
        href: '#plan',
        icon: 'calendar',
        accent: false,
      },
      {
        num: '03',
        title: 'Los socios confirman',
        body: 'Cada elemento se envía a su socio por WhatsApp. Confirma con un precio final y tú apruebas el plan antes de que se cobre nada.',
        status: 'Tras crear tu plan',
        icon: 'shield',
        accent: false,
      },
    ],
    assurance: 'Nada queda confirmado hasta que un socio lo confirma.',
    assuranceDetails: [
      {
        title: 'Verificación directa de riads y campamentos',
        detail: 'Cada alojamiento comprueba la disponibilidad real antes de que enviemos tu presupuesto.',
      },
      {
        title: 'Conductor y guía confirmados por su nombre',
        detail: 'Los traslados privados y los guías locales con licencia se reservan con antelación.',
      },
      {
        title: 'Precios claros y cerrados',
        detail: 'Sin costes ocultos ni cambios inesperados una vez que confirman tus socios locales.',
      },
    ],
  },
  fr: {
    kicker: 'COMMENT ÇA MARCHE',
    titleLine1: 'Trois étapes, sans aucune',
    titleLine2: 'surprise.',
    steps: [
      {
        num: '01',
        title: 'Parlez-nous du voyage',
        body: 'Choisissez vos destinations, le nombre de jours et vos envies pour bâtir le séjour idéal.',
        cta: 'Commencer',
        href: '/start',
        icon: 'search',
        accent: true,
      },
      {
        num: '02',
        title: 'Planifiez votre parcours',
        body: 'Nous créons un itinéraire personnalisé avec activités, riads et estimation de budget.',
        cta: 'Voir un exemple de plan',
        href: '#plan',
        icon: 'calendar',
        accent: false,
      },
      {
        num: '03',
        title: 'Les partenaires confirment',
        body: 'Chaque élément part chez son partenaire sur WhatsApp. Il confirme un prix final, et vous approuvez le plan avant tout paiement.',
        status: 'Après la création de votre plan',
        icon: 'shield',
        accent: false,
      },
    ],
    assurance: 'Rien n’est laissé au hasard : tout est confirmé par un partenaire local.',
    assuranceDetails: [
      {
        title: 'Vérification directe des riads',
        detail: 'Chaque hébergement confirme la disponibilité réelle avant l’envoi du devis.',
      },
      {
        title: 'Chauffeurs et guides confirmés',
        detail: 'Vos transferts privés et guides certifiés sont réservés nominativement.',
      },
      {
        title: 'Tarifs clairs et garantis',
        detail: 'Aucun frais caché ni changement imprévu après confirmation des partenaires.',
      },
    ],
  },
  ar: {
    kicker: 'كيف نعمل',
    titleLine1: 'ثلاث خطوات، بدون أي',
    titleLine2: 'مفاجآت.',
    steps: [
      {
        num: '01',
        title: 'أخبرنا عن رحلتك',
        body: 'اختر وجهتك وعدد الأيام وتفضيلاتك لنصمم لك الرحلة الأنسب.',
        cta: 'ابدأ الآن',
        href: '/start',
        icon: 'search',
        accent: true,
      },
      {
        num: '02',
        title: 'خطّط مسارك',
        body: 'نجهز لك برنامجاً مخصصاً يشمل الأنشطة والفنادق وتقدير الميزانية.',
        cta: 'اطّلع على خطة نموذجية',
        href: '#plan',
        icon: 'calendar',
        accent: false,
      },
      {
        num: '03',
        title: 'يؤكد الشركاء',
        body: 'يُرسل كل عنصر إلى شريكه عبر واتساب، ويؤكد بسعر نهائي، وتوافق أنت على الخطة قبل أي دفع.',
        status: 'بعد إنشاء خطتك',
        icon: 'shield',
        accent: false,
      },
    ],
    assurance: 'لا يُترك أي تفصيل للصدفة حتى يؤكده الشريك المحلي مباشرة.',
    assuranceDetails: [
      {
        title: 'تأكيد مباشر مع الرياضات والمخيمات',
        detail: 'كل إقامة تؤكد توفرها الفعلي قبل إرسال العرض النهائي لك.',
      },
      {
        title: 'سائقون ومرشدون معتمدون',
        detail: 'يتم حجز التنقلات الخاصة والمرشدين المرخصين بشكل مسبق ومؤكد.',
      },
      {
        title: 'أسعار واضحة وثابتة',
        detail: 'بدون رسوم مخفية أو تغييرات مفاجئة بعد موافقة الشركاء.',
      },
    ],
  },
}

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

const WATERMARK_CLASS =
  'pointer-events-none select-none absolute end-0 bottom-0 origin-bottom-right rtl:origin-bottom-left opacity-70 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:opacity-90 group-hover:scale-[1.06] group-hover:-translate-y-1'

function CardWatermark({ variant }: { variant: StepIcon }) {
  if (variant === 'search') {
    return (
      <svg viewBox="0 0 220 155" fill="none" className={`${WATERMARK_CLASS} w-40 sm:w-44 h-32`} aria-hidden="true">
        <defs>
          <linearGradient id="hiw-minaretBody" x1="158" y1="32" x2="188" y2="145" gradientUnits="userSpaceOnUse">
            <stop stopColor="#F5C39D" />
            <stop offset="0.55" stopColor="#F9D5B9" />
            <stop offset="1" stopColor="#FCE9DA" />
          </linearGradient>
          <linearGradient id="hiw-minaretShade" x1="176" y1="32" x2="190" y2="145" gradientUnits="userSpaceOnUse">
            <stop stopColor="#E6A67B" stopOpacity="0.55" />
            <stop offset="1" stopColor="#F4C7A5" stopOpacity="0.25" />
          </linearGradient>
          <linearGradient id="hiw-medinaWash" x1="0" y1="115" x2="220" y2="155" gradientUnits="userSpaceOnUse">
            <stop stopColor="#FFF5EC" stopOpacity="0" />
            <stop offset="0.45" stopColor="#FCE4D2" stopOpacity="0.65" />
            <stop offset="1" stopColor="#F6CCA9" stopOpacity="0.85" />
          </linearGradient>
        </defs>

        {/* Distant rolling Atlas ridge */}
        <path d="M12 132 Q62 102 108 118 T220 100 L220 155 L12 155 Z" fill="#FDEEE2" fillOpacity="0.65" />

        {/* Soft layered medina rooftops */}
        <path d="M52 155 V132 H74 V138 H92 V126 H122 V134 H140 V120 H164 V155 Z" fill="#F8D8C0" fillOpacity="0.7" />
        <path d="M112 155 V129 H138 V135 H160 V124 H220 V155 Z" fill="url(#hiw-medinaWash)" />

        {/* Koutoubia Minaret silhouette & architectural tiers */}
        <g>
          <line x1="172" y1="8" x2="172" y2="21" stroke="#E0A176" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="172" cy="14" r="2.2" fill="#E9B088" />
          <circle cx="172" cy="19" r="3" fill="#E4A376" />
          <path d="M164 29 Q172 19 180 29 Z" fill="#F2BE98" />
          <rect x="163" y="29" width="18" height="16" rx="1.5" fill="url(#hiw-minaretBody)" />
          <rect x="174" y="29" width="7" height="16" rx="1" fill="url(#hiw-minaretShade)" />
          <path d="M167.5 41 V35.5 Q169.5 33 171.5 35.5 V41 Z" fill="#DF9C70" fillOpacity="0.65" />
          <path d="M174 41 V35.5 Q176 33 178 35.5 V41 Z" fill="#DF9C70" fillOpacity="0.45" />
          <path
            d="M153 45 H156 V42 H159 V45 H162 V42 H165 V45 H168 V42 H171 V45 H174 V42 H177 V45 H180 V42 H183 V45 H186 V42 H189 V45 H191 V49 H153 Z"
            fill="#F0B58B"
          />
          <rect x="154" y="48" width="36" height="92" rx="1.5" fill="url(#hiw-minaretBody)" />
          <rect x="175" y="48" width="15" height="92" fill="url(#hiw-minaretShade)" />
          <rect x="154" y="51" width="36" height="6" fill="#E7AD84" fillOpacity="0.45" />
          <path d="M157 54 H187" stroke="#FFF4EB" strokeWidth="1.2" strokeDasharray="2 3" strokeOpacity="0.8" />
          <path d="M161 72 V64.5 Q164 60 167 64.5 V72 Z" fill="#D99364" fillOpacity="0.45" />
          <path d="M170 72 V64.5 Q173 60 176 64.5 V72 Z" fill="#D99364" fillOpacity="0.38" />
          <path d="M165 92 V83 Q170 76.5 175 83 V92 Z" fill="#D99364" fillOpacity="0.42" />
          <path d="M162 114 V106.5 Q165 102 168 106.5 V114 Z" fill="#D99364" fillOpacity="0.36" />
          <path d="M172 114 V106.5 Q175 102 178 106.5 V114 Z" fill="#D99364" fillOpacity="0.3" />
          <path d="M158 76 H186 M158 97 H186" stroke="#E5AA81" strokeWidth="0.9" strokeOpacity="0.4" />
        </g>

        {/* Left graceful date palm */}
        <g>
          <path d="M118 155 Q122 134 117 116" stroke="#DDA076" strokeWidth="3.2" strokeLinecap="round" fill="none" />
          <path d="M117 117 Q103 107 95 113 Q106 113 117 117 Z" fill="#EBB48C" />
          <path d="M117 117 Q108 100 100 101 Q109 107 117 117 Z" fill="#E4A77D" />
          <path d="M117 117 Q122 98 118 96 Q117 107 117 117 Z" fill="#E9B088" />
          <path d="M117 117 Q131 102 137 106 Q126 110 117 117 Z" fill="#E5A97E" />
          <path d="M117 117 Q133 113 139 119 Q127 116 117 117 Z" fill="#ECC09C" />
          <path d="M117 117 Q102 119 98 126 Q109 121 117 117 Z" fill="#ECC09C" />
        </g>

        {/* Smaller foreground palms */}
        <g>
          <path d="M144 155 Q142 140 146 128" stroke="#DDA076" strokeWidth="2.4" strokeLinecap="round" fill="none" />
          <path d="M146 129 Q136 122 130 127 Q138 126 146 129 Z" fill="#E7AD85" />
          <path d="M146 129 Q142 116 137 118 Q142 123 146 129 Z" fill="#E0A176" />
          <path d="M146 129 Q153 118 159 122 Q152 125 146 129 Z" fill="#E6AB82" />
          <path d="M146 129 Q156 127 161 132 Q153 129 146 129 Z" fill="#EEC09D" />
        </g>
        <g>
          <path d="M204 155 Q200 135 206 119" stroke="#DCA076" strokeWidth="2.8" strokeLinecap="round" fill="none" />
          <path d="M206 120 Q192 111 186 117 Q196 116 206 120 Z" fill="#E6AD84" />
          <path d="M206 120 Q199 105 193 106 Q200 112 206 120 Z" fill="#DF9F73" />
          <path d="M206 120 Q215 108 220 111 Q213 115 206 120 Z" fill="#E8B088" />
        </g>

        {/* Bottom soft cream fade */}
        <rect x="0" y="143" width="220" height="12" fill="url(#hiw-medinaWash)" />
      </svg>
    )
  }

  if (variant === 'calendar') {
    return (
      <svg viewBox="0 0 220 148" fill="none" className={`${WATERMARK_CLASS} w-44 sm:w-48 h-32`} aria-hidden="true">
        <defs>
          <linearGradient id="hiw-duneBack" x1="0" y1="68" x2="220" y2="148" gradientUnits="userSpaceOnUse">
            <stop stopColor="#FFF6EE" stopOpacity="0.2" />
            <stop offset="1" stopColor="#F8D8BF" stopOpacity="0.7" />
          </linearGradient>
          <linearGradient id="hiw-duneFront" x1="30" y1="90" x2="220" y2="148" gradientUnits="userSpaceOnUse">
            <stop stopColor="#FCE9D9" stopOpacity="0.75" />
            <stop offset="1" stopColor="#F3C19C" stopOpacity="0.88" />
          </linearGradient>
          <linearGradient id="hiw-pinBody" x1="164" y1="22" x2="196" y2="66" gradientUnits="userSpaceOnUse">
            <stop stopColor="#F7A770" />
            <stop offset="0.55" stopColor="#F27E35" />
            <stop offset="1" stopColor="#E1611C" />
          </linearGradient>
          <radialGradient id="hiw-pinShadow" cx="0.5" cy="0.5" r="0.5">
            <stop stopColor="#C9733C" stopOpacity="0.32" />
            <stop offset="1" stopColor="#C9733C" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Background contour dunes */}
        <path d="M0 124 C45 86, 102 114, 152 84 C178 68, 200 72, 220 80 L220 148 L0 148 Z" fill="url(#hiw-duneBack)" />
        <path d="M24 148 C68 108, 122 126, 174 96 C192 86, 208 88, 220 92 L220 148 Z" fill="url(#hiw-duneFront)" />
        <path d="M58 130 C92 108, 128 122, 162 102" stroke="#EAB38B" strokeWidth="1" strokeOpacity="0.45" />
        <path d="M88 140 C122 124, 156 128, 198 110" stroke="#E5A97F" strokeWidth="1" strokeOpacity="0.4" />

        {/* Subtle itinerary route path */}
        <path
          d="M44 128 C72 104, 100 122, 124 98 C142 80, 158 92, 176 74"
          stroke="#E08B55"
          strokeWidth="2.1"
          strokeDasharray="4 6"
          strokeLinecap="round"
        />
        <circle cx="44" cy="128" r="4.5" fill="#FFF7F0" stroke="#EA8E52" strokeWidth="2" />
        <circle cx="122" cy="99" r="3.5" fill="#F2955A" fillOpacity="0.75" />

        {/* Ground contact shadow under pin */}
        <ellipse cx="180" cy="72" rx="14" ry="4.5" fill="url(#hiw-pinShadow)" />

        {/* Sculpted glossy destination pin */}
        <g className="transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-1.5">
          <path
            d="M180 22 C169.5 22 161 30.5 161 41 C161 54.5 180 71 180 71 C180 71 199 54.5 199 41 C199 30.5 190.5 22 180 22 Z"
            fill="url(#hiw-pinBody)"
            fillOpacity="0.88"
          />
          <path
            d="M167 39 C167 31.5 172.5 26 179.5 26"
            stroke="#FFF4EB"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeOpacity="0.65"
          />
          <circle cx="180" cy="40.5" r="7.5" fill="#FFF7F0" />
          <circle cx="180" cy="40.5" r="3" fill="#F27E35" fillOpacity="0.45" />
        </g>
      </svg>
    )
  }

  return (
    <svg viewBox="0 0 164 164" fill="none" className={`${WATERMARK_CLASS} end-1 w-32 sm:w-36 h-32 sm:h-36`} aria-hidden="true">
      <defs>
        <linearGradient id="hiw-caseShell" x1="42" y1="48" x2="128" y2="144" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFF1E6" />
          <stop offset="0.42" stopColor="#F9D5B9" />
          <stop offset="1" stopColor="#F0B58B" />
        </linearGradient>
        <linearGradient id="hiw-caseSide" x1="112" y1="48" x2="132" y2="144" gradientUnits="userSpaceOnUse">
          <stop stopColor="#E6AC84" stopOpacity="0.5" />
          <stop offset="1" stopColor="#DC9566" stopOpacity="0.7" />
        </linearGradient>
        <linearGradient id="hiw-handleMetal" x1="66" y1="14" x2="104" y2="48" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ECC09F" />
          <stop offset="1" stopColor="#DF9F74" />
        </linearGradient>
        <radialGradient id="hiw-caseGround" cx="0.5" cy="0.5" r="0.5">
          <stop stopColor="#C97842" stopOpacity="0.28" />
          <stop offset="1" stopColor="#C97842" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Soft contact shadow */}
      <ellipse cx="86" cy="152" rx="46" ry="6" fill="url(#hiw-caseGround)" />

      {/* Telescopic luggage handle */}
      <rect x="66" y="21" width="5.5" height="30" rx="2.5" fill="url(#hiw-handleMetal)" />
      <rect x="98.5" y="21" width="5.5" height="30" rx="2.5" fill="url(#hiw-handleMetal)" />
      <rect x="62" y="16" width="46" height="8" rx="4" fill="#E8AC82" />
      <rect x="68" y="18" width="34" height="2.4" rx="1.2" fill="#FFF3E9" fillOpacity="0.6" />

      {/* Soft luggage side tag */}
      <path d="M104 49 L116 61" stroke="#E09B6D" strokeWidth="1.5" strokeLinecap="round" />
      <rect
        x="114"
        y="58"
        width="10"
        height="16"
        rx="2.5"
        transform="rotate(14 114 58)"
        fill="#F4AD7A"
        fillOpacity="0.75"
        stroke="#FFF4EB"
        strokeWidth="1"
      />

      {/* Top carry handle */}
      <path d="M72 48 C72 42, 98 42, 98 48" stroke="#DFA176" strokeWidth="3.5" strokeLinecap="round" />

      {/* Wheels */}
      <g fill="#D99465">
        <rect x="52" y="142" width="11" height="9" rx="3.5" />
        <rect x="107" y="142" width="11" height="9" rx="3.5" />
        <circle cx="57.5" cy="147.5" r="2.2" fill="#FBE6D5" />
        <circle cx="112.5" cy="147.5" r="2.2" fill="#FBE6D5" />
      </g>

      {/* Main hard-shell body */}
      <rect
        x="42"
        y="48"
        width="86"
        height="96"
        rx="16"
        fill="url(#hiw-caseShell)"
        stroke="#E8B28B"
        strokeWidth="1.6"
      />
      <path
        d="M112 49 H114 C122 49 127 55 127 64 V128 C127 137 122 143 114 143 H112 Z"
        fill="url(#hiw-caseSide)"
      />
      <path d="M58 53 H108" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeOpacity="0.65" />

      {/* Corner protective bumpers */}
      <path d="M44 64 Q44 50 58 50" stroke="#E5A87E" strokeWidth="3.5" strokeLinecap="round" strokeOpacity="0.5" />
      <path d="M126 64 Q126 50 112 50" stroke="#E5A87E" strokeWidth="3.5" strokeLinecap="round" strokeOpacity="0.5" />

      {/* Structural vertical ribs */}
      <rect x="61" y="60" width="4.5" height="74" rx="2.25" fill="#E6A97F" fillOpacity="0.34" />
      <rect x="82.75" y="60" width="4.5" height="74" rx="2.25" fill="#E6A97F" fillOpacity="0.28" />
      <rect x="104.5" y="60" width="4.5" height="74" rx="2.25" fill="#E6A97F" fillOpacity="0.34" />

      {/* Subtle embossed travel badge emblem */}
      <circle cx="85" cy="96" r="13" fill="#FFF4EB" fillOpacity="0.7" stroke="#E2A174" strokeWidth="1.5" />
      <path
        d="M80 96 L83.5 99.5 L90.5 92.5"
        stroke="#E6813B"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeOpacity="0.75"
      />
    </svg>
  )
}

const STEP_ICON = {
  search: Search,
  calendar: CalendarDays,
  shield: ShieldCheck,
} as const

export function HowItWorks() {
  const { locale } = useLanguage()
  const [assuranceOpen, setAssuranceOpen] = useState(false)
  const [cardsVisible, setCardsVisible] = useState(false)
  const [cardContentVisible, setCardContentVisible] = useState(false)
  const cardsRef = useRef<HTMLDivElement>(null)
  const copy = CONTENT[locale]
  const isRtl = locale === 'ar'

  useEffect(() => {
    const cards = cardsRef.current
    if (!cards) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setCardsVisible(true)
      setCardContentVisible(true)
      return
    }
    let contentTimer: number | undefined
    const clearTimer = () => {
      if (contentTimer !== undefined) {
        window.clearTimeout(contentTimer)
        contentTimer = undefined
      }
    }
    // Toggle the entrance on every viewport crossing so the step cards replay
    // their staggered rise and content fade each time the section is scrolled
    // back into view.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return
        if (entry.isIntersecting) {
          clearTimer()
          setCardsVisible(true)
          contentTimer = window.setTimeout(() => setCardContentVisible(true), 160)
        } else {
          clearTimer()
          setCardsVisible(false)
          setCardContentVisible(false)
        }
      },
      // Reveal as soon as the cards start entering the viewport, not only once
      // a fifth of the grid is on screen.
      { threshold: 0.01 },
    )
    observer.observe(cards)
    return () => {
      observer.disconnect()
      clearTimer()
    }
  }, [])

  return (
    <section
      id="how"
      className="relative w-full scroll-mt-24 overflow-hidden bg-[#FFF8F2] text-[#162332] pt-28 sm:pt-32 lg:pt-36 pb-24 sm:pb-28"
    >
      {/* Top-left subtle Moroccan geometric rosette */}
      <MoroccanRosette className="pointer-events-none absolute -top-6 -left-6 w-40 sm:w-52 h-40 sm:h-52 opacity-70" />

      {/* Dreamy right-side Marrakech sunset backdrop blended into warm cream */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <img
          src="/media/destinations/hero-marrakech.jpg"
          alt=""
          className={`hidden md:block absolute top-0 ${
            isRtl ? 'left-0 -scale-x-100' : 'right-0'
          } w-[74%] lg:w-[68%] h-[78%] object-cover object-[78%_30%] opacity-55 brightness-[1.12] saturate-[0.62] contrast-[0.95]`}
          style={{
            WebkitMaskImage:
              'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.06) 20%, rgba(0,0,0,0.34) 48%, rgba(0,0,0,0.6) 74%, rgba(0,0,0,0.7) 100%)',
            maskImage:
              'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.06) 20%, rgba(0,0,0,0.34) 48%, rgba(0,0,0,0.6) 74%, rgba(0,0,0,0.7) 100%)',
          }}
        />
        {/* Soft peach-white veil blending bottom edge of the backdrop into cream */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(255,248,242,0.34) 0%, rgba(255,248,242,0.2) 34%, rgba(255,248,242,0.9) 70%, #FFF8F2 100%)',
          }}
        />
        {/* Sweeping warm orange-cream flight trail accent arching across upper sky */}
        <svg
          viewBox="0 0 1440 340"
          fill="none"
          className={`hidden lg:block absolute top-12 inset-x-0 w-full h-auto ${isRtl ? '-scale-x-100' : ''}`}
        >
          <path d="M475 210 C670 250, 910 210, 1110 104" stroke="url(#hiw-contrailOrange)" strokeWidth="8" strokeLinecap="round" opacity="0.48" />
          <defs>
            <linearGradient id="hiw-contrailOrange" x1="475" y1="210" x2="1110" y2="104" gradientUnits="userSpaceOnUse">
              <stop stopColor="#FFFFFF" stopOpacity="0" />
              <stop offset="0.32" stopColor="#FDE2CB" stopOpacity="0.6" />
              <stop offset="0.72" stopColor="#F58D45" stopOpacity="0.85" />
              <stop offset="1" stopColor="#ED6A21" stopOpacity="0.9" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      {/* Layered pastel peach desert / cloud waves along the bottom */}
      <svg
        viewBox="0 0 1440 160"
        fill="none"
        preserveAspectRatio="none"
        className="pointer-events-none absolute bottom-0 inset-x-0 w-full h-28 sm:h-36"
        aria-hidden="true"
      >
        <path
          d="M0 90 C180 48, 360 118, 560 94 C780 68, 980 128, 1200 72 C1310 44, 1380 56, 1440 62 L1440 160 L0 160 Z"
          fill="#FCEAD9"
          fillOpacity="0.75"
        />
        <path d="M0 108 C170 76, 330 140, 500 156 L500 160 L0 160 Z" fill="#F6C39A" fillOpacity="0.78" />
        <path d="M960 158 C1140 110, 1290 76, 1440 82 L1440 160 L960 160 Z" fill="#F9C9A2" fillOpacity="0.72" />
      </svg>

      <div className="relative z-10 max-w-[1160px] mx-auto px-6 sm:px-10">
        {/* Heading block */}
        <div className="max-w-2xl mb-12 sm:mb-14" data-reveal>
          <div className="flex items-center gap-2 text-safar-orangeInk mb-5">
            <Sparkles className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            <span className="text-[12px] font-bold tracking-[0.14em] uppercase">{copy.kicker}</span>
          </div>

          <div className="relative inline-block">
            {/* Three playful orange accent strokes radiating to the side */}
            <svg
              viewBox="0 0 36 48"
              fill="none"
              className={`hidden sm:block absolute top-1 w-8 h-11 text-safar-orange ${
                isRtl ? '-right-10 -scale-x-100' : '-left-10'
              }`}
              aria-hidden="true"
            >
              <path d="M22 6 L31 15" stroke="currentColor" strokeWidth="4.2" strokeLinecap="round" />
              <path d="M10 21 L27 25" stroke="currentColor" strokeWidth="4.2" strokeLinecap="round" />
              <path d="M14 40 L28 36" stroke="currentColor" strokeWidth="4.2" strokeLinecap="round" />
            </svg>

            <h2
              className={`font-display font-bold text-[#162332] ${
                isRtl
                  ? 'text-[30px] sm:text-[42px] lg:text-[46px] leading-[1.28]'
                  : 'text-[34px] sm:text-[46px] lg:text-[50px] leading-[1.08] tracking-[-0.02em]'
              }`}
            >
              <span className="block">{copy.titleLine1}</span>
              <span className="relative inline-block">
                {copy.titleLine2}
                {/* Hand-drawn orange swoosh underline */}
                <svg
                  viewBox="0 0 280 12"
                  fill="none"
                  className={`absolute top-full mt-1 h-[10px] w-[min(100%,280px)] text-safar-orange ${
                    isRtl ? 'right-0' : 'left-0'
                  }`}
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <path d="M4 8 C72 2, 178 1, 276 7" stroke="currentColor" strokeWidth="4.4" strokeLinecap="round" />
                </svg>
              </span>
            </h2>
          </div>
        </div>

        {/* Three step white cards. The frame only translates and fades: it holds
            the card's CTA, and scaling it would shrink that target for the
            length of the reveal (finding 44). */}
        <div ref={cardsRef} className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-7">
          {copy.steps.map((step, index) => {
            const Icon = STEP_ICON[step.icon]
            return (
              <article
                key={step.num}
                style={{ transitionDelay: `${index * 50}ms` }}
                className={`group relative rounded-[28px] bg-white/95 backdrop-blur-sm border-2 border-white hover:border-[#F7C8A4] p-7 lg:p-8 shadow-[0_20px_48px_rgba(195,120,70,0.12)] hover:shadow-[0_30px_68px_rgba(168,67,26,0.2)] hover:-translate-y-2 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] overflow-hidden flex flex-col justify-between min-h-[296px] motion-reduce:transition-none motion-reduce:translate-y-0 motion-reduce:scale-100 motion-reduce:opacity-100 ${
                  cardsVisible ? 'translate-y-0 opacity-100' : 'translate-y-8 opacity-0'
                }`}
              >
                {/* Soft radial apricot highlight sheen on hover */}
                <div
                  className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{
                    background:
                      'radial-gradient(280px circle at 18% 0%, rgba(255,228,207,0.55) 0%, rgba(255,248,242,0) 72%)',
                  }}
                  aria-hidden="true"
                />

                {/* Top warm hairline reveal accent */}
                <div
                  className="pointer-events-none absolute inset-x-7 top-0 h-[2.5px] rounded-b-full bg-gradient-to-r from-[#F6A165] via-safar-orange to-[#F6A165] scale-x-0 group-hover:scale-x-100 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] origin-center"
                  aria-hidden="true"
                />

                <CardWatermark variant={step.icon} />

                <div className="relative z-10">
                  {/* Top row: soft peach icon tile + number pill */}
                  <div className="flex items-start justify-between gap-4 mb-6">
                    <div
                      className={`w-12 h-12 rounded-2xl bg-[#FFEFE3] text-safar-orangeInk flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:bg-safar-orange group-hover:text-white group-hover:scale-105 group-hover:-rotate-3 group-hover:shadow-[0_12px_24px_rgba(168,67,26,0.3)] motion-reduce:translate-y-0 motion-reduce:scale-100 motion-reduce:opacity-100 ${
                        cardContentVisible ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-3 scale-90 opacity-0'
                      }`}
                      style={{ transitionDelay: `${index * 100}ms` }}
                    >
                      <Icon className="w-6 h-6 transition-transform duration-300 group-hover:scale-105" strokeWidth={2} aria-hidden="true" />
                    </div>
                    <span
                      className={`inline-flex items-center justify-center rounded-full px-3.5 py-1 text-[14.5px] font-extrabold tabular-nums transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:translate-y-0 motion-reduce:opacity-100 ${
                        cardContentVisible ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'
                      } ${
                        step.accent
                          ? 'bg-[#FFE4D1] text-safar-orangeInk group-hover:bg-safar-orangeHover group-hover:text-white'
                          : 'bg-[#EFF2F5] text-[#4C5665] group-hover:bg-[#FFE4D1] group-hover:text-safar-orangeInk'
                      }`}
                      style={{ transitionDelay: `${index * 100 + 80}ms` }}
                    >
                      {step.num}
                    </span>
                  </div>

                  {/* Card title & body */}
                  <h3
                    className={`font-display text-[24px] lg:text-[26px] font-bold text-[#162332] leading-tight mb-3 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:text-[#111C28] motion-reduce:translate-y-0 motion-reduce:opacity-100 ${
                      cardContentVisible ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
                    }`}
                    style={{ transitionDelay: `${index * 100 + 150}ms` }}
                  >
                    {step.title}
                  </h3>
                  <p
                    className={`text-[14.5px] leading-[1.6] text-[#4D5968] max-w-[215px] transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:translate-y-0 motion-reduce:opacity-100 ${
                      cardContentVisible ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
                    }`}
                    style={{ transitionDelay: `${index * 100 + 220}ms` }}
                  >
                    {step.body}
                  </p>
                </div>

                {/* Bottom action: a link where there is somewhere to go, and plain text where
                    the step is something that happens to the traveller after the plan exists. */}
                {step.href ? (
                  <Link
                    href={step.href}
                    className={`relative z-10 mt-8 self-start inline-flex min-h-[2.75rem] items-center gap-2.5 rounded-full px-4 py-2 text-[13.5px] font-semibold transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-safar-orange motion-reduce:translate-y-0 motion-reduce:opacity-100 ${
                      cardContentVisible ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
                    } ${
                      step.accent
                        ? 'bg-[#FFF0E5] text-safar-orangeInk group-hover:bg-safar-orangeHover group-hover:text-white group-hover:shadow-[0_10px_22px_rgba(168,67,26,0.28)]'
                        : 'bg-[#F2F4F7] text-[#263342] group-hover:bg-safar-orangeHover group-hover:text-white group-hover:shadow-[0_10px_22px_rgba(168,67,26,0.28)]'
                    }`}
                    style={{ transitionDelay: `${index * 100 + 300}ms` }}
                  >
                    <ArrowRight
                      className={`w-4 h-4 shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        isRtl ? 'rotate-180 group-hover:-translate-x-1' : 'group-hover:translate-x-1'
                      }`}
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                    <span>{step.cta}</span>
                  </Link>
                ) : (
                  <span
                    className={`relative z-10 mt-8 self-start inline-flex items-center gap-2.5 rounded-full bg-[#F7F4F1] px-4 py-2 text-[13.5px] font-semibold text-[#5f6673] transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:translate-y-0 motion-reduce:opacity-100 ${
                      cardContentVisible ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
                    }`}
                    style={{ transitionDelay: `${index * 100 + 300}ms` }}
                  >
                    <span>{step.status}</span>
                  </span>
                )}
              </article>
            )
          })}
        </div>

        {/* Bottom dark espresso assurance banner with decorative diamond rules */}
        <div className="mt-12 sm:mt-14" data-reveal style={{ '--reveal-delay': '120ms' } as React.CSSProperties}>
          <div className="flex items-center justify-center gap-5 sm:gap-8">
            <div className="hidden md:flex items-center flex-1 max-w-[140px]" aria-hidden="true">
              <div className="h-px flex-1 bg-gradient-to-r from-transparent to-[#F0A46C]/70" />
              <div className="w-2 h-2 rotate-45 bg-[#F0A46C]" />
            </div>

            <button
              type="button"
              onClick={() => setAssuranceOpen((v) => !v)}
              aria-expanded={assuranceOpen}
              className="w-full md:w-auto min-w-0 max-w-[660px] rounded-full bg-gradient-to-r from-[#3A1A0B] via-[#542812] to-[#3A1A0B] text-white px-3.5 sm:px-5 py-2.5 sm:py-3 shadow-[0_18px_40px_rgba(61,29,13,0.28)] flex items-center justify-between gap-4 sm:gap-5 cursor-pointer hover:brightness-105 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-safar-orange"
            >
              <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-safar-orange flex items-center justify-center shrink-0">
                  <Check className="w-4 h-4 sm:w-5 sm:h-5 text-white" strokeWidth={2.8} aria-hidden="true" />
                </span>
                <span className="w-[1.5px] h-5 bg-safar-orange/75 rounded-full shrink-0" aria-hidden="true" />
                <span className="text-[13px] sm:text-[14.5px] font-medium text-white/95 text-start leading-snug">
                  {copy.assurance}
                </span>
              </div>

              <span className="w-8 h-8 rounded-full bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
                <ChevronDown
                  className={`w-4 h-4 text-white/90 transition-transform duration-200 ${assuranceOpen ? 'rotate-180' : ''}`}
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              </span>
            </button>

            <div className="hidden md:flex items-center flex-1 max-w-[140px]" aria-hidden="true">
              <div className="w-2 h-2 rotate-45 bg-[#F0A46C]" />
              <div className="h-px flex-1 bg-gradient-to-l from-transparent to-[#F0A46C]/70" />
            </div>
          </div>

          {assuranceOpen && (
            <div className="max-w-[760px] mx-auto mt-4 rounded-2xl bg-white/95 border border-[#F0DCC9] shadow-[0_14px_34px_rgba(195,120,70,0.1)] p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-3 gap-5">
              {copy.assuranceDetails.map((item) => (
                <div key={item.title}>
                  <h4 className="text-sm font-bold text-[#162332]">{item.title}</h4>
                  <p className="text-xs leading-relaxed text-[#52606F] mt-1.5">{item.detail}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
