'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, X } from 'lucide-react'
import { Logo } from '@/components/brand/logo'
import { cn } from '@/lib/utils'
import { LOCALES, LOCALE_NAME } from '../dictionary'
import { useLanguage } from '../language'
import { LanguageDropdown } from '../language-switch'
import { RoleLink } from '../role-link'
import { useCopy } from './copy'

type Tone = 'photo' | 'light' | 'dark'

/** What the bar stands on: the last section whose top edge has passed under it. */
function readTone(): { tone: Tone; top: boolean; cta: boolean; foot: boolean } {
  let tone: Tone = 'photo'
  let cta = false
  for (const node of document.querySelectorAll<HTMLElement>('[data-tone]')) {
    const rect = node.getBoundingClientRect()
    if (rect.top <= 44 && rect.bottom > 44) tone = node.dataset.tone as Tone
    if (rect.top <= window.innerHeight - 60 && rect.bottom > window.innerHeight - 60) cta = node.dataset.cta === 'on'
  }
  // The footer carries its own call to action: the bar's copy of it steps aside rather than
  // showing the same sentence twice on one screen. The partner form ends in a footer with its own
  // button too, so the bar steps aside there as well.
  const foot = [...document.querySelectorAll<HTMLElement>('footer')].some((node) => {
    const rect = node.getBoundingClientRect()
    return rect.top < window.innerHeight - 24 && rect.bottom > 0
  })
  return { tone, top: window.scrollY < 24, cta, foot }
}

export function Nav() {
  const { t, locale, setLocale } = useLanguage()
  const copy = useCopy()
  const [tone, setTone] = useState<Tone>('photo')
  const [top, setTop] = useState(true)
  const [moving, setMoving] = useState(false)
  // The pill belongs to the page, not the hero: it waits until the hero is out of sight.
  const [past, setPast] = useState(false)
  // It also keeps off a section that asks for the whole screen, like the phone of the story.
  const [quiet, setQuiet] = useState(false)
  const [open, setOpen] = useState(false)
  const menu = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const idle = useRef<number | null>(null)

  const [foot, setFoot] = useState(false)

  // Without its button the bar is as wide as what is left in it: measured, so that the width can glide.
  const bar = useRef<HTMLElement>(null)
  useEffect(() => {
    const node = bar.current
    if (!node) return
    const parts = [...node.querySelectorAll<HTMLElement>('.hm-logo, .hm-nav-links, .hm-nav-side > :first-child')]
    const measure = () => node.style.setProperty('--fit', `${Math.ceil(parts.reduce((sum, part) => sum + part.getBoundingClientRect().width, 0))}px`)
    const watch = new ResizeObserver(measure)
    parts.forEach((part) => watch.observe(part))
    return () => watch.disconnect()
  }, [])

  const dock = past && !quiet && !moving && !open && !foot

  useEffect(() => {
    let queued = false
    const update = () => {
      queued = false
      const now = readTone()
      setTone(now.tone)
      setTop(now.top)
      setQuiet(now.cta)
      setFoot(now.foot)
    }
    const onScroll = () => {
      setMoving(true)
      if (idle.current) window.clearTimeout(idle.current)
      idle.current = window.setTimeout(() => setMoving(false), 340)
      if (queued) return
      queued = true
      requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    // A section can change its ground without a scroll, like the sky of the story at nightfall.
    window.addEventListener('hm:tone', update)
    // Watched by what is on screen, not by a scroll distance: the hero can be any height.
    const hero = document.querySelector<HTMLElement>('.hm-hero')
    const watch = hero
      ? new IntersectionObserver(([entry]) => setPast(!entry.isIntersecting), { threshold: 0 })
      : null
    if (hero && watch) watch.observe(hero)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      window.removeEventListener('hm:tone', update)
      watch?.disconnect()
      if (idle.current) window.clearTimeout(idle.current)
    }
  }, [])

  // While the menu is open the page behind stays put and the keyboard stays inside.
  useEffect(() => {
    if (!open) return
    const button = trigger.current
    document.documentElement.style.overflow = 'hidden'
    menu.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true })
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
      if (event.key !== 'Tab' || !menu.current) return
      const stops = [...menu.current.querySelectorAll<HTMLElement>('a, button')]
      const edge = event.shiftKey ? stops[0] : stops[stops.length - 1]
      if (document.activeElement !== edge) return
      event.preventDefault()
      ;(event.shiftKey ? stops[stops.length - 1] : stops[0])?.focus()
    }
    // Turning a tablet can bring the full bar back; the sheet must not stay behind it.
    const wide = window.matchMedia('(min-width: 1024px)')
    const onWide = () => wide.matches && setOpen(false)
    document.addEventListener('keydown', onKey)
    wide.addEventListener('change', onWide)
    return () => {
      document.documentElement.style.overflow = ''
      document.removeEventListener('keydown', onKey)
      wide.removeEventListener('change', onWide)
      button?.focus({ preventScroll: true })
    }
  }, [open])

  const links = [
    ['#how', t.nav.how],
    ['#destinations', t.nav.destinations],
    ['#activities', t.preview.budget.activities],
    ['#pricing', copy.nav.pricing],
    ['#partners', t.nav.partners],
  ] as const
  const onPhoto = tone !== 'light'

  return (
    <>
      <a href="#main" className="hm-skip">
        {copy.nav.skip}
      </a>
      <header ref={bar} className="hm-nav" data-tone={tone} data-top={top || undefined} data-slim={foot || undefined}>
        <Link href="/" className="hm-logo" aria-label={t.nav.home} onClick={(event) => {
          if (window.location.pathname !== '/') return
          event.preventDefault()
          window.scrollTo({ top: 0, behavior: 'smooth' })
        }}>
          <Logo label="" />
        </Link>
        <nav className="hm-nav-links" aria-label={t.nav.menu}>
          {links.map(([href, label]) => (
            <a key={href} href={href}>
              {label}
            </a>
          ))}
        </nav>
        <div className="hm-nav-side">
          <LanguageDropdown tone={onPhoto ? 'onGlass' : 'onLight'} />
          <Link href="/start" className="hm-nav-cta" aria-hidden={foot || undefined} tabIndex={foot ? -1 : undefined}>
            {copy.hero.start}
          </Link>
          <button ref={trigger} type="button" className="hm-nav-menu" aria-label={t.nav.menu} aria-expanded={open} aria-controls="hm-menu" onClick={() => setOpen(true)}>
            <i aria-hidden="true" />
            <i aria-hidden="true" />
          </button>
        </div>
      </header>

      <div ref={menu} id="hm-menu" className="hm-menu" data-open={open || undefined} role="dialog" aria-modal="true" aria-label={t.nav.menu} inert={!open}>
        <div className="hm-menu-head">
          <Logo label="" />
          <button type="button" onClick={() => setOpen(false)} aria-label={copy.nav.close} className="hm-key">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <nav className="hm-menu-links" aria-label={t.nav.menu}>
          {[...links, ['#faq', copy.nav.faq] as const].map(([href, label], i) => (
            <a key={href} href={href} onClick={() => setOpen(false)} style={{ ['--i' as string]: i }}>
              {label}
            </a>
          ))}
        </nav>
        <div className="hm-menu-foot">
          <div className="hm-menu-langs" role="group" aria-label={t.nav.language}>
            {LOCALES.map((code) => (
              <button key={code} type="button" aria-pressed={locale === code} lang={code} onClick={() => setLocale(code)}>
                {LOCALE_NAME[code]}
              </button>
            ))}
          </div>
          <div className="hm-menu-acts">
            <RoleLink role="traveller" className="hm-btn hm-btn--glass">
              {t.hero.travellerLogin}
            </RoleLink>
            <Link href="/start" className="hm-btn hm-btn--white">
              {copy.hero.start}
              <span className="hm-btn-dot" aria-hidden="true">
                <ArrowRight className="h-[18px] w-[18px] rtl:-scale-x-100" />
              </span>
            </Link>
          </div>
        </div>
      </div>

      <Link href="/start" className={cn('hm-dock')} data-show={dock || undefined} tabIndex={dock ? undefined : -1} aria-hidden={!dock}>
        {copy.hero.start}
        <span className="hm-btn-dot" aria-hidden="true">
          <ArrowRight className="h-[18px] w-[18px] rtl:-scale-x-100" />
        </span>
      </Link>
    </>
  )
}
