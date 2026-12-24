'use client'

import Link from 'next/link'
import { useEffect, useRef, type ReactNode } from 'react'
import { ShieldCheck } from 'lucide-react'
import { ADMIN_THEME_KEY } from '@/components/admin/theme'
import { Logo, LogoMark } from '@/components/brand/logo'
import { DashLanguageSwitch, useDash } from '@/components/dash/i18n'
import { ZelligePattern } from '@/components/landing/bits'
import { useSi } from './sign-in-i18n'
import '@/components/dash/me/me.css'
import '@/components/dash/pro/pro.css'
import './traveller-login.css'
import './partner-door.css'

/** What the pass says. It fills in while he writes. */
export type Pass = { name: string; line: string }

/**
 * The private entrance of the partners, in the blue of their dashboard: a pass with his own name on
 * it, and the form beside it. The pass turns with the pointer, and once around when the door opens.
 */
export function PartnerDoor({ page, pass, open = false, points, children, foot }: { page: 'login' | 'join'; pass: Pass; /** He is in: the dashboard is loading. */ open?: boolean; points: string[]; children: ReactNode; foot: ReactNode }) {
  const si = useSi()
  const { locale, dir } = useDash()
  const card = useRef<HTMLDivElement>(null)

  // The dashboard is light unless he chose otherwise, and so is its door.
  useEffect(() => {
    try {
      if (!localStorage.getItem(ADMIN_THEME_KEY)) document.documentElement.dataset.adminTheme = 'light'
    } catch {
      document.documentElement.dataset.adminTheme = 'light'
    }
  }, [])

  return (
    <div
      dir={dir}
      lang={locale}
      className="sd sd--pro tl pd role-scope role-partner"
      data-page={page}
      onPointerMove={(event) => {
        if (event.pointerType !== 'mouse' || !card.current) return
        const x = event.clientX / window.innerWidth - 0.5
        const y = event.clientY / window.innerHeight - 0.5
        card.current.style.setProperty('--x', x.toFixed(3))
        card.current.style.setProperty('--y', y.toFixed(3))
      }}
    >
      <div className="tl-card">
        <aside className="tl-side">
          <ZelligePattern id="pd-ground" size={92} className="pd-tiles" />
          <header>
            <Link href="/" aria-label={si('Back to home')}>
              <Logo label="" />
            </Link>
            <DashLanguageSwitch tone="glass" />
          </header>
          <div className="pd-stage" aria-hidden="true">
            <div ref={card} className="pd-pass" data-open={open || undefined}>
              <ZelligePattern id="pd-pass" size={58} className="pd-tiles" />
              <p>
                <b dir="auto">{pass.name}</b>
                <LogoMark label="" />
              </p>
              <p>
                <span dir="auto">{pass.line}</span>
                <i>{si('Safar partner')}</i>
              </p>
            </div>
          </div>
          <div className="tl-say">
            <p>{si('Your private entrance to Safar')}</p>
            <ul>
              {points.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          </div>
        </aside>

        <main className="tl-main">
          {children}
          <footer>
            <span>
              <ShieldCheck size={15} aria-hidden="true" />
              {si('Your data is secure with us')}
            </span>
            {foot}
          </footer>
        </main>
      </div>
    </div>
  )
}
