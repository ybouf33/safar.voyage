'use client'

import Link from 'next/link'
import { ArrowLeft, Compass, Plane } from 'lucide-react'
import { LanguageProvider, useLanguage } from './language'
import { useSt } from './start-i18n'
import { SiteNav } from './site-nav'
import { SiteFooter } from './site-footer'

/** One branded 404 for the whole site: the real header, a way back, and three real places to go. */
export function NotFoundView() {
  return (
    <LanguageProvider>
      <NotFoundBody />
    </LanguageProvider>
  )
}

function NotFoundBody() {
  const st = useSt()
  const { locale, dir } = useLanguage()
  return (
    <div dir={dir} lang={locale} className="min-h-screen bg-[#FFF8F2] font-sans text-[#1e2139] antialiased">
      {/* React hoists this into <head>, so the tab stops saying "Safar — Morocco trips…". */}
      <title>{st('Page not found — Safar')}</title>
      <SiteNav variant="light" />
      <main className="mx-auto flex max-w-[720px] flex-col items-start px-5 pb-20 pt-28 sm:px-8 sm:pt-36">
        <p className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-[#c2410c]">404</p>
        <h1 className="mt-2 font-display text-[34px] font-bold leading-tight text-[#162332] sm:text-[44px]">
          {st('This page is not here.')}
        </h1>
        <p className="mt-3 max-w-[52ch] text-[14.5px] leading-relaxed text-[#4D5968]">
          {st('The link may be old, or the page may have moved. Nothing is lost: your trip link still works, and you can start a new plan in a minute.')}
        </p>

        <div className="mt-7 flex flex-wrap items-center gap-3">
          <Link
            href="/start"
            className="inline-flex h-12 items-center gap-2 rounded-full bg-gradient-to-b from-[#fb923c] to-[#ea580c] px-6 text-[14px] font-bold text-white shadow-[0_16px_30px_-12px_rgba(234,88,12,0.9)] transition-all hover:brightness-105 active:scale-[0.98]"
          >
            <Plane className="h-4 w-4" aria-hidden="true" />
            {st('Plan a trip')}
          </Link>
          <Link
            href="/destinations"
            className="inline-flex h-12 items-center gap-2 rounded-full border border-[#f2e3d6] bg-white px-5 text-[14px] font-bold text-[#1e2139] transition-colors hover:border-[#f7c7a4]"
          >
            <Compass className="h-4 w-4 text-[#ea580c]" aria-hidden="true" />
            {st('See destinations')}
          </Link>
          <Link
            href="/"
            className="inline-flex h-12 items-center gap-2 rounded-full px-4 text-[14px] font-semibold text-[#8a5a3c] transition-colors hover:text-[#c2410c]"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            {st('Back to safar.voyage')}
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
