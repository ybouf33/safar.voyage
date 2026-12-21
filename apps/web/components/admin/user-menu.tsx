'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import type { UserDto } from '@safar/shared'
import { cn } from '@/lib/utils'
import { useTx } from './wa-i18n'

type Item = { href: string; label: string; icon: string; badge?: number; external?: boolean }

function Svg({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[20px] w-[20px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  )
}

/** Avatar in the top bar; opens the account menu (Sneat style). */
export function UserMenu({
  user,
  waUnread,
  signingOut,
  onSignOut,
}: {
  user: UserDto
  waUnread: number
  signingOut: boolean
  onSignOut: () => void
}) {
  const tx = useTx()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement | null>(null)
  const initial = (user.name.trim()[0] || 'A').toUpperCase()

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => !root.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const groups: Item[][] = [
    [
      { href: '/admin/account', label: tx('My profile'), icon: 'M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z' },
      {
        href: '/admin/whatsapp',
        label: tx('WhatsApp settings'),
        icon: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z',
      },
      {
        href: '/admin/whatsapp/inbox',
        label: tx('Received messages'),
        icon: 'M22 12h-6l-2 3h-4l-2-3H2M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1Z',
        badge: waUnread,
      },
    ],
    [
      { href: '/admin/plans', label: tx('All trips'), icon: 'M3 7h18M3 12h18M3 17h12' },
      { href: '/', label: tx('View website'), icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18', external: true },
    ],
  ]

  return (
    <div ref={root} className="relative ms-1">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={user.name}
        onClick={() => setOpen((v) => !v)}
        className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[rgb(var(--admin-teal-rgb)/0.16)] text-sm font-semibold text-sneat-teal ring-2 ring-transparent transition-all duration-200 hover:ring-[rgb(var(--admin-teal-rgb)/0.35)]"
      >
        {initial}
        <span className="absolute bottom-0 end-0 h-3 w-3 rounded-full border-2 border-sneat-card bg-sneat-green" />
      </button>

      {open ? (
        <div
          role="menu"
          className="admin-pop absolute end-0 top-full z-50 mt-3 w-60 overflow-hidden rounded-lg border border-sneat-line bg-sneat-card py-1.5 shadow-[0_0.5rem_1.75rem_0_var(--admin-top-shadow)]"
        >
          <div className="flex items-center gap-3 px-4 py-2.5">
            <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[rgb(var(--admin-teal-rgb)/0.16)] text-sm font-semibold text-sneat-teal">
              {initial}
              <span className="absolute bottom-0 end-0 h-3 w-3 rounded-full border-2 border-sneat-card bg-sneat-green" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-semibold text-sneat-ink">{user.name}</span>
              <span className="block truncate text-xs text-sneat-faint">{tx('Administrator')}</span>
            </span>
          </div>

          {groups.map((items, gi) => (
            <div key={gi} className="mt-1.5 border-t border-sneat-line pt-1.5">
              {items.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  role="menuitem"
                  target={item.external ? '_blank' : undefined}
                  onClick={() => setOpen(false)}
                  className="group/item mx-1.5 flex items-center gap-3 rounded-md px-3 py-2 text-[15px] text-sneat-ink transition-colors duration-150 hover:bg-sneat-hover"
                >
                  <span className="text-sneat-muted transition-colors group-hover/item:text-sneat-teal">
                    <Svg d={item.icon} />
                  </span>
                  <span className="flex-1 truncate">{item.label}</span>
                  {item.badge ? (
                    <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-sneat-red px-1.5 text-[11px] font-semibold leading-none text-white">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  ) : null}
                </Link>
              ))}
            </div>
          ))}

          <div className="mt-1.5 border-t border-sneat-line pt-1.5">
            <button
              type="button"
              role="menuitem"
              disabled={signingOut}
              onClick={onSignOut}
              className={cn(
                'group/item mx-1.5 flex w-[calc(100%-0.75rem)] items-center gap-3 rounded-md px-3 py-2 text-[15px] text-sneat-ink transition-colors duration-150 hover:bg-sneat-red/10 hover:text-sneat-red disabled:opacity-60',
              )}
            >
              <span className="text-sneat-muted transition-colors group-hover/item:text-sneat-red">
                <Svg d="M18.4 6.6a9 9 0 1 1-12.8 0M12 2v10" />
              </span>
              {tx('Log out')}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
