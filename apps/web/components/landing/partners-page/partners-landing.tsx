'use client'

import { useRef, useState, type KeyboardEvent } from 'react'
import Link from 'next/link'
import { ArrowRight, BedDouble, CalendarDays, CarFront, Check, Compass, Plus, Route, UsersRound, type LucideIcon } from 'lucide-react'
import { Logo } from '@/components/brand/logo'
import { useReveal } from '../home/motion'
import { LanguageProvider, useLanguage } from '../language'
import { LanguageDropdown } from '../language-switch'
import { PartnerForm } from '../partner-form'
import { RoleLink } from '../role-link'
import { PARTNERS_COPY, type PartnersCopy, type TradeId } from './copy'
import '../home/home.css'
import './partners-page.css'

const TRADES: { id: TradeId; Icon: LucideIcon }[] = [
  { id: 'stay', Icon: BedDouble },
  { id: 'driver', Icon: Route },
  { id: 'rental', Icon: CarFront },
  { id: 'activity', Icon: Compass },
]

/** The page for people who host, drive, rent or guide. It stands apart from the travellers' landing page. */
export function PartnersLanding({ photo }: { photo: { src: string; focus: string } | null }) {
  return (
    <LanguageProvider>
      <Page photo={photo} />
    </LanguageProvider>
  )
}

function Page({ photo }: { photo: { src: string; focus: string } | null }) {
  const { locale, dir, t } = useLanguage()
  const c = PARTNERS_COPY[locale]
  const root = useRef<HTMLDivElement>(null)
  useReveal(root, locale)
  const [trade, setTrade] = useState<TradeId>('stay')

  // One tab stop for the four businesses; the arrows go from one to the next.
  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const at = TRADES.findIndex((one) => one.id === trade)
    const next = TRADES[(at + step * (dir === 'rtl' ? -1 : 1) + TRADES.length) % TRADES.length]!
    setTrade(next.id)
    document.getElementById(`pt-tab-${next.id}`)?.focus()
  }

  return (
    <div dir={dir} lang={locale} className="landing-page font-sans antialiased">
      <div ref={root} className="hm pt">
        <header className="pt-bar">
          <Link href="/" className="pt-logo" aria-label={t.nav.home}>
            <Logo label="" />
          </Link>
          <nav aria-label={t.nav.menu}>
            <a href="#types">{c.nav.types}</a>
            <a href="#steps">{c.nav.steps}</a>
            <a href="#faq">{c.nav.faq}</a>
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
        </header>

        <main>
          <section className="pt-hero">
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element -- the photo is chosen in the admin
              <img src={photo.src} alt="" style={{ objectPosition: photo.focus }} fetchPriority="high" />
            ) : null}
            <div className="hm-wrap pt-hero-grid">
              <div>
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
              </div>
              <Ask key={trade} c={c} trade={trade} />
            </div>
          </section>

          <section id="types" className="pt-types">
            <div className="hm-wrap">
              <div className="pt-head" data-in>
                <h2>{c.types.title}</h2>
                <p>{c.types.body}</p>
              </div>
              <div className="pt-tabs" role="tablist" aria-label={c.nav.types} onKeyDown={onTabKey}>
                {TRADES.map(({ id, Icon }) => (
                  <button key={id} id={`pt-tab-${id}`} type="button" role="tab" aria-selected={trade === id} aria-controls="pt-panel" tabIndex={trade === id ? 0 : -1} onClick={() => setTrade(id)}>
                    <Icon aria-hidden="true" />
                    {c.trades[id].name}
                  </button>
                ))}
              </div>
              <div key={trade} id="pt-panel" className="pt-panel" role="tabpanel" aria-labelledby={`pt-tab-${trade}`}>
                <div>
                  <h3>{c.trades[trade].who}</h3>
                  <small>{c.types.sets}</small>
                  <ul>
                    {c.trades[trade].sets.map((line) => (
                      <li key={line}>
                        <i aria-hidden="true">
                          <Check strokeWidth={3} />
                        </i>
                        {line}
                      </li>
                    ))}
                  </ul>
                </div>
                <Ask c={c} trade={trade} />
              </div>
            </div>
          </section>

          <section id="steps" className="pt-steps">
            <div className="hm-wrap">
              <h2 data-in>{c.steps.title}</h2>
              <ol>
                {c.steps.list.map((step, i) => (
                  <li key={step.title} data-in>
                    <span aria-hidden="true">{i + 1}</span>
                    <h3>{step.title}</h3>
                    <p>{step.body}</p>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          <section className="pt-terms">
            <div className="hm-wrap">
              <h2 data-in>{c.terms.title}</h2>
              <dl>
                {c.terms.list.map((term) => (
                  <div key={term.title} data-in>
                    <dt>{term.title}</dt>
                    <dd>{term.body}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>

          <section id="faq" className="pt-faq">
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

/** What lands on the partner's phone. The three answers are drawn, not pressed: this is an example. */
function Ask({ c, trade }: { c: PartnersCopy; trade: TradeId }) {
  const { ask } = c.trades[trade]
  const Icon = TRADES.find((one) => one.id === trade)!.Icon
  return (
    <figure className="pt-ask">
      <figcaption>{c.ask.example}</figcaption>
      <div className="pt-ask-card">
        <div className="pt-ask-top">
          <i aria-hidden="true">
            <Icon />
          </i>
          <span>
            <small>{c.ask.from}</small>
            <b>{ask.title}</b>
          </span>
        </div>
        <p>
          <CalendarDays aria-hidden="true" />
          {ask.when}
        </p>
        <p>
          <UsersRound aria-hidden="true" />
          {ask.group}
        </p>
        <div className="pt-ask-keys">
          <span>{c.ask.confirm}</span>
          <span>{c.ask.change}</span>
          <span>{c.ask.decline}</span>
        </div>
      </div>
    </figure>
  )
}
