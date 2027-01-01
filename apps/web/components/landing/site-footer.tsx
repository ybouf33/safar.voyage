'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { CITY_PHOTOS } from '@safar/shared'
import { ArrowRight, Mail, UserRound } from 'lucide-react'
import { Logo } from '@/components/brand/logo'
import { CONTACT_EMAIL } from '@/lib/site'
import { fill } from './format'
import { LanguageSwitch } from './language-switch'
import { useLanguage } from './language'
import { RoleLink } from './role-link'

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59C54]'
const LINK = `inline-flex min-h-[2.75rem] min-w-[2.75rem] items-center rounded-lg text-[15px] text-white/75 transition-colors duration-200 hover:text-[#F9B27A] ${FOCUS}`

function Group({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <h2 className="text-[15px] font-bold text-white">{title}</h2>
      <div className="mt-2">{children}</div>
    </div>
  )
}

export function SiteFooter() {
  const { t } = useLanguage()
  const pathname = usePathname()
  const f = t.footer
  // Hash links point at the landing page sections even when the footer is used on other pages.
  const home = pathname === '/' ? '' : '/'

  const explore = [
    { href: `${home}#how`, label: f.how },
    { href: `${home}#destinations`, label: f.destinations },
    { href: `${home}#plan`, label: t.preview.eyebrow },
    { href: `${home}#pricing`, label: f.pricing },
    { href: `${home}#why`, label: f.why },
    { href: `${home}#partners`, label: f.partners },
    { href: `${home}#faq`, label: f.faq },
  ]

  return (
    <footer className="relative mt-10 overflow-hidden rounded-t-[32px] bg-[#24130D] text-white sm:rounded-t-[48px]">
      {/* The sunset over the city sinks into the footer colour */}
      <div className="absolute inset-x-0 top-0 h-[460px] sm:h-[540px]" aria-hidden="true">
        <Image src={CITY_PHOTOS.marrakech.src} alt="" fill sizes="100vw" className="object-cover object-[center_35%]" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#24130D]/35 via-[#24130D]/65 to-[#24130D]" />
      </div>

      <div className="relative mx-auto w-full max-w-[1220px] px-5 pb-8 sm:px-8 lg:px-10">
        <div className="flex min-h-[340px] flex-col items-center justify-center py-14 text-center sm:min-h-[420px]" data-reveal>
          <p className="max-w-[24ch] text-balance font-serif text-[28px] font-bold leading-[1.2] sm:max-w-[30ch] sm:text-[40px] rtl:leading-[1.5]">{f.tagline}</p>
          <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Link href="/start" className={`group inline-flex h-14 items-center justify-center gap-2.5 rounded-full bg-safar-orange px-8 text-base font-bold transition-colors duration-200 hover:bg-safar-orangeHover ${FOCUS}`}>
              {t.nav.cta}
              <ArrowRight className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" aria-hidden="true" />
            </Link>
            <RoleLink role="traveller" className={`inline-flex h-14 items-center justify-center gap-2.5 rounded-full bg-white/15 px-8 text-base font-bold backdrop-blur transition-colors duration-200 hover:bg-white/25 ${FOCUS}`}>
              <UserRound className="h-5 w-5" aria-hidden="true" />
              {t.hero.travellerLogin}
            </RoleLink>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-6 gap-y-10 pt-4 lg:grid-cols-12 lg:gap-8" data-reveal>
          <div className="relative z-10 col-span-2 flex items-center justify-between gap-6 lg:col-span-3 lg:flex-col lg:items-start lg:justify-start">
            <a href={`${home}#top`} dir="ltr" aria-label={t.nav.home} className={`inline-flex rounded-xl ${FOCUS}`}>
              <Logo className="h-12 w-auto text-white sm:h-14" label="" />
            </a>
            <LanguageSwitch tone="onDark" />
          </div>

          <Group title={f.explore} className="col-span-2 lg:col-span-4">
            <ul className="grid grid-cols-2 gap-x-6">
              {explore.map((link) => (
                <li key={link.href}><a href={link.href} className={LINK}>{link.label}</a></li>
              ))}
            </ul>
          </Group>

          <Group title={f.access} className="lg:col-span-2">
            <ul>
              <li><RoleLink role="partner" className={LINK}>{f.partners}</RoleLink></li>
            </ul>
            <h2 className="mt-6 text-[15px] font-bold text-white">{f.legal}</h2>
            <ul>
              <li><Link href="/terms" className={LINK}>{f.terms}</Link></li>
              <li><Link href="/privacy" className={LINK}>{f.privacy}</Link></li>
              <li><Link href="/cancellation" className={LINK}>{f.cancellation}</Link></li>
            </ul>
          </Group>

          <Group title={f.contact} className="min-w-0 lg:col-span-3">
            <a href={`mailto:${CONTACT_EMAIL}`} dir="ltr" className={`${LINK} max-w-full gap-2 font-semibold text-white`}>
              <Mail className="hidden h-4 w-4 shrink-0 text-[#F59C54] sm:block" aria-hidden="true" />
              <span className="min-w-0 break-words">{CONTACT_EMAIL}</span>
            </a>
          </Group>
        </div>

        <div className="mt-10 grid gap-3 border-t border-white/15 pt-6 text-[14px] leading-relaxed text-white/65 lg:grid-cols-[1fr_auto] lg:gap-12">
          {/* The demo disclaimer belongs on the sample plan that carries the example prices,
              not under the whole site: here it voided the pricing and the partner claims on
              every other page. See the plan section's sample badge and note. */}
          <p className="max-w-[80ch]">{f.legalNote}</p>
          <p className="font-semibold text-white/85">{fill(f.rights, { year: new Date().getFullYear() })}</p>
        </div>
      </div>
    </footer>
  )
}
