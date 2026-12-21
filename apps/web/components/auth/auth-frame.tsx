'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { DashLanguageProvider, DashLanguageSwitch, useDash } from '@/components/dash/i18n'

function FrameInner({ children }: { children: React.ReactNode }) {
  const { dir } = useDash()
  const pathname = usePathname()

  // Role login pages (/login, /login/partner, /login/admin) render full-screen layouts.
  if (pathname?.startsWith('/login')) {
    return <>{children}</>
  }

  return (
    <div dir={dir} className="flex min-h-screen flex-col bg-dash-sand text-dash-ink antialiased">
      <header className="flex h-16 items-center justify-between px-4 sm:px-8">
        <Link href="/" dir="ltr" className="inline-flex items-center">
          <Image
            src="/logo-safar.png"
            alt="Safar"
            width={120}
            height={40}
            className="h-8 w-auto object-contain mix-blend-multiply"
          />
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
