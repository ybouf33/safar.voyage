'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Logo } from '@/components/brand/logo'
import { DashLanguageProvider, DashLanguageSwitch, useDash } from '@/components/dash/i18n'

function FrameInner({ children }: { children: React.ReactNode }) {
  const { dir } = useDash()
  const pathname = usePathname()

  // The sign-in pages and the partner sign-up fill the screen themselves.
  if (pathname?.startsWith('/login') || pathname === '/register/partner') {
    return <>{children}</>
  }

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

/** Shared chrome for /login, /register, /forgot, /reset/[token] and /invite/[token]. */
export function AuthFrame({ children }: { children: React.ReactNode }) {
  return (
    <DashLanguageProvider>
      <FrameInner>{children}</FrameInner>
    </DashLanguageProvider>
  )
}
