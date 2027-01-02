'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { ArrowRight, Building2, Globe2, Inbox, Layers, LogOut, Menu, Moon, PanelLeft, Search, Settings, X } from 'lucide-react'
import { moduleOf, needsSetup, type PartnerModule, type Role, type UserDto } from '@safar/shared'
import { Logo } from '@/components/brand/logo'
import { ADMIN_THEME_KEY, AdminThemeProvider, useAdminTheme } from '@/components/admin/theme'
import { LanguageMenu, ThemeToggle } from '@/components/admin/topbar-tools'
import { CurrencyList } from '@/components/currency/currency-list'
import { CurrencyMenu } from '@/components/currency/currency-menu'
import { LOCALE_NAME, LOCALE_SHORT } from '@/components/landing/dictionary'
import { ApiError, apiFetch, apiPath } from '@/lib/api'
import { loadPrefs, USER_CHANGED_EVENT } from '@/lib/prefs'
import type { DashKey } from './dict'
import { DashLanguageProvider, useDash } from './i18n'
import { TYPE_ICON, TYPE_TONE, usePop } from './me/parts'
import { useW } from './me/words'
import { activeIn, navFor, type NavItem } from './modules/nav'
import { Onboarding } from './modules/onboarding'
import { KindSetup } from './modules/setup'
import { useClock, useLeft, useRowSpan } from './pro/parts'
import { nameOfRow, ProProvider, usePro, toCheck } from './pro/store'
import { loginFor } from './roles'
import './me/me.css'
import './me/hq.css'
import './pro/pro.css'

/** What the card in the menu asks for, in the words of his business. */
const PROMO: Record<PartnerModule, { text: string; go: string; href: string }> = {
  stay: { text: 'Every room you add can join a traveller’s plan.', go: 'Add a room', href: '/partner/services?new=1' },
  driver: { text: 'With your price per kilometre, any road can be yours.', go: 'My tariff', href: '/partner/tariff' },
  rental: { text: 'Every car you add can be rented from a traveller’s plan.', go: 'Add a car', href: '/partner/services?new=1' },
  activity: { text: 'Every activity you add can join a traveller’s plan.', go: 'Add an activity', href: '/partner/services?new=1' },
}
function useNav() {
  const w = useW()
  const { t } = useDash()
  const { profile } = usePro()
  const nav = useMemo(() => navFor(profile), [profile])
  return { nav, named: (one: NavItem) => (one.key ? t(one.key) : w(one.label!)), promo: PROMO[profile ? moduleOf(profile) : 'stay'] }
}
const NARROW_KEY = 'safar-pro-narrow'

async function leave(router: ReturnType<typeof useRouter>) {
  // The visitor still leaves the panel when the request fails.
  await apiFetch(apiPath('/auth/logout?role=partner'), { method: 'POST' }).catch(() => undefined)
  router.replace(loginFor('partner'))
  router.refresh()
}

function HomeLink() {
  return (
    <Link href="/partner" className="sd-logo" aria-label="Safar">
      <Logo label="" />
    </Link>
  )
}

function SideMenu({ onGo }: { onGo?: () => void }) {
  const w = useW()
  const { t } = useDash()
  const { nav, named, promo } = useNav()
  const active = activeIn(nav, usePathname() || '')
  const { waiting, reviews, outside } = usePro()
  const counts: Record<string, number> = { '/partner/channels': outside.filter(toCheck).length, '/partner/inbox': waiting.length, '/partner/reviews': (reviews ?? []).filter((one) => !one.reply).length }
  return (
    <>
      <nav aria-label={t('partner.workspace')} className="sd-nav">
        {active && <span className="sd-lens" aria-hidden="true" style={{ '--at': nav.findIndex((one) => one.href === active) } as CSSProperties} />}
        {nav.map((one) => (
          <Link key={one.href} href={one.href} onClick={onGo} aria-current={active === one.href ? 'page' : undefined} title={named(one)}>
            <one.Icon size={19} strokeWidth={1.7} aria-hidden="true" />
            <span>{named(one)}</span>
            {counts[one.href] ? <i>{counts[one.href]! > 99 ? '99+' : counts[one.href]}</i> : null}
          </Link>
        ))}
      </nav>
      <div className="sd-promo">
        <Layers size={24} strokeWidth={1.6} aria-hidden="true" />
        <b>{w('Be part of more trips')}</b>
        <p>{w(promo.text)}</p>
        <Link href={promo.href} onClick={onGo} aria-label={w(promo.go)}>
          <span>{w(promo.go)}</span>
          <ArrowRight size={16} className="rtl:rotate-180" aria-hidden="true" />
        </Link>
      </div>
    </>
  )
}

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Searches what the page already holds: requests, services and the menu itself. */
function SearchBox({ onDone }: { onDone?: () => void }) {
  const w = useW()
  const { t } = useDash()
  const router = useRouter()
  const { rows, services, cityName } = usePro()
  const { nav, named } = useNav()
  const span = useRowSpan()
  const { open, setOpen, root } = usePop<HTMLDivElement>()
  const [text, setText] = useState('')
  const [at, setAt] = useState(0)
  const query = plain(text.trim())
  const found = useMemo(() => {
    if (query.length < 2) return []
    const has = (...parts: (string | null | undefined)[]) => plain(parts.filter(Boolean).join(' ')).includes(query)
    return [
      ...nav.filter((one) => has(named(one))).map((one) => ({ key: one.href, href: one.href, Icon: one.Icon, title: named(one), note: '' })),
      ...(rows ?? [])
        .filter((row) => has(row.plan.travellerName, nameOfRow(row), row.plan.city, cityName(row.plan.city)))
        .slice(0, 6)
        .map((row) => ({ key: row.item.id, href: `/partner/inbox?item=${row.item.id}`, Icon: TYPE_ICON[row.service.type], title: `${row.plan.travellerName} · ${nameOfRow(row)}`, note: span(row) })),
      ...(services ?? [])
        .filter((one) => has(one.title, one.city, cityName(one.city), one.location))
        .slice(0, 6)
        .map((one) => ({ key: one.id, href: `/partner/services?edit=${one.id}`, Icon: Layers, title: one.title, note: cityName(one.city) })),
    ]
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `span` only changes with the language, as `t` does
  }, [query, rows, services, cityName, nav, t])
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
        placeholder={w('Search requests, travellers, services…')}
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

/** What still needs his answer, one tap away on every page. */
function WaitingMenu() {
  const w = useW()
  const { t } = useDash()
  const { waiting } = usePro()
  const { open, setOpen, root } = usePop<HTMLDivElement>()
  const left = useLeft()
  const now = useClock()
  return (
    <div ref={root} className="sd-pop">
      <button type="button" className="sd-icon" aria-label={`${w('Requests to answer')} (${waiting.length})`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Inbox size={21} strokeWidth={1.7} aria-hidden="true" />
        {waiting.length > 0 && <i className="sd-dot">{waiting.length > 9 ? '9+' : waiting.length}</i>}
      </button>
      {open && (
        <div className="sd-layer sd-layer--wide">
          <header><b>{w('Requests to answer')}</b></header>
          {waiting.length === 0 ? (
            <p className="sd-quiet">{w('Every request has its answer.')}</p>
          ) : (
            <ul className="sd-notes">
              {waiting.slice(0, 6).map((row) => {
                const Icon = TYPE_ICON[row.service.type]
                return (
                  <li key={row.item.id}>
                    <Link href={`/partner/inbox?status=sent&item=${row.item.id}`} className="sd-note" onClick={() => setOpen(false)}>
                      <span className="sd-chip" data-tone={TYPE_TONE[row.service.type]}><Icon size={17} aria-hidden="true" /></span>
                      <span className="sd-two"><b>{nameOfRow(row)}</b><span>{row.plan.travellerName}</span><small>{left(row, now)?.text}</small></span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
          <Link href="/partner/inbox" className="sd-layer-foot" onClick={() => setOpen(false)}>{t('partner.openInbox')}</Link>
        </div>
      )}
    </div>
  )
}

function AccountMenu() {
  const w = useW()
  const { t } = useDash()
  const router = useRouter()
  const { user, profile } = usePro()
  const { open, setOpen, root } = usePop<HTMLDivElement>()
  return (
    <div ref={root} className="sd-pop">
      <button type="button" className="sd-me" aria-haspopup="menu" aria-expanded={open} aria-label={user.name} onClick={() => setOpen(!open)}>
        <span className="sd-face">{((profile?.name ?? user.name).trim()[0] || 'S').toUpperCase()}</span>
        <span className="sd-two"><b>{profile?.name ?? user.name}</b><small>{profile ? user.name : user.email}</small></span>
      </button>
      {open && (
        <div role="menu" className="sd-layer sd-menu">
          <Link role="menuitem" href="/partner/profile" onClick={() => setOpen(false)}><Building2 size={17} aria-hidden="true" />{t('nav.profile')}</Link>
          <Link role="menuitem" href="/partner/account" onClick={() => setOpen(false)}><Settings size={17} aria-hidden="true" />{t('nav.account')}</Link>
          <Link role="menuitem" href="/"><Globe2 size={17} aria-hidden="true" />{w('Safar website')}</Link>
          <button role="menuitem" type="button" data-bad onClick={() => void leave(router)}><LogOut size={17} className="rtl:rotate-180" aria-hidden="true" />{t('common.signOut')}</button>
        </div>
      )}
    </div>
  )
}

/** Phone and tablet: the menu slides in from the side. The browser keeps the focus inside it. */
function Drawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const w = useW()
  const router = useRouter()
  const { t, locale, locales, setLocale } = useDash()
  const { theme, toggleTheme } = useAdminTheme()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = ref.current
    if (!node) return
    if (open && !node.open) node.showModal()
    if (!open && node.open) node.close()
  }, [open])
  return (
    <dialog ref={ref} className="sd-drawer" aria-label={t('partner.workspace')} onClose={onClose} onClick={(event) => event.target === event.currentTarget && onClose()}>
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
          <button type="button" className="sd-switch" onClick={() => void leave(router)}><LogOut size={18} className="rtl:rotate-180" aria-hidden="true" /><span>{t('common.signOut')}</span></button>
        </div>
      </div>
    </dialog>
  )
}

function Screen({ children }: { children: ReactNode }) {
  const w = useW()
  const { t } = useDash()
  const path = usePathname() || ''
  const router = useRouter()
  const { failed, missing, profile, reload, toast, hush } = usePro()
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
  const { nav } = useNav()
  const place = nav.findIndex((one) => one.href === activeIn(nav, path))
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
  const toasts = (
    <div className="sd-toasts" aria-live="polite">
      {toast && (
        <div key={toast.id} className="sd-toast" data-bad={toast.bad || undefined}>
          {toast.href ? <Link href={toast.href} onClick={hush}>{toast.text}</Link> : <span>{toast.text}</span>}
          <button type="button" aria-label={w('Close')} onClick={hush}><X size={16} aria-hidden="true" /></button>
        </div>
      )}
    </div>
  )
  if (profile?.kind && needsSetup(profile)) {
    return (
      <div className="sd sd--pro ob-frame">
        <header className="ob-top">
          <HomeLink />
          <div className="sd-tools">
            <LanguageMenu />
            <ThemeToggle />
            <button type="button" className="sd-icon" aria-label={t('common.signOut')} title={t('common.signOut')} onClick={() => void leave(router)}><LogOut size={19} className="rtl:rotate-180" aria-hidden="true" /></button>
          </div>
        </header>
        <main><Onboarding key={profile.kind} profile={profile} kind={profile.kind} /></main>
        {toasts}
      </div>
    )
  }
  return (
    <div className="sd sd--pro" data-narrow={narrow || undefined}>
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
          <WaitingMenu />
          <AccountMenu />
        </div>
        {searching && <div className="sd-drop"><SearchBox onDone={() => setSearching(false)} /></div>}
      </header>
      <main className="sd-body">
        {failed && (
          <div role="alert" className="sd-problem">
            <p><b>{t('common.errorTitle')}</b><span>{t('common.connectionError')}</span></p>
            <button type="button" className="sd-soft" onClick={() => void reload()}>{t('common.retry')}</button>
          </div>
        )}
        {(missing || profile?.active === false) && (
          <p role="status" className="pro-note pro-note--page" data-tone="peach">
            {missing ? w('Fill in your business details to start receiving requests.') : w('Safar is checking your business. Your services appear in trips once it is approved.')}
          </p>
        )}
        <KindSetup onLeave={() => void leave(router)} />
        {/* No page before that answer: each kind of business has its own. */}
        <div key={path} className="sd-page" style={{ '--way': way } as CSSProperties}>{profile && !profile.kind ? null : children}</div>
      </main>
      <Drawer open={drawer} onClose={() => setDrawer(false)} />
      {toasts}
    </div>
  )
}

const PanelUserContext = createContext<UserDto | null>(null)

/** Signs the partner in before anything shows, then hands the account to every page. */
function Gate({ children }: { children: ReactNode }) {
  const { t, dir } = useDash()
  const router = useRouter()
  const path = usePathname() || ''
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
    apiFetch<UserDto>(apiPath('/auth/me?role=partner'))
      .then(async (me) => {
        if (gone) return
        // Signed in as someone else: this side asks for its own account.
        if (me.role !== 'partner') return router.replace(`${loginFor('partner')}?next=${encodeURIComponent(window.location.pathname + window.location.search)}`)
        await loadPrefs(me.id)
        if (!gone) setUser(me)
      })
      .catch((caught) => {
        if (gone) return
        if (caught instanceof ApiError && caught.status === 401) router.replace(`${loginFor('partner')}?next=${encodeURIComponent(window.location.pathname + window.location.search)}`)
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

  // A new partner has no business yet: that form comes before everything else.
  const needsProfile = user !== null && !user.partnerId && !['/partner/profile', '/partner/account'].includes(path)
  useEffect(() => {
    if (needsProfile) router.replace('/partner/profile')
  }, [needsProfile, router])

  return (
    <div dir={dir} className="role-scope role-partner min-h-screen bg-sneat-bg text-sneat-ink antialiased">
      {user ? (
        <ProProvider key={user.id} user={user}>
          <Screen>{needsProfile ? null : <PanelUserContext.Provider value={user}>{children}</PanelUserContext.Provider>}</Screen>
        </ProProvider>
      ) : (
        <div className="sd sd--pro sd-start" aria-busy={!failed}>
          {failed ? (
            <div className="sd-empty" role="alert">
              <b>{t('common.errorTitle')}</b>
              <p>{t('common.connectionError')}</p>
              <button type="button" className="sd-main" onClick={() => setAttempt(attempt + 1)}>{t('common.retry')}</button>
            </div>
          ) : (
            <div className="sd-wait"><span /><span /><span /></div>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * The partner's dashboard: the frame and parts of the traveller's one (me/me.css) in Majorelle blue
 * (pro/pro.css, .role-partner in globals.css). The menu and the bars stay mounted while pages change.
 */
export function PanelFrame({ children }: { role: 'partner'; children: ReactNode }) {
  return (
    <AdminThemeProvider>
      <DashLanguageProvider>
        <Gate>{children}</Gate>
      </DashLanguageProvider>
    </AdminThemeProvider>
  )
}

/** Hands the signed-in user to a page inside PanelFrame; adds the frame when a page is used without it. */
export function DashShell({ children }: { allowed: Role[]; section: DashKey; children: (user: UserDto) => ReactNode }) {
  const user = useContext(PanelUserContext)
  if (user) return <>{children(user)}</>
  return (
    <PanelFrame role="partner">
      <PanelUserContext.Consumer>{(value) => (value ? children(value) : null)}</PanelUserContext.Consumer>
    </PanelFrame>
  )
}
