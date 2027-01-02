'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, Globe2, LogOut, Menu, Moon, Settings, X } from 'lucide-react'
import type { AdminDeskDto, UserDto } from '@safar/shared'
import { Logo } from '@/components/brand/logo'
import { DashLanguageProvider, useDash } from '@/components/dash/i18n'
import { usePop } from '@/components/dash/me/parts'
import { loginFor } from '@/components/dash/roles'
import { LOCALE_NAME, LOCALE_SHORT } from '@/components/landing/dictionary'
import { ApiError, apiFetch, apiPath } from '@/lib/api'
import { loadPrefs, USER_CHANGED_EVENT } from '@/lib/prefs'
import { cn } from '@/lib/utils'
import { Dialog, Failed, HubContext, useLoad, Wait, type Question } from './kit'
import { BackToTop, useAdminReveal, useAdminRipple, useScrollChrome } from './motion'
import { NAV, pageOf, type NavCount, type NavPage } from './nav'
import { NotificationsMenu } from './notifications-menu'
import { ADMIN_THEME_KEY, AdminThemeProvider, useAdminTheme } from './theme'
import { AdminTopTools } from './topbar-tools'
import { useWhatsappUnread, WhatsappNotifier } from './whatsapp-live'
import { useA } from './words'
import '../dash/me/me.css'
import '../dash/me/hq.css'
import '../dash/pro/pro.css'
import './admin.css'

const SCOPE = 'role-scope role-admin sd sd--pro sd--hq'
type Counts = Record<NavCount, number>

const Count = ({ value }: { value: number }) => (value > 0 ? <i className="ad-n">{value > 99 ? '99+' : value}</i> : null)

function PageLink({ page, on, counts, menu, onGo }: { page: NavPage; on: boolean; counts: Counts; menu?: boolean; onGo: () => void }) {
  const a = useA()
  return (
    <Link href={page.href} role={menu ? 'menuitem' : undefined} className="adm-link" aria-current={on ? 'page' : undefined} onClick={onGo}>
      <span className="sd-chip" data-tone={page.tone}><page.Icon size={18} aria-hidden="true" /></span>
      <span className="sd-two"><b>{a(page.label)}</b><small>{a(page.note)}</small></span>
      {page.count && <Count value={counts[page.count]} />}
    </Link>
  )
}

/** A name of the navbar with its pages under it. Opens on a tap, on Enter, or under the mouse. */
function Drop({ group, active, counts }: { group: (typeof NAV)[number]; active: NavPage | null; counts: Counts }) {
  const a = useA()
  const { open, setOpen, root } = usePop<HTMLDivElement>()
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const hover = (next: boolean) => (event: { pointerType: string }) => {
    if (event.pointerType !== 'mouse') return
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setOpen(next), next ? 60 : 200)
  }
  const waiting = group.pages.reduce((sum, page) => sum + (page.count ? counts[page.count] : 0), 0)
  return (
    <div ref={root} className="ad-drop" onPointerEnter={hover(true)} onPointerLeave={hover(false)}>
      <button type="button" className="ad-tab" data-on={active && group.pages.includes(active) ? '' : undefined} aria-haspopup="menu" aria-expanded={open} onClick={() => { window.clearTimeout(timer.current); setOpen(!open) }}>
        {a(group.label)}
        <Count value={waiting} />
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" aria-label={a(group.label)} className="ad-menu">
          {group.pages.map((page) => <PageLink key={page.href} page={page} on={page === active} counts={counts} menu onGo={() => setOpen(false)} />)}
        </div>
      )}
    </div>
  )
}

/** The lens under the open page. It runs to the next one. */
function NavLens({ at }: { at: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const lens = ref.current
    const row = lens?.parentElement
    if (!lens || !row) return
    const place = () => {
      const on = row.querySelector<HTMLElement>('[data-on]')
      lens.style.opacity = on ? '1' : '0'
      if (!on) return
      const box = on.getBoundingClientRect()
      lens.style.width = `${on.offsetWidth}px`
      lens.style.translate = `${box.left - row.getBoundingClientRect().left}px 0`
    }
    place()
    const watch = new ResizeObserver(place)
    for (const child of row.children) if (child !== lens) watch.observe(child)
    const frame = requestAnimationFrame(() => (lens.dataset.ready = ''))
    return () => {
      cancelAnimationFrame(frame)
      watch.disconnect()
    }
  }, [at])
  return <span ref={ref} className="sd-lens-run" aria-hidden="true" />
}

function AccountMenu({ user, onLeave }: { user: UserDto; onLeave: () => void }) {
  const a = useA()
  const { t } = useDash()
  const { open, setOpen, root } = usePop<HTMLDivElement>()
  return (
    <div ref={root} className="sd-pop adm-wide">
      <button type="button" className="sd-icon" aria-haspopup="menu" aria-expanded={open} aria-label={user.name} onClick={() => setOpen(!open)}>
        <span className="sd-face">{(user.name.trim()[0] || 'A').toUpperCase()}</span>
      </button>
      {open && (
        <div role="menu" className="sd-layer sd-menu">
          <Link role="menuitem" href="/admin/account" onClick={() => setOpen(false)}><Settings size={17} aria-hidden="true" />{t('nav.account')}</Link>
          <a role="menuitem" href="/" target="_blank" rel="noreferrer" onClick={() => setOpen(false)}><Globe2 size={17} aria-hidden="true" />{a('View website')}</a>
          <button role="menuitem" type="button" data-bad onClick={onLeave}><LogOut size={17} className="rtl:rotate-180" aria-hidden="true" />{t('common.signOut')}</button>
        </div>
      )}
    </div>
  )
}

/** Phone and tablet: every page of the menu, sliding in from the side. */
function Drawer({ open, active, counts, onClose, onLeave }: { open: boolean; active: NavPage | null; counts: Counts; onClose: () => void; onLeave: () => void }) {
  const a = useA()
  const { t, locale, locales, setLocale } = useDash()
  const { theme, toggleTheme } = useAdminTheme()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = ref.current
    if (open && !node?.open) node?.showModal()
    if (!open && node?.open) node.close()
  }, [open])
  return (
    <dialog ref={ref} className="sd-drawer" aria-label={t('admin.navLabel')} onClose={onClose} onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div>
        <header>
          <Link href="/admin" className="ad-logo" aria-label="Safar" onClick={onClose}><Logo label="" /></Link>
          <button type="button" className="sd-icon" aria-label={t('common.close')} onClick={onClose}><X size={21} aria-hidden="true" /></button>
        </header>
        <nav aria-label={t('admin.navLabel')}>
          {NAV.map((group) => (
            <div key={group.label} className="adm-group">
              {group.pages.length > 1 && <p>{a(group.label)}</p>}
              {group.pages.map((page) => <PageLink key={page.href} page={page} on={page === active} counts={counts} onGo={onClose} />)}
            </div>
          ))}
        </nav>
        <div className="sd-prefs">
          <div role="group" aria-label={t('common.language')} className="sd-langs">
            {locales.map((code) => <button key={code} type="button" lang={code} aria-label={LOCALE_NAME[code]} aria-pressed={code === locale} onClick={() => setLocale(code)}>{LOCALE_SHORT[code]}</button>)}
          </div>
          <button type="button" role="switch" aria-checked={theme === 'dark'} className="sd-switch" onClick={toggleTheme}><Moon size={18} aria-hidden="true" /><span>{a('Dark mode')}</span><i aria-hidden="true" /></button>
          <Link href="/admin/account" className="sd-switch" onClick={onClose}><Settings size={18} aria-hidden="true" /><span>{t('nav.account')}</span></Link>
          <button type="button" className="sd-switch" onClick={onLeave}><LogOut size={18} className="rtl:rotate-180" aria-hidden="true" /><span>{t('common.signOut')}</span></button>
        </div>
      </div>
    </dialog>
  )
}

/** The signed-in admin, given by the frame to the pages inside it. */
const AdminUserContext = createContext<UserDto | null>(null)

/** The navbar, what every page shares, and the page itself. */
function Desk({ user, children }: { user: UserDto; children: ReactNode }) {
  const { t, dir } = useDash()
  const router = useRouter()
  const path = usePathname() || ''
  const mainRef = useRef<HTMLElement | null>(null)
  const [drawer, setDrawer] = useState(false)
  const [toast, setToast] = useState<{ id: number; text: string; bad: boolean } | null>(null)
  const [asked, setAsked] = useState<(Question & { answer: (yes: boolean) => void }) | null>(null)
  const { data: desk, load } = useLoad<AdminDeskDto>('/admin/desk', 30_000)
  const inbox = useWhatsappUnread()
  useAdminRipple()
  useAdminReveal(mainRef, path)

  const active = pageOf(path)
  const counts: Counts = {
    trips: desk?.todo.toSend ?? 0,
    messages: desk?.todo.unanswered ?? 0,
    partners: desk?.todo.partners ?? 0,
    queue: desk?.todo.failed ?? 0,
    inbox,
  }
  const say = useCallback((text: string, bad = false) => setToast({ id: Date.now(), text, bad }), [])
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), toast.bad ? 9000 : 4500)
    return () => window.clearTimeout(timer)
  }, [toast])
  const ask = useCallback((question: Question) => new Promise<boolean>((resolve) => setAsked({ ...question, answer: resolve })), [])
  const answer = (yes: boolean) => {
    asked?.answer(yes)
    setAsked(null)
  }
  const hub = useMemo(() => ({ desk, refresh: () => void load(true), say, ask }), [desk, load, say, ask])

  async function leave() {
    // The visitor still leaves the panel when the request fails.
    await apiFetch(apiPath('/auth/logout?role=admin'), { method: 'POST' }).catch(() => undefined)
    router.replace(loginFor('admin'))
    router.refresh()
  }

  return (
    <HubContext.Provider value={hub}>
      <div dir={dir} className={cn(SCOPE, 'bg-sneat-bg antialiased')}>
        <header className="adm-top">
          <div className="adm-bar">
            <button type="button" className="sd-icon ad-burger" aria-label={t('common.menu')} aria-expanded={drawer} onClick={() => setDrawer(true)}><Menu size={22} aria-hidden="true" /></button>
            <Link href="/admin" className="ad-logo" aria-label="Safar"><Logo label="" /><em>Admin</em></Link>
            <nav className="ad-nav" aria-label={t('admin.navLabel')}>
              <NavLens at={`${path}${dir}`} />
              {NAV.map((group) => (group.pages.length > 1 ? <Drop key={group.label} group={group} active={active} counts={counts} /> : <Tab key={group.label} page={group.pages[0]!} on={group.pages[0] === active} />))}
            </nav>
            <div className="ad-tools">
              <AdminTopTools />
              <NotificationsMenu />
              <AccountMenu user={user} onLeave={() => void leave()} />
            </div>
          </div>
        </header>
        <Drawer open={drawer} active={active} counts={counts} onClose={() => setDrawer(false)} onLeave={() => void leave()} />

        <main ref={mainRef} className="adm-body">
          <div key={path} className="sd-page">
            <AdminUserContext.Provider value={user}>{children}</AdminUserContext.Provider>
          </div>
        </main>

        <ToTop />
        <WhatsappNotifier />
        {asked && (
          <Dialog small title={asked.title} body={asked.body} onClose={() => answer(false)}>
            <div className="ad-form">
              <footer>
                <button type="button" className="sd-soft" onClick={() => answer(false)}>{t('common.cancel')}</button>
                <button type="button" className={cn('sd-main', asked.bad && 'pro-bad')} onClick={() => answer(true)}>{asked.yes}</button>
              </footer>
            </div>
          </Dialog>
        )}
        <div className="sd-toasts" aria-live="polite">
          {toast && (
            <div key={toast.id} className="sd-toast" data-bad={toast.bad || undefined}>
              <span>{toast.text}</span>
              <button type="button" aria-label={t('common.close')} onClick={() => setToast(null)}><X size={16} aria-hidden="true" /></button>
            </div>
          )}
        </div>
      </div>
    </HubContext.Provider>
  )
}

/** On its own, so scrolling redraws nothing else. */
function ToTop() {
  const { t } = useDash()
  const { progress } = useScrollChrome()
  return <BackToTop visible={progress > 0.15} label={t('admin.backToTop')} />
}

function Tab({ page, on }: { page: NavPage; on: boolean }) {
  const a = useA()
  return <Link href={page.href} className="ad-tab" data-on={on ? '' : undefined} aria-current={on ? 'page' : undefined}>{a(page.label)}</Link>
}

/** Signs the admin in before anything shows. Partners and travellers are asked for an admin account. */
function Gate({ children }: { children: ReactNode }) {
  const { dir } = useDash()
  const router = useRouter()
  const path = usePathname() || ''
  const [user, setUser] = useState<UserDto | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let gone = false
    setFailed(false)
    const login = () => router.replace(`${loginFor('admin')}?next=${encodeURIComponent(path || '/admin')}`)
    apiFetch<UserDto>(apiPath('/auth/me?role=admin'))
      .then(async (me) => {
        if (gone) return
        if (me.role !== 'admin') return login()
        await loadPrefs(me.id)
        if (!gone) setUser(me)
      })
      .catch((error) => {
        if (gone) return
        if (error instanceof ApiError && error.status === 401) login()
        else setFailed(true)
      })
    return () => {
      gone = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- checked once, not on every page
  }, [attempt, router])
  useEffect(() => {
    const again = () => setAttempt((value) => value + 1)
    window.addEventListener(USER_CHANGED_EVENT, again)
    return () => window.removeEventListener(USER_CHANGED_EVENT, again)
  }, [])

  if (user) return <Desk user={user}>{children}</Desk>
  return (
    <div dir={dir} className={cn(SCOPE, 'sd-start bg-sneat-bg')}>
      {failed ? <Failed onRetry={() => setAttempt((value) => value + 1)} /> : <Wait rows={3} />}
    </div>
  )
}

/** The panel starts light, like the other dashboards; a saved choice wins. */
function LightFirst({ children }: { children: ReactNode }) {
  useLayoutEffect(() => {
    try {
      if (!window.localStorage.getItem(ADMIN_THEME_KEY)) document.documentElement.dataset.adminTheme = 'light'
    } catch {
      document.documentElement.dataset.adminTheme = 'light'
    }
  }, [])
  return children
}

export function AdminFrame({ children }: { children: ReactNode }) {
  return (
    <LightFirst>
      <AdminThemeProvider>
        <DashLanguageProvider>
          <Gate>{children}</Gate>
        </DashLanguageProvider>
      </AdminThemeProvider>
    </LightFirst>
  )
}

/** Gives a page the signed-in admin. The frame around it comes from the layout. */
export function AdminShell({ children }: { children: (user: UserDto) => ReactNode }) {
  const user = useContext(AdminUserContext)
  return user ? <>{children(user)}</> : null
}
