'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import {
  ArrowRight,
  BarChart3,
  Calendar,
  Car,
  Check,
  ChevronDown,
  ChevronRight,
  Compass,
  Lock,
  MapPin,
  MoreVertical,
  Plane,
  Share2,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { SAMPLE_DAYS, SAMPLE_PLAN, sampleTotals, type SampleItem } from './sample'
import { countUnit, fill, formatDate, formatMoney } from './format'
import { useLanguage } from './language'
import type { Locale } from './dictionary'

/** Local UI chrome for the plan mock-up (content itself comes from the dictionary). */
const CHROME: Record<
  Locale,
  {
    totalSpent: string
    feeWhen: string
    item: string
    items: string
    steps: [string, string, string, string]
    completed: string
    current: string
  }
> = {
  en: {
    totalSpent: 'Total spent',
    feeWhen: 'Charged only if you approve the plan.',
    item: 'item',
    items: 'items',
    steps: ['Plan', 'Travel', 'Enjoy', 'Return'],
    completed: 'Completed',
    current: 'Current',
  },
  es: {
    totalSpent: 'Total gastado',
    feeWhen: 'Solo se cobra si apruebas el plan.',
    item: 'elemento',
    items: 'elementos',
    steps: ['Planificar', 'Viajar', 'Disfrutar', 'Volver'],
    completed: 'Completado',
    current: 'Actual',
  },
  fr: {
    totalSpent: 'Total dépensé',
    feeWhen: 'Facturés seulement si vous approuvez le plan.',
    item: 'élément',
    items: 'éléments',
    steps: ['Planifier', 'Voyager', 'Profiter', 'Retour'],
    completed: 'Terminé',
    current: 'En cours',
  },
  ar: {
    totalSpent: 'الإجمالي',
    feeWhen: 'تُحتسب فقط إذا وافقت على الخطة.',
    item: 'عنصر',
    items: 'عناصر',
    steps: ['التخطيط', 'السفر', 'الاستمتاع', 'العودة'],
    completed: 'مكتمل',
    current: 'الحالي',
  },
}

const TYPE_STYLE: Record<
  SampleItem['type'],
  { iconBg: string; pill: string; Icon: typeof Plane }
> = {
  transport: {
    iconBg: 'bg-sky-50 text-sky-500',
    pill: 'bg-sky-50 text-sky-600',
    Icon: Plane,
  },
  stay: {
    iconBg: 'bg-emerald-50 text-emerald-500',
    pill: 'bg-emerald-50 text-emerald-600',
    Icon: Compass,
  },
  activity: {
    iconBg: 'bg-orange-50 text-orange-500',
    pill: 'bg-orange-50 text-orange-600',
    Icon: Calendar,
  },
}

/**
 * Scroll-triggered reveal for the plan showcase.
 *
 * `visible` toggles whenever the section enters or leaves the viewport so
 * the entrance (header first, then the day sheet unfolding upward, then the
 * budget card sliding in) replays on every scroll pass. A throttled scroll
 * listener writes `--plan-scroll` (-1 → 1) onto the section for the gentle
 * opposite parallax on the cards.
 */
function usePlanScrollReveal() {
  const sectionRef = useRef<HTMLElement | null>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const node = sectionRef.current
    if (!node) return

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setVisible(true)
      return
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return
        setVisible(entry.isIntersecting)
      },
      { threshold: 0.01 },
    )
    observer.observe(node)

    let frame = 0
    const update = () => {
      frame = 0
      const rect = node.getBoundingClientRect()
      const viewport = window.innerHeight || 1
      const midpoint = rect.top + rect.height / 2
      const raw = (viewport / 2 - midpoint) / (viewport / 2 + rect.height / 2)
      const clamped = Math.max(-1, Math.min(1, raw))
      node.style.setProperty('--plan-scroll', clamped.toFixed(3))
    }
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update)
    }

    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)

    return () => {
      observer.disconnect()
      if (frame) window.cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [])

  return { sectionRef, visible }
}

export function PlanPreview() {
  const { t, locale } = useLanguage()
  const p = t.preview
  const b = p.budget
  const chrome = CHROME[locale]
  const [activeDay, setActiveDay] = useState<number>(SAMPLE_DAYS[0] ?? 0)
  const { sectionRef, visible } = usePlanScrollReveal()
  const titleWords = p.title.trim().split(/\s+/)
  const titleLead = titleWords.slice(0, -1).join(' ')
  const titleAccent = titleWords[titleWords.length - 1] ?? ''

  const money = (cents: number) => formatMoney(cents, locale)
  // Computed from the sample's own lines, so the figures on the card always add up.
  const totals = sampleTotals()

  const detail = (item: SampleItem) =>
    `${countUnit(t.units[item.unit], item.quantity)} × ${money(item.unitPriceCents)}`

  const dayItems = SAMPLE_PLAN.items.filter((item) => item.dayIndex === activeDay)
  const dayHeading = activeDay === 0 ? p.arrivalTitle : fill(p.dayTitle, { n: activeDay + 1 })

  // Donut chart segments (circumference = 2 * PI * 42 ≈ 263.89)
  const r = 42
  const c = 2 * Math.PI * r
  const total = totals.totalCents || 1
  const slices = [
    { key: 'stay', label: b.stay, value: totals.stayCents, color: '#38bdf8' },
    { key: 'activities', label: b.activities, value: totals.activitiesCents, color: '#fb923c' },
    { key: 'transport', label: b.transport, value: totals.transportCents, color: '#4ade80' },
    { key: 'fee', label: b.fee, value: totals.serviceFeeCents, color: '#a78bfa' },
  ]
  let cumulative = 0
  const arcs = slices.map((slice) => {
    const dash = (slice.value / total) * c
    const offset = -cumulative
    cumulative += dash
    return { ...slice, dash, offset }
  })

  const budgetPct = Math.min(100, Math.round((totals.totalCents / (totals.budgetCents || 1)) * 100))

  return (
    <section
      ref={sectionRef}
      id="plan"
      data-plan-visible={visible ? 'true' : 'false'}
      className="plan-preview relative scroll-mt-24 overflow-hidden bg-gradient-to-b from-[#fffaf6] via-[#fdf4ec] to-[#f9efe6] py-14 sm:py-24"
    >
      {/* Subtle faded Koutoubia silhouette behind header */}
      <div
        className="plan-ambient pointer-events-none absolute inset-x-0 top-0 mx-auto h-52 max-w-2xl opacity-15 [mask-image:radial-gradient(ellipse_70%_80%_at_50%_40%,black,transparent)]"
        aria-hidden="true"
      >
        <Image
          src="/media/destinations/hero-marrakech.jpg"
          alt=""
          fill
          sizes="672px"
          className="object-cover object-[50%_22%]"
        />
      </div>

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        {/* Header row matching reference */}
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end" data-plan-reveal="header">
          <div className="max-w-xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fae6da] px-3.5 py-1 text-xs font-semibold text-safar-orangeInk">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                {p.eyebrow}
              </span>
              {/* The sample says what it is, here, next to the numbers it describes. */}
              <span className="inline-flex items-center rounded-full border border-[#e8d9c9] bg-white/80 px-3 py-1 text-xs font-semibold text-[#8a5a3c]">
                {p.demoBadge}
              </span>
            </div>

            <h2 className="mt-3 font-sans text-[26px] font-extrabold leading-[1.14] tracking-tight text-[#1e2139] min-[400px]:text-3xl sm:text-5xl">
              {titleLead}
              {titleLead ? ' ' : null}
              <span className="relative inline-block text-safar-orangeInk">
                {titleAccent}
                <svg
                  viewBox="0 0 120 12"
                  className="absolute -bottom-1.5 start-0 w-full"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M3,9 C35,2 85,2 117,7"
                    stroke="#f59e0b"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h2>
          </div>

          <div className="flex items-center gap-4 sm:gap-5">
            <div className="max-w-xs">
              <p className="text-xs leading-relaxed text-[#4f5470] sm:text-sm">{p.intro}</p>
              <p className="mt-2 text-[12px] leading-snug text-[#8a5a3c]">{p.demoNote}</p>
            </div>
            {/* Decorative calendar badge */}
            <div
              className="hidden h-20 w-20 shrink-0 items-center justify-center rounded-2xl border border-white bg-gradient-to-br from-white to-[#fae8dc] shadow-[0_18px_38px_-14px_rgba(168,67,26,0.3)] sm:flex"
              aria-hidden="true"
            >
              <Calendar className="h-9 w-9 text-safar-orangeInk" strokeWidth={1.8} />
            </div>
          </div>
        </div>

        {/* Main 2-column app cards */}
        <div className="mt-9 grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,0.95fr)] lg:items-start">
          {/* Left: White Plan Card */}
          <div
            data-plan-reveal="sheet"
            className="flex min-w-0 flex-col justify-between rounded-[1.75rem] border border-[#f0e9e2] bg-white p-5 shadow-[0_24px_60px_-28px_rgba(30,33,57,0.12)] sm:p-7"
          >
            <div className="min-w-0">
              {/* Plan header */}
              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
                <div className="flex min-w-0 items-center gap-3 sm:flex-1 sm:gap-3.5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#fff1e6] text-safar-orangeInk sm:h-11 sm:w-11">
                    <Calendar className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-sans text-lg font-bold tracking-tight text-[#1e2139] sm:text-2xl">
                      {fill(p.heading, { city: SAMPLE_PLAN.city })}
                    </h3>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6e738c]">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {formatDate(SAMPLE_PLAN.startDate, locale)} · {countUnit(t.units.night, SAMPLE_PLAN.nights)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {countUnit(t.units.person, SAMPLE_PLAN.people)}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e6e9f2] bg-[#f8f9fc] px-3 py-1.5 text-[12px] font-semibold text-[#1e2139] sm:px-3.5 sm:text-xs">
                    <Share2 className="h-3.5 w-3.5 shrink-0 text-[#6e738c]" aria-hidden="true" />
                    {p.privateLink}
                  </span>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#e6e9f2] text-[#6e738c]">
                    <MoreVertical className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
              </div>

              {/* Horizontal progress stepper (clickable to preview days) */}
              <div
                className="mt-5 grid items-start gap-1.5 sm:mt-6 sm:gap-2"
                style={{ gridTemplateColumns: `repeat(${Math.min(4, SAMPLE_DAYS.length)}, minmax(0, 1fr))` }}
              >
                {SAMPLE_DAYS.slice(0, 4).map((dayIdx, stepIdx, steps) => {
                  const isCompleted = stepIdx === 0 && activeDay > 0
                  const isCurrent = dayIdx === activeDay
                  const label = chrome.steps[stepIdx] ?? ''
                  const sub = isCompleted
                    ? `(${chrome.completed})`
                    : isCurrent
                      ? `(${chrome.current})`
                      : ''

                  return (
                    <button
                      key={`step-${dayIdx}`}
                      type="button"
                      onClick={() => setActiveDay(dayIdx)}
                      className="group relative flex min-w-0 flex-col items-center text-center focus-visible:outline-none"
                    >
                      {stepIdx < steps.length - 1 && (
                        <span
                          className={cn(
                            'absolute start-1/2 top-3.5 h-0.5 w-full sm:top-4',
                            stepIdx < activeDay ? 'bg-safar-orange' : 'bg-[#e6e9f2]',
                          )}
                          aria-hidden="true"
                        />
                      )}
                      <span
                        className={cn(
                          'relative z-10 flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition-all sm:h-8 sm:w-8',
                          isCompleted
                            ? 'bg-safar-orange text-white'
                            : isCurrent
                              ? 'bg-safar-orange text-white ring-4 ring-[#fae6da]'
                              : 'bg-[#eef1f6] text-[#5f6673] group-hover:bg-[#fae6da] group-hover:text-safar-orangeInk',
                        )}
                      >
                        {isCompleted ? (
                          <Check className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={2.5} aria-hidden="true" />
                        ) : isCurrent ? (
                          <MapPin className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                        ) : (
                          <Lock className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                        )}
                      </span>
                      <span
                        className={cn(
                          'mt-1.5 text-[12px] font-semibold sm:mt-2 sm:text-xs',
                          isCurrent || isCompleted ? 'text-[#1e2139]' : 'text-[#8c92a8]',
                        )}
                      >
                        {label}
                      </span>
                      {sub && (
                        <span className="max-w-full truncate px-0.5 text-[12px] leading-tight text-[#6e738c] sm:text-[12px]">
                          {sub}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>

              {/* Active day section */}
              <div key={activeDay} className="plan-day-panel mt-5 rounded-2xl border border-[#eef1f6] bg-[#fafbfd] p-3 sm:mt-6 sm:p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#e8f0fe] text-[#1d4ed8]">
                      <Car className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <h4 className="min-w-0 font-sans text-[13px] font-bold leading-snug text-[#1e2139] sm:text-sm">
                      {dayHeading}
                    </h4>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[12px] font-medium text-[#6e738c] sm:text-xs">
                    {dayItems.length} {dayItems.length === 1 ? chrome.item : chrome.items}
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </div>

                {dayItems.length === 0 ? (
                  <p className="mt-3 rounded-xl bg-white px-4 py-4 text-center text-xs text-[#6e738c]">
                    {p.freeDay}
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2 sm:space-y-2.5">
                    {dayItems.map((item, idx) => {
                      const style = TYPE_STYLE[item.type]
                      const Icon = style.Icon
                      return (
                        <li
                          key={item.title}
                          className="rounded-xl border border-[#eef1f6] bg-white px-3 py-3 shadow-[0_4px_14px_-10px_rgba(30,33,57,0.18)] sm:px-3.5"
                        >
                          <div className="flex items-start gap-2.5 sm:items-center sm:gap-3">
                            <span
                              className={cn(
                                'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl sm:h-9 sm:w-9',
                                style.iconBg,
                              )}
                            >
                              <Icon className="h-4 w-4" aria-hidden="true" />
                            </span>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2 sm:items-center">
                                <p className="min-w-0 flex-1 break-words text-[13px] font-semibold leading-snug text-[#1e2139] sm:truncate sm:text-sm">
                                  {item.title}
                                </p>
                                {/* Price and status sit beside the title on phones
                                    and move to the trailing column from sm up. */}
                                <span className="flex shrink-0 items-center gap-1.5 sm:hidden">
                                  <span
                                    dir="ltr"
                                    className="whitespace-nowrap text-[13px] font-bold tabular-nums text-[#1e2139]"
                                  >
                                    {money(item.totalCents)}
                                  </span>
                                  {idx === 0 ? (
                                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white">
                                      <Check className="h-3 w-3" strokeWidth={2.6} aria-hidden="true" />
                                    </span>
                                  ) : (
                                    <ChevronRight className="h-3.5 w-3.5 text-[#989eb3]" aria-hidden="true" />
                                  )}
                                </span>
                              </div>

                              <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 sm:mt-0.5">
                                <span
                                  className={cn(
                                    'shrink-0 rounded-full px-2 py-0.5 text-[12px] font-semibold sm:order-2',
                                    style.pill,
                                  )}
                                >
                                  {p.labels[item.type]}
                                </span>
                                <p className="min-w-0 basis-full truncate text-[12px] text-[#7a8099] sm:order-1 sm:basis-auto sm:flex-1">
                                  {detail(item)}
                                </p>
                              </div>
                            </div>

                            <div className="hidden shrink-0 items-center gap-2.5 sm:flex">
                              <span dir="ltr" className="text-sm font-bold tabular-nums text-[#1e2139]">
                                {money(item.totalCents)}
                              </span>
                              {idx === 0 ? (
                                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-white">
                                  <Check className="h-3.5 w-3.5" strokeWidth={2.6} aria-hidden="true" />
                                </span>
                              ) : (
                                <ChevronRight className="h-4 w-4 text-[#989eb3]" aria-hidden="true" />
                              )}
                            </div>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}

              </div>
            </div>

            {/* Bottom checkout bar */}
            <div className="mt-5 flex flex-col items-stretch gap-3 border-t border-[#f0e9e2] pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:border-t-0 sm:pt-1">
              <div className="flex items-start gap-2.5 text-xs leading-relaxed text-[#6e738c] sm:items-center">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-safar-orange text-white sm:mt-0">
                  <Check className="h-3.5 w-3.5" strokeWidth={2.6} aria-hidden="true" />
                </span>
                <span>
                  <strong className="font-semibold text-[#1e2139]">{p.checkoutTitle}:</strong>{' '}
                  {fill(p.checkoutBody, { n: SAMPLE_PLAN.nights })}
                </span>
              </div>

            </div>
          </div>

          {/* Right: Deep Navy Budget Breakdown Card */}
          <aside
            data-plan-reveal="budget"
            className="flex min-w-0 flex-col justify-between rounded-[1.75rem] bg-gradient-to-b from-[#252748] via-[#1f203d] to-[#171830] p-5 text-white shadow-[0_28px_60px_-24px_rgba(23,24,48,0.65)] sm:p-7"
          >
            <div className="min-w-0">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <BarChart3 className="h-5 w-5 shrink-0 text-safar-orangeTint" aria-hidden="true" />
                    <h4 className="font-sans text-lg font-bold tracking-tight sm:text-xl">{b.title}</h4>
                  </div>
                  <p className="mt-1 text-xs text-white/60">{b.subtitle}</p>
                </div>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-safar-orangeTint">
                  <BarChart3 className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>

              {/* Donut chart + Legend: stacked on phones, side by side from sm up */}
              <div className="mt-5 flex flex-col items-center gap-4 sm:mt-6 sm:grid sm:grid-cols-[120px_minmax(0,1fr)] sm:items-center sm:gap-5">
                <div className="relative flex h-28 w-28 items-center justify-center sm:h-[120px] sm:w-[120px]">
                  <svg viewBox="0 0 110 110" className="h-full w-full -rotate-90">
                    <circle
                      cx="55"
                      cy="55"
                      r={r}
                      fill="none"
                      stroke="rgba(255,255,255,0.08)"
                      strokeWidth="12"
                    />
                    {arcs.map((arc, index) => (
                      <circle
                        key={arc.key}
                        cx="55"
                        cy="55"
                        r={r}
                        fill="none"
                        stroke={arc.color}
                        strokeWidth="12"
                        strokeLinecap="round"
                        className="plan-donut-arc"
                        style={
                          {
                            '--arc-dash': arc.dash,
                            '--arc-offset': arc.offset,
                            '--arc-circ': c,
                            '--arc-index': index,
                          } as CSSProperties
                        }
                      />
                    ))}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span dir="ltr" className="text-[12px] font-extrabold tabular-nums min-[380px]:text-sm sm:text-base">
                      {money(totals.totalCents)}
                    </span>
                    <span className="text-[12px] text-white/60">{chrome.totalSpent}</span>
                  </div>
                </div>

                <ul className="w-full space-y-2 text-xs sm:space-y-2.5">
                  {slices.map((slice) => (
                    <li key={slice.key} className="flex items-center justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-2 text-white/80">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: slice.color }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{slice.label}</span>
                      </span>
                      <span
                        dir="ltr"
                        className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-white"
                      >
                        {money(slice.value)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* The fee explains itself here, in copy that does not depend on the catalogue. */}
              <p className="mt-4 text-[12px] leading-snug text-white/55">
                {b.feeNote} {chrome.feeWhen}
              </p>

              {/* Budget, planned and remaining: three labelled figures from one budget value. */}
              <div className="mt-5 rounded-2xl border border-white/10 bg-white/[0.06] p-3.5 sm:mt-6 sm:p-4">
                <dl className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="inline-flex min-w-0 items-center gap-2 font-medium text-white/75">
                      <Wallet className="h-4 w-4 shrink-0 text-safar-orangeTint" aria-hidden="true" />
                      <span className="truncate">{b.budget}</span>
                    </dt>
                    <dd dir="ltr" className="shrink-0 font-extrabold tabular-nums text-white">
                      {money(totals.budgetCents)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="inline-flex min-w-0 items-center gap-2 font-medium text-white/75">
                      <span className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{b.total}</span>
                    </dt>
                    <dd dir="ltr" className="shrink-0 font-extrabold tabular-nums text-white">
                      {money(totals.totalCents)}
                    </dd>
                  </div>
                </dl>

                <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="plan-budget-bar h-full origin-left rounded-full bg-gradient-to-r from-[#fb923c] to-[#facc15] rtl:origin-right"
                    style={{ width: `${budgetPct}%` }}
                  />
                </div>

                <p className="mt-2.5 text-center text-xs text-white/70">
                  {b.remaining}:{' '}
                  <strong dir="ltr" className="text-[#4ade80]">
                    {money(totals.remainingCents)}
                  </strong>
                </p>
              </div>
            </div>

            <Link
              href="/start"
              className="group mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold text-white shadow-[0_14px_30px_-10px_rgba(168,67,26,0.75)] transition-opacity hover:opacity-95 bg-safar-orange"
            >
              <BarChart3 className="h-4 w-4" aria-hidden="true" />
              <span>{t.nav.cta}</span>
              <ArrowRight
                className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180"
                aria-hidden="true"
              />
            </Link>
          </aside>
        </div>
      </div>
    </section>
  )
}
