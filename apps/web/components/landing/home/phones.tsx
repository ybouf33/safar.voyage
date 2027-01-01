'use client'

import type { CSSProperties, ReactNode, RefObject } from 'react'
import { getImageProps } from 'next/image'
import {
  ArrowRight,
  BedDouble,
  CalendarDays,
  Camera,
  Car,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  ClipboardCheck,
  Clock,
  Compass,
  Gem,
  Globe,
  Landmark,
  MapPin,
  Mic,
  Mountain,
  PhoneCall,
  Plane,
  PlaneLanding,
  Plus,
  Search,
  Share,
  Sticker,
  UserRound,
  UsersRound,
  Video,
  Wallet,
} from 'lucide-react'
import { LogoMark } from '@/components/brand/logo'
import { INTL_TAG, fill } from '../format'
import { useLanguage } from '../language'
import { SAMPLE_PLAN, sampleTotals } from '../sample'
import { useSt } from '../start-i18n'
import type { CityRow } from '../types'
import { useCopy } from './copy'
import { usePrice, useSaidPrice } from './money'
import { placeKey, placeName, placeTagline } from './names'

/**
 * The two phones of the story, drawn at a phone's real size (390 by 844) and scaled as one piece
 * by phones.css. The traveller's phone shows the app's own screens: the planner over the app's own
 * map, then the trip page. The partner's phone shows WhatsApp. Every value that moves is a CSS
 * variable painted by story.tsx; without them each screen rests on its finished state.
 * Map pictures: © OpenStreetMap contributors, OpenFreeMap. The road is the driving route from
 * the airport to the medina.
 */

const PLANE = 'M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z'
const BED = 'M7 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm12-6h-6a2 2 0 0 0-2 2v5H3V5H1v15h2v-3h18v3h2v-9a4 4 0 0 0-4-4z'
const TOWN = 'M15 11V5l-3-3-3 3v2H3v14h18V11h-6zm-8 8H5v-2h2v2zm0-4H5v-2h2v2zm0-4H5V9h2v2zm6 8h-2v-2h2v2zm0-4h-2v-2h2v2zm0-4h-2V9h2v2zm0-4h-2V5h2v2zm6 12h-2v-2h2v2zm0-4h-2v-2h2v2z'
const DROP = 'M20 1C9.5 1 1 9.4 1 19.8c0 13.2 14.6 21.6 17.3 30.2a1.8 1.8 0 0 0 3.4 0C24.4 41.4 39 33 39 19.8 39 9.4 30.5 1 20 1z'
const ROUTE =
  'M94.8 298.5L98.9 307.9L103.7 309.8L109.5 308.2L110.8 313.1L114.8 315.3L116.7 321.6L131 321.1L135.8 331.2L156.6 318.8L259.3 243.9L262.5 245L283.3 262.8L283.2 262.1L299.4 258.2L303.2 254.3L314.6 251.2L320.1 247L335.1 244.1L338.9 246L338.9 242.3L347.7 230.9L352.7 220.2L346.1 209.5L341.4 204.5L341.3 202.5L338.9 202.4L317.3 181.4L308.6 166.2L304.9 168L301.1 167.7L300.9 168.8'
/** Morocco's airports where they stand on the picture of the map, the one of the trip first. */
const AIRPORTS = [
  [167.1, 344.3], [182, 274.8], [209.9, 247.4], [269, 252.4], [237.7, 179.3], [121.3, 394.1], [112.3, 352.5], [204.7, 370.3],
  [239.4, 394.3], [288.3, 331], [334, 209.5], [370.8, 217.7], [307, 201.8], [224.5, 313.1], [100, 443.9], [63, 465.9],
] as const
const TOWNS = [
  [115.1, 390.1], [109.7, 348.2], [301.2, 364.9],
] as const
const RAIL = [PlaneLanding, MapPin, UsersRound, Compass, Gem, BedDouble, Car, ClipboardCheck, UserRound]
const REQUEST_ICONS = [MapPin, CalendarDays, UsersRound, Compass, Wallet]
const LINE_ICONS = [Car, BedDouble, Landmark, Mountain, Car]
const LINE_KIND = ['go', 'bed', 'see', 'see', 'go']

const css = (vars: Record<string, string | number>) => vars as CSSProperties
const small = (src: string, width: number, height: number) => {
  const { props } = getImageProps({ src, alt: '', width, height })
  return { src: props.src, srcSet: props.srcSet }
}

function Status({ dark, time, clock }: { dark?: boolean; time: string; clock?: RefObject<HTMLElement | null> }) {
  return (
    <div className="ap-status" data-dark={dark || undefined} dir="ltr">
      <b ref={clock}>{time}</b>
      <svg width="68" height="13" viewBox="0 0 68 13" fill="currentColor">
        <path d="M0 9h3v3H0zM5 6.5h3V12H5zM10 3.5h3V12h-3zM15 0h3v12h-3z" />
        <path d="M31.5 2.1c2.4 0 4.6.9 6.3 2.5l1.2-1.3A10.9 10.9 0 0 0 31.5.3c-2.9 0-5.5 1.1-7.5 3l1.2 1.3a9.1 9.1 0 0 1 6.3-2.5zm0 3.9c1.4 0 2.7.5 3.7 1.4l1.2-1.3a7.1 7.1 0 0 0-9.8 0l1.2 1.3c1-.9 2.3-1.4 3.7-1.4zm0 3.7-2.3 0 2.3 2.5 2.3-2.5z" />
        <rect x="44.5" y=".5" width="20" height="11" rx="3.2" fill="none" stroke="currentColor" opacity=".45" />
        <rect x="46" y="2" width="15" height="8" rx="2" />
        <path d="M66 4.2v3.6c.8-.3 1.3-1 1.3-1.8S66.8 4.5 66 4.2z" opacity=".5" />
      </svg>
    </div>
  )
}

function Sign({ x, y, glyph, className, style }: { x: number; y: number; glyph: string; className: string; style?: CSSProperties }) {
  return (
    <span className={`ap-pin ${className}`} style={{ left: x, top: y, ...style }}>
      <svg viewBox="0 0 24 24">
        <path d={glyph} />
      </svg>
    </span>
  )
}

function Drop({ x, y, glyph, className }: { x: number; y: number; glyph: string; className: string }) {
  return (
    <span className={`ap-drop ${className}`} style={{ left: x, top: y }}>
      <i />
      <svg viewBox="0 0 40 52">
        <path d={DROP} fill="currentColor" stroke="#fff" strokeWidth="1.8" />
        <circle cx="20" cy="20" r="13" fill="#fff" />
        <path d={glyph} fill="currentColor" transform="translate(11.6 11.6) scale(0.7)" />
      </svg>
    </span>
  )
}

function Foot({ step, children, tap }: { step: number; children: ReactNode; tap: string }) {
  return (
    <div className="ap-foot">
      <span className="ap-back">
        <ChevronLeft size={22} />
      </span>
      <span className="ap-dots">
        {RAIL.map((_, i) => (
          <i key={i} data-now={i === step || undefined} data-done={i < step || undefined} />
        ))}
      </span>
      <span className="ap-next" style={css({ '--tap': tap })}>
        {children}
        <i>
          <ArrowRight size={17} />
        </i>
      </span>
    </div>
  )
}

export type PhoneRefs = {
  panes: RefObject<HTMLDivElement | null>
  sum: RefObject<HTMLElement | null>
  fee: RefObject<HTMLElement | null>
  total: RefObject<HTMLElement | null>
  count: RefObject<HTMLElement | null>
  time: RefObject<HTMLElement | null>
}

export function TravellerPhone({ cities, refs }: { cities: CityRow[]; refs: PhoneRefs }) {
  const { locale } = useLanguage()
  const cost = usePrice()
  const said = useSaidPrice()
  const st = useSt()
  const s = useCopy().story
  const totals = sampleTotals()
  const day = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(INTL_TAG[locale], { ...options, timeZone: 'UTC' }).format(new Date(`${SAMPLE_PLAN.startDate}T00:00:00Z`))
  const deck = [...cities].sort((a, b) => rank(a) - rank(b)).slice(0, 4)
  const [city, dates, people] = s.request.rows

  return (
    <div className="hm-ph hm-ph--me" aria-hidden="true">
      <div className="hm-ph-screen" data-app-screen>
        <div className="ap">
          {/* The planner: the map, the rail of steps, the sheet */}
          <div className="ap-plan">
            <div className="ap-map">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/app/map-morocco.webp" alt="" width={390} height={844} draggable={false} />
              {AIRPORTS.map(([x, y], i) => (
                <Sign key={i} x={x} y={y} glyph={PLANE} className={i === 0 ? 'ap-pin--air ap-pin--mine' : 'ap-pin--air'} style={css({ '--i': i })} />
              ))}
              {TOWNS.map(([x, y], i) => (
                <Sign key={i} x={x} y={y} glyph={TOWN} className="ap-pin--town" style={css({ '--i': i })} />
              ))}
              <Drop x={167.1} y={344.3} glyph={PLANE} className="ap-drop--air" />
              <Drop x={169} y={343.4} glyph={TOWN} className="ap-drop--city" />
            </div>
            <div className="ap-top">
              <LogoMark label="" className="ap-mark" />
              <span className="ap-rail">
                <u />
                {RAIL.map((Icon, i) => (
                  <i key={i} style={css({ '--d': `clamp(0, var(--rail, 7) - ${i}, 1)`, '--w': `clamp(0, 1 - max(var(--rail, 7) - ${i}, ${i} - var(--rail, 7)), 1)` })}>
                    <Icon size={11} strokeWidth={2.2} />
                    <Check size={11} strokeWidth={3} />
                  </i>
                ))}
              </span>
              <span className="ap-lang">
                <Globe size={14} /> {locale.toUpperCase()} <ChevronDown size={13} />
              </span>
            </div>
            <div className="ap-keys">
              <span>
                <Search size={18} />
              </span>
              <span>
                <Plus size={18} />
              </span>
            </div>

            <div className="ap-deck">
              {deck.map((one, i) => (
                <div key={one.slug} className="ap-city" data-on={i === 0 || undefined} style={css({ '--i': i })}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img {...small(one.image, 160, 106)} alt="" style={{ objectPosition: one.focus }} draggable={false} />
                  <b>{placeName(one.city, locale)}</b>
                  <small>{placeTagline(one.tagline, locale)}</small>
                  <em>
                    {i === 0 ? (
                      <>
                        <Check size={14} strokeWidth={3} /> {st('Selected')}
                      </>
                    ) : (
                      st('Coming soon')
                    )}
                  </em>
                </div>
              ))}
            </div>

            <div className="ap-sheet">
              <span className="ap-handle" />
              <div ref={refs.panes} className="ap-panes">
                <div className="ap-pane" style={css({ '--at': 0 })}>
                  <p className="ap-label">
                    <b>1/9</b> {st('Arrival')}
                  </p>
                  <h4>{st('Your arrival city and dates')}</h4>
                  <p>{st('Choose your airport, then your day and time.')}</p>
                  <div className="ap-chips">
                    {[
                      [city!.value, 'RAK'],
                      [placeName('Casablanca', locale), 'CMN'],
                      [placeName('Agadir', locale), 'AGA'],
                    ].map(([name, code], i) => (
                      <span key={code} data-on={i === 0 || undefined}>
                        <i>
                          <Plane size={16} />
                        </i>
                        <span>
                          <b>{name}</b>
                          <small>{code}</small>
                        </span>
                      </span>
                    ))}
                  </div>
                  <div className="ap-when">
                    <span>
                      <CalendarDays size={20} />
                      <span>
                        <small>{st('Arrival & departure')}</small>
                        <b style={css({ '--v': 'var(--d0, 1)' })}>{day({ weekday: 'short', day: 'numeric', month: 'short' })}</b>
                      </span>
                    </span>
                    <span>
                      <Clock size={20} />
                      <span>
                        <small>{st('Landing time')}</small>
                        <b style={css({ '--v': 'var(--d1, 1)' })}>14:00</b>
                      </span>
                    </span>
                  </div>
                  <Foot step={0} tap="var(--t0, 0)">
                    {st('Continue')}
                  </Foot>
                </div>
                <div className="ap-pane" style={css({ '--at': 1 })}>
                  <p className="ap-label">
                    <b>2/9</b> {st('Your route')}
                  </p>
                  <h4>{st('Cities you’ll visit')}</h4>
                  <p>{st('We plan stays and transfers for each city.')}</p>
                  <Foot step={1} tap="var(--t1, 0)">
                    {st('Continue')}
                  </Foot>
                </div>
                <div className="ap-pane" style={css({ '--at': 2 })}>
                  <p className="ap-label">
                    <b>8/9</b> {st('Review')}
                  </p>
                  <h4>{st('Check your trip')}</h4>
                  <div className="ap-check">
                    {s.request.rows.map((row, i) => {
                      const Icon = REQUEST_ICONS[i]!
                      return (
                        <p key={row.label} style={css({ '--r': `var(--r${i}, 1)` })}>
                          <i>
                            <Icon size={18} />
                          </i>
                          <span>{row.label}</span>
                          <b>{said(row.value)}</b>
                        </p>
                      )
                    })}
                  </div>
                  <Foot step={7} tap="var(--press, 0)">
                    {s.request.action}
                  </Foot>
                </div>
              </div>
            </div>
          </div>

          {/* The trip page: the road, the answers, the lines, the total */}
          <div className="ap-trip">
            <div className="ap-trip-in">
              <div className="ap-road">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/app/map-marrakech.webp" alt="" width={390} height={440} draggable={false} />
                <svg viewBox="0 0 390 440" fill="none" strokeLinecap="round" strokeLinejoin="round">
                  <path d={ROUTE} pathLength={100} stroke="#fff" strokeWidth="10" />
                  <path d={ROUTE} pathLength={100} stroke="#0b62c9" strokeWidth="7.5" />
                  <path d={ROUTE} pathLength={100} stroke="#1e90ff" strokeWidth="5" />
                </svg>
                <Sign x={96} y={286} glyph={PLANE} className="ap-pin--air ap-pin--start" />
                <Drop x={300.9} y={169} glyph={BED} className="ap-drop--bed" />
                <span className="ap-time" dir="ltr">
                  17 min · 10 km
                </span>
                <span className="ap-home">
                  <ChevronLeft size={16} /> Safar
                </span>
                <span className="ap-share">
                  <Share size={18} />
                </span>
              </div>
              <div className="ap-page">
                <h4>{city!.value}</h4>
                <div className="ap-facts">
                  <span>
                    <small>{dates!.label}</small>
                    <b>{dates!.value}</b>
                  </span>
                  <span>
                    <small>{st('Nights')}</small>
                    <b>{SAMPLE_PLAN.nights}</b>
                  </span>
                  <span>
                    <small>{people!.label}</small>
                    <b>{SAMPLE_PLAN.people}</b>
                  </span>
                </div>
                <div className="ap-state">
                  <ol>
                    <li data-done="">
                      <i>
                        <Check size={13} strokeWidth={3.4} />
                      </i>
                      {st('Your plan')}
                    </li>
                    <li>
                      <i>
                        <span>2</span>
                        <Check size={13} strokeWidth={3.4} />
                      </i>
                      {st('Partners answer')}
                    </li>
                    <li>
                      <i>
                        <span>3</span>
                        <Check size={13} strokeWidth={3.4} />
                      </i>
                      {s.confirmed}
                    </li>
                  </ol>
                  <p ref={refs.count as RefObject<HTMLParagraphElement>}>{fill(s.done.count, { n: 5 })}</p>
                </div>
                <h5>{day({ weekday: 'long', day: 'numeric', month: 'long' })}</h5>
                <div className="ap-lines">
                  {s.plan.items.map((item, i) => {
                    const Icon = LINE_ICONS[i]!
                    return (
                      <div key={i} className="ap-line" style={css({ '--l': `var(--l${i}, 1)`, '--c': `var(--c${i}, 1)` })}>
                        <i data-kind={LINE_KIND[i]}>
                          <Icon size={20} />
                        </i>
                        <span>
                          <b>{item.title}</b>
                          <small>{item.meta}</small>
                        </span>
                        <span>
                          <b>{cost(SAMPLE_PLAN.items[i]!.totalCents)}</b>
                          <em>
                            <span>{s.waiting}</span>
                            <span>
                              <Check size={11} strokeWidth={3.6} />
                              {s.confirmed}
                            </span>
                          </em>
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
            <div className="ap-dock">
              <div className="ap-sums">
                <p>
                  <span>{s.plan.partners}</span>
                  <b ref={refs.sum}>{cost(totals.baseCents)}</b>
                </p>
                {totals.serviceFeeCents > 0 && (
                  <p>
                    <span>{s.plan.fee}</span>
                    <b ref={refs.fee}>{cost(totals.serviceFeeCents)}</b>
                  </p>
                )}
              </div>
              <p className="ap-total">
                <span>
                  {s.plan.total} <ChevronUp size={15} />
                </span>
                <b ref={refs.total}>{cost(totals.totalCents)}</b>
              </p>
            </div>
          </div>

          <div className="ap-note">
            <i>
              <WhatsAppGlyph />
            </i>
            <span>
              <b>{s.done.title}</b>
              <small>{s.done.body}</small>
            </span>
          </div>
          <Status time="21:10" clock={refs.time} />
        </div>
      </div>
    </div>
  )
}

/** The city that is open first, then the ones people know best. */
const rank = (row: CityRow) => (placeKey(row.city) === 'marrakech' ? 0 : row.comingSoon ? 2 : 1)

function WhatsAppGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1-.2.2-.6.8-.8 1-.1.2-.3.2-.5.1-.7-.4-1.5-.8-2.3-1.5a8 8 0 0 1-1.4-1.8c-.2-.3 0-.4.1-.5l.4-.5c.1-.1.2-.3.3-.4v-.5l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.7.3-.2.3-.9.9-.9 2.1s.9 2.5 1 2.6c.1.2 1.7 2.7 4.2 3.7 2.1.8 2.5.7 3 .6.4 0 1.4-.6 1.6-1.1.2-.6.2-1 .1-1.1 0-.2-.2-.2-.4-.3z" />
    </svg>
  )
}

const TIMES = ['19:36', '19:37'] as const

export function PartnerPhone() {
  const said = useSaidPrice()
  const s = useCopy().story
  const c = s.chat
  return (
    <div className="hm-ph hm-ph--partner" aria-hidden="true">
      <div className="hm-ph-screen">
        <div className="ap wa">
          <div className="wa-head">
            <Status dark time={TIMES[0]} />
            <div>
              <span className="wa-back">
                <ChevronLeft size={27} strokeWidth={2.2} />
                <small>3</small>
              </span>
              <span className="wa-face">
                <LogoMark label="" />
              </span>
              <span className="wa-name">
                <b>Safar</b>
                <small>{c.live}</small>
              </span>
              <Video size={25} strokeWidth={1.7} />
              <PhoneCall size={21} strokeWidth={1.7} />
            </div>
          </div>

          <div className="wa-chat">
            <p className="wa-day">{c.today}</p>
            <div className="wa-in wa-ask">
              <p>
                <b>🧭 Safar · {c.intro}</b>
              </p>
              {c.rows.map(([label, value], i) => (
                <p key={label}>
                  {['🛏️', '🗓️', '👤', '💶'][i]} <b>{label}</b>
                  <br />
                  {said(value)}
                </p>
              ))}
              <time>{TIMES[0]}</time>
            </div>
            <div className="wa-in wa-poll">
              <p>
                <b>{c.ask}</b>
              </p>
              <p className="wa-one">
                <CheckCheck size={15} strokeWidth={2.4} /> {c.one}
              </p>
              {[`✅ ${c.yes}`, `❌ ${c.no}`].map((text, i) => (
                <div key={text} className="wa-opt" data-yes={i === 0 || undefined}>
                  <i>
                    <Check size={14} strokeWidth={3.4} />
                  </i>
                  <span>{text}</span>
                  <small>{i === 0 ? 1 : 0}</small>
                  <u />
                </div>
              ))}
              <time>{TIMES[0]}</time>
              <p className="wa-votes">{c.votes}</p>
            </div>
            <div className="wa-in wa-thx">
              <p>{c.thanks}</p>
              <time>{TIMES[1]}</time>
            </div>
          </div>

          <div className="wa-bar">
            <Plus size={27} strokeWidth={1.8} />
            <span>
              <Sticker size={21} strokeWidth={1.7} />
            </span>
            <Camera size={25} strokeWidth={1.7} />
            <Mic size={25} strokeWidth={1.7} />
          </div>
        </div>
      </div>
    </div>
  )
}
