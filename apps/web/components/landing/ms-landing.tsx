'use client'

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowLeft, ArrowRight, ArrowUpRight, BadgeCheck, Bus, Check, Compass, Hotel, Menu, Minus, Plus, X } from 'lucide-react'
import type { HeroCopyDto, HeroSlideDto } from '@safar/shared'
import { cn } from '@/lib/utils'
import { useLanguage } from './language'
import type { Locale } from './dictionary'
import { countUnit, fill, formatDate, formatMoney, plural } from './format'
import { ACTIVITIES_COPY } from './activities'
import { LanguageDropdown } from './language-switch'
import { PartnerForm } from './partner-form'
import { RoleLink } from './role-link'
import { SAMPLE_PLAN } from './sample'
import type { ActivityCard, CityRow } from './types'

/* ================================================================== */
/* Copy only the new landing uses (everything else: the dictionary)   */
/* ================================================================== */

type Copy = {
  manifesto: { text: string; highlights: string[] }
  stats: { cities: string; services: string; fee: string; answer: string }
  answerValue: string
  steps: {
    request: { city: string; dates: string; people: string; budget: string }
    chat: { from: string; request: string; line: string; poll: string; confirm: string; decline: string; done: string }
  }
  destinationsKicker: string
  liveCta: string
  partnersRegister: string
  faqMore: string
  menuClose: string
  scroll: string
  footerLine: string
}

const COPY: Record<Locale, Copy> = {
  en: {
    manifesto: {
      text: 'Most trip sites sell you a promise. Safar sends every line of your trip to a real local partner, shows their price and our 15% fee side by side, and marks nothing confirmed until they say yes.',
      highlights: ['real', 'local', 'partner,', 'yes.'],
    },
    stats: { cities: 'City live today', services: 'Partner services', fee: 'Our fee, on its own line', answer: 'Partner answer target' },
    answerValue: '24h',
    steps: {
      request: { city: 'Marrakech', dates: '10 – 13 March', people: '2 travellers', budget: '€900 budget' },
      chat: { from: 'Safar · booking request', request: 'New request · 2 travellers', line: 'Riad room · 3 nights · €225', poll: 'Do you confirm this booking?', confirm: 'Confirm', decline: 'Decline', done: 'Confirmed by the partner' },
    },
    destinationsKicker: 'Where Safar works today',
    liveCta: 'Plan a trip to {city}',
    partnersRegister: 'Create a partner account',
    faqMore: 'Starting a trip costs nothing until every line is confirmed.',
    menuClose: 'Close the menu',
    scroll: 'Scroll',
    footerLine: 'Morocco, confirmed line by line.',
  },
  fr: {
    manifesto: {
      text: 'La plupart des sites de voyage vendent une promesse. Safar envoie chaque ligne de votre voyage à un vrai partenaire local, affiche son prix et nos 15 % côte à côte, et ne confirme rien tant qu’il n’a pas dit oui.',
      highlights: ['vrai', 'partenaire', 'local,', 'oui.'],
    },
    stats: { cities: 'Ville ouverte', services: 'Prestations partenaires', fee: 'Notre frais, sur sa propre ligne', answer: 'Délai de réponse visé' },
    answerValue: '24 h',
    steps: {
      request: { city: 'Marrakech', dates: '10 – 13 mars', people: '2 voyageurs', budget: 'Budget 900 €' },
      chat: { from: 'Safar · demande de réservation', request: 'Nouvelle demande · 2 voyageurs', line: 'Chambre en riad · 3 nuits · 225 €', poll: 'Confirmez-vous cette réservation ?', confirm: 'Confirmer', decline: 'Refuser', done: 'Confirmée par le partenaire' },
    },
    destinationsKicker: 'Là où Safar opère aujourd’hui',
    liveCta: 'Planifier un voyage à {city}',
    partnersRegister: 'Créer un compte partenaire',
    faqMore: 'Lancer un voyage ne coûte rien tant que chaque ligne n’est pas confirmée.',
    menuClose: 'Fermer le menu',
    scroll: 'Défiler',
    footerLine: 'Le Maroc, confirmé ligne par ligne.',
  },
  es: {
    manifesto: {
      text: 'La mayoría de webs de viajes venden una promesa. Safar envía cada línea de su viaje a un proveedor local real, muestra su precio y nuestro 15 % uno junto al otro, y no confirma nada hasta que dice que sí.',
      highlights: ['proveedor', 'local', 'real,', 'sí.'],
    },
    stats: { cities: 'Ciudad activa', services: 'Servicios de proveedores', fee: 'Nuestra tarifa, en su propia línea', answer: 'Plazo de respuesta previsto' },
    answerValue: '24 h',
    steps: {
      request: { city: 'Marrakech', dates: '10 – 13 de marzo', people: '2 viajeros', budget: 'Presupuesto 900 €' },
      chat: { from: 'Safar · solicitud de reserva', request: 'Nueva solicitud · 2 viajeros', line: 'Habitación en riad · 3 noches · 225 €', poll: '¿Confirma esta reserva?', confirm: 'Confirmar', decline: 'Rechazar', done: 'Confirmada por el proveedor' },
    },
    destinationsKicker: 'Donde Safar trabaja hoy',
    liveCta: 'Planificar un viaje a {city}',
    partnersRegister: 'Crear una cuenta de proveedor',
    faqMore: 'Empezar un viaje no cuesta nada hasta que cada línea esté confirmada.',
    menuClose: 'Cerrar el menú',
    scroll: 'Desplazar',
    footerLine: 'Marruecos, confirmado línea por línea.',
  },
  ar: {
    manifesto: {
      text: 'معظم مواقع السفر تبيعك وعدًا. أما سفر فيرسل كل سطر من رحلتك إلى شريك محلي حقيقي، ويعرض سعره وعمولتنا 15٪ جنبًا إلى جنب، ولا يؤكد شيئًا قبل أن يقول نعم.',
      highlights: ['شريك', 'محلي', 'حقيقي،', 'نعم.'],
    },
    stats: { cities: 'مدينة متاحة اليوم', services: 'خدمات الشركاء', fee: 'عمولتنا في سطر مستقل', answer: 'المهلة المستهدفة للرد' },
    answerValue: '24 ساعة',
    steps: {
      request: { city: 'مراكش', dates: '10 – 13 مارس', people: 'مسافران', budget: 'ميزانية 900 €' },
      chat: { from: 'سفر · طلب حجز', request: 'طلب جديد · مسافران', line: 'غرفة في رياض · 3 ليالٍ · 225 €', poll: 'هل تؤكدون هذا الحجز؟', confirm: 'تأكيد', decline: 'رفض', done: 'أكّده الشريك' },
    },
    destinationsKicker: 'حيث يعمل سفر اليوم',
    liveCta: 'خطّط لرحلة إلى {city}',
    partnersRegister: 'إنشاء حساب شريك',
    faqMore: 'بدء الرحلة لا يكلّف شيئًا حتى يتأكد كل سطر.',
    menuClose: 'إغلاق القائمة',
    scroll: 'مرّر',
    footerLine: 'المغرب، مؤكَّد سطرًا بسطر.',
  },
}

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ms-accent)] focus-visible:ring-offset-2'
const d = (ms: number) => ({ ['--d' as string]: `${ms}ms` }) as CSSProperties
const clamp01 = (value: number) => Math.min(1, Math.max(0, value))
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Calls `update` on scroll and resize, throttled to one frame. */
function useScrollFrame(update: () => void) {
  const ref = useRef(update)
  ref.current = update
  useEffect(() => {
    let ticking = false
    const run = () => {
      ticking = false
      ref.current()
    }
    const onScroll = () => {
      if (!ticking) {
        ticking = true
        requestAnimationFrame(run)
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    run()
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [])
}

/* ================================================================== */
/* Page                                                               */
/* ================================================================== */

export function MsLanding({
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
  const root = useRef<HTMLDivElement>(null)
  const { locale } = useLanguage()

  // Viewport reveals: elements with data-ms rise in once, the first time they are seen.
  // Re-run on a language change: items keyed by their text are rebuilt then.
  useEffect(() => {
    const node = root.current
    if (!node) return
    node.classList.add('ms-js')
    const targets = [...node.querySelectorAll<HTMLElement>('[data-ms]:not(.is-in)')]
    if (!('IntersectionObserver' in window)) {
      targets.forEach((el) => el.classList.add('is-in'))
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in')
            observer.unobserve(entry.target)
          }
        }
      },
      { threshold: 0.15, rootMargin: '0px 0px -8% 0px' },
    )
    targets.forEach((el) => observer.observe(el))
    // Safety net for fast flicks and jumps: anything already reached is shown.
    let ticking = false
    const sweep = () => {
      ticking = false
      const limit = window.innerHeight * 0.92
      for (const el of targets) {
        if (!el.classList.contains('is-in') && el.getBoundingClientRect().top < limit) {
          el.classList.add('is-in')
          observer.unobserve(el)
        }
      }
    }
    const onScroll = () => {
      if (!ticking) {
        ticking = true
        requestAnimationFrame(sweep)
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', onScroll)
    }
  }, [locale])

  return (
    <div ref={root} className="ms">
      <FloatingNav />
      <main>
        <Hero slides={slides} heroCopy={heroCopy} />
        <Manifesto cities={cities} />
        <Steps />
        <PlanSample />
        <Pricing />
        <Faq />
        <Destinations cities={cities} />
        <Activities activities={activities} />
        <Why />
        <Partners />
      </main>
      <Footer />
    </div>
  )
}

/* ================================================================== */
/* Hero: "SA | FAR" — a hairline opens into a pill onto Morocco       */
/* ================================================================== */

function Hero({ slides, heroCopy }: { slides: HeroSlideDto[]; heroCopy: HeroCopyDto[] }) {
  const { t, locale } = useLanguage()
  const [play, setPlay] = useState(false)
  const [active, setActive] = useState(0)

  useEffect(() => {
    let cancelled = false
    const start = () => !cancelled && setPlay(true)
    if (document.fonts?.ready) document.fonts.ready.then(start, start)
    else start()
    const fallback = window.setTimeout(start, 600)
    return () => {
      cancelled = true
      window.clearTimeout(fallback)
    }
  }, [])

  // The admin's hero slides play inside the pill, one after another.
  useEffect(() => {
    if (slides.length < 2 || reduced()) return
    const timer = window.setInterval(() => setActive((index) => (index + 1) % slides.length), 5200)
    return () => window.clearInterval(timer)
  }, [slides.length])

  const copy = heroCopy.find((row) => row.locale === locale) ?? heroCopy.find((row) => row.locale === 'en')
  const title = copy?.title || t.hero.title
  const subtitle = copy?.subtitle || t.hero.promise
  const links = [
    { href: '#how', label: t.nav.how },
    { href: '#destinations', label: t.nav.destinations },
    { href: '#pricing', label: t.footer.pricing },
    { href: '#partners', label: t.nav.partners },
  ]
  const slide = slides[active]

  return (
    <section id="top" className={cn('ms-hero', play && 'is-play')}>
      <svg className="ms-hero__lines" viewBox="0 0 1440 900" preserveAspectRatio="none" aria-hidden="true">
        {Array.from({ length: 15 }, (_, i) => {
          const y = 980 - i * 62
          return (
            <path
              key={i}
              d={`M-80 ${y} C 300 ${y - 160}, 520 ${y + 120}, 820 ${y - 90} S 1300 ${y - 300}, 1540 ${y - 380}`}
              fill="none"
              stroke="#fff"
              strokeWidth={1.2 + ((i * 7) % 10) * 0.27}
              opacity={0.55 + ((i * 3) % 7) * 0.045}
            />
          )
        })}
      </svg>

      <nav className="ms-hero__nav" aria-label={t.nav.menu}>
        <ul>
          {links.map((link) => (
            <li key={link.href}>
              <a href={link.href} className={FOCUS}>
                {link.label}
              </a>
            </li>
          ))}
        </ul>
        <div className="ms-hero__nav-end">
          <LanguageDropdown tone="onLight" />
          <RoleLink role="traveller" className={cn('ms-hero__login', FOCUS)}>
            {t.hero.travellerLogin}
          </RoleLink>
        </div>
      </nav>

      <h1 className="ms-hero__word" dir="ltr" aria-label={`Safar — ${title}`}>
        <span className="ms-hero__part" aria-hidden="true">
          SA
        </span>
        <span className="ms-hero__pill" aria-hidden="true">
          <span className="ms-hero__media">
            {slides.length > 0 ? (
              slides.map((item, index) => (
                <Image
                  key={item.id}
                  src={item.backdropUrl}
                  alt=""
                  fill
                  priority={index === 0}
                  sizes="(max-width: 720px) 100vw, 60vw"
                  className={cn('ms-hero__img', index === active && 'is-active')}
                />
              ))
            ) : (
              <video
                className="ms-hero__img is-active"
                src="https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260815_040604_b04410ba-c173-4b68-826d-212a24bccdad.mp4"
                autoPlay
                muted
                loop
                playsInline
              />
            )}
          </span>
          <span className="ms-hero__hairline" />
        </span>
        <span className="ms-hero__part" aria-hidden="true">
          FAR
        </span>
      </h1>

      <div className="ms-hero__foot">
        <div className="ms-hero__copy">
          <p className="ms-hero__lead">{title}</p>
          <p className="ms-hero__sub">{subtitle}</p>
        </div>
        <span className="ms-hero__rule" aria-hidden="true" />
        <div className="ms-hero__actions">
          {slide ? <span className="ms-hero__caption" aria-live="polite">{slide.title}</span> : null}
          <Link href="/start" className={cn('ms-btn', FOCUS)}>
            {t.nav.cta}
            <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  )
}

/* ================================================================== */
/* Floating nav: appears once the hero has scrolled away              */
/* ================================================================== */

function FloatingNav() {
  const { t, locale } = useLanguage()
  const copy = COPY[locale]
  const [shown, setShown] = useState(false)
  const [open, setOpen] = useState(false)

  useScrollFrame(() => setShown(window.scrollY > window.innerHeight * 0.75))

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open])

  const links = [
    { href: '#how', label: t.nav.how },
    { href: '#destinations', label: t.nav.destinations },
    { href: '#pricing', label: t.footer.pricing },
    { href: '#partners', label: t.nav.partners },
  ]

  return (
    <>
      {/* Phone: the menu button is always there (the hero nav is hidden on phones) */}
      <div className={cn('ms-float', (shown || open) && 'is-shown')}>
        <a href="#top" aria-label={t.nav.home} className={cn('ms-float__logo', FOCUS)} dir="ltr">
          <Image src="/logo-safar-trim.png" alt="Safar" width={180} height={60} className="h-7 w-auto" />
        </a>
        <ul className="ms-float__links">
          {links.map((link) => (
            <li key={link.href}>
              <a href={link.href} className={FOCUS}>
                {link.label}
              </a>
            </li>
          ))}
        </ul>
        <Link href="/start" className={cn('ms-btn ms-btn--sm', FOCUS)}>
          {t.nav.cta}
        </Link>
      </div>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t.nav.menu}
        aria-expanded={open}
        className={cn('ms-menu-btn', FOCUS)}
      >
        <Menu className="h-5 w-5" aria-hidden="true" />
      </button>

      <div className={cn('ms-sheet', open && 'is-open')} role="dialog" aria-modal="true" aria-label={t.nav.menu} hidden={!open}>
        <div className="ms-sheet__top">
          <Image src="/logo-safar-trim.png" alt="Safar" width={180} height={60} className="h-8 w-auto" />
          <button type="button" onClick={() => setOpen(false)} aria-label={copy.menuClose} className={cn('ms-icon-btn', FOCUS)}>
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <ul className="ms-sheet__links">
          {links.map((link, index) => (
            <li key={link.href} style={d(80 + index * 60)}>
              <a href={link.href} onClick={() => setOpen(false)} className={FOCUS}>
                {link.label}
                <ArrowUpRight className="h-5 w-5 rtl:-scale-x-100" aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
        <div className="ms-sheet__foot">
          <LanguageDropdown tone="onLight" />
          <RoleLink role="traveller" className={cn('ms-btn ms-btn--ghost', FOCUS)}>
            {t.hero.travellerLogin}
          </RoleLink>
          <Link href="/start" className={cn('ms-btn', FOCUS)}>
            {t.nav.cta}
            <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </>
  )
}

/* ================================================================== */
/* Shared section header                                              */
/* ================================================================== */

function Head({ index, kicker, title, intro, tone = 'ink' }: { index: string; kicker: string; title: string; intro?: string; tone?: 'ink' | 'light' }) {
  return (
    <header className={cn('ms-head', tone === 'light' && 'ms-head--light')}>
      <p className="ms-kicker" data-ms>
        <span>{index}</span>
        {kicker}
      </p>
      <h2 className="ms-title" data-ms style={d(80)}>
        {title}
      </h2>
      {intro ? (
        <p className="ms-intro" data-ms style={d(160)}>
          {intro}
        </p>
      ) : null}
    </header>
  )
}

/* ================================================================== */
/* Manifesto: words light up as you scroll, then live numbers         */
/* ================================================================== */

function Manifesto({ cities }: { cities: CityRow[] }) {
  const { locale } = useLanguage()
  const copy = COPY[locale]
  const textRef = useRef<HTMLParagraphElement>(null)
  const words = useMemo(() => copy.manifesto.text.split(' '), [copy.manifesto.text])

  useScrollFrame(() => {
    const el = textRef.current
    if (!el) return
    const pieces = el.querySelectorAll<HTMLElement>('.ms-word')
    const r = el.getBoundingClientRect()
    const vh = window.innerHeight
    const p = reduced() ? 1 : clamp01((0.85 * vh - r.top) / (0.6 * vh + r.height))
    const n = pieces.length
    pieces.forEach((piece, i) => {
      const a = i / n - 0.1
      const b = i / n + 0.04
      const k = clamp01((p - a) / (b - a))
      piece.style.opacity = (0.16 + 0.84 * k).toFixed(3)
    })
  })

  const live = cities.filter((city) => city.serviceCount > 0 && !city.comingSoon)
  const services = live.reduce((sum, city) => sum + city.serviceCount, 0)
  const stats: { value: number | string; label: string; suffix?: string }[] = [
    { value: live.length, label: copy.stats.cities },
    { value: services, label: copy.stats.services },
    { value: 15, suffix: '%', label: copy.stats.fee },
    { value: copy.answerValue, label: copy.stats.answer },
  ]

  return (
    <section className="ms-section ms-manifesto" aria-label={copy.stats.services}>
      <p ref={textRef} className="ms-manifesto__text">
        {words.map((word, i) => (
          <span key={i} className={cn('ms-word', copy.manifesto.highlights.includes(word) && 'is-hl')}>
            {word}{' '}
          </span>
        ))}
      </p>
      <dl className="ms-stats">
        {stats.map((stat, i) => (
          <div key={stat.label} className="ms-stat" data-ms style={d(i * 120)}>
            <dt>{stat.label}</dt>
            <dd>
              {typeof stat.value === 'number' ? <CountUp to={stat.value} /> : stat.value}
              {stat.suffix}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function CountUp({ to }: { to: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [value, setValue] = useState(to)
  useEffect(() => {
    const node = ref.current
    if (!node || reduced() || to === 0) return
    setValue(0)
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        observer.disconnect()
        const start = performance.now()
        const tick = (now: number) => {
          const k = clamp01((now - start) / 1400)
          setValue(Math.round(to * (1 - Math.pow(1 - k, 3))))
          if (k < 1) requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      },
      { threshold: 0.6 },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [to])
  return <span ref={ref}>{value}</span>
}

/* ================================================================== */
/* How it works: sticky cards dealt over each other                   */
/* ================================================================== */

function Steps() {
  const { locale, t } = useLanguage()
  const copy = COPY[locale].steps
  const section = useRef<HTMLElement>(null)

  useScrollFrame(() => {
    const el = section.current
    if (!el || reduced()) return
    const cards = [...el.querySelectorAll<HTMLElement>('.ms-card')]
    const n = cards.length
    const r = el.getBoundingClientRect()
    const p = clamp01(-r.top / Math.max(1, r.height - window.innerHeight))
    cards.forEach((card, i) => {
      const target = 1 - (n - 1 - i) * 0.04
      const k = clamp01((p - i / n) / (1 - i / n))
      card.style.transform = `scale(${(1 + (target - 1) * k).toFixed(4)})`
      card.style.setProperty('--dim', ((1 - target) * 4 * k).toFixed(3))
    })
  })

  const visuals: ReactNode[] = [
    <div key="request" className="ms-vis ms-vis--form">
      {[copy.request.city, copy.request.dates, copy.request.people, copy.request.budget].map((value, i) => (
        <span key={value} className="ms-vis__chip" data-ms style={d(i * 90)}>
          <Check className="h-4 w-4" aria-hidden="true" />
          {value}
        </span>
      ))}
    </div>,
    <ul key="plan" className="ms-vis ms-vis--plan">
      {SAMPLE_PLAN.items.slice(0, 4).map((item) => {
        const Icon = item.type === 'stay' ? Hotel : item.type === 'activity' ? Compass : Bus
        return (
          <li key={item.title}>
            <Icon className="h-4 w-4" aria-hidden="true" />
            <span>{item.title.replace('DEMO ', '')}</span>
            <strong>{formatMoney(item.totalCents, locale)}</strong>
          </li>
        )
      })}
    </ul>,
    <div key="chat" className="ms-vis ms-vis--chat" data-ms>
      <p className="ms-chat__from">{copy.chat.from}</p>
      <div className="ms-chat__bubble">
        <strong>{copy.chat.request}</strong>
        <span>{copy.chat.line}</span>
      </div>
      <div className="ms-chat__bubble">
        <strong>{copy.chat.poll}</strong>
        <span className="ms-chat__opt is-yes">
          <Check className="h-4 w-4" aria-hidden="true" />
          {copy.chat.confirm}
        </span>
        <span className="ms-chat__opt">
          <X className="h-4 w-4" aria-hidden="true" />
          {copy.chat.decline}
        </span>
      </div>
      <p className="ms-chat__done">
        <BadgeCheck className="h-4 w-4" aria-hidden="true" />
        {copy.chat.done}
      </p>
    </div>,
  ]

  return (
    <section id="how" ref={section} className="ms-steps">
      <div className="ms-section ms-steps__head">
        <Head index="01" kicker={t.how.eyebrow} title={t.how.title} />
      </div>
      {t.how.steps.map((step, i) => (
        <div key={step.title} className="ms-card-slot">
          <article className="ms-card" style={{ ['--i' as string]: i } as CSSProperties}>
            <div className="ms-card__text">
              <span className="ms-card__num">{String(i + 1).padStart(2, '0')}</span>
              <h3>{step.title}</h3>
              <p>{step.body}</p>
              {i === t.how.steps.length - 1 ? (
                <p className="ms-card__rule">
                  <BadgeCheck className="h-5 w-5" aria-hidden="true" />
                  {t.how.rule}
                </p>
              ) : null}
            </div>
            {visuals[i]}
          </article>
        </div>
      ))}
    </section>
  )
}

/* ================================================================== */
/* The plan, line by line                                             */
/* ================================================================== */

function PlanSample() {
  const { locale, t } = useLanguage()
  const p = t.preview
  const plan = SAMPLE_PLAN
  const money = (cents: number) => formatMoney(cents, locale)
  const sum = (type: 'stay' | 'activity' | 'transport') => plan.items.filter((item) => item.type === type).reduce((total, item) => total + item.totalCents, 0)
  const stay = sum('stay')
  const activities = sum('activity')
  const transport = sum('transport')
  const subtotal = stay + activities + transport
  const fee = Math.round(subtotal * 0.15)
  const days = Array.from(new Set(plan.items.map((item) => item.dayIndex))).sort((a, b) => a - b)

  return (
    <section id="plan" className="ms-section">
      <Head index="02" kicker={p.eyebrow} title={p.title} intro={p.intro} />
      <div className="ms-plan">
        <div className="ms-plan__days" data-ms>
          <div className="ms-plan__top">
            <div>
              <p className="ms-mini">{p.demoBadge}</p>
              <h3>{fill(p.heading, { city: plan.city })}</h3>
              <p className="ms-muted">
                {fill(p.meta, {
                  date: formatDate(plan.startDate, locale),
                  nights: countUnit(t.units.night, plan.nights),
                  people: countUnit(t.units.person, plan.people),
                })}
              </p>
            </div>
            <span className="ms-tag">{p.statusHint}</span>
          </div>
          {days.map((day) => (
            <div key={day} className="ms-plan__day">
              <p className="ms-plan__label">{day === 0 ? p.arrivalTitle : fill(p.dayTitle, { n: day })}</p>
              <ul>
                {plan.items
                  .filter((item) => item.dayIndex === day)
                  .map((item) => (
                    <li key={item.title}>
                      <div>
                        <p>{item.title}</p>
                        <span>
                          {p.labels[item.type]} · {item.quantity} × {money(item.unitPriceCents)}
                        </span>
                      </div>
                      <strong>{money(item.totalCents)}</strong>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
        <aside className="ms-plan__budget" data-ms style={d(140)}>
          <h3>{p.budget.title}</h3>
          <dl>
            {(
              [
                [p.budget.stay, stay],
                [p.budget.activities, activities],
                [p.budget.transport, transport],
                [p.budget.subtotal, subtotal],
              ] as const
            ).map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{money(value)}</dd>
              </div>
            ))}
            <div className="is-fee">
              <dt>
                {p.budget.fee} <span>{p.budget.feeTag}</span>
              </dt>
              <dd>{money(fee)}</dd>
            </div>
          </dl>
          <div className="ms-plan__total">
            <span>{p.budget.total}</span>
            <strong>{money(subtotal + fee)}</strong>
          </div>
          <p className="ms-plan__note">{p.budget.feeNote}</p>
        </aside>
      </div>
      <p className="ms-muted ms-small" data-ms>
        {p.demoNote}
      </p>
    </section>
  )
}

/* ================================================================== */
/* Pricing: a giant 15%                                               */
/* ================================================================== */

function Pricing() {
  const { t } = useLanguage()
  const pr = t.pricing
  return (
    <section id="pricing" className="ms-dark">
      <div className="ms-section">
        <Head index="03" kicker={pr.eyebrow} title={pr.title} intro={pr.intro} tone="light" />
        <div className="ms-price">
          <div className="ms-price__big" data-ms>
            <span dir="ltr">{pr.feeRate}</span>
            <p>{pr.feeRateNote}</p>
            <code>{pr.feeFormula}</code>
          </div>
          <div className="ms-price__cols">
            <ol className="ms-price__steps">
              <li className="ms-mini ms-mini--light" data-ms>
                {pr.payTitle}
              </li>
              {pr.paySteps.map((step, i) => (
                <li key={step.when} data-ms style={d(i * 110)}>
                  <span>{String(i + 1).padStart(2, '0')}</span>
                  <div>
                    <strong>{step.when}</strong>
                    <p>{step.pay}</p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="ms-price__never" data-ms style={d(200)}>
              <p className="ms-mini ms-mini--light">{pr.neverTitle}</p>
              <ul>
                {pr.never.map((item) => (
                  <li key={item}>
                    <X className="h-4 w-4" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
              <p className="ms-mini ms-mini--light">{pr.paymentTitle}</p>
              <p className="ms-price__pay">{pr.paymentBody}</p>
            </div>
          </div>
        </div>
        <p className="ms-price__closing" data-ms>
          {pr.closing}
        </p>
      </div>
    </section>
  )
}

/* ================================================================== */
/* FAQ                                                                */
/* ================================================================== */

function Faq() {
  const { locale, t } = useLanguage()
  const copy = COPY[locale]
  const [open, setOpen] = useState<number | null>(0)
  return (
    <section id="faq" className="ms-section ms-faq">
      <div className="ms-faq__side">
        <Head index="04" kicker={t.faq.eyebrow} title={t.faq.title} intro={copy.faqMore} />
        <Link href="/start" className={cn('ms-btn', FOCUS)} data-ms>
          {t.nav.cta}
          <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
        </Link>
      </div>
      <div className="ms-faq__list">
        {t.faq.items.map((item, i) => {
          const isOpen = open === i
          return (
            <div key={item.q} className={cn('ms-faq__item', isOpen && 'is-open')} data-ms style={d(i * 60)}>
              <h3>
                <button type="button" aria-expanded={isOpen} aria-controls={`ms-faq-${i}`} onClick={() => setOpen(isOpen ? null : i)} className={FOCUS}>
                  {item.q}
                  <span aria-hidden="true">{isOpen ? <Minus className="h-4 w-4" /> : <Plus className="h-4 w-4" />}</span>
                </button>
              </h3>
              <div id={`ms-faq-${i}`} role="region" className="ms-faq__body">
                <div>
                  <p>{item.a}</p>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

/* ================================================================== */
/* Destinations: the live city opens from a pill to full screen       */
/* ================================================================== */

function Destinations({ cities }: { cities: CityRow[] }) {
  const { locale, t } = useLanguage()
  const copy = COPY[locale]
  const dd = t.destinations
  const live = cities.filter((city) => city.serviceCount > 0 && !city.comingSoon)
  const soon = cities.filter((city) => city.comingSoon)
  const featured = live[0]
  const stage = useRef<HTMLDivElement>(null)

  useScrollFrame(() => {
    const el = stage.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const p = reduced() ? 1 : clamp01(-r.top / Math.max(1, r.height - window.innerHeight))
    el.style.setProperty('--p', p.toFixed(4))
  })

  return (
    <section id="destinations" className="ms-dest">
      <div className="ms-section ms-dest__head">
        <Head index="05" kicker={dd.eyebrow} title={dd.title} intro={dd.intro} />
      </div>
      {featured ? (
        <div ref={stage} className="ms-dest__stage">
          <div className="ms-dest__sticky">
            <Link href={`/start?city=${encodeURIComponent(featured.city)}`} className={cn('ms-dest__window', FOCUS)}>
              <Image src={featured.image} alt="" fill sizes="100vw" className="ms-dest__img" style={{ objectPosition: featured.focus }} />
              <span className="ms-dest__veil" aria-hidden="true" />
              <span className="ms-dest__badge">
                <span aria-hidden="true" />
                {dd.live}
              </span>
              <span className="ms-dest__caption">
                <span className="ms-dest__kicker">{copy.destinationsKicker}</span>
                <span className="ms-dest__city">{featured.city}</span>
                <span className="ms-dest__meta">
                  {featured.tagline} · {featured.serviceCount} {plural(dd.services, featured.serviceCount)}
                </span>
                <span className="ms-btn ms-btn--light">
                  {fill(copy.liveCta, { city: featured.city })}
                  <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" />
                </span>
              </span>
            </Link>
          </div>
        </div>
      ) : (
        <p className="ms-section ms-muted">{dd.noneLive}</p>
      )}
      {soon.length > 0 ? (
        <div className="ms-section ms-soon">
          <p className="ms-mini" data-ms>
            {dd.comingSoon} · {soon.length}
          </p>
          <ul>
            {soon.map((city, i) => (
              <li key={city.slug || city.city} data-ms style={d(i * 70)}>
                <span className="ms-soon__img">
                  {city.image ? <Image src={city.image} alt="" fill sizes="(max-width: 720px) 45vw, 22vw" style={{ objectPosition: city.focus }} /> : null}
                </span>
                <strong>{city.city}</strong>
                {city.tagline ? <span>{city.tagline}</span> : null}
              </li>
            ))}
          </ul>
          <p className="ms-muted ms-small" data-ms>
            {dd.comingSoonNote}
          </p>
        </div>
      ) : null}
    </section>
  )
}

/* ================================================================== */
/* Activities rail                                                    */
/* ================================================================== */

function Activities({ activities }: { activities: ActivityCard[] }) {
  const { locale } = useLanguage()
  const copy = ACTIVITIES_COPY[locale]
  const rail = useRef<HTMLDivElement>(null)
  const move = (direction: 1 | -1) => {
    const node = rail.current
    if (!node) return
    node.scrollBy({ left: direction * Math.min(node.clientWidth * 0.8, 380) * (locale === 'ar' ? -1 : 1), behavior: 'smooth' })
  }
  return (
    <section id="activities" className="ms-acts">
      <div className="ms-section ms-acts__head">
        <Head index="06" kicker={copy.badge} title={`${copy.titleBefore} ${copy.titleMiddle} ${copy.titleHighlight}`} intro={copy.subtitle} />
        {activities.length > 1 ? (
          <div className="ms-acts__arrows" data-ms>
            <button type="button" onClick={() => move(-1)} aria-label={copy.previous} className={cn('ms-icon-btn ms-icon-btn--line', FOCUS)}>
              <ArrowLeft className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
            </button>
            <button type="button" onClick={() => move(1)} aria-label={copy.next} className={cn('ms-icon-btn ms-icon-btn--ink', FOCUS)}>
              <ArrowRight className="h-5 w-5 rtl:rotate-180" aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>
      {activities.length === 0 ? (
        <div className="ms-section">
          <p className="ms-title ms-title--sm">{copy.emptyTitle}</p>
          <p className="ms-muted">{copy.emptyBody}</p>
        </div>
      ) : (
        <div ref={rail} className="ms-rail">
          {activities.map((activity, i) => (
            <Link key={activity.id} href={`/start?city=${encodeURIComponent(activity.city)}`} className={cn('ms-act', FOCUS)} data-ms style={d(Math.min(i, 4) * 80)}>
              <span className="ms-act__img">
                {activity.image ? <Image src={activity.image} alt="" fill sizes="(max-width: 720px) 78vw, 340px" style={{ objectPosition: activity.focus }} /> : null}
                <span className="ms-act__city">{activity.city}</span>
                <span className="ms-act__go" aria-hidden="true">
                  <ArrowUpRight className="h-5 w-5 rtl:-scale-x-100" />
                </span>
              </span>
              <strong>{activity.title}</strong>
              <span className="ms-muted">
                <b>{formatMoney(activity.priceCents, locale, activity.currency)}</b> {copy.perUnit[activity.unit]}
              </span>
            </Link>
          ))}
        </div>
      )}
    </section>
  )
}

/* ================================================================== */
/* Why Safar                                                          */
/* ================================================================== */

function Why() {
  const { t } = useLanguage()
  return (
    <section id="why" className="ms-section">
      <Head index="07" kicker={t.why.eyebrow} title={t.why.title} intro={t.why.intro} />
      <div className="ms-why">
        {t.why.points.map((point, i) => (
          <article key={point.title} data-ms style={d(i * 100)}>
            <span>{String(i + 1).padStart(2, '0')}</span>
            <h3>{point.title}</h3>
            <p>{point.body}</p>
          </article>
        ))}
      </div>
    </section>
  )
}

/* ================================================================== */
/* Partners                                                           */
/* ================================================================== */

function Partners() {
  const { locale, t } = useLanguage()
  const copy = COPY[locale]
  const pa = t.partners
  return (
    <section id="partners" className="ms-dark">
      <div className="ms-section ms-partners">
        <div>
          <Head index="08" kicker={pa.eyebrow} title={pa.title} intro={pa.intro} tone="light" />
          <p className="ms-mini ms-mini--light" data-ms>
            {pa.getsTitle}
          </p>
          <ul className="ms-partners__gets">
            {pa.gets.map((item, i) => (
              <li key={item} data-ms style={d(i * 60)}>
                <Check className="h-5 w-5" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
          <p className="ms-partners__ask" data-ms>
            <strong>{pa.askTitle}. </strong>
            {pa.ask}
          </p>
          <div className="ms-partners__cta" data-ms>
            <Link href="/register/partner" className={cn('ms-btn ms-btn--light', FOCUS)}>
              {copy.partnersRegister}
              <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            </Link>
            <p>
              {pa.existing}{' '}
              <RoleLink role="partner" className={FOCUS}>
                {pa.existingLink}
              </RoleLink>
            </p>
          </div>
        </div>
        <div className="ms-partners__form" data-ms>
          <PartnerForm />
        </div>
      </div>
    </section>
  )
}

/* ================================================================== */
/* Footer: closing call and an edge-to-edge wordmark                  */
/* ================================================================== */

function Footer() {
  const { locale, t } = useLanguage()
  const copy = COPY[locale]
  const f = t.footer
  return (
    <footer className="ms-footer">
      <div className="ms-section ms-footer__call">
        <h2 className="ms-title" data-ms>
          {t.finalCta.title}
        </h2>
        <div className="ms-footer__cta" data-ms style={d(120)}>
          <p>{t.finalCta.body}</p>
          <Link href="/start" className={cn('ms-btn', FOCUS)}>
            {t.finalCta.button}
            <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          </Link>
        </div>
      </div>
      <div className="ms-section ms-footer__grid">
        <div>
          <p className="ms-footer__line">{copy.footerLine}</p>
          <p className="ms-muted ms-small">{f.tagline}</p>
        </div>
        <ul>
          {[
            ['#how', f.how],
            ['#plan', t.preview.eyebrow],
            ['#pricing', f.pricing],
            ['#destinations', f.destinations],
            ['#faq', f.faq],
          ].map(([href, label]) => (
            <li key={href}>
              <a href={href} className={FOCUS}>
                {label}
              </a>
            </li>
          ))}
        </ul>
        <ul>
          <li>
            <a href="#partners" className={FOCUS}>
              {f.partners}
            </a>
          </li>
          <li>
            <RoleLink role="partner" className={FOCUS}>
              {f.partnerInbox}
            </RoleLink>
          </li>
          <li>
            <a href={`mailto:${f.contactValue}`} dir="ltr" className={FOCUS}>
              {f.contactValue}
            </a>
          </li>
          <li>
            <LanguageDropdown tone="onLight" />
          </li>
        </ul>
      </div>
      <div className="ms-section ms-footer__legal">
        <p>{f.legalNote}</p>
        <p>{f.demo}</p>
        <p>{f.rights.replace('{year}', String(new Date().getFullYear()))}</p>
      </div>
      <p className="ms-footer__word" dir="ltr" aria-hidden="true">
        SAFAR
      </p>
    </footer>
  )
}
