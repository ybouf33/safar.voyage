'use client'

import { useState, type CSSProperties } from 'react'
import Image from 'next/image'
import {
  ArrowUpRight,
  CalendarDays,
  Globe,
  Headphones,
  Plane,
  Plus,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react'
import { Eyebrow, ZelligePattern } from './bits'
import { useLanguage } from './language'
import type { Locale } from './dictionary'

const AUX: Record<
  Locale,
  {
    subtitle: string
    stillTitle: string
    stillBody: string
    contact: string
    asks: string
  }
> = {
  en: {
    subtitle: 'Clear answers before you send a request. No surprises, no hidden fees.',
    stillTitle: 'Still have questions?',
    stillBody: 'Our team is here to help, every day of the week.',
    contact: 'Contact us',
    asks: 'Common questions',
  },
  es: {
    subtitle: 'Respuestas claras antes de enviar una solicitud. Sin sorpresas ni costes ocultos.',
    stillTitle: '¿Tienes más preguntas?',
    stillBody: 'Nuestro equipo está aquí para ayudarte todos los días de la semana.',
    contact: 'Contáctanos',
    asks: 'Preguntas frecuentes',
  },
  fr: {
    subtitle: 'Des réponses claires avant d’envoyer une demande. Pas de surprise, pas de frais cachés.',
    stillTitle: 'Une autre question ?',
    stillBody: 'Notre équipe est là pour vous aider, tous les jours de la semaine.',
    contact: 'Nous contacter',
    asks: 'Questions fréquentes',
  },
  ar: {
    subtitle: 'إجابات واضحة قبل إرسال طلبك. لا مفاجآت ولا رسوم مخفية.',
    stillTitle: 'ما زالت لديك أسئلة؟',
    stillBody: 'فريقنا هنا لمساعدتك، في كل أيام الأسبوع.',
    contact: 'تواصل معنا',
    asks: 'الأسئلة الشائعة',
  },
}

const ITEM_ICONS = [Wallet, CalendarDays, ShieldCheck, Globe, Plane, Headphones] as const

/** A single Moroccan rosette watermark used in the top corners. */
function Rosette({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
      <g stroke="#F0D2BA" strokeWidth="1.6" strokeOpacity="0.75">
        <rect x="26" y="26" width="68" height="68" rx="14" />
        <rect x="26" y="26" width="68" height="68" rx="14" transform="rotate(30 60 60)" />
        <rect x="26" y="26" width="68" height="68" rx="14" transform="rotate(60 60 60)" />
        <circle cx="60" cy="60" r="22" />
      </g>
    </svg>
  )
}

/**
 * FAQ section — a single "answer desk" panel: a dark espresso header band with
 * the questions' promise and a direct contact route, then an arched photograph
 * and a divided accordion ledger. The shared `ScrollReveal` driver animates the
 * panel as one block (`data-reveal`), while its header band and rows stagger
 * themselves from the panel's revealed state, so no answer can ever stay
 * hidden behind a missed per-row observer.
 */
export function Faq() {
  const { t, locale } = useLanguage()
  const f = t.faq
  const aux = AUX[locale]
  const isRtl = locale === 'ar'
  const [open, setOpen] = useState<number>(0)

  return (
    <section
      id="faq"
      className="relative w-full scroll-mt-24 overflow-hidden bg-[#FFF8F2] pb-20 pt-20 text-[#162332] sm:pb-24 sm:pt-24 lg:pb-28 lg:pt-28"
    >
      {/* Warm light pooling behind the panel */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[26rem] opacity-80"
        style={{
          background:
            'radial-gradient(ellipse 60% 100% at 50% 0%, rgba(168,67,26,0.10), rgba(255,248,242,0) 70%)',
        }}
        aria-hidden="true"
      />
      <Rosette className="pointer-events-none absolute -left-10 -top-6 h-44 w-44 opacity-60 sm:h-60 sm:w-60" />
      <Rosette className="pointer-events-none absolute -right-10 -top-6 h-44 w-44 opacity-60 sm:h-60 sm:w-60" />

      <div className="relative z-10 mx-auto max-w-[1160px] px-5 sm:px-8">
        <div
          data-reveal
          className="overflow-hidden rounded-[26px] border border-[#F1DDCB] bg-[#FFFDFB] shadow-[0_44px_100px_-64px_rgba(110,60,30,0.5)] sm:rounded-[34px]"
        >
          {/* ---------- Dark header band ---------- */}
          <div className="relative overflow-hidden bg-[#2B1710] px-5 pb-8 pt-8 text-white sm:px-9 sm:pb-10 sm:pt-10 lg:px-12">
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(ellipse 70% 120% at 12% 0%, rgba(168,67,26,0.30), transparent 62%), radial-gradient(ellipse 55% 100% at 92% 100%, rgba(245,156,84,0.14), transparent 60%)',
              }}
              aria-hidden="true"
            />
            <ZelligePattern
              id="faq-zellige"
              className="pointer-events-none absolute inset-y-0 end-0 h-full w-2/5 text-white/[0.055] [mask-image:linear-gradient(to_left,black,transparent)] rtl:[mask-image:linear-gradient(to_right,black,transparent)]"
            />

            <div data-faq-band className="relative grid gap-7 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-10">
              <div className="max-w-2xl">
                <Eyebrow tone="light">{f.eyebrow}</Eyebrow>
                <h2
                  className={`mt-3 font-display font-bold text-white ${
                    isRtl
                      ? 'text-[27px] leading-[1.3] sm:text-[36px] lg:text-[40px]'
                      : 'text-[27px] leading-[1.14] tracking-[-0.02em] sm:text-[36px] lg:text-[40px]'
                  }`}
                >
                  {f.title}
                </h2>
                <p className="mt-4 max-w-xl text-[13.5px] leading-relaxed text-white/65 sm:text-sm">
                  {aux.subtitle}
                </p>
              </div>

              {/* Direct contact route, kept beside the promise it belongs to */}
              <div className="flex w-full flex-col gap-4 rounded-2xl border border-white/12 bg-white/[0.06] p-4 backdrop-blur-sm sm:flex-row sm:items-center sm:gap-5 lg:w-auto lg:max-w-[22rem]">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-safar-orange text-white shadow-[0_10px_24px_-10px_rgba(168,67,26,0.9)]">
                  <Headphones className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white">{aux.stillTitle}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-white/60">{aux.stillBody}</p>
                </div>
                <a
                  href={`mailto:${t.footer.contactValue}`}
                  className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#F59C54] px-4 text-xs font-bold text-[#2B1710] transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59C54]/70"
                >
                  {aux.contact}
                  <ArrowUpRight className={`h-3.5 w-3.5 ${isRtl ? '-scale-x-100' : ''}`} aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>

          {/* ---------- Body: photograph + accordion ledger ---------- */}
          <div className="grid gap-7 p-5 sm:gap-8 sm:p-8 lg:grid-cols-[0.78fr_1.22fr] lg:gap-10 lg:p-10">
            {/* Photograph and question count (second on phones, first on desktop) */}
            <div className="order-2 lg:order-1">
              <div className="relative">
                <svg
                  viewBox="0 0 240 110"
                  className={`pointer-events-none absolute -top-2 z-10 h-24 w-52 opacity-70 ${
                    isRtl ? 'right-0 -scale-x-100' : 'left-0'
                  }`}
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M26,98 C2,64 24,20 104,30 C136,34 158,29 174,20"
                    stroke="#D48C68"
                    strokeWidth="1.5"
                    strokeDasharray="5 5"
                  />
                </svg>
                <Plane
                  className={`pointer-events-none absolute top-1 z-10 h-5 w-5 -rotate-12 text-safar-orange ${
                    isRtl ? 'right-36' : 'left-36'
                  }`}
                  aria-hidden="true"
                />

                <div className="relative mx-auto h-64 w-full overflow-hidden rounded-[46%_54%_52%_20%/54%_52%_48%_26%] shadow-[0_30px_64px_-38px_rgba(120,65,35,0.45)] sm:h-80 lg:h-[21rem]">
                  <Image
                    src="/media/destinations/marrakech.jpg"
                    alt=""
                    fill
                    sizes="(min-width: 1024px) 380px, 90vw"
                    className="object-cover object-[50%_38%]"
                  />
                  <div
                    className="absolute inset-0 bg-gradient-to-t from-[#231914]/45 via-transparent to-[#faeee3]/10"
                    aria-hidden="true"
                  />
                  <div className="absolute start-[42%] top-7 flex h-12 w-12 -translate-x-1/2 items-center justify-center rounded-2xl bg-white font-display text-2xl font-bold text-safar-orangeInk shadow-lg rtl:translate-x-1/2">
                    ?
                    <span
                      className="absolute -bottom-1.5 start-3 h-3 w-3 rotate-45 bg-white"
                      aria-hidden="true"
                    />
                  </div>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between gap-4 rounded-2xl border border-[#F1E2D3] bg-[#FFF8F2] px-4 py-3.5">
                <div className="min-w-0">
                  <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-[#B78D70]">
                    {aux.asks}
                  </p>
                  <p className="mt-0.5 truncate font-display text-sm font-bold text-[#162332]">
                    {f.eyebrow}
                  </p>
                </div>
                <span className="flex items-center gap-2 font-display text-3xl font-bold leading-none text-safar-orangeInk">
                  {String(f.items.length).padStart(2, '0')}
                  <Sparkles className="h-4 w-4 text-[#F2A46C]" aria-hidden="true" />
                </span>
              </div>
            </div>

            {/* Accordion ledger */}
            <div className="order-1 min-w-0 lg:order-2">
              <div className="overflow-hidden rounded-2xl border border-[#F1E3D5] bg-white">
                {f.items.map((item, index) => {
                  const Icon = ITEM_ICONS[index % ITEM_ICONS.length]
                  const isOpen = open === index
                  const answerId = `faq-answer-${index}`
                  const questionId = `faq-question-${index}`

                  return (
                    <div
                      key={item.q}
                      data-faq-row
                      style={{ '--faq-i': index } as CSSProperties}
                      className={`border-t border-[#F3E7DB] first:border-t-0 transition-colors duration-300 ${
                        isOpen ? 'bg-[#FFF9F3]' : 'bg-white'
                      }`}
                    >
                      <h3 className="m-0">
                        <button
                          type="button"
                          id={questionId}
                          onClick={() => setOpen(isOpen ? -1 : index)}
                          aria-expanded={isOpen}
                          aria-controls={answerId}
                          className="group flex w-full items-start gap-3 px-4 py-4 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-safar-orange sm:gap-3.5 sm:px-5 sm:py-5"
                        >
                          <span className="mt-1.5 hidden w-5 shrink-0 font-display text-[12px] font-bold tabular-nums text-[#C9A68C] sm:block">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          <span
                            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-all duration-300 ${
                              isOpen
                                ? 'bg-safar-orange text-white shadow-[0_8px_18px_rgba(168,67,26,0.26)]'
                                : 'bg-[#FFEFE3] text-safar-orangeInk group-hover:bg-[#FDE2CE]'
                            }`}
                          >
                            <Icon className="h-[18px] w-[18px]" strokeWidth={2} aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1 pt-0.5 font-display text-[15.5px] font-bold leading-snug text-[#162332] sm:text-[17.5px]">
                            {item.q}
                          </span>
                          <span
                            className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-all duration-300 ${
                              isOpen
                                ? 'rotate-45 border-safar-orange bg-safar-orange text-white'
                                : 'border-[#EADFD2] text-[#8A6A55] group-hover:border-[#F2B48C] group-hover:text-safar-orangeInk'
                            }`}
                            aria-hidden="true"
                          >
                            <Plus className="h-4 w-4" strokeWidth={2.2} />
                          </span>
                        </button>
                      </h3>

                      <div
                        id={answerId}
                        role="region"
                        aria-labelledby={questionId}
                        aria-hidden={!isOpen}
                        className={`grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
                        }`}
                      >
                        <div className="overflow-hidden">
                          <div className="px-4 pb-5 sm:px-5">
                            <p
                              className={`rounded-xl border-s-[3px] border-[#F2A46C] bg-[#FFF4EA] px-4 py-3.5 text-[13.5px] leading-[1.75] text-[#4D5968] sm:text-[14px] ${
                                isRtl ? 'me-[3.25rem]' : 'ms-[3.25rem]'
                              }`}
                            >
                              {item.a}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
