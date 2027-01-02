'use client'

import { useEffect, useRef, type CSSProperties } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { DOOR_LINE, Logo } from '@/components/brand/logo'
import { useStill } from './home/motion'
import { LanguageProvider, useLanguage } from './language'
import { LanguageDropdown } from './language-switch'
import { Box } from './partners-page/solid'
import { Car } from './partners-page/world'
import { useSt } from './start-i18n'
import './home/home.css'
import './partners-page/partners-page.css'
import './not-found.css'

/** One 404 for the whole site: the number stands in the desert, and its zero is the Safar door, open on the way home. */
export function NotFoundView() {
  return (
    <LanguageProvider>
      <NotFoundBody />
    </LanguageProvider>
  )
}

const CLAY = '#d98f68'

/** A four built of blocks, 132 wide and 200 high. */
function Four({ x }: { x: number }) {
  return (
    <div className="pt-at" style={{ left: x, top: 150 }}>
      <Box x={0} w={36} d={50} h={36} z={58} c={CLAY} all />
      <Box x={0} w={36} d={50} h={106} z={94} c={CLAY} all />
      <Box x={36} w={40} d={50} h={36} z={58} c={CLAY} all />
      <Box x={76} w={36} d={50} h={200} c={CLAY} all />
      <Box x={112} w={20} d={50} h={36} z={58} c={CLAY} all />
    </div>
  )
}

function NotFoundBody() {
  const st = useSt()
  const { locale, dir, t } = useLanguage()
  const still = useStill()
  const scene = useRef<HTMLDivElement>(null)

  // The camera leans towards the pointer, a little.
  useEffect(() => {
    if (still) return
    const lean = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      scene.current?.style.setProperty('--spin', `${(24 - (event.clientX / window.innerWidth - 0.5) * 22).toFixed(1)}deg`)
      scene.current?.style.setProperty('--tilt', `${(66 - (event.clientY / window.innerHeight - 0.5) * 9).toFixed(1)}deg`)
    }
    window.addEventListener('pointermove', lean, { passive: true })
    return () => window.removeEventListener('pointermove', lean)
  }, [still])

  return (
    <div dir={dir} lang={locale} className="landing-page font-sans antialiased">
      {/* React hoists this into <head>, so the tab stops saying "Safar — Morocco trips…". */}
      <title>{st('Page not found — Safar')}</title>
      <div className="hm nf">
        <header className="nf-bar">
          <Link href="/" aria-label={t.nav.home}>
            <Logo label="" />
          </Link>
          <LanguageDropdown tone="onGlass" />
        </header>

        <div className="nf-sky" aria-hidden="true" />
        <div className="nf-scene" dir="ltr">
          <div ref={scene} className="pt-solid">
            <span className="nf-land" />
            <span className="nf-track" />
            <svg className="nf-road" viewBox="0 0 200 260" aria-hidden="true">
              <path d="M100 0C100 70 168 84 150 146S60 200 84 260" />
              <path d="M100 0C100 70 168 84 150 146S60 200 84 260" />
            </svg>
            <span className="nf-light" />
            <Four x={60} />
            <div className="nf-door">
              {Array.from({ length: 18 }, (_, i) => (
                <svg key={i} viewBox="-8 -8 116 136" style={{ '--i': i } as CSSProperties} aria-hidden="true">
                  {i === 0 && <path className="nf-dawn" d={DOOR_LINE} />}
                  <path d={DOOR_LINE} />
                </svg>
              ))}
              <Link href="/" className="nf-enter" aria-label={st('Back to the Safar home page')} title={st('Back to the Safar home page')} />
            </div>
            <Four x={448} />
            <div className="nf-lost">
              <Car c="#2546d0" turns />
              <span className="nf-beam" />
            </div>
          </div>
        </div>

        <main className="nf-copy">
          <div>
            <h1>{st('This road goes nowhere.')}</h1>
            <p>{st('The link may be old, or the page may have moved. Nothing is lost: your trip link still works, and you can start a new plan in a minute.')}</p>
          </div>
          <div className="nf-acts">
            <Link href="/" className="hm-btn hm-btn--white">
              {st('Take the door home')}
              <span className="hm-btn-dot" aria-hidden="true">
                <ArrowRight className="h-[18px] w-[18px] rtl:-scale-x-100" />
              </span>
            </Link>
            <Link href="/start" className="hm-btn hm-btn--glass">
              {st('Plan a trip')}
            </Link>
          </div>
        </main>
      </div>
    </div>
  )
}
