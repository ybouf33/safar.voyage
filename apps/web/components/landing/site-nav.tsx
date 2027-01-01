'use client'

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { Logo } from '@/components/brand/logo'
import { cn } from '@/lib/utils'
import { LanguageDropdown, LanguageSwitch } from './language-switch'
import { CurrencyList } from '@/components/currency/currency-list'
import { useLanguage } from './language'

export function SiteNav({ variant = 'hero' }: { variant?: 'hero' | 'light' }) {
  const { locale, t } = useLanguage()
  const [scrolled, setScrolled] = useState(variant === 'light')
  const [overHero, setOverHero] = useState(variant === 'hero')
  const [open, setOpen] = useState(false)
  // The footer has its own call to action: the bar's copy hides rather than repeating it.
  const [atFoot, setAtFoot] = useState(false)
  const headerRef = useRef<HTMLElement>(null)
  const barRef = useRef<HTMLDivElement>(null)
  const lensRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const update = () => {
      // Floating pill: 12px top offset + 56px tall on mobile, 16px + 60px from sm up.
      const pillBottom = window.innerWidth >= 640 ? 76 : 68
      const hero = document.getElementById('top')
      const heroBottom = hero ? hero.getBoundingClientRect().bottom : 0
      setScrolled(variant === 'light' || window.scrollY > 12)
      // The bar is fully opaque glass 40px into the scroll, not 140: until it was, page
      // headings ran under a half-transparent bar and collided with the logo.
      const p = variant === 'light' ? 1 : Math.min(1, Math.max(0, window.scrollY / 40))
      headerRef.current?.style.setProperty('--p', p.toFixed(3))
      setOverHero(variant === 'hero' && heroBottom > pillBottom + 8)
      setAtFoot([...document.querySelectorAll<HTMLElement>('footer')].some((node) => {
        const rect = node.getBoundingClientRect()
        return rect.top < window.innerHeight - 24 && rect.bottom > 0
      }))
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [variant])

  // The hero slider must not advance behind an open menu (finding 42).
  useEffect(() => {
    document.body.dataset.heroPaused = open ? 'true' : 'false'
    return () => {
      delete document.body.dataset.heroPaused
    }
  }, [open])

  // At the top of the hero the bar is full-width, transparent, and sits directly
  // on the dark dusk photo with white type. Scrolling (or opening the menu)
  // morphs it into a floating glass pill: dark glass over the hero photo, soft
  // cream glass once the hero has scrolled away.
  const floating = scrolled || open
  const lightPill = floating && (open || !overHero)
  const darkPill = floating && !lightPill

  const prefix = variant === 'light' ? '/' : ''
  const links = [
    { href: `${prefix}#how`, label: t.nav.how },
    { href: `${prefix}#destinations`, label: t.nav.destinations },
    { href: `${prefix}#partners`, label: t.nav.partners },
    { href: `${prefix}#why`, label: t.nav.about },
  ]

  // iOS-style glass: specular highlight follows the pointer; a liquid lens
  // slides under the hovered link; the bar squishes slightly on press.
  function onBarMove(event: ReactPointerEvent) {
    const bar = barRef.current
    if (!bar) return
    const r = bar.getBoundingClientRect()
    bar.style.setProperty('--gx', `${event.clientX - r.left}px`)
    bar.style.setProperty('--gy', `${event.clientY - r.top}px`)
  }
  function moveLens(target: HTMLElement | null) {
    const lens = lensRef.current
    if (!lens) return
    if (!target) {
      lens.style.opacity = '0'
      return
    }
    const parent = target.parentElement!.getBoundingClientRect()
    const r = target.getBoundingClientRect()
    lens.style.opacity = '1'
    lens.style.width = `${r.width + 28}px`
    lens.style.transform = `translate3d(${r.left - parent.left - 14}px, -50%, 0)`
  }

  return (
    <header ref={headerRef} data-reveal className="safar-nav pointer-events-none fixed inset-x-0 top-0 z-50">
      <div className="nav-shell">
        <div
          ref={barRef}
          onPointerMove={onBarMove}
          className={cn(
            'nav-bar lg-bar relative mx-auto flex w-full max-w-[1400px] items-center justify-between gap-1.5 sm:gap-3 xl:grid xl:grid-cols-[1fr_auto_1fr]',
            floating && 'is-floating',
            lightPill ? 'lg-bar--light text-safar-ink' : 'lg-bar--dark text-white',
          )}
        >
          <span className="lg-glass" aria-hidden="true" />
          <span className="lg-shine" aria-hidden="true" />          <Link
            href={variant === 'light' ? '/' : '#top'}
            dir="ltr"
            aria-label={t.nav.home}
            className="lg-press group relative z-[1] inline-flex min-h-[2.75rem] shrink-0 items-center justify-self-start"
            onClick={() => setOpen(false)}
          >
            <Logo className={cn('w-auto transition-all duration-300', floating ? 'h-8 sm:h-9' : 'h-9 sm:h-10', lightPill ? 'text-[#1e2139]' : 'text-white')} label="" />
          </Link>

          <nav aria-label={t.nav.menu} onPointerLeave={() => moveLens(null)} className="relative z-[1] hidden items-center gap-6 justify-self-center lg:flex xl:gap-10">
            <span ref={lensRef} className="lg-lens" aria-hidden="true" />
            {links.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onPointerEnter={(e) => moveLens(e.currentTarget)}
                onFocus={(e) => moveLens(e.currentTarget)}
                className={cn(
                  'lg-link relative z-[1] inline-flex min-h-[2.75rem] items-center whitespace-nowrap rounded py-1 text-[14.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2',
                  lightPill
                    ? 'text-safar-ink/75 hover:text-safar-ink focus-visible:ring-safar-ink/50'
                    : 'text-white/95 hover:text-white focus-visible:ring-white/80',
                )}
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="relative z-[1] flex shrink-0 items-center gap-2 justify-self-end sm:gap-3">
            <LanguageDropdown tone={lightPill ? 'onLight' : 'onGlass'} className="hidden shrink-0 sm:block" />
            <Link
              href="/start"
              aria-hidden={atFoot || undefined}
              tabIndex={atFoot ? -1 : undefined}
              style={atFoot ? { visibility: 'hidden', pointerEvents: 'none' } : undefined}
              className={cn(
                'lg-press lg-cta group inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-safar-orange font-semibold text-white transition-[background-color,box-shadow,height,padding,font-size] duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:bg-safar-orangeHover',
                floating
                  ? 'h-11 px-4 text-xs shadow-[0_14px_28px_-12px_rgba(0,0,0,0.55)] sm:h-11 sm:px-5 sm:text-sm'
                  : 'h-11 px-4 text-[13px] shadow-md shadow-black/15 sm:h-11 sm:px-6 sm:text-[14px]',
              )}
            >
              {t.nav.cta}
              <ArrowRight
                className="hidden h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5 min-[380px]:block"
                strokeWidth={2.2}
                aria-hidden="true"
              />
            </Link>
            <button
              type="button"
              aria-expanded={open}
              aria-controls="mobile-menu"
              aria-label={t.nav.menu}
              onClick={() => setOpen((value) => !value)}
              className={cn(
                'lg-press inline-flex shrink-0 items-center justify-center rounded-full border backdrop-blur-md transition-[background-color,border-color,color,width,height,box-shadow] duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] lg:hidden',
                'h-11 w-11',
                lightPill
                  ? 'border-safar-line bg-white/70 text-safar-ink hover:bg-white'
                  : 'border-white/25 bg-white/15 text-white hover:bg-white/25',
              )}
            >
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5" aria-hidden="true">
                {open ? (
                  <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" />
                ) : (
                  <path d="M3 6h14M3 10h14M3 14h14" strokeLinecap="round" />
                )}
              </svg>
            </button>
          </div>
        </div>

        {open && (
          <div
            id="mobile-menu"
            className="nav-menu lg-menu pointer-events-auto relative mx-auto mt-2 w-full max-w-[1400px] overflow-hidden rounded-[1.6rem] border border-white/60 bg-safar-cream/70 text-safar-ink backdrop-blur-2xl backdrop-saturate-150 shadow-[0_30px_55px_-22px_rgba(28,25,23,0.45)] lg:hidden"
          >
            <nav aria-label={t.nav.menu} className="flex flex-col px-4 py-1.5 sm:px-6 sm:py-3">
              {links.map((link, index) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className="flex items-center justify-between border-b border-safar-line/70 py-3.5 font-serif text-lg font-semibold last:border-b-0"
                >
                  <span>{link.label}</span>
                  <span className="font-sans text-[12px] font-semibold tracking-widest text-safar-clay" dir="ltr">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                </a>
              ))}
              <div className="pb-2 pt-3 sm:hidden">
                <div className="grid w-full gap-4">
                  <LanguageSwitch tone="onLight" />
                  <CurrencyList locale={locale} />
                </div>
              </div>
            </nav>
          </div>
        )}
      </div>
    </header>
  )
}
