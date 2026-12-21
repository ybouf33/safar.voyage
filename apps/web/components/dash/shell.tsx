'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Building2, CalendarDays, ChevronRight, Globe2, Inbox, LayoutDashboard, Layers, LogOut, Menu, PlusCircle, Star, UserRound, X, type LucideIcon } from 'lucide-react'
import type { PartnerProfileDto, PartnerSummaryDto, Role, UserDto } from '@safar/shared'
import { BackToTop, useAdminReveal, useAdminRipple, useScrollChrome } from '@/components/admin/motion'
import { BTN_OUTLINE, CARD, TOP_ICON } from '@/components/admin/styles'
import { ADMIN_THEME_KEY, AdminThemeProvider, useAdminTheme } from '@/components/admin/theme'
import { LanguageMenu, ThemeToggle } from '@/components/admin/topbar-tools'
import { useTx } from '@/components/admin/wa-i18n'
import { ApiError, apiFetch, apiPath } from '@/lib/api'
import { loadPrefs, USER_CHANGED_EVENT } from '@/lib/prefs'
import { cn } from '@/lib/utils'
import type { DashKey } from './dict'
import { DashLanguageProvider, useDash } from './i18n'
import { PARTNER_REFRESH_EVENT } from './partner-kit'
import { homeFor, loginFor } from './roles'
import { TravellerNotifications } from './traveller-notifications'

type PanelRole = Exclude<Role, 'admin'>
type NavItem = { href: string; key: DashKey; Icon: LucideIcon; exact?: boolean }

const NAV: Record<PanelRole, NavItem[]> = {
  traveller: [
    { href: '/me', key: 'sections.trips', Icon: LayoutDashboard },
    { href: '/me/new', key: 'nav.newTrip', Icon: PlusCircle },
    { href: '/me/account', key: 'nav.account', Icon: UserRound },
  ],
  partner: [
    { href: '/partner', key: 'nav.overview', Icon: LayoutDashboard, exact: true },
    { href: '/partner/inbox', key: 'nav.inbox', Icon: Inbox },
    { href: '/partner/calendar', key: 'nav.calendar', Icon: CalendarDays },
    { href: '/partner/services', key: 'nav.services', Icon: Layers },
    { href: '/partner/reviews', key: 'nav.reviews', Icon: Star },
    { href: '/partner/profile', key: 'nav.profile', Icon: Building2 },
    { href: '/partner/account', key: 'nav.account', Icon: UserRound },
  ],
}

/** Height of the utility bar that slides away on scroll (h-16), as in the admin. */
const TOP_BAR_PX = 64

const isActive = (pathname: string, item: NavItem) =>
  pathname === item.href || (!item.exact && pathname.startsWith(`${item.href}/`))

/** Business name and the live "awaiting answer" count; only partners have them. */
function usePartnerMeta(enabled: boolean, pathname: string) {
  const [meta, setMeta] = useState<{ business: string | null; awaiting: number; pending: boolean }>({ business: null, awaiting: 0, pending: false })
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const onRefresh = () => setTick((value) => value + 1)
    window.addEventListener(PARTNER_REFRESH_EVENT, onRefresh)
    return () => window.removeEventListener(PARTNER_REFRESH_EVENT, onRefresh)
  }, [])

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    Promise.all([
      apiFetch<PartnerProfileDto>(apiPath('/partners/me')).catch(() => null),
      apiFetch<PartnerSummaryDto>(apiPath('/partner/summary')).catch(() => null),
    ]).then(([profile, summary]) => {
      if (!cancelled) setMeta({ business: profile?.name ?? null, awaiting: summary?.awaitingAnswer ?? 0, pending: profile?.active === false })
    })
    return () => {
      cancelled = true
    }
  }, [enabled, pathname, tick])

  return meta
}

function CountBadge({ count, className }: { count: number; className?: string }) {
  if (count <= 0) return null
  return (
    <span className={cn('flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-sneat-red px-1 text-[10px] font-semibold leading-none text-white', className)}>
      {count > 99 ? '99+' : count}
    </span>
  )
}

/** Avatar that opens the account menu (same look as the admin's). */
/** Phone: the section links live behind one menu button that drops a list down from the bar. */
function MobileNav({ items, activeHref, awaiting }: { items: NavItem[]; activeHref: string | undefined; awaiting: number }) {
  const { t } = useDash()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const pathname = usePathname()

  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    if (!open) return
    const onDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const current = items.find((item) => item.href === activeHref)

  return (
    <div ref={rootRef} className="sm:hidden">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label={t('common.menu')}
        className={cn(TOP_ICON, 'relative')}
      >
        {open ? <X className="h-[20px] w-[20px]" strokeWidth={1.9} aria-hidden="true" /> : <Menu className="h-[20px] w-[20px]" strokeWidth={1.9} aria-hidden="true" />}
        {!open && awaiting > 0 ? <span className="absolute end-1 top-1 h-2 w-2 rounded-full bg-sneat-teal" aria-hidden="true" /> : null}
      </button>
      <div
        className={cn(
          'absolute inset-x-3 top-[calc(100%+8px)] z-50 origin-top rounded-[22px] border border-sneat-lineSoft bg-sneat-card p-2 shadow-[0_28px_60px_-24px_rgba(0,0,0,0.55)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
          open ? 'pointer-events-auto translate-y-0 scale-100 opacity-100' : 'pointer-events-none -translate-y-2 scale-[0.97] opacity-0',
        )}
      >
        <nav aria-label={t('common.menu')} className="grid gap-1">
          {items.map((item, index) => {
            const active = item.href === current?.href
            return (
              <Link
                key={item.href}
                href={item.href}
                tabIndex={open ? 0 : -1}
                aria-current={active ? 'page' : undefined}
                style={{ transitionDelay: open ? `${60 + index * 40}ms` : '0ms' }}
                className={cn(
                  'flex items-center gap-3 rounded-[16px] px-3 py-2.5 text-[15px] font-semibold transition-all duration-300',
                  open ? 'translate-y-0 opacity-100' : '-translate-y-1 opacity-0',
                  active ? 'bg-sneat-teal text-white shadow-[0_10px_22px_-12px_rgb(var(--admin-teal-rgb)/0.9)]' : 'text-sneat-ink hover:bg-sneat-hover',
                )}
              >
                <span className={cn('flex h-9 w-9 items-center justify-center rounded-[12px]', active ? 'bg-white/20' : 'bg-[rgb(var(--admin-teal-rgb)/0.14)] text-sneat-teal')}>
                  <item.Icon className="h-[18px] w-[18px]" strokeWidth={1.9} aria-hidden="true" />
                </span>
                <span className="flex-1">{t(item.key)}</span>
                {item.href === '/partner/inbox' ? <CountBadge count={awaiting} /> : null}
                <ChevronRight className={cn('h-4 w-4 rtl:rotate-180', active ? 'text-white/80' : 'text-sneat-muted')} aria-hidden="true" />
              </Link>
            )
          })}
        </nav>
      </div>
    </div>
  )
}

function AccountMenu({ user, items, awaiting, signingOut, onSignOut }: { user: UserDto; items: NavItem[]; awaiting: number; signingOut: boolean; onSignOut: () => void }) {
  const { t } = useDash()
  const tx = useTx()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement | null>(null)
  const initial = (user.name.trim()[0] || 'S').toUpperCase()

  useEffect(() => {
    if (!open) return
    const onDown = (event: MouseEvent) => !root.current?.contains(event.target as Node) && setOpen(false)
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const row = 'group/item mx-1.5 flex w-[calc(100%-0.75rem)] items-center gap-3 rounded-md px-3 py-2 text-[15px] text-sneat-ink transition-colors duration-150'
  return (
    <div ref={root} className="relative ms-1">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={user.name}
        onClick={() => setOpen((value) => !value)}
        className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[rgb(var(--admin-teal-rgb)/0.16)] text-sm font-semibold text-sneat-teal ring-2 ring-transparent transition-all duration-200 hover:ring-[rgb(var(--admin-teal-rgb)/0.35)]"
      >
        {initial}
        <span className="absolute bottom-0 end-0 h-3 w-3 rounded-full border-2 border-sneat-card bg-sneat-green" />
      </button>
      {open ? (
        <div role="menu" className="admin-pop absolute end-0 top-full z-50 mt-3 w-60 overflow-hidden rounded-lg border border-sneat-line bg-sneat-card py-1.5 shadow-[0_0.5rem_1.75rem_0_var(--admin-top-shadow)]">
          <div className="px-4 py-2.5">
            <p className="truncate text-[15px] font-semibold text-sneat-ink">{user.name}</p>
            <p className="truncate text-xs text-sneat-muted">{user.email}</p>
          </div>
          <div className="mt-1.5 border-t border-sneat-line pt-1.5">
            {items.map((item) => (
              <Link key={item.href} href={item.href} role="menuitem" onClick={() => setOpen(false)} className={cn(row, 'hover:bg-sneat-hover')}>
                <item.Icon className="h-[19px] w-[19px] shrink-0 text-sneat-muted transition-colors group-hover/item:text-sneat-teal" strokeWidth={1.8} aria-hidden="true" />
                <span className="flex-1 truncate">{t(item.key)}</span>
                {item.href === '/partner/inbox' ? <CountBadge count={awaiting} /> : null}
              </Link>
            ))}
            <Link href="/" role="menuitem" onClick={() => setOpen(false)} className={cn(row, 'hover:bg-sneat-hover')}>
              <Globe2 className="h-[19px] w-[19px] shrink-0 text-sneat-muted transition-colors group-hover/item:text-sneat-teal" strokeWidth={1.8} aria-hidden="true" />
              {tx('View website')}
            </Link>
          </div>
          <div className="mt-1.5 border-t border-sneat-line pt-1.5">
            <button type="button" role="menuitem" disabled={signingOut} onClick={onSignOut} className={cn(row, 'hover:bg-sneat-red/10 hover:text-sneat-red disabled:opacity-60')}>
              <LogOut className="h-[19px] w-[19px] shrink-0 text-sneat-muted transition-colors group-hover/item:text-sneat-red rtl:rotate-180" strokeWidth={1.8} aria-hidden="true" />
              {t('common.signOut')}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function ShellSkeleton() {
  return (
    <div aria-hidden>
      <div className="admin-shimmer h-16 bg-sneat-card" />
      <div className="admin-shimmer flex h-[52px] items-center gap-2 border-t border-sneat-lineSoft bg-sneat-card px-6">
        {[0, 1, 2, 3].map((index) => <div key={index} className="h-6 w-24 rounded-md bg-sneat-tint" />)}
      </div>
      <div className="mx-auto grid w-full max-w-[1600px] grid-cols-2 gap-6 px-4 pt-6 sm:px-6 xl:grid-cols-4">
        {[0, 1, 2, 3].map((index) => <div key={index} className="admin-shimmer h-28 rounded-lg bg-sneat-card" />)}
        <div className="admin-shimmer col-span-full h-72 rounded-lg bg-sneat-card" />
      </div>
    </div>
  )
}

const PanelUserContext = createContext<UserDto | null>(null)

function PanelInner({ role, children }: { role: PanelRole; children: ReactNode }) {
  const { t, dir } = useDash()
  const { theme } = useAdminTheme()
  const router = useRouter()
  const pathname = usePathname() || ''
  const items = NAV[role]
  const [user, setUser] = useState<UserDto | null>(null)
  const [failed, setFailed] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const mainRef = useRef<HTMLElement | null>(null)
  const { business, awaiting, pending } = usePartnerMeta(role === 'partner' && Boolean(user?.partnerId), pathname)
  const tx = useTx()
  // A new partner has no company yet: the profile form comes before everything else.
  const needsProfile = role === 'partner' && user !== null && !user.partnerId && !['/partner/profile', '/partner/account'].includes(pathname)
  useEffect(() => {
    if (needsProfile) router.replace('/partner/profile')
  }, [needsProfile, router])

  const { hidden, scrolled, progress } = useScrollChrome(TOP_BAR_PX)
  useAdminRipple()
  useAdminReveal(mainRef, `${pathname}:${user ? 'ready' : 'loading'}`)

  // These panels start light. Runs before the theme provider reads the attribute; a saved choice wins.
  useLayoutEffect(() => {
    try {
      if (!window.localStorage.getItem(ADMIN_THEME_KEY)) document.documentElement.dataset.adminTheme = 'light'
    } catch {
      document.documentElement.dataset.adminTheme = 'light'
    }
  }, [])

  // The active pill slides to the clicked item before the route finishes loading.
  const itemRefs = useRef(new Map<string, HTMLElement>())
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null)
  const [pendingHref, setPendingHref] = useState<string | null>(null)
  useEffect(() => setPendingHref(null), [pathname])
  const activeHref = pendingHref ?? items.filter((item) => isActive(pathname, item)).sort((a, b) => b.href.length - a.href.length)[0]?.href ?? null
  const measurePill = useCallback(() => {
    const el = activeHref ? itemRefs.current.get(activeHref) : null
    setPill(el ? { x: el.offsetLeft, w: el.offsetWidth } : null)
  }, [activeHref])
  useLayoutEffect(() => measurePill(), [measurePill, user, t, awaiting])
  useEffect(() => {
    window.addEventListener('resize', measurePill)
    void document.fonts?.ready.then(measurePill)
    return () => window.removeEventListener('resize', measurePill)
  }, [measurePill])

  useEffect(() => {
    let cancelled = false
    setFailed(false)
    apiFetch<UserDto>(apiPath('/auth/me'))
      .then(async (me) => {
        if (cancelled) return
        // A signed-in user on another role's panel goes to their own dashboard, never an error page.
        if (me.role !== role) {
          router.replace(homeFor(me.role))
          return
        }
        await loadPrefs(me.id)
        if (!cancelled) setUser(me)
      })
      .catch((error) => {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 401) {
          router.replace(`${loginFor(role)}?next=${encodeURIComponent((pathname || homeFor(role)) + window.location.search)}`)
          return
        }
        setFailed(true)
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- verified once, not on every navigation
  }, [role, reloadKey, router])

  useEffect(() => {
    const onChanged = () => setReloadKey((value) => value + 1)
    window.addEventListener(USER_CHANGED_EVENT, onChanged)
    return () => window.removeEventListener(USER_CHANGED_EVENT, onChanged)
  }, [])

  async function signOut() {
    setSigningOut(true)
    try {
      await apiFetch(apiPath('/auth/logout'), { method: 'POST' })
    } catch {
      // The visitor still leaves the panel when the request fails.
    }
    router.replace(loginFor(role))
    router.refresh()
  }

  const scope = `role-scope role-${role} min-h-screen bg-sneat-bg font-sans text-sneat-ink antialiased`

  if (!user) {
    return (
      <div dir={dir} className={scope}>
        {failed ? (
          <div className="flex min-h-screen items-center justify-center px-4">
            <div role="alert" className={`${CARD} w-full max-w-md p-6 text-center`}>
              <p className="text-base font-semibold text-sneat-ink">{t('common.errorTitle')}</p>
              <p className="mt-1 text-sm text-sneat-muted">{t('common.connectionError')}</p>
              <button type="button" onClick={() => setReloadKey((value) => value + 1)} className={`${BTN_OUTLINE} mt-4`}>{t('common.retry')}</button>
            </div>
          </div>
        ) : (
          <ShellSkeleton />
        )}
      </div>
    )
  }

  return (
    <div dir={dir} className={scope} style={{ ['--admin-chrome-h' as string]: hidden ? '53px' : '117px' }}>
      <header className="sticky z-40 transition-[top] duration-300 ease-[cubic-bezier(0.22,0.8,0.24,1)]" style={{ top: hidden ? -TOP_BAR_PX : 0 }}>
        <div className={cn('relative border-b border-sneat-lineSoft bg-sneat-card transition-opacity duration-300', hidden ? 'opacity-0' : 'opacity-100')}>
          <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6">
            <Link href="/" className="group flex min-w-0 items-center gap-2.5" aria-label="Safar">
              <Image
                src="/logo-safar.png"
                alt="Safar"
                width={180}
                height={60}
                priority
                className={cn('h-11 w-auto shrink-0 object-contain transition-transform duration-300 group-hover:scale-[1.04] sm:h-[52px]', theme === 'dark' ? 'brightness-0 invert' : 'brightness-0')}
              />
              <span className="hidden max-w-[16rem] truncate rounded bg-[rgb(var(--admin-teal-rgb)/0.16)] px-2 py-1 text-xs font-semibold text-sneat-teal sm:inline">
                {role === 'partner' ? (business ?? t('partner.workspace')) : t('traveller.badge')}
              </span>
            </Link>
            <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
              <LanguageMenu />
              <ThemeToggle />
              {role === 'traveller' ? <TravellerNotifications /> : null}
              {role === 'partner' ? (
                <Link href="/partner/inbox" aria-label={`${t('nav.inbox')} (${awaiting})`} className={cn(TOP_ICON, 'relative')}>
                  <Inbox className="h-[19px] w-[19px]" strokeWidth={1.8} aria-hidden="true" />
                  <CountBadge count={awaiting} className="absolute -end-0.5 -top-0.5" />
                </Link>
              ) : null}
              <AccountMenu user={user} items={items} awaiting={awaiting} signingOut={signingOut} onSignOut={() => void signOut()} />
              <MobileNav items={items} activeHref={activeHref} awaiting={awaiting} />
            </div>
          </div>
        </div>

        <nav
          aria-label={t('common.menu')}
          className={cn(
            'relative border-b transition-[background-color,box-shadow,border-color] duration-300 max-sm:hidden',
            scrolled
              ? 'border-transparent bg-[var(--admin-glass)] shadow-[0_6px_18px_-6px_var(--admin-top-shadow)] backdrop-blur-md'
              : 'border-sneat-lineSoft bg-sneat-card shadow-[0_2px_6px_0_var(--admin-top-shadow)]',
          )}
        >
          <div className="mx-auto max-w-[1600px] overflow-x-auto px-4 py-2 [scrollbar-width:none] sm:px-6 [&::-webkit-scrollbar]:hidden">
            <div className="relative flex w-max items-center gap-1">
              <span
                aria-hidden
                className="admin-nav-indicator pointer-events-none absolute left-0 top-0 h-9 rounded-md bg-sneat-teal shadow-[0_0.125rem_0.375rem_0_rgb(var(--admin-teal-rgb)/0.45)]"
                style={{ width: pill?.w ?? 0, transform: `translateX(${pill?.x ?? 0}px)`, opacity: pill ? 1 : 0 }}
              />
              {items.map((item) => {
                const active = item.href === activeHref
                return (
                  <Link
                    key={item.href}
                    ref={(el) => {
                      if (el) itemRefs.current.set(item.href, el)
                      else itemRefs.current.delete(item.href)
                    }}
                    href={item.href}
                    onClick={() => setPendingHref(item.href)}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'admin-ripple relative z-[1] inline-flex h-9 shrink-0 items-center gap-2 rounded-md px-3.5 text-[15px] transition-colors duration-200',
                      active ? 'text-white' : 'text-sneat-muted hover:bg-sneat-hover hover:text-sneat-ink',
                    )}
                  >
                    <item.Icon className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" />
                    {t(item.key)}
                    {item.href === '/partner/inbox' ? <CountBadge count={awaiting} /> : null}
                  </Link>
                )
              })}
            </div>
          </div>
          <span aria-hidden className={cn('absolute bottom-0 start-0 h-0.5 rounded-e-full bg-sneat-teal transition-opacity duration-300', scrolled ? 'opacity-100' : 'opacity-0')} style={{ width: `${progress * 100}%` }} />
        </nav>
      </header>

      {/* "backwards" (not "both") so the finished animation leaves no layer that would trap side drawers under the header. */}
      <main ref={mainRef} key={pathname} style={{ animationFillMode: 'backwards' }} className="admin-page-enter mx-auto w-full max-w-[1600px] px-4 pb-16 pt-6 sm:px-6">
        {pending || needsProfile || (role === 'partner' && !user.partnerId) ? (
          <p role="status" className="mb-6 rounded-md bg-sneat-gold/15 px-4 py-3 text-sm text-sneat-ink">
            {pending ? tx('Safar is checking your business. Your services appear in trips once it is approved.') : tx('Fill in your business details to start receiving requests.')}
          </p>
        ) : null}
        {needsProfile ? null : <PanelUserContext.Provider value={user}>{children}</PanelUserContext.Provider>}
        <p className="mt-8 text-center text-xs text-sneat-muted">{t('plan.disclaimer')}</p>
      </main>
      <BackToTop visible={progress > 0.15} label={t('admin.backToTop')} />
    </div>
  )
}

/**
 * Partner and traveller panels: the admin's structure (app bar, sliding menu, dark/light) in the
 * role's own colours (.role-partner / .role-traveller in globals.css). Mounted once per role by the
 * route layouts, so the bars stay in place while pages change.
 */
export function PanelFrame({ role, children }: { role: PanelRole; children: ReactNode }) {
  return (
    <AdminThemeProvider>
      <DashLanguageProvider>
        <PanelInner role={role}>{children}</PanelInner>
      </DashLanguageProvider>
    </AdminThemeProvider>
  )
}

/** Hands the signed-in user to a page inside PanelFrame; adds the frame when a page is used without it. */
export function DashShell({ allowed, children }: { allowed: Role[]; section: DashKey; children: (user: UserDto) => ReactNode }) {
  const user = useContext(PanelUserContext)
  if (user) return <>{children(user)}</>
  return (
    <PanelFrame role={allowed.includes('partner') ? 'partner' : 'traveller'}>
      <PanelUserContext.Consumer>{(value) => (value ? children(value) : null)}</PanelUserContext.Consumer>
    </PanelFrame>
  )
}
