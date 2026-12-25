'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react'
import type { DashKey } from '@/components/dash/dict'
import { useDash } from '@/components/dash/i18n'
import { LOCALE_NAME, LOCALE_SHORT, type Locale } from '@/components/landing/dictionary'
import { apiFetch, apiPath } from '@/lib/api'
import { cn } from '@/lib/utils'
import { IconArrowEnter, IconCheck, IconFile, IconGlobe, IconGrid, IconLayers, IconMoon, IconSearch, IconSun, IconUsers, IconX } from './icons'
import { TOP_ICON } from './styles'
import { PAGES } from './nav'
import { useA } from './words'
import { useAdminTheme } from './theme'
import type { AdminPartner, AdminPlan, AdminService } from './types'

/**
 * The three tools in the admin top bar:
 *  - globe: language dropdown (EN / FR / AR, Arabic switches the page to RTL)
 *  - moon / sun: dark <-> light colour mode
 *  - search: centred search dialog over plans, partners, services and pages
 */

/* ------------------------------------------------------------------ */
/* Language dropdown                                                   */
/* ------------------------------------------------------------------ */

export function LanguageMenu() {
  const { locale, locales, setLocale, t } = useDash()
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([])
  const menuId = useId()

  const close = useCallback((refocus = false) => {
    setOpen(false)
    if (refocus) buttonRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  useEffect(() => {
    if (!open) return
    const index = Math.max(0, locales.indexOf(locale))
    itemRefs.current[index]?.focus()
  }, [open, locale, locales])

  function onMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      close(true)
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Home' && event.key !== 'End') return
    event.preventDefault()
    const current = itemRefs.current.findIndex((item) => item === document.activeElement)
    let next = current < 0 ? 0 : current
    if (event.key === 'ArrowDown') next = (next + 1) % locales.length
    else if (event.key === 'ArrowUp') next = (next - 1 + locales.length) % locales.length
    else if (event.key === 'Home') next = 0
    else next = locales.length - 1
    itemRefs.current[next]?.focus()
  }

  function choose(next: Locale) {
    setLocale(next)
    close(true)
  }

  return (
    <div ref={wrapRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={`${t('admin.top.language')} — ${t('admin.top.languageCurrent', { language: LOCALE_NAME[locale] })}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        className={cn(TOP_ICON, open && 'bg-sneat-hover text-sneat-ink')}
      >
        <IconGlobe className="h-[19px] w-[19px]" />
      </button>
      {/* Beside the button, which cuts off whatever leaves its circle */}
      <span
        dir="ltr"
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0.5 end-0 rounded-full bg-sneat-teal px-1 text-[9px] font-bold leading-[14px] text-white ring-2 ring-sneat-card"
      >
        {LOCALE_SHORT[locale]}
      </span>

      {open ? (
        <div
          id={menuId}
          role="menu"
          aria-label={t('common.language')}
          onKeyDown={onMenuKeyDown}
          className="absolute end-0 top-full z-50 mt-2 w-56 overflow-hidden rounded-lg border border-sneat-line bg-sneat-card p-1.5 shadow-[0_10px_30px_0_var(--admin-top-shadow)]"
        >
          <p className="px-2.5 pb-1.5 pt-1 text-[11.5px] font-semibold text-sneat-faint">
            {t('common.language')}
          </p>
          {locales.map((code, index) => {
            const active = code === locale
            return (
              <button
                key={code}
                ref={(node) => {
                  itemRefs.current[index] = node
                }}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                lang={code}
                dir={code === 'ar' ? 'rtl' : 'ltr'}
                onClick={() => choose(code)}
                className={cn(
                  'flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-2 text-sm transition-colors focus-visible:outline-none',
                  active ? 'bg-sneat-teal/15 font-medium text-sneat-teal' : 'text-sneat-ink hover:bg-sneat-hover focus-visible:bg-sneat-hover',
                )}
              >
                <span className="flex items-center gap-2.5">
                  <span
                    dir="ltr"
                    className={cn(
                      'inline-flex h-6 w-8 items-center justify-center rounded text-[11.5px] font-bold tracking-wide',
                      active ? 'bg-sneat-teal text-white' : 'bg-sneat-tint text-sneat-muted',
                    )}
                  >
                    {LOCALE_SHORT[code]}
                  </span>
                  {LOCALE_NAME[code]}
                </span>
                {active ? <IconCheck className="h-4 w-4 shrink-0" /> : null}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Theme toggle                                                        */
/* ------------------------------------------------------------------ */

export function ThemeToggle() {
  const { theme, toggleTheme } = useAdminTheme()
  const { t } = useDash()
  const label = theme === 'dark' ? t('admin.top.themeToLight') : t('admin.top.themeToDark')

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      aria-pressed={theme === 'light'}
      className={TOP_ICON}
    >
      {theme === 'dark' ? <IconMoon className="h-[19px] w-[19px]" /> : <IconSun className="h-[19px] w-[19px]" />}
    </button>
  )
}

/* ------------------------------------------------------------------ */
/* Search dialog                                                       */
/* ------------------------------------------------------------------ */

type SearchResult = {
  key: string
  kind: 'plan' | 'partner' | 'service' | 'page'
  title: string
  meta?: string
  href: string
}

type SearchGroup = { label: string; items: SearchResult[] }

/** Simple highlight of the matched text inside a result title. */
function Highlight({ text, query }: { text: string; query: string }) {
  const needle = query.trim().toLowerCase()
  if (!needle) return <>{text}</>
  const index = text.toLowerCase().indexOf(needle)
  if (index < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, index)}
      <mark className="rounded-sm bg-sneat-teal px-0.5 font-semibold text-white">{text.slice(index, index + needle.length)}</mark>
      {text.slice(index + needle.length)}
    </>
  )
}

function matches(haystack: string, needle: string): boolean {
  const text = haystack.toLowerCase()
  // Every word typed must appear somewhere in the haystack.
  return needle.split(/\s+/).every((word) => text.includes(word))
}

const KIND_ICON: Record<SearchResult['kind'], (props: { className?: string }) => ReactNode> = {
  plan: IconFile,
  partner: IconUsers,
  service: IconLayers,
  page: IconGrid,
}

function SearchDialog({ onClose }: { onClose: () => void }) {
  const { t, money } = useDash()
  const a = useA()
  const router = useRouter()
  const panelRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listId = useId()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [plans, setPlans] = useState<AdminPlan[]>([])
  const [partners, setPartners] = useState<AdminPartner[]>([])
  const [services, setServices] = useState<AdminService[]>([])
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)

  // Close on Escape wherever focus is, and lock the page behind the dialog.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [onClose])

  // Return focus to the button that opened the dialog.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    inputRef.current?.focus()
    return () => {
      if (opener && typeof opener.focus === 'function') opener.focus()
    }
  }, [])

  // Load what can be searched once per opening.
  useEffect(() => {
    let cancelled = false
    Promise.all([
      apiFetch<AdminPlan[]>(apiPath('/admin/plans')),
      apiFetch<AdminPartner[]>(apiPath('/admin/partners')),
      apiFetch<AdminService[]>(apiPath('/admin/services')),
    ])
      .then(([planRows, partnerRows, serviceRows]) => {
        if (cancelled) return
        setPlans(planRows)
        setPartners(partnerRows)
        setServices(serviceRows)
        setLoaded(true)
      })
      .catch(() => {
        if (cancelled) return
        setFailed(true)
        setLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const pages = useMemo<SearchResult[]>(
    () => PAGES.map((page) => ({ key: `page:${page.href}`, kind: 'page', title: a(page.label), meta: a(page.note), href: page.href })),
    [a],
  )

  const groups = useMemo<SearchGroup[]>(() => {
    const needle = query.trim().toLowerCase()
    const collect = (items: SearchResult[]) =>
      needle ? items.filter((item) => matches(`${item.title} ${item.meta ?? ''}`, needle)) : items

    const planItems: SearchResult[] = plans.map(({ plan, totals }) => {
      const reference = `#${plan.id.slice(0, 8)}`
      return {
        key: `plan:${plan.id}`,
        kind: 'plan',
        title: `${plan.city} · ${plan.travellerName}`,
        meta: `${reference} · ${t('admin.top.planMeta', { city: plan.city, traveller: plan.travellerName, total: money(totals.totalCents) })} · ${t(`status.${plan.status}` as DashKey)}`,
        href: `/admin/plans/${plan.id}`,
      }
    })
    const partnerItems: SearchResult[] = partners.map((partner) => ({
      key: `partner:${partner.id}`,
      kind: 'partner',
      title: partner.name,
      meta: `${t('admin.top.partnerMeta', { type: t(`types.${partner.type}` as DashKey), city: partner.city })} · ${partner.whatsapp}`,
      href: `/admin/partners/${partner.id}`,
    }))
    const serviceItems: SearchResult[] = services.map((service) => ({
      key: `service:${service.id}`,
      kind: 'service',
      title: service.title,
      meta: t('admin.top.serviceMeta', {
        type: t(`types.${service.type}` as DashKey),
        city: service.city,
        price: money(service.priceCents),
      }),
      href: `/admin/catalogue?q=${encodeURIComponent(service.title)}`,
    }))

    const all: SearchGroup[] = [
      { label: t('admin.top.group.pages'), items: collect(pages) },
      { label: t('admin.top.group.plans'), items: collect(planItems) },
      { label: t('admin.top.group.partners'), items: collect(partnerItems) },
      { label: t('admin.top.group.services'), items: collect(serviceItems) },
    ]
    return all.filter((group) => group.items.length > 0)
  }, [query, pages, plans, partners, services, t, money])

  const flat = useMemo(() => groups.flatMap((group) => group.items), [groups])
  const indexOf = useMemo(() => new Map(flat.map((item, index) => [item.key, index])), [flat])

  // Reset the highlighted row whenever the result list changes.
  useEffect(() => {
    setActive(0)
  }, [query, loaded])

  const activeKey = flat[Math.min(active, Math.max(flat.length - 1, 0))]?.key
  useEffect(() => {
    if (!activeKey) return
    document.getElementById(`${listId}-${activeKey}`)?.scrollIntoView({ block: 'nearest' })
  }, [activeKey, listId])

  const go = useCallback(
    (item: SearchResult) => {
      onClose()
      router.push(item.href)
    },
    [onClose, router],
  )

  function onInputKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (flat.length > 0) setActive((value) => (value + 1) % flat.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (flat.length > 0) setActive((value) => (value - 1 + flat.length) % flat.length)
    } else if (event.key === 'Home') {
      event.preventDefault()
      setActive(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      setActive(Math.max(flat.length - 1, 0))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const target = flat[Math.min(active, Math.max(flat.length - 1, 0))]
      if (target) go(target)
    } else if (event.key === 'Tab') {
      // Keep keyboard focus inside the dialog.
      event.preventDefault()
    }
  }

  const activeId = activeKey ? `${listId}-${activeKey}` : undefined
  const trimmed = query.trim()

  return (
    <div
      className="admin-fade fixed inset-0 z-[110] flex items-center justify-center overflow-y-auto bg-black/40 px-4 py-6 backdrop-blur-md"
      onMouseDown={(event) => {
        // A press on the backdrop (not inside the panel) closes the dialog; keep the browser
        // from moving focus to <body> first so focus still returns to the opener button.
        event.preventDefault()
        if (!panelRef.current?.contains(event.target as Node)) onClose()
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={t('admin.top.search')}
        className="w-full max-w-[640px] overflow-hidden rounded-lg bg-sneat-card shadow-[0_24px_60px_-12px_rgba(0,0,0,0.55)]"
      >
        {/* Search field */}
        <div className="flex items-center gap-3 border-b border-sneat-line px-5">
          <IconSearch className="h-5 w-5 shrink-0 text-sneat-muted" />
          <input
            ref={inputRef}
            type="search"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={activeId}
            aria-autocomplete="list"
            aria-label={t('admin.top.searchPlaceholder')}
            autoComplete="off"
            spellCheck={false}
            placeholder={a('Search [CTRL + K]')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onInputKeyDown}
            className="h-14 min-w-0 flex-1 bg-transparent text-base text-sneat-ink outline-none placeholder:text-sneat-faint [&::-webkit-search-cancel-button]:hidden"
          />
          <span className="hidden text-xs text-sneat-faint sm:inline">[esc]</span>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-sneat-muted transition-colors hover:bg-sneat-hover hover:text-sneat-ink"
          >
            <IconX className="h-4 w-4" />
          </button>
        </div>

        {/* Results */}
        <div id={listId} role="listbox" aria-label={t('admin.top.searchResults')} className="max-h-[min(60vh,26rem)] overflow-y-auto p-2">
          {!loaded ? (
            <div aria-hidden className="space-y-1 p-1">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="admin-shimmer flex items-center gap-3 rounded-lg px-3 py-2.5">
                  <div className="h-8 w-8 shrink-0 rounded-md bg-sneat-tint" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3.5 w-1/3 rounded bg-sneat-tint" />
                    <div className="h-3 w-1/2 rounded bg-sneat-tint" />
                  </div>
                </div>
              ))}
            </div>
          ) : failed ? (
            <p role="alert" className="px-3 py-8 text-center text-sm text-sneat-red">
              {t('admin.top.searchError')}
            </p>
          ) : !trimmed ? (
            <div className="grid gap-1 sm:grid-cols-2">
              {PAGES.map((page) => (
                <button key={page.href} type="button" className="adm-link text-start" onClick={() => { onClose(); router.push(page.href) }}>
                  <span className="sd-chip" data-tone={page.tone}><page.Icon size={17} aria-hidden="true" /></span>
                  <span className="sd-two"><b>{a(page.label)}</b></span>
                </button>
              ))}
            </div>
          ) : flat.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <p className="text-sm font-medium text-sneat-ink">{t('admin.top.searchEmpty', { q: trimmed })}</p>
              <p className="mx-auto mt-1 max-w-sm text-xs text-sneat-muted">{t('admin.top.searchEmptyHint')}</p>
            </div>
          ) : (
            groups.map((group) => (
              <div key={group.label} role="group" aria-label={group.label} className="mb-1 last:mb-0">
                <p className="px-3 pb-1 pt-2 text-xs font-semibold text-sneat-faint">
                  {group.label}
                </p>
                {group.items.map((item) => {
                  const index = indexOf.get(item.key) ?? 0
                  const selected = index === active
                  const Icon = KIND_ICON[item.kind]
                  return (
                    <div
                      key={item.key}
                      id={`${listId}-${item.key}`}
                      role="option"
                      aria-selected={selected}
                      onMouseMove={() => {
                        if (!selected) setActive(index)
                      }}
                      onClick={(event) => {
                        // Keep focus on the search field: the dialog hands focus back to whatever
                        // was focused when it opened, so focusing a result row would lose it.
                        event.preventDefault()
                        go(item)
                      }}
                      className={cn(
                        'flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 transition-colors',
                        selected ? 'bg-sneat-teal/15' : 'hover:bg-sneat-hover',
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-8 w-8 shrink-0 items-center justify-center rounded-md',
                          selected ? 'bg-sneat-teal text-white' : 'bg-sneat-tint text-sneat-muted',
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-sneat-ink">
                          <Highlight text={item.title} query={trimmed} />
                        </span>
                        {item.meta ? <span className="mt-0.5 block truncate text-xs text-sneat-faint">{item.meta}</span> : null}
                      </span>
                      {selected ? (
                        <span className="hidden shrink-0 items-center gap-1 text-xs font-medium text-sneat-teal sm:inline-flex">
                          <IconArrowEnter className="h-3.5 w-3.5" />
                          {t('admin.top.searchNavigate')}
                        </span>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            ))
          )}
        </div>

        {/* Footer hint */}
        <div className="flex items-center justify-between gap-3 border-t border-sneat-lineSoft px-4 py-2.5 text-xs text-sneat-faint">
          <span className="hidden items-center gap-1.5 sm:inline-flex">
            <kbd className="rounded border border-sneat-line bg-sneat-bg px-1.5 py-0.5 font-sans text-[11.5px] text-sneat-muted">↑</kbd>
            <kbd className="rounded border border-sneat-line bg-sneat-bg px-1.5 py-0.5 font-sans text-[11.5px] text-sneat-muted">↓</kbd>
            {t('admin.top.searchGo')}
          </span>
          <span className="ms-auto">{t('admin.top.searchKeys')}</span>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Top bar cluster                                                     */
/* ------------------------------------------------------------------ */

export function AdminTopTools() {
  const { t } = useDash()
  const [searchOpen, setSearchOpen] = useState(false)
  const closeSearch = useCallback(() => setSearchOpen(false), [])

  // "/" anywhere on the page opens search (unless the user is typing in a field).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen((v) => !v)
        return
      }
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
        return
      }
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return
      event.preventDefault()
      setSearchOpen(true)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <>
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          aria-label={`${t('admin.top.search')} (/)`}
          aria-haspopup="dialog"
          aria-expanded={searchOpen}
          title={`${t('admin.top.search')} (/)`}
          className={TOP_ICON}
        >
          <IconSearch className="h-[19px] w-[19px]" />
        </button>
        <div className="adm-wide flex"><LanguageMenu /><ThemeToggle /></div>
      </div>
      {searchOpen ? <SearchDialog onClose={closeSearch} /> : null}
    </>
  )
}
