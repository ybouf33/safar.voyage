'use client'

import { useEffect, type ReactNode } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ShieldCheck, type LucideIcon } from 'lucide-react'
import { ADMIN_THEME_KEY } from '@/components/admin/theme'
import { Logo } from '@/components/brand/logo'
import { DashLanguageSwitch, useDash } from '@/components/dash/i18n'
import { useCities } from '@/components/dash/use-cities'
import { useSi } from './sign-in-i18n'
import '@/components/dash/me/me.css'
import './traveller-login.css'

export type DoorPoint = { Icon: LucideIcon; text: string; /** Where he is, when the points are steps. */ at?: 'done' | 'now' | 'next' }

/** The door to the traveller's dashboard, in the same clothes: night blue, white cards, the orange dot, light or dark. */
export function TravellerDoor({ say, points, children, foot }: { say: string; points: DoorPoint[]; children: ReactNode; foot: ReactNode }) {
  const si = useSi()
  const { locale, dir } = useDash()
  const { cities } = useCities()
  const backdrop = cities.find((c) => c.image && /marrakech/i.test(c.city)) ?? cities.find((c) => c.image && !c.comingSoon)

  // The dashboard is light unless he chose otherwise, and so is its door.
  useEffect(() => {
    try {
      if (!localStorage.getItem(ADMIN_THEME_KEY)) document.documentElement.dataset.adminTheme = 'light'
    } catch {
      document.documentElement.dataset.adminTheme = 'light'
    }
  }, [])

  return (
    <div dir={dir} lang={locale} className="sd tl role-scope role-traveller">
      <div className="tl-card">
        <aside className="tl-side">
          {backdrop && <Image src={backdrop.image} alt="" fill priority sizes="(min-width: 960px) 520px, 100vw" style={{ objectPosition: backdrop.focus || 'center' }} />}
          <header>
            <Link href="/" aria-label={si('Back to home')}>
              <Logo label="" />
            </Link>
            <DashLanguageSwitch tone="glass" />
          </header>
          <div className="tl-say">
            <p>{say}</p>
            <ul>
              {points.map(({ Icon, text, at }) => (
                <li key={text} data-at={at} aria-current={at === 'now' ? 'step' : undefined}>
                  <i>
                    <Icon size={18} aria-hidden="true" />
                  </i>
                  {text}
                </li>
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
