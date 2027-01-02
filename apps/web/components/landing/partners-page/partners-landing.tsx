'use client'

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type RefObject } from 'react'
import Link from 'next/link'
import { ArrowRight, ArrowUp, BadgePercent, BedDouble, CalendarDays, Check, CircleSlash, Coins, FileCheck2, Languages, Maximize2, MessageCircle, Phone, Plus, Star, Tag, UsersRound, Wallet } from 'lucide-react'
import { Logo, LogoMark } from '@/components/brand/logo'
import { clamp, mix, useReveal, useScene, useStill } from '../home/motion'
import { fill } from '../format'
import { LanguageProvider, useLanguage } from '../language'
import { LanguageDropdown } from '../language-switch'
import { PartnerForm } from '../partner-form'
import { RoleLink } from '../role-link'
import { COMMISSION_PERCENT } from './commission'
import { PARTNERS_COPY, type PartnersCopy, type TradeId } from './copy'
import { Box } from './solid'
import { Quarter3d } from './quarter-3d'
import { TRADES } from './world'
import '../home/home.css'
import './partners-page.css'

const SECTIONS = ['types', 'steps', 'share', 'faq'] as const
const TOOL_ICONS = [Coins, FileCheck2, Languages, Star]
const SHARE_ICONS = [BadgePercent, Tag, CircleSlash]

/** The page for people who host, drive, rent, guide or cook. It stands apart from the travellers' landing page. */
export function PartnersLanding() {
  return (
    <LanguageProvider>
      <Page />
    </LanguageProvider>
  )
}

/** A pinned stage that goes through `count` moments as it is scrolled, and can jump to any of them. */
function useMoments(section: RefObject<HTMLElement | null>, pin: RefObject<HTMLElement | null>, count: number, draw?: (p: number) => void) {
  const still = useStill()
  const [at, setAt] = useState(0)
  /** Where a click is taking him: what the page passes on its way there is not shown. */
  const bound = useRef<number | null>(null)
  useScene(section, pin, (p) => {
    draw?.(p)
    const next = Math.min(count - 1, Math.floor(p * count))
    if (bound.current === next) bound.current = null
    if (bound.current === null) setAt(next)
  })
  useEffect(() => {
    const free = () => (bound.current = null)
    window.addEventListener('wheel', free, { passive: true })
    window.addEventListener('touchmove', free, { passive: true })
    return () => {
      window.removeEventListener('wheel', free)
      window.removeEventListener('touchmove', free)
    }
  }, [])
  const go = (index: number) => {
    const node = section.current
    const stage = pin.current
    if (!node || !stage || still) return setAt(index)
    bound.current = index
    setAt(index)
    const top = node.getBoundingClientRect().top + window.scrollY
    window.scrollTo({ top: top + ((index + 0.5) / count) * (node.offsetHeight - stage.offsetHeight), behavior: 'smooth' })
  }
  return { at, go, still }
}

/** A section taller than one screen, pinned by its foot: it is read in full first,
 *  then stands still while the next section slides over it. The stylesheet needs
 *  its height for the sticky offset, re-measured as content (accordions) changes. */
function usePinFoot() {
  const section = useRef<HTMLElement>(null)
  useEffect(() => {
    const node = section.current
    if (!node) return
    const measure = () => node.style.setProperty('--pin-h', `${node.offsetHeight}px`)
    measure()
    const seen = new ResizeObserver(measure)
    seen.observe(node)
    window.addEventListener('resize', measure)
    return () => {
      seen.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [])
  return section
}

function Page() {
  const { locale, dir, t } = useLanguage()
  const c = PARTNERS_COPY[locale]
  const root = useRef<HTMLDivElement>(null)
  const faq = usePinFoot()
  useReveal(root, locale)
  const [here, setHere] = useState<string | null>(null)
  /** The business the 3D model shows, counted from 1; 0 is the whole quarter. Only a click changes it, never the scroll. */
  const [at, setAt] = useState(0)

  // The menu says where he is, and the line under it how far he has read.
  const line = useRef<HTMLElement>(null)
  const up = useRef<HTMLButtonElement>(null)
  const home = useRef<HTMLAnchorElement>(null)
  useEffect(() => {
    let frame = 0
    const read = () => {
      frame = 0
      const room = document.documentElement.scrollHeight - window.innerHeight
      const far = String(room > 0 ? clamp(window.scrollY / room) : 0)
      line.current?.style.setProperty('--read', far)
      up.current?.style.setProperty('--read', far)
      up.current?.toggleAttribute('data-on', window.scrollY > window.innerHeight * 0.8)
      const passed = [...SECTIONS, 'apply'].filter((id) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < window.innerHeight * 0.45)
      setHere(passed.at(-1) ?? null)
    }
    const queue = () => (frame ||= requestAnimationFrame(read))
    read()
    window.addEventListener('scroll', queue, { passive: true })
    window.addEventListener('resize', queue)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', queue)
      window.removeEventListener('resize', queue)
    }
  }, [])

  // Part of the hero until the page moves; then it comes loose and floats.
  const [top, setTop] = useState(true)
  useEffect(() => {
    const read = () => setTop(window.scrollY < 24)
    read()
    window.addEventListener('scroll', read, { passive: true })
    return () => window.removeEventListener('scroll', read)
  }, [])

  return (
    <div dir={dir} lang={locale} className="landing-page font-sans antialiased">
      <div ref={root} className="hm pt">
        <header className="pt-bar" data-top={top || undefined}>
          <Link ref={home} href="/" className="pt-logo" aria-label={t.nav.home}>
            <Logo label="" />
          </Link>
          <nav aria-label={t.nav.menu}>
            {SECTIONS.map((id) => (
              <a key={id} href={`#${id}`} aria-current={here === id && (id !== 'types' || at > 0) ? 'true' : undefined} onClick={id === 'types' ? () => setAt((now) => now || 1) : undefined}>
                {c.nav[id]}
              </a>
            ))}
          </nav>
          <div className="pt-bar-side">
            <LanguageDropdown tone="onGlass" />
            <RoleLink role="partner" className="pt-login">
              {c.nav.login}
            </RoleLink>
            <a href="#apply" className="pt-apply-key">
              {c.nav.apply}
            </a>
          </div>
          <i ref={line} className="pt-read" aria-hidden="true" />
        </header>

        <main>
          <Quarter c={c} rtl={dir === 'rtl'} at={at} go={setAt} />
          <Flow c={c} />
          <Tools c={c} />
          <Share c={c} />

          <section className="pt-steps">
            <div className="hm-wrap">
              <h2 data-in>{c.steps.title}</h2>
              <ol>
                {c.steps.list.map((step, i) => (
                  <li key={step.title} data-in style={{ transitionDelay: `${i * 80}ms` }}>
                    <span aria-hidden="true">{i + 1}</span>
                    <h3>{step.title}</h3>
                    <p>{step.body}</p>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          <section ref={faq} id="faq" className="pt-faq">
            <div className="hm-wrap">
              <h2 data-in>{c.faq.title}</h2>
              <div>
                {c.faq.list.map((item) => (
                  <details key={item.q}>
                    <summary>
                      {item.q}
                      <Plus aria-hidden="true" />
                    </summary>
                    <p>{item.a}</p>
                  </details>
                ))}
              </div>
            </div>
          </section>

          <section id="apply" className="pt-apply">
            <div className="hm-wrap pt-apply-grid">
              <div>
                <h2>{c.apply.title}</h2>
                <p>{c.apply.body}</p>
                <p className="pt-account">
                  {c.apply.account} <RoleLink role="partner">{c.nav.login}</RoleLink>
                </p>
              </div>
              <PartnerForm />
            </div>
          </section>
        </main>

        <button
          ref={up}
          type="button"
          className="pt-up"
          aria-label={c.foot.top}
          title={c.foot.top}
          onClick={() => {
            window.scrollTo({ top: 0 })
            home.current?.focus({ preventScroll: true })
          }}
        >
          <svg viewBox="0 0 52 52" aria-hidden="true">
            <circle cx="26" cy="26" r="23.5" />
            <circle cx="26" cy="26" r="23.5" pathLength={1} />
          </svg>
          <ArrowUp aria-hidden="true" />
        </button>

        <footer className="pt-foot">
          <div className="hm-wrap">
            <Logo label="" />
            <Link href="/">{c.foot.travellers}</Link>
            <a href={`mailto:${t.footer.contactValue}`} dir="ltr">
              {t.footer.contactValue}
            </a>
          </div>
        </footer>
      </div>
    </div>
  )
}

/** The first screen: a click on a business flies the camera to it; a click beside it, or Escape, shows the whole quarter again. */
function Quarter({ c, rtl, at, go }: { c: PartnersCopy; rtl: boolean; at: number; go: (index: number) => void }) {
  const still = useStill()
  useEffect(() => {
    if (at === 0) return
    const leave = (event: globalThis.KeyboardEvent) => event.key === 'Escape' && go(0)
    window.addEventListener('keydown', leave)
    return () => window.removeEventListener('keydown', leave)
  }, [at, go])
  const open = at > 0 || still
  const trade = TRADES[Math.max(0, at - 1)]!.id
  const { name, who, sets } = c.trades[trade]

  // One tab stop for the businesses; the arrows go from one to the next.
  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next = (Math.max(0, at - 1) + step * (rtl ? -1 : 1) + TRADES.length) % TRADES.length
    go(next + 1)
    document.getElementById(`pt-tab-${TRADES[next]!.id}`)?.focus({ preventScroll: true })
  }

  return (
    <section className="pt-quarter">
      <i id="types" className="pt-types-mark" aria-hidden="true" />
      <div className="pt-stage" data-open={open || undefined}>
        <Quarter3d
          at={at > 0 ? trade : null}
          names={Object.fromEntries(TRADES.map(({ id }) => [id, c.trades[id].name])) as Record<TradeId, string>}
          label={c.types.title}
          hint={c.types.turn}
          onPick={(id) => go(id ? TRADES.findIndex((one) => one.id === id) + 1 : 0)}
        />
        <i className="pt-shade" aria-hidden="true" />
        <div className="pt-hero" inert={open && !still}>
          <h1>{c.hero.title}</h1>
          <p>{c.hero.body}</p>
          <div className="pt-acts">
            <a href="#apply" className="hm-btn hm-btn--white">
              {c.hero.apply}
              <span className="hm-btn-dot" aria-hidden="true">
                <ArrowRight className="h-[18px] w-[18px] rtl:-scale-x-100" />
              </span>
            </a>
            <RoleLink role="partner" className="hm-btn hm-btn--glass">
              {c.hero.login}
            </RoleLink>
          </div>
          <div className="pt-tabs pt-tabs--hero" role="group" aria-label={c.nav.types}>
            {TRADES.map(({ id, Icon }, i) => (
              <button
                key={id}
                type="button"
                aria-label={c.trades[id].name}
                onClick={() => {
                  go(i + 1)
                  // This row gives way to the tabs: the keyboard goes on from the same business there.
                  window.setTimeout(() => document.getElementById(`pt-tab-${id}`)?.focus({ preventScroll: true }), 60)
                }}
              >
                <Icon aria-hidden="true" />
                <span>{c.trades[id].name}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="pt-trade" inert={!open}>
          {at > 0 && (
            <button type="button" className="pt-whole" onClick={() => go(0)}>
              <Maximize2 aria-hidden="true" />
              {c.types.whole}
            </button>
          )}
          <h2>{c.types.title}</h2>
          <div className="pt-tabs" role="tablist" aria-label={c.nav.types} onKeyDown={onTabKey}>
            {TRADES.map(({ id, Icon }, i) => (
              <button key={id} id={`pt-tab-${id}`} type="button" role="tab" aria-label={c.trades[id].name} title={c.trades[id].name} aria-selected={trade === id} aria-controls="pt-panel" tabIndex={trade === id ? 0 : -1} onClick={() => go(i + 1)}>
                <Icon aria-hidden="true" />
                <span>{c.trades[id].name}</span>
              </button>
            ))}
          </div>
          <div key={trade} id="pt-panel" className="pt-panel" role="tabpanel" aria-label={name}>
            <h3>{who}</h3>
            <ul>
              {sets.map((item) => (
                <li key={item}>
                  <i aria-hidden="true">
                    <Check strokeWidth={3} />
                  </i>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}

/** One request on a phone that turns as the page moves, from the message to the payment. */
function Flow({ c }: { c: PartnersCopy }) {
  const section = useRef<HTMLElement>(null)
  const pin = useRef<HTMLDivElement>(null)
  const phone = useRef<HTMLDivElement>(null)
  const { at, go } = useMoments(section, pin, 4, (p) => {
    const node = phone.current
    if (!node) return
    node.style.setProperty('--ry', `${mix(-32, 30, p).toFixed(2)}deg`)
    node.style.setProperty('--rx', `${(14 - Math.sin(p * Math.PI) * 9).toFixed(2)}deg`)
  })
  const { ask } = c.trades.stay
  return (
    <section ref={section} id="steps" className="pt-flow">
      <div ref={pin} className="pt-flow-pin">
        <div className="hm-wrap pt-flow-grid">
          <div>
            <h2>{c.flow.title}</h2>
            <ol>
              {c.flow.list.map((step, i) => (
                <li key={step.title} data-on={i === at || undefined}>
                  <button type="button" aria-current={i === at ? 'step' : undefined} onClick={() => go(i)}>
                    <b>{step.title}</b>
                    <span>{step.body}</span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
          <div className="pt-phone-room" aria-hidden="true">
            <div ref={phone} className="pt-phone" data-at={at}>
              {Array.from({ length: 9 }, (_, i) => (
                <i key={i} className="pt-phone-edge" style={{ '--i': i } as CSSProperties} />
              ))}
              <div className="pt-phone-face">
                <div className="pt-phone-head">
                  <LogoMark label="" />
                  <b>Safar</b>
                  <MessageCircle />
                </div>
                <div className="pt-chat">
                  <div className="pt-pic"><BedDouble /></div>
                  <b>{ask.title}</b>
                  <p><CalendarDays />{ask.when}</p>
                  <p><UsersRound />{ask.group}</p>
                  <div className="pt-keys">
                    <span>{c.ask.confirm}</span>
                    <span>{c.ask.change}</span>
                    <span>{c.ask.decline}</span>
                  </div>
                </div>
              </div>
              <div className="pt-float" data-i="1">
                <i><Check strokeWidth={3} /></i>
                <span><b>{c.flow.confirmed}</b><small>{c.flow.cancel}</small></span>
              </div>
              <div className="pt-float" data-i="2">
                <i><Phone /></i>
                <span><b>{c.flow.guest}</b><small>{c.flow.call}</small></span>
              </div>
              <div className="pt-float" data-i="3">
                <i><Wallet /></i>
                <span><b>{c.flow.paid}</b><small>{c.flow.paidBy}</small></span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

/** Nights sold on the other channels, by the one that sold them. */
const SOLD: Record<number, 'a' | 'b' | 's'> = { 3: 'a', 4: 'a', 5: 'a', 9: 'b', 10: 'b', 15: 's', 16: 's', 17: 's', 22: 'a', 23: 'a', 25: 'b', 26: 'b' }

function Tools({ c }: { c: PartnersCopy }) {
  const section = usePinFoot()
  return (
    <section ref={section} className="pt-tools">
      <div className="hm-wrap">
        <div className="pt-tools-grid">
          <div data-in>
            <h2>{c.tools.title}</h2>
            <p>{c.tools.body}</p>
            <ul className="pt-brands">
              <li data-of="a">Airbnb</li>
              <li data-of="b">Booking.com</li>
              <li data-of="s"><LogoMark label="" />Safar</li>
            </ul>
          </div>
          <div className="pt-board" aria-hidden="true" dir="ltr">
            <div className="pt-solid">
              <span className="pt-under" />
              <Box w={420} d={330} h={20} c="#e9ecfb" top={<span className="pt-days">{Array.from({ length: 28 }, (_, i) => <b key={i} data-of={SOLD[i]}>{i + 1}</b>)}</span>} />
              <div className="pt-at pt-bob" style={{ left: 186, top: -6 }}><Box w={104} d={74} h={18} c="#ff5a5f" top={<em>Airbnb</em>} /></div>
              <div className="pt-at pt-bob" style={{ left: 300, top: 120, animationDelay: '-1.6s' }}><Box w={124} d={74} h={18} c="#1f4fb4" top={<em>Booking.com</em>} /></div>
              <div className="pt-at pt-bob" style={{ left: 30, top: 196, animationDelay: '-3.1s' }}><Box w={104} d={74} h={18} c="#1e2139" top={<em>Safar</em>} /></div>
            </div>
          </div>
        </div>
        <dl>
          {c.tools.list.map((item, i) => {
            const Icon = TOOL_ICONS[i]!
            return (
              <div key={item.title} data-in style={{ transitionDelay: `${i * 70}ms` }}>
                <dt><Icon aria-hidden="true" />{item.title}</dt>
                <dd>{item.body}</dd>
              </div>
            )
          })}
        </dl>
      </div>
    </section>
  )
}

/** The price of a booking as a row of blocks: Safar's own lifts off as the section arrives. */
function Share({ c }: { c: PartnersCopy }) {
  const section = useRef<HTMLElement>(null)
  useScene(section, null, (p) => section.current?.style.setProperty('--lift', clamp((p - 0.26) / 0.22).toFixed(3)))
  const slices = 10
  return (
    <section ref={section} id="share" className="pt-share">
      <div className="hm-wrap">
        <div className="pt-share-grid">
          <div data-in>
            <h2>{c.share.title}</h2>
            <p>{c.share.body}</p>
            <p className="pt-rate">{COMMISSION_PERCENT === null ? c.share.open : fill(c.share.rate, { n: COMMISSION_PERCENT })}</p>
          </div>
          <figure className="pt-price">
            <div className="pt-bars" aria-hidden="true" dir="ltr">
              <div className="pt-solid">
                <span className="pt-under" />
                {Array.from({ length: slices }, (_, i) => (
                  <div key={i} className={`pt-at ${i === slices - 1 ? 'pt-ours' : ''}`} style={{ left: i * 38, top: 0 }}>
                    <Box w={35} d={150} h={84} c={i === slices - 1 ? '#e56720' : '#f4f6ff'} />
                  </div>
                ))}
              </div>
            </div>
            <figcaption>
              <span><i />{c.share.yours}</span>
              <span data-ours=""><i />{c.share.ours}</span>
            </figcaption>
          </figure>
        </div>
        <dl>
          {c.share.list.map((term, i) => {
            const Icon = SHARE_ICONS[i]!
            return (
              <div key={term.title} data-in>
                <dt><Icon aria-hidden="true" />{term.title}</dt>
                <dd>{term.body}</dd>
              </div>
            )
          })}
        </dl>
      </div>
    </section>
  )
}
