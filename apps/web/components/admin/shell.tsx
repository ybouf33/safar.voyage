'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { UserDto } from '@safar/shared'
import { Logo } from '@/components/brand/logo'
import type { DashKey } from '@/components/dash/dict'
import { DashLanguageProvider, useDash } from '@/components/dash/i18n'
import { loginFor } from '@/components/dash/roles'
import { ApiError, apiFetch, apiPath } from '@/lib/api'
import { loadPrefs, USER_CHANGED_EVENT } from '@/lib/prefs'
import { cn } from '@/lib/utils'
import {
  IconBell,
  IconChevronDown,
  IconFile,
  IconGrid,
  IconImage,
  IconLayers,
  IconLogout,
  IconMap,
  IconMapPin,
  IconMessageCircle,
  IconSparkle,
  IconTag,
  IconUserPlus,
  IconUsers,
} from './icons'
import { BackToTop, useAdminReveal, useAdminRipple, useScrollChrome } from './motion'
import { BTN_OUTLINE, CARD, TOP_ICON } from './styles'
import { useWhatsappUnread, WhatsappNotifier } from './whatsapp-live'
import { AdminThemeProvider, useAdminTheme } from './theme'
import { AdminTopTools } from './topbar-tools'
import { NotificationsMenu } from './notifications-menu'
import { useWaitingPartners } from './waiting-partners'
import { translateWa } from './wa-i18n'
import { UserMenu } from './user-menu'

type NavIcon = (props: { className?: string }) => ReactNode

const NAV_ITEMS: { href: string; key: DashKey; Icon: NavIcon; exact?: boolean }[] = [
  { href: '/admin', key: 'admin.nav.dashboard', Icon: IconGrid, exact: true },
  { href: '/admin/plans', key: 'admin.nav.plans', Icon: IconFile },
  { href: '/admin/partners', key: 'admin.nav.partners', Icon: IconUsers },
  { href: '/admin/users', key: 'admin.nav.users', Icon: IconUserPlus },
  { href: '/admin/reviews', key: 'admin.nav.reviews', Icon: IconSparkle },
  { href: '/admin/catalogue', key: 'admin.nav.catalogue', Icon: IconLayers },
  { href: '/admin/cities', key: 'admin.nav.cities', Icon: IconMapPin },
  { href: '/admin/map', key: 'admin.nav.map', Icon: IconMap },
  { href: '/admin/keys', key: 'admin.nav.keys', Icon: IconTag },
  { href: '/admin/categories', key: 'admin.nav.categories', Icon: IconTag },
  { href: '/admin/hero', key: 'admin.nav.hero', Icon: IconImage },
  { href: '/admin/whatsapp', key: 'admin.nav.whatsapp', Icon: IconMessageCircle },
]

const WA_LINKS = [
  { href: '/admin/whatsapp/inbox', label: 'Received messages', dot: true, icon: 'M22 12h-6l-2 3h-4l-2-3H2M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z' },
  { href: '/admin/whatsapp', label: 'Settings & send test', icon: 'M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z' },
  { href: '/admin/whatsapp/link', label: 'Link WhatsApp (QR)', icon: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3' },
]

/** Height of the utility bar that slides away on scroll (h-16). */
const TOP_BAR_PX = 64

function isActive(pathname: string, item: (typeof NAV_ITEMS)[number]): boolean {
  if (item.exact) return pathname === item.href
  return pathname === item.href || pathname.startsWith(`${item.href}/`)
}

/** First paint while /auth/me resolves: the real chrome's silhouette with a shimmer sweep. */
function ShellSkeleton() {
  return (
    <div aria-hidden>
      <div className="admin-shimmer h-16 bg-sneat-card" />
      <div className="admin-shimmer flex h-[52px] items-center gap-2 border-t border-sneat-lineSoft bg-sneat-card px-6">
        {Array.from({ length: 7 }).map((_, index) => (
          <div key={index} className="h-6 w-24 rounded-md bg-sneat-tint" />
        ))}
      </div>
      <div className="mx-auto w-full max-w-[1600px] px-4 pt-6 sm:px-6">
        <div className="grid grid-cols-2 gap-6 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="admin-shimmer h-28 rounded-lg bg-sneat-card p-5 shadow-[0_2px_6px_0_var(--admin-shadow)]">
              <div className="h-9 w-9 rounded-md bg-sneat-tint" />
              <div className="mt-4 h-3 w-1/2 rounded bg-sneat-tint" />
              <div className="mt-2 h-5 w-1/3 rounded bg-sneat-tint" />
            </div>
          ))}
        </div>
        <div className="admin-shimmer mt-6 h-72 rounded-lg bg-sneat-card shadow-[0_2px_6px_0_var(--admin-shadow)]" />
      </div>
    </div>
  )
}

/** The signed-in admin, provided by the persistent frame to the routes inside it. */
const AdminUserContext = createContext<UserDto | null>(null)

function ShellInner({ children }: { children: ReactNode }) {
  const partnersWaiting = useWaitingPartners()
  const { t, dir, locale } = useDash()
  const { theme } = useAdminTheme()
  const router = useRouter()
  const pathname = usePathname() || ''
  const [user, setUser] = useState<UserDto | null>(null)
  const [failed, setFailed] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [waMenuPos, setWaMenuPos] = useState<{ top: number; left: number } | null>(null)
  const waBtnRef = useRef<HTMLButtonElement | null>(null)
  const waMenuRef = useRef<HTMLDivElement | null>(null)
  const waCloseTimer = useRef(0)
  const waUnread = useWhatsappUnread()
  const openWaMenu = useCallback(() => {
    window.clearTimeout(waCloseTimer.current)
    const rect = waBtnRef.current?.getBoundingClientRect()
    if (!rect) return
    setWaMenuPos({ top: rect.bottom + 8, left: dir === 'rtl' ? rect.right - 240 : rect.left })
  }, [dir])
  const closeWaMenuSoon = useCallback(() => {
    window.clearTimeout(waCloseTimer.current)
    waCloseTimer.current = window.setTimeout(() => setWaMenuPos(null), 180)
  }, [])
  const mainRef = useRef<HTMLElement | null>(null)

  // Menu bar: refs per item so the active pill can slide to the current one.
  const navScrollRef = useRef<HTMLDivElement | null>(null)
  const navItemRefs = useRef(new Map<string, HTMLElement>())
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null)

  const { hidden, scrolled, progress } = useScrollChrome(TOP_BAR_PX)
  useAdminRipple()
  useAdminReveal(mainRef, `${pathname}:${user ? 'ready' : 'loading'}`)

  // Clicked item becomes active at once (pill moves before the route finishes loading).
  const [pendingHref, setPendingHref] = useState<string | null>(null)
  useEffect(() => setPendingHref(null), [pathname])
  const activeHref = pendingHref ?? NAV_ITEMS.find((item) => isActive(pathname, item))?.href ?? null

  const measurePill = useCallback(() => {
    const el = activeHref ? navItemRefs.current.get(activeHref) : null
    if (!el) {
      setPill(null)
      return
    }
    setPill({ x: el.offsetLeft, w: el.offsetWidth })
  }, [activeHref])

  useLayoutEffect(() => {
    measurePill()
  }, [measurePill, user, t, waUnread])

  useEffect(() => {
    window.addEventListener('resize', measurePill)
    // Fonts change item widths once Public Sans arrives.
    void document.fonts?.ready.then(measurePill)
    return () => window.removeEventListener('resize', measurePill)
  }, [measurePill])

  // Keep the active item visible in the horizontally scrolling menu on small screens.
  useEffect(() => {
    const el = activeHref ? navItemRefs.current.get(activeHref) : null
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
  }, [activeHref])

  useEffect(() => {
    if (!waMenuPos) return
    const onDocClick = (event: MouseEvent) => {
      const target = event.target as Node | null
      if (waBtnRef.current?.contains(target) || waMenuRef.current?.contains(target)) return
      setWaMenuPos(null)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setWaMenuPos(null)
    }
    const onScroll = () => setWaMenuPos(null)
    document.addEventListener('mousedown', onDocClick)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('mousedown', onDocClick)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [waMenuPos])

  useEffect(() => {
    setWaMenuPos(null)
  }, [pathname])

  useEffect(() => {
    let cancelled = false
    setFailed(false)
    apiFetch<UserDto>(apiPath('/auth/me'))
      .then(async (me) => {
        if (cancelled) return
        // Signed in as a partner or a traveller: /admin asks for the admin account, it never opens their dashboard.
        if (me.role !== 'admin') {
          router.replace(`${loginFor('admin')}?next=${encodeURIComponent(pathname || '/admin')}`)
          return
        }
        await loadPrefs(me.id)
        if (!cancelled) setUser(me)
      })
      .catch((error) => {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 401) {
          router.replace(`${loginFor('admin')}?next=${encodeURIComponent(pathname || '/admin')}`)
          return
        }
        setFailed(true)
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- verified once, not on every navigation
  }, [reloadKey, router])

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
      // The local session is cleared below even when the request fails.
    }
    router.replace('/login/admin')
    router.refresh()
  }

  if (!user) {
    return (
      <div dir={dir} className="min-h-screen bg-sneat-bg">
        {failed ? (
          <div className="flex min-h-screen items-center justify-center px-4">
            <div className={`${CARD} admin-page-enter w-full max-w-md p-6 text-center`}>
              <p className="text-base font-semibold text-sneat-ink">{t('admin.loadError')}</p>
              <p className="mt-1 text-sm text-sneat-muted">{t('common.connectionError')}</p>
              <button type="button" onClick={() => setReloadKey((value) => value + 1)} className={`${BTN_OUTLINE} mt-4`}>
                {t('common.retry')}
              </button>
            </div>
          </div>
        ) : (
          <ShellSkeleton />
        )}
      </div>
    )
  }

  const initial = (user.name.trim()[0] || 'A').toUpperCase()
  const navItemClass = (active: boolean) =>
    cn(
      'admin-ripple relative z-[1] inline-flex h-9 shrink-0 items-center gap-2 rounded-md px-3.5 text-[15px] transition-colors duration-200',
      active ? 'text-white' : 'text-sneat-muted hover:bg-sneat-hover hover:text-sneat-ink',
    )

  return (
    <div dir={dir} className="min-h-screen bg-sneat-bg" style={{ ['--admin-chrome-h' as string]: hidden ? '53px' : '117px' }}>
      {/* App bar: the utility row slides out of view on scroll down (sticky top goes
          negative by its height) and returns on scroll up; the menu row stays pinned. */}
      <header
        className="sticky z-40 transition-[top] duration-300 ease-[cubic-bezier(0.22,0.8,0.24,1)]"
        style={{ top: hidden ? -TOP_BAR_PX : 0 }}
      >
        <div
          className={cn(
            'border-b border-sneat-lineSoft bg-sneat-card transition-opacity duration-300',
            hidden ? 'opacity-0' : 'opacity-100',
          )}
        >
          <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6">
            <Link href="/" className="group flex shrink-0 items-center gap-2.5" aria-label="Safar">
              <Logo className={cn('h-8 w-auto shrink-0 transition-transform duration-300 group-hover:scale-[1.04] sm:h-9', theme === 'dark' ? 'text-white' : 'text-[#1e2139]')} label="" />
              <span className="hidden rounded bg-[rgb(var(--admin-teal-rgb)/0.16)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-sneat-teal sm:inline">
                {t('admin.badge')}
              </span>
            </Link>

            <div className="flex min-w-0 items-center gap-0.5 sm:gap-1">
              {/* Search, language, colour mode (Sneat order), then shortcuts, notifications, account. */}
              <AdminTopTools />
              <Link href="/admin" aria-label={t('admin.nav.dashboard')} className={cn(TOP_ICON, 'hidden sm:inline-flex')}>
                <IconGrid className="h-[19px] w-[19px]" />
              </Link>
              <NotificationsMenu />
              <UserMenu user={user} waUnread={waUnread} signingOut={signingOut} onSignOut={() => void signOut()} />
            </div>
          </div>
        </div>

        {/* Menu bar: pinned; turns into frosted glass with a deeper shadow once content scrolls under it. */}
        <nav
          aria-label={t('admin.navLabel')}
          className={cn(
            'relative border-b transition-[background-color,box-shadow,border-color] duration-300',
            scrolled
              ? 'border-transparent bg-[var(--admin-glass)] shadow-[0_6px_18px_-6px_var(--admin-top-shadow)] backdrop-blur-md'
              : 'border-sneat-lineSoft bg-sneat-card shadow-[0_2px_6px_0_var(--admin-top-shadow)]',
          )}
        >
          <div ref={navScrollRef} className="mx-auto max-w-[1600px] overflow-x-auto px-4 py-2 [scrollbar-width:none] sm:px-6 [&::-webkit-scrollbar]:hidden">
            <div className="relative flex w-max items-center gap-1">
              {/* Sliding active pill (Sneat horizontal menu: solid primary with a glow). */}
              <span
                aria-hidden
                className="admin-nav-indicator pointer-events-none absolute left-0 top-0 h-9 rounded-md bg-sneat-teal shadow-[0_0.125rem_0.375rem_0_rgb(var(--admin-teal-rgb)/0.45)]"
                style={{ width: pill?.w ?? 0, transform: `translateX(${pill?.x ?? 0}px)`, opacity: pill ? 1 : 0 }}
              />
              {NAV_ITEMS.map((item) => {
                const active = item.href === activeHref
                const setRef = (el: HTMLElement | null) => {
                  if (el) navItemRefs.current.set(item.href, el)
                  else navItemRefs.current.delete(item.href)
                }
                if (item.href === '/admin/whatsapp') {
                  return (
                    <button
                      key={item.href}
                      ref={(el) => {
                        waBtnRef.current = el
                        setRef(el)
                      }}
                      type="button"
                      aria-haspopup="menu"
                      aria-expanded={Boolean(waMenuPos)}
                      onClick={() => (waMenuPos ? setWaMenuPos(null) : openWaMenu())}
                      onMouseEnter={openWaMenu}
                      onMouseLeave={closeWaMenuSoon}
                      className={navItemClass(active)}
                    >
                      <item.Icon className="h-[18px] w-[18px]" />
                      {t(item.key)}
                      {waUnread > 0 ? (
                        <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-sneat-red px-1 text-[10px] font-semibold leading-none text-white">
                          {waUnread > 99 ? '99+' : waUnread}
                        </span>
                      ) : null}
                      <IconChevronDown
                        className={cn('h-3.5 w-3.5 transition-transform duration-300', active ? 'opacity-90' : 'opacity-50', waMenuPos && 'rotate-180')}
                      />
                    </button>
                  )
                }
                return (
                  <Link key={item.href} ref={setRef} href={item.href} onClick={() => setPendingHref(item.href)} aria-current={active ? 'page' : undefined} className={navItemClass(active)}>
                    <item.Icon className="h-[18px] w-[18px]" />
                    {t(item.key)}
                    {item.href === '/admin/partners' && partnersWaiting > 0 ? (
                      <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-sneat-red px-1 text-[10px] font-semibold leading-none text-white">
                        {partnersWaiting > 99 ? '99+' : partnersWaiting}
                      </span>
                    ) : null}
                  </Link>
                )
              })}
            </div>
          </div>

          {/* Scroll progress line along the bottom of the pinned bar. */}
          <span
            aria-hidden
            className={cn(
              'absolute bottom-0 start-0 h-0.5 rounded-e-full bg-sneat-teal transition-opacity duration-300',
              scrolled ? 'opacity-100' : 'opacity-0',
            )}
            style={{ width: `${progress * 100}%` }}
          />
        </nav>

        {waMenuPos && (
          <div
            ref={waMenuRef}
            role="menu"
            onMouseEnter={openWaMenu}
            onMouseLeave={closeWaMenuSoon}
            style={{
              top: waMenuPos.top,
              left: Math.max(12, Math.min(waMenuPos.left, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 252)),
            }}
            className="admin-pop fixed z-50 w-60 origin-top rounded-lg border border-sneat-line bg-sneat-card py-2 shadow-[0_0.25rem_1rem_0_var(--admin-top-shadow)] before:absolute before:-top-3 before:left-0 before:h-3 before:w-full"
          >
            {WA_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                role="menuitem"
                onClick={() => setWaMenuPos(null)}
                className={cn(
                  'admin-ripple group/item mx-2 flex items-center gap-3 rounded-md px-3 py-2.5 text-[15px] transition-all duration-200',
                  pathname === link.href ? 'bg-[rgb(var(--admin-teal-rgb)/0.16)] text-sneat-teal' : 'text-sneat-muted hover:bg-sneat-hover hover:text-sneat-ink',
                )}
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 transition-transform duration-200 group-hover/item:scale-110" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d={link.icon} />
                </svg>
                <span className="flex-1 transition-transform duration-200 group-hover/item:translate-x-0.5">{translateWa(locale, link.label)}</span>
                {link.dot && waUnread > 0 ? (
                  <span className="admin-pop flex h-5 min-w-5 items-center justify-center rounded-full bg-sneat-red px-1.5 text-[11px] font-semibold leading-none text-white shadow-[0_2px_6px_0_rgba(255,62,29,0.4)]">
                    {waUnread > 99 ? '99+' : waUnread}
                  </span>
                ) : null}
              </Link>
            ))}
          </div>
        )}
      </header>

      <main ref={mainRef} key={pathname} className="admin-page-enter mx-auto w-full max-w-[1600px] px-4 pb-16 pt-6 sm:px-6">
        <AdminUserContext.Provider value={user}>{children}</AdminUserContext.Provider>
        <p className="mt-8 text-center text-xs text-sneat-faint">
          {t('plan.disclaimer')} · {t('admin.footerDemo')}
        </p>
      </main>

      <BackToTop visible={progress > 0.15} label={t('admin.backToTop')} />

      {/* Live WhatsApp toasts + desktop notifications on every admin page. */}
      <WhatsappNotifier />
    </div>
  )
}

/**
 * Admin shell shared by every /admin page: same top bar and nav bar, only the content changes.
 * Admin-only: signed-out visitors go to the admin login page, other roles go to their own dashboard.
 * Dark is the default look; the moon/sun button switches the whole admin to light and back.
 */
export function AdminFrame({ children }: { children: ReactNode }) {
  return (
    <AdminThemeProvider>
      <DashLanguageProvider>
        <ShellInner>{children}</ShellInner>
      </DashLanguageProvider>
    </AdminThemeProvider>
  )
}

/**
 * Used by each admin route. Inside the persistent AdminFrame (admin layout) it only renders the page
 * with the signed-in user, so the app bar is not rebuilt on navigation.
 */
export function AdminShell({ children }: { children: (user: UserDto) => ReactNode }) {
  const user = useContext(AdminUserContext)
  if (user) return <>{children(user)}</>
  return (
    <AdminFrame>
      <AdminUserContext.Consumer>{(value) => (value ? children(value) : null)}</AdminUserContext.Consumer>
    </AdminFrame>
  )
}
