'use client'

import Link from 'next/link'
import { Logo } from '@/components/brand/logo'
import { DashLanguageProvider, DashLanguageSwitch, useDash } from '@/components/dash/i18n'

/** The quiet frame of the invite of an admin, which only holds one small form. */
export function PlainFrame({ children }: { children: React.ReactNode }) {
  const { dir } = useDash()
  return (
    <div dir={dir} className="flex min-h-screen flex-col bg-dash-sand text-dash-ink antialiased">
      <header className="flex h-16 items-center justify-between px-4 sm:px-8">
        <Link href="/" dir="ltr" className="inline-flex items-center">
          <Logo className="h-8 w-auto text-[#1e2139]" />
        </Link>
        <DashLanguageSwitch />
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pb-16 pt-6 sm:items-center sm:pt-0">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  )
}

/** The language of the sign-in, password and invite pages. Each of them fills the screen itself. */
export function AuthFrame({ children }: { children: React.ReactNode }) {
  return <DashLanguageProvider>{children}</DashLanguageProvider>
}
