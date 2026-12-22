'use client'

import type { CSSProperties } from 'react'
import {
  CalendarClock,
  Check,
  ListChecks,
  Percent,
  Receipt,
  ReceiptText,
  Wallet,
  X,
} from 'lucide-react'
import { SAMPLE_PLAN, sampleTotals } from './sample'
import { formatMoney } from './format'
import { MoroccanRosette, ZelligePattern } from './bits'
import { useLanguage } from './language'

const ROW_VALUE = 'tabular-nums'

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div
      className={`flex items-center justify-between gap-3 ${
        strong ? 'font-semibold text-[#162332]' : 'text-[#4D5968]'
      }`}
    >
      <span className="min-w-0">{label}</span>
      <span dir="ltr" className={`shrink-0 ${ROW_VALUE}`}>
        {value}
      </span>
    </div>
  )
}

export function Pricing() {
  const { t, locale } = useLanguage()
  const p = t.pricing
  const b = t.preview.budget
  const money = (cents: number) => formatMoney(cents, locale)
  const totals = sampleTotals()
  const isRtl = locale === 'ar'

  // Split the headline at its commas so the final clause can carry the same
  // hand-drawn underline as the other landing sections.
  const titleParts = p.title.split(/\s*[,،]\s*/).filter(Boolean)
  const titleLeadParts = titleParts.slice(0, -1)
  const titleTailRaw = titleParts[titleParts.length - 1] ?? p.title
  const titleTail = titleTailRaw.replace(/\.+$/, '')
  const titleEnd = titleTailRaw.slice(titleTail.length)
  const titleLead = titleLeadParts.length
    ? `${titleLeadParts.join(isRtl ? '، ' : ', ')}${isRtl ? '،' : ','}`
    : ''

  return (
    <section
      id="pricing"
      className="relative w-full scroll-mt-24 overflow-hidden bg-[#FFF6EE] pb-20 pt-12 text-[#162332] sm:pb-24 sm:pt-16"
    >
      {/* Rosettes and warm glows carry the section language from above */}
      <MoroccanRosette className="pointer-events-none absolute -start-14 top-10 h-44 w-44 opacity-60 sm:h-56 sm:w-56" />
      <MoroccanRosette className="pointer-events-none absolute -bottom-12 -end-12 h-48 w-48 opacity-60 sm:h-60 sm:w-60" />

      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute inset-x-0 top-0 h-[420px]"
          style={{
            background:
              'radial-gradient(60% 85% at 50% 0%, rgba(255,224,198,0.6) 0%, rgba(255,246,238,0) 72%)',
          }}
        />
        <div className="absolute -bottom-24 start-[10%] h-72 w-72 rounded-full bg-[#F8C9A5]/25 blur-3xl" />
        <span className="absolute -top-10 end-[6%] hidden select-none font-display text-[240px] font-bold leading-none text-safar-orange/[0.05] lg:block">
          %
        </span>
      </div>

      {/* Bottom soft peach cloud wash */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-44"
        style={{
          background:
            'radial-gradient(60% 100% at 50% 100%, rgba(246,195,154,0.26) 0%, rgba(255,246,238,0) 75%)',
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 mx-auto max-w-[1220px] px-6 sm:px-10">
        {/* Centered header matching Destinations / Why Safar */}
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
            {p.intro}
          </p>
        </div>

        {/* Fee + worked example */}
        <div className="grid gap-5 lg:grid-cols-12 lg:gap-6">
          <article
            data-reveal
            style={{ '--reveal-delay': '40ms' } as CSSProperties}
            className="relative flex flex-col justify-between overflow-hidden rounded-[26px] border-[3px] border-white bg-[#162332] p-7 text-white shadow-[0_24px_58px_rgba(195,120,70,0.2)] sm:p-9 lg:col-span-5"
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
              id="pricing-fee-zellige"
              className="pointer-events-none absolute inset-y-0 end-0 h-full w-1/2 text-white/[0.05] [mask-image:linear-gradient(to_left,black,transparent)] rtl:[mask-image:linear-gradient(to_right,black,transparent)]"
            />
            <MoroccanRosette className="pointer-events-none absolute -bottom-12 -end-12 h-52 w-52 opacity-40" />

            <div className="relative">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 backdrop-blur-md">
                <Percent className="h-3.5 w-3.5 text-[#F8A46C]" strokeWidth={2.4} aria-hidden="true" />
                <span className="text-[12px] font-bold uppercase tracking-[0.16em] text-white/85 rtl:tracking-normal">
                  {p.feeTitle}
                </span>
              </span>

              <p className="mt-6 font-display text-[84px] font-bold leading-[0.9] tracking-[-0.035em] drop-shadow-[0_8px_30px_rgba(168,67,26,0.35)] sm:text-[104px] lg:text-[116px]">
                {p.feeRate}
              </p>
              <p className="mt-3 text-[15.5px] font-medium leading-snug text-white/80 sm:text-[17px]">
                {p.feeRateNote}
              </p>
            </div>

            <div className="relative mt-10 flex items-center gap-3 rounded-2xl border border-white/15 bg-white/10 px-4 py-3.5 backdrop-blur-md">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-safar-orange text-white">
                <Receipt className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
              </span>
              <span className="text-[13px] font-medium leading-snug text-white/90 sm:text-[13.5px]">
                {p.feeFormula}
              </span>
            </div>
          </article>

          <article
            data-reveal
            style={{ '--reveal-delay': '80ms' } as CSSProperties}
            className="relative overflow-hidden rounded-[26px] border-2 border-white bg-white/95 p-6 shadow-[0_20px_48px_rgba(195,120,70,0.12)] backdrop-blur-sm sm:p-8 lg:col-span-7"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FFEFE3] text-safar-orangeInk">
                  <ReceiptText className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
                </span>
                <h3 className="font-display text-[22px] font-bold leading-tight text-[#162332] sm:text-[25px]">
                  {p.exampleTitle}
                </h3>
              </div>
              <span className="rounded-full border border-[#F3DFCC] bg-[#FFF7F0] px-3 py-1 text-[12px] font-semibold text-safar-orangeInk">
                {p.exampleNote}
              </span>
            </div>

            <div className="mt-6 rounded-2xl bg-[#FFFBF7] px-4 py-1.5 sm:px-5">
              <div className="border-b border-dashed border-[#EEDCCB] py-3 text-sm">
                <Row label={b.stay} value={money(totals.stayCents)} />
              </div>
              <div className="border-b border-dashed border-[#EEDCCB] py-3 text-sm">
                <Row label={b.activities} value={money(totals.activitiesCents)} />
              </div>
              <div className="border-b border-dashed border-[#EEDCCB] py-3 text-sm">
                <Row label={b.transport} value={money(totals.transportCents)} />
              </div>
              <div className="py-3 text-sm">
                <Row label={b.subtotal} value={money(totals.baseCents)} strong />
              </div>

              <div className="mb-3 mt-1 rounded-xl border border-[#F6D7BE] bg-[#FFF0E3] px-4 py-3.5">
                <div className="flex items-center justify-between gap-3 font-semibold text-safar-orangeInk">
                  <span className="flex flex-wrap items-center gap-2 text-sm">
                    {b.fee}
                    <span className="rounded-full bg-safar-orange px-2.5 py-0.5 text-[12px] font-bold uppercase tracking-[0.08em] text-white rtl:tracking-normal">
                      {b.feeTag}
                    </span>
                  </span>
                  <span dir="ltr" className={`shrink-0 text-[15px] ${ROW_VALUE}`}>
                    {money(totals.serviceFeeCents)}
                  </span>
                </div>
              </div>

              <div className="border-t-2 border-dashed border-[#E7D3BF] pb-2 pt-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-display text-[20px] font-bold text-[#162332] sm:text-[22px]">
                    {b.total}
                  </span>
                  <span
                    dir="ltr"
                    className={`font-display text-[26px] font-bold text-[#162332] sm:text-[30px] ${ROW_VALUE}`}
                  >
                    {money(totals.totalCents)}
                  </span>
                </div>
              </div>
            </div>
          </article>
        </div>

        {/* What the fee covers + payment timeline */}
        <div className="mt-5 grid gap-5 lg:grid-cols-12 lg:gap-6">
          <article
            data-reveal
            style={{ '--reveal-delay': '120ms' } as CSSProperties}
            className="relative flex flex-col overflow-hidden rounded-[26px] border-2 border-white bg-white/95 p-7 shadow-[0_20px_48px_rgba(195,120,70,0.12)] backdrop-blur-sm sm:p-8 lg:col-span-6"
          >
            <MoroccanRosette className="pointer-events-none absolute -bottom-14 -end-12 h-48 w-48 opacity-60" />

            <div className="relative flex items-center gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FFEFE3] text-safar-orangeInk">
                <ListChecks className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
              </span>
              <h3 className="font-display text-[22px] font-bold leading-tight text-[#162332] sm:text-[25px]">
                {p.coversTitle}
              </h3>
            </div>

            <ul className="relative mt-6 space-y-3.5">
              {p.covers.map((line) => (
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
            style={{ '--reveal-delay': '140ms' } as CSSProperties}
            className="relative flex flex-col overflow-hidden rounded-[26px] border-2 border-white bg-white/95 p-7 shadow-[0_20px_48px_rgba(195,120,70,0.12)] backdrop-blur-sm sm:p-8 lg:col-span-6"
          >
            <div className="relative flex items-center gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FFEFE3] text-safar-orangeInk">
                <CalendarClock className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
              </span>
              <h3 className="font-display text-[22px] font-bold leading-tight text-[#162332] sm:text-[25px]">
                {p.payTitle}
              </h3>
            </div>

            <ol className="relative mt-6">
              {p.paySteps.map((step, index) => (
                <li key={step.when} className="relative grid grid-cols-[auto_1fr] gap-4 pb-5 last:pb-0">
                  {index < p.paySteps.length - 1 && (
                    <span
                      className="absolute start-[15px] top-8 bottom-1 w-px border-s border-dashed border-[#F2D6C0]"
                      aria-hidden="true"
                    />
                  )}
                  <span
                    dir="ltr"
                    className="relative z-10 flex h-8 w-8 items-center justify-center rounded-full bg-[#FFEFE3] font-display text-[13px] font-bold tabular-nums text-safar-orangeInk"
                  >
                    {index + 1}
                  </span>
                  <div>
                    <p className="text-[14.5px] font-bold leading-snug text-[#162332]">{step.when}</p>
                    <p className="mt-1 text-[13.5px] leading-[1.6] text-[#4D5968]">{step.pay}</p>
                  </div>
                </li>
              ))}
            </ol>

            <div className="relative mt-6 rounded-2xl border border-[#F6D7BE] bg-[#FFF4EA] p-5">
              <p className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.14em] text-safar-orangeInk rtl:tracking-normal">
                <Wallet className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
                {p.paymentTitle}
              </p>
              <p className="mt-2 text-[13.5px] leading-[1.6] text-[#4D5968]">{p.paymentBody}</p>
            </div>
          </article>
        </div>

        {/* Never-pay chips + closing statement */}
        <div
          data-reveal
          style={{ '--reveal-delay': '120ms' } as CSSProperties}
          className="relative mt-5 overflow-hidden rounded-[26px] border-[3px] border-white bg-[#162332] px-7 py-9 text-white shadow-[0_24px_58px_rgba(195,120,70,0.2)] sm:px-10 sm:py-11"
        >
          <div
            className="pointer-events-none absolute -top-24 end-0 h-72 w-72 rounded-full bg-safar-orange/25 blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-24 start-[12%] h-64 w-64 rounded-full bg-[#2D7FB8]/20 blur-3xl"
            aria-hidden="true"
          />
          <ZelligePattern
            id="pricing-never-zellige"
            className="pointer-events-none absolute inset-y-0 end-0 h-full w-1/2 text-white/[0.04] [mask-image:linear-gradient(to_left,black,transparent)] rtl:[mask-image:linear-gradient(to_right,black,transparent)]"
          />
          <MoroccanRosette className="pointer-events-none absolute -bottom-14 -end-12 h-56 w-56 opacity-35" />

          <div className="relative z-10 grid gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-12">
            <div>
              <div className="mb-4 flex items-center gap-2.5">
                <span className="h-2 w-2 rotate-45 bg-safar-orange" aria-hidden="true" />
                <span className="text-[12px] font-bold uppercase tracking-[0.14em] text-white/70 rtl:tracking-normal">
                  {p.neverTitle}
                </span>
              </div>

              <ul className="flex flex-wrap gap-2.5">
                {p.never.map((item) => (
                  <li
                    key={item}
                    className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-[12.5px] font-medium text-white/90 backdrop-blur-md"
                  >
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#D93848] text-white">
                      <X className="h-2.5 w-2.5" strokeWidth={3} aria-hidden="true" />
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:border-s lg:border-white/10 lg:ps-10">
              <span className="mb-3 block h-2 w-2 rotate-45 bg-safar-orange" aria-hidden="true" />
              <p className="font-display text-[23px] font-bold leading-[1.3] text-white sm:text-[28px] lg:text-[30px]">
                {p.closing}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
