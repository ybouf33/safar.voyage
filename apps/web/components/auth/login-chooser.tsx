'use client'

import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, Building2, Compass, ShieldCheck } from 'lucide-react'
import { DashLanguageSwitch } from '@/components/dash/i18n'
import { StarMark } from '@/components/landing/bits'
import { useSi } from './sign-in-i18n'

const OPTIONS = [
  {
    href: '/login/traveller',
    label: 'Travellers',
    title: 'Traveller sign in',
    description: 'Sign in or create an account to plan trips and follow your requests.',
    icon: Compass,
    accent: 'bg-[#fae6da] text-safar-orangeInk',
    ring: 'hover:border-[#d0642b]/60',
    cta: 'Traveller login',
  },
  {
    href: '/login/partner',
    label: 'Partners',
    title: 'Partner portal',
    description: 'Riads, guides and drivers: open your inbox, answer requests and manage services.',
    icon: Building2,
    accent: 'bg-[#efe3d6] text-[#8c3d1d]',
    ring: 'hover:border-[#8c3d1d]/60',
    cta: 'Partner login',
  },
  {
    href: '/login/admin',
    label: 'Staff',
    title: 'Admin console',
    description: 'Authorized Safar staff only: catalogue, partner approvals and active plans.',
    icon: ShieldCheck,
    accent: 'bg-[#d9f2ee] text-[#007a68]',
    ring: 'hover:border-[#00a38b]/60',
    cta: 'Admin login',
  },
] as const

export function LoginChooser() {
  const si = useSi()
  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-[#fdf8f3] via-[#faeee3] to-[#f6e3d3] font-sans text-[#231914] antialiased">
      <StarMark
        className="pointer-events-none -end-16 -top-16 absolute h-80 w-80 text-[#c97c54]/10 sm:h-96 sm:w-96"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[24rem] opacity-40 [mask-image:linear-gradient(to_top,black_30%,transparent_100%)]"
        aria-hidden="true"
      >
        <Image
          src="/media/destinations/marrakech.jpg"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover object-[35%_42%] saturate-[0.9] sepia-[0.12]"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#faeee3]/55 via-transparent to-[#fdf8f3]/85" />
      </div>

      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-5 pt-6 sm:px-8 sm:pt-8">
        <Link href="/" className="inline-flex items-center">
          <Image
            src="/logo-safar.png"
            alt="Safar"
            width={140}
            height={46}
            priority
            className="h-10 w-auto object-contain mix-blend-multiply"
          />
        </Link>
        <div className="flex items-center gap-4">
          <Link href="/" className="hidden text-xs font-semibold text-[#6c5b50] transition-colors hover:text-safar-orangeInk sm:block">
            <span className="inline-block rtl:-scale-x-100" aria-hidden="true">←</span> {si('Back to home')}
          </Link>
          <DashLanguageSwitch />
        </div>
      </header>

      <main className="relative z-10 mx-auto flex max-w-6xl flex-col items-center px-5 pb-16 pt-12 sm:px-8 sm:pt-16">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-safar-orangeInk">{si('Sign In')}</p>
        <h1 className="mt-3 max-w-2xl text-center font-serif text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl">
          {si('Choose your')} <span className="text-[#d0642b]">{si('Safar space')}</span>
        </h1>
        <p className="mt-4 max-w-md text-center text-[15px] leading-relaxed text-[#4b382d]/80">
          {si('Each role has its own dedicated sign-in page. Pick the one that matches your account.')}
        </p>

        <div className="mt-10 grid w-full max-w-5xl gap-5 md:grid-cols-3">
          {OPTIONS.map((option) => {
            const Icon = option.icon
            return (
              <Link
                key={option.href}
                href={option.href}
                className={`group flex flex-col rounded-[1.75rem] border border-white/90 bg-white/95 p-6 shadow-[0_24px_60px_-30px_rgba(120,65,35,0.3)] backdrop-blur-md transition-all hover:-translate-y-0.5 hover:shadow-[0_30px_65px_-28px_rgba(120,65,35,0.42)] ${option.ring}`}
              >
                <span className={`inline-flex h-11 w-11 items-center justify-center rounded-full ${option.accent}`}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="mt-5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8c7a6e]">
                  {si(option.label)}
                </span>
                <h2 className="mt-1 font-serif text-xl font-bold tracking-tight text-[#231914]">{si(option.title)}</h2>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-[#6c5b50]">{si(option.description)}</p>
                <span className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-safar-orangeInk">
                  {si(option.cta)}
                  <ArrowRight
                    className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </span>
              </Link>
            )
          })}
        </div>
      </main>
    </div>
  )
}
