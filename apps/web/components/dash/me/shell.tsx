'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import {
  ArrowRight,
  Bell,
  CalendarCheck,
  CalendarDays,
  Globe2,
  Home,
  Luggage,
  LogOut,
  Map as MapIcon,
  Menu,
  MessageCircle,
  Moon,
  PanelLeft,
  Search,
  Settings,
  Star,
  X,
  type LucideIcon,
} from 'lucide-react'
import type { UserDto } from '@safar/shared'
import { Logo } from '@/components/brand/logo'
import { ADMIN_THEME_KEY, AdminThemeProvider, useAdminTheme } from '@/components/admin/theme'
import { LanguageMenu, ThemeToggle } from '@/components/admin/topbar-tools'
import { CurrencyList } from '@/components/currency/currency-list'
import { CurrencyMenu } from '@/components/currency/currency-menu'
import { LOCALE_NAME, LOCALE_SHORT } from '@/components/landing/dictionary'
import { ApiError, apiFetch, apiPath } from '@/lib/api'
import { loadPrefs, USER_CHANGED_EVENT } from '@/lib/prefs'
import { DashLanguageProvider, useDash } from '../i18n'
import { loginFor } from '../roles'
import { MailLink, NotesMenu } from './notes'
import { titleOf, TYPE_ICON, tripHref, useDates, usePop } from './parts'
import { MeProvider, useMe } from './store'
import { useW } from './words'
import './me.css'

const NAV: { href: string; label: string; Icon: LucideIcon }[] = [
  { href: '/me', label: 'Dashboard', Icon: Home },
  { href: '/me/trips', label: 'My trips', Icon: Luggage },
  { href: '/me/bookings', label: 'Bookings', Icon: CalendarCheck },
  { href: '/me/schedule', label: 'Schedule', Icon: CalendarDays },
  { href: '/me/messages', label: 'Messages', Icon: MessageCircle },
  { href: '/me/notifications', label: 'Notifications', Icon: Bell },
  { href: '/me/reviews', label: 'Reviews', Icon: Star },
  { href: '/me/account', label: 'Settings', Icon: Settings },
]
const activeFor = (path: string) => (path.startsWith('/me/plans') ? '/me/trips' : NAV.find((one) => one.href !== '/me' && path.startsWith(one.href))?.href ?? (path === '/me' ? '/me' : null))
const NARROW_KEY = 'safar-me-narrow'

async function leave(router: ReturnType<typeof useRouter>) {
  // The visitor still leaves the panel when the request fails.
  await apiFetch(apiPath('/auth/logout?role=traveller'), { method: 'POST' }).catch(() => undefined)
  router.replace(loginFor('traveller'))
  router.refresh()
}

function HomeLink() {
  return (
    <Link href="/me" className="sd-logo" aria-label="Safar">
      <Logo label="" />
    </Link>
  )
}

function SideMenu({ onGo }: { onGo?: () => void }) {
  const w = useW()
  const path = usePathname() || ''
  const { unreadMessages, unreadNotes } = useMe()
  const active = activeFor(path)
  const counts: Record<string, number> = { '/me/messages': unreadMessages, '/me/notifications': unreadNotes }
  return (
    <>
      <nav aria-label={w('Dashboard')} className="sd-nav">
        {active && <span className="sd-lens" aria-hidden="true" style={{ '--at': NAV.findIndex((one) => one.href === active) } as CSSProperties} />}
        {NAV.map(({ href, label, Icon }) => (
          <Link key={href} href={href} onClick={onGo} aria-current={active === href ? 'page' : undefined} title={w(label)}>
            <Icon size={19} strokeWidth={1.7} aria-hidden="true" />
            <span>{w(label)}</span>
            {counts[href] ? <i>{counts[href]! > 99 ? '99+' : counts[href]}</i> : null}
          </Link>
        ))}
      </nav>
      <div className="sd-promo">
        <MapIcon size={24} strokeWidth={1.6} aria-hidden="true" />
        <b>{w('Your next escape')}</b>
        <p>{w('A day-by-day plan in Morocco, built around your dates.')}</p>
        <Link href="/me/new" onClick={onGo} aria-label={w('Plan a trip')}>
          <span>{w('Plan a trip')}</span>
          <ArrowRight size={16} className="rtl:rotate-180" aria-hidden="true" />
        </Link>
      </div>
    </>
  )
}

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Searches what the page already holds: trips, bookings, messages and the menu itself. */
function SearchBox({ onDone }: { onDone?: () => void }) {
  const w = useW()
  const router = useRouter()
  const { trips, messages, nameOf } = useMe()
  const { span, show } = useDates()
  const { open, setOpen, root } = usePop<HTMLDivElement>()
  const [text, setText] = useState('')
  const [at, setAt] = useState(0)
  const query = plain(text.trim())
  const found = useMemo(() => {
    if (query.length < 2) return []
    const has = (...parts: (string | null | undefined)[]) => plain(parts.filter(Boolean).join(' ')).includes(query)
    const all = trips ?? []
    return [
      ...NAV.filter((one) => has(w(one.label), one.label)).map((one) => ({ key: one.href, href: one.href, Icon: one.Icon, title: w(one.label), note: '' })),
      ...all.filter((trip) => has(nameOf(trip.plan), trip.plan.city, span(trip))).slice(0, 5).map((trip) => ({ key: trip.plan.id, href: tripHref(trip), Icon: Luggage, title: nameOf(trip.plan), note: span(trip) })),
      ...all
        .flatMap((trip) => trip.items.map((item) => ({ trip, item })))
        .filter(({ item }) => has(titleOf(item), item.service?.location))
        .slice(0, 6)
        .map(({ trip, item }) => ({ key: item.id, href: tripHref(trip, `?do=item&item=${item.id}`), Icon: item.service ? TYPE_ICON[item.service.type] : CalendarCheck, title: titleOf(item), note: `${nameOf(trip.plan)} · ${show(trip.plan.startDate)}` })),
      ...messages.filter((one) => has(one.body)).slice(0, 4).map((one) => ({ key: one.id, href: `/me/messages?trip=${one.planId}`, Icon: MessageCircle, title: one.body, note: w('Messages') })),
    ]
  }, [query, trips, messages, nameOf, span, show, w])
  const shown = open && query.length >= 2

  const go = (href: string) => {
    setOpen(false)
    setText('')
    onDone?.()
    router.push(href)
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setAt((now) => (found.length ? (now + (event.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length : 0))
    } else if (event.key === 'Enter' && shown && found[at]) {
      event.preventDefault()
      go(found[at].href)
    } else if (event.key === 'Escape') onDone?.()
  }
  return (
    <div ref={root} className="sd-search">
      <Search size={19} strokeWidth={1.8} aria-hidden="true" />
      <input
        type="search"
        role="combobox"
        aria-label={w('Search')}
        aria-expanded={shown}
        aria-controls="sd-found"
        aria-activedescendant={shown && found[at] ? `sd-found-${at}` : undefined}
        autoComplete="off"
        autoFocus={onDone !== undefined}
        placeholder={w('Search trips, bookings, messages…')}
        value={text}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          setText(event.target.value)
          setAt(0)
          setOpen(true)
        }}
        onKeyDown={onKeyDown}
      />
      {shown && (
        <ul id="sd-found" role="listbox" aria-label={w('Search')} className="sd-layer sd-found">
          {found.length === 0 && <li className="sd-quiet">{w('Nothing found for “{q}”.', { q: text.trim() })}</li>}
          {found.map(({ key, href, Icon, title, note }, index) => (
            <li key={key} id={`sd-found-${index}`} role="option" aria-selected={index === at} onPointerEnter={() => setAt(index)} onClick={() => go(href)}>
              <Icon size={18} aria-hidden="true" />
              <span className="sd-two"><b>{title}</b>{note && <small>{note}</small>}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function AccountMenu() {
  const w = useW()
  const router = useRouter()
  const { user } = useMe()
  const { open, setOpen, root } = usePop<HTMLDivElement>()
  return (
    <div ref={root} className="sd-pop">
      <button type="button" className="sd-me" aria-haspopup="menu" aria-expanded={open} aria-label={user.name} onClick={() => setOpen(!open)}>
        <span className="sd-face">{(user.name.trim()[0] || 'S').toUpperCase()}</span>
        <span className="sd-two"><b>{user.name}</b><small>{user.email}</small></span>
      </button>
      {open && (
        <div role="menu" className="sd-layer sd-menu sd-menu--me">
          <Link role="menuitem" href="/me/account" onClick={() => setOpen(false)}><Settings size={17} aria-hidden="true" />{w('Settings')}</Link>
          <Link role="menuitem" href="/"><Globe2 size={17} aria-hidden="true" />{w('Safar website')}</Link>
          <button role="menuitem" type="button" data-bad onClick={() => void leave(router)}><LogOut size={17} className="rtl:rotate-180" aria-hidden="true" />{w('Sign out')}</button>
        </div>
      )}
    </div>
  )
}

/** Phone and tablet: the menu slides in from the side. The browser keeps the focus inside it. */
function Drawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const w = useW()
  const router = useRouter()
  const { locale, locales, setLocale } = useDash()
  const { theme, toggleTheme } = useAdminTheme()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = ref.current
    if (!node) return
    if (open && !node.open) node.showModal()
    if (!open && node.open) node.close()
  }, [open])
  return (
    <dialog ref={ref} className="sd-drawer" aria-label={w('Dashboard')} onClose={onClose} onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div>
        <header>
          <HomeLink />
          <button type="button" className="sd-icon" aria-label={w('Close')} onClick={onClose}><X size={21} aria-hidden="true" /></button>
        </header>
        <SideMenu onGo={onClose} />
        <div className="sd-prefs">
          <div role="group" aria-label={w('Language')} className="sd-langs">
            {locales.map((code) => <button key={code} type="button" lang={code} aria-label={LOCALE_NAME[code]} aria-pressed={code === locale} onClick={() => setLocale(code)}>{LOCALE_SHORT[code]}</button>)}
          </div>
          <CurrencyList locale={locale} />
          <button type="button" role="switch" aria-checked={theme === 'dark'} className="sd-switch" onClick={toggleTheme}><Moon size={18} aria-hidden="true" /><span>{w('Dark mode')}</span><i aria-hidden="true" /></button>
          <button type="button" className="sd-switch" onClick={() => void leave(router)}><LogOut size={18} className="rtl:rotate-180" aria-hidden="true" /><span>{w('Sign out')}</span></button>
        </div>
      </div>
    </dialog>
  )
}

function Problem({ onRetry }: { onRetry: () => void }) {
  const w = useW()
  return (
    <div role="alert" className="sd-problem">
      <p><b>{w('We could not load your trips')}</b><span>{w('Check your connection and try again.')}</span></p>
      <button type="button" className="sd-soft" onClick={onRetry}>{w('Try again')}</button>
    </div>
  )
}

function Screen({ children }: { children: ReactNode }) {
  const w = useW()
  const path = usePathname() || ''
  const { failed, reload, toast, hush } = useMe()
  const [narrow, setNarrow] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const [searching, setSearching] = useState(false)
  useLayoutEffect(() => {
    try {
      setNarrow(window.localStorage.getItem(NARROW_KEY) === '1')
    } catch {
      // Storage can be blocked: the menu starts wide.
    }
  }, [])
  useEffect(() => setSearching(false), [path])
  // A page further down the menu pushes in from the end, one above it from the start.
  const place = NAV.findIndex((one) => one.href === activeFor(path)) + (path.startsWith('/me/plans') ? 0.5 : 0)
  const before = useRef(place)
  const way = place >= before.current ? 1 : -1
  useEffect(() => {
    before.current = place
  }, [place])
  const resize = () => {
    setNarrow(!narrow)
    try {
      window.localStorage.setItem(NARROW_KEY, narrow ? '0' : '1')
    } catch {
      // The width still changes for this visit.
    }
  }
  return (
    <div className="sd" data-narrow={narrow || undefined} data-full={path === '/me/new' || undefined}>
      <aside className="sd-bar">
        <header>
          <HomeLink />
          <button type="button" className="sd-icon" aria-label={w(narrow ? 'Make the menu wide' : 'Make the menu narrow')} aria-expanded={!narrow} onClick={resize}><PanelLeft size={18} strokeWidth={1.7} className="rtl:-scale-x-100" aria-hidden="true" /></button>
        </header>
        <SideMenu />
      </aside>
      <header className="sd-top">
        <button type="button" className="sd-icon sd-burger" aria-label={w('Open the menu')} aria-expanded={drawer} onClick={() => setDrawer(true)}><Menu size={22} aria-hidden="true" /></button>
        <span className="sd-top-logo"><HomeLink /></span>
        <SearchBox />
        <div className="sd-tools">
          <button type="button" className="sd-icon sd-find" aria-label={w('Search')} aria-expanded={searching} onClick={() => setSearching(!searching)}><Search size={21} strokeWidth={1.7} aria-hidden="true" /></button>
          <LanguageMenu /><span className="sd-wide"><CurrencyMenu /></span><span className="sd-wide"><ThemeToggle /></span>
          <NotesMenu />
          <MailLink />
          <AccountMenu />
        </div>
        {searching && <div className="sd-drop"><SearchBox onDone={() => setSearching(false)} /></div>}
      </header>
      <main className="sd-body">
        {failed && <Problem onRetry={() => void reload()} />}
        <div key={path} className="sd-page" style={{ '--way': way } as CSSProperties}>{children}</div>
      </main>
      <Drawer open={drawer} onClose={() => setDrawer(false)} />
      <div className="sd-toasts" aria-live="polite">
        {toast && (
          <div key={toast.id} className="sd-toast" data-bad={toast.bad || undefined}>
            {toast.href ? <Link href={toast.href} onClick={hush}>{toast.text}</Link> : <span>{toast.text}</span>}
            <button type="button" aria-label={w('Close')} onClick={hush}><X size={16} aria-hidden="true" /></button>
          </div>
        )}
      </div>
    </div>
  )
}

/** Signs the visitor in before anything shows, then hands the account to every page. */
function Gate({ children }: { children: ReactNode }) {
  const w = useW()
  const { dir } = useDash()
  const router = useRouter()
  const [user, setUser] = useState<UserDto | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  // The dashboard starts light; a saved choice wins.
  useLayoutEffect(() => {
    try {
      if (!window.localStorage.getItem(ADMIN_THEME_KEY)) document.documentElement.dataset.adminTheme = 'light'
    } catch {
      document.documentElement.dataset.adminTheme = 'light'
    }
  }, [])
  useEffect(() => {
    let gone = false
    setFailed(false)
    apiFetch<UserDto>(apiPath('/auth/me?role=traveller'))
      .then(async (me) => {
        if (gone) return
        // Another role goes to its own dashboard, never to an error page.
        if (me.role !== 'traveller') return router.replace(`${loginFor('traveller')}?next=${encodeURIComponent(window.location.pathname + window.location.search)}`)
        await loadPrefs(me.id)
        if (!gone) setUser(me)
      })
      .catch((caught) => {
        if (gone) return
        if (caught instanceof ApiError && caught.status === 401) router.replace(`${loginFor('traveller')}?next=${encodeURIComponent(window.location.pathname + window.location.search)}`)
        else setFailed(true)
      })
    return () => {
      gone = true
    }
  }, [attempt, router])
  useEffect(() => {
    const again = () => setAttempt((now) => now + 1)
    window.addEventListener(USER_CHANGED_EVENT, again)
    return () => window.removeEventListener(USER_CHANGED_EVENT, again)
  }, [])

  return (
    <div dir={dir} className="role-scope role-traveller min-h-screen bg-sneat-bg text-sneat-ink antialiased">
      {user ? (
        <MeProvider key={user.id} user={user}><Screen>{children}</Screen></MeProvider>
      ) : (
        <div className="sd sd-start" aria-busy={!failed}>
          {failed ? <div className="sd-empty" role="alert"><b>{w('We could not load your trips')}</b><p>{w('Check your connection and try again.')}</p><button type="button" className="sd-main" onClick={() => setAttempt(attempt + 1)}>{w('Try again')}</button></div> : <div className="sd-wait"><span /><span /><span /></div>}
        </div>
      )}
    </div>
  )
}

export function MeFrame({ children }: { children: ReactNode }) {
  return (
    <AdminThemeProvider>
      <DashLanguageProvider>
        <Gate>{children}</Gate>
      </DashLanguageProvider>
    </AdminThemeProvider>
  )
}
