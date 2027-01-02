'use client'

import type { CSSProperties, ReactNode, RefObject } from 'react'
import { getImageProps } from 'next/image'
import {
  ArrowRight,
  BadgeCheck,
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
  Layers,
  Globe,
  House,
  Hourglass,
  Info,
  Link2,
  PenLine,
  Landmark,
  MapPin,
  Mic,
  Mountain,
  PhoneCall,
  Plane,
  PlaneLanding,
  PlaneTakeoff,
  Send,
  Sparkles,
  Plus,
  Search,
  Share,
  Sticker,
  UserRound,
  UsersRound,
  Video,
} from 'lucide-react'
import { useCurrency } from '@/lib/currency'
import { LogoMark } from '@/components/brand/logo'
import { ZelligePattern } from '../bits'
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
 * The satellite map is the planner's own: Esri, Maxar, Earthstar Geographics. The trip page's map:
 * © OpenStreetMap contributors, OpenFreeMap. The road is the driving route from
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
/** The satellite tiles behind the planner: where they stand when Morocco is 390 by 844. */
const TILE = 187.09
const TILES = [24, 25, 26, 27, 28].flatMap((y) => [29, 30, 31].map((x) => ({ x, y, left: x * TILE - 5552.6, top: y * TILE - 4533.4 })))
/** The review: the lines of the sample, day by day. */
const DAYS = [
  [0, 1],
  [2, 3, 4],
] as const
const LINE_NAME = ['Arrival transfer', 'Accommodation', 'Activity', 'Activity', 'Transport']
const LINE_ICONS = [Car, BedDouble, Landmark, Mountain, Car]
const LINE_KIND = ['go', 'bed', 'see', 'see', 'go']

const css = (vars: Record<string, string | number>) => vars as CSSProperties
const small = (src: string, width: number, height: number) => {
  const { props } = getImageProps({ src, alt: '', width, height })
  return { src: props.src, srcSet: props.srcSet }
}

/** A phone as a solid: a titanium edge built from slices, its keys, its back, and the glass in front. */
function Body({ className, screen, children }: { className: string; screen?: boolean; children: ReactNode }) {
  return (
    <div className={`hm-ph ${className}`} aria-hidden="true">
      <div className="hm-ph-back">
        <i />
        <i />
        <i />
        <LogoMark label="" />
      </div>
      {Array.from({ length: 7 }, (_, i) => (
        <i key={i} className="hm-ph-edge" data-keys={(i > 1 && i < 5) || undefined} style={css({ '--i': i })} />
      ))}
      <div className="hm-ph-face">
        <div className="hm-ph-screen" data-app-screen={screen || undefined}>
          {children}
          <i className="hm-ph-glare" />
        </div>
      </div>
    </div>
  )
}

/** What the app shows while a service has no photo. */
function NoPhoto({ className }: { className: string }) {
  return (
    <span className={`ap-shot ${className}`}>
      <House size={28} strokeWidth={1.7} />
      <b>safar</b>
    </span>
  )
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
  total: RefObject<HTMLElement | null>
  count: RefObject<HTMLElement | null>
  time: RefObject<HTMLElement | null>
}

export function TravellerPhone({ cities, refs }: { cities: CityRow[]; refs: PhoneRefs }) {
  const { locale } = useLanguage()
  const cost = usePrice()
  const { currency } = useCurrency()
  const st = useSt()
  const s = useCopy().story
  const totals = sampleTotals()
  const day = (options: Intl.DateTimeFormatOptions, after = 0) => new Intl.DateTimeFormat(INTL_TAG[locale], { ...options, timeZone: 'UTC' }).format(new Date(Date.parse(`${SAMPLE_PLAN.startDate}T00:00:00Z`) + after * 864e5))
  const short = { weekday: 'short', day: 'numeric', month: 'short' } as const
  const deck = [...cities].sort((a, b) => rank(a) - rank(b)).slice(0, 4)
  const [city, dates, people] = s.request.rows

  return (
    <Body className="hm-ph--me" screen>
        <div className="ap">
          {/* The planner: the map, the rail of steps, the sheet */}
          <div className="ap-plan">
            <div className="ap-map">
              {TILES.map(({ x, y, left, top }) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={`${x}-${y}`} src={`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/6/${y}/${x}`} alt="" loading="lazy" draggable={false} style={{ left, top }} />
              ))}
              <b className="ap-land">
                Morocco
                <br />
                المغرب
              </b>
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
                <Globe size={14} /> {locale.toUpperCase()} · {currency} <ChevronDown size={13} />
              </span>
            </div>
            <div className="ap-keys">
              <span>
                <Search size={18} />
              </span>
              <span>
                <Layers size={18} />
              </span>
            </div>

            <div className="ap-deck">
              {deck.map((one, i) => (
                <div key={one.slug} className="ap-city" data-on={i === 0 || undefined} data-soon={(i > 0 && one.comingSoon) || undefined} style={css({ '--i': i })}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img {...small(one.image, 320, 212)} alt="" style={{ objectPosition: one.focus }} draggable={false} />
                  <i>
                    <Info size={13} />
                  </i>
                  <b>{placeName(one.city, locale)}</b>
                  <small>{placeTagline(one.tagline, locale)}</small>
                  <u />
                  <em>
                    {i === 0 ? (
                      <>
                        <span>{st('Choose')}</span>
                        <span>
                          <Check size={14} strokeWidth={3} /> {st('Selected')}
                        </span>
                      </>
                    ) : (
                      st(one.comingSoon ? 'Coming soon' : 'Choose')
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
                  <h4>{st('Your arrival & return')}</h4>
                  <p>{st('Your arrival and return flights and travel dates. You choose the cities to visit in the next step.')}</p>
                  <div className="ap-seg">
                    <b>{st('Enter manually')}</b>
                    <span>{st('Use flight number')}</span>
                  </div>
                  <div className="ap-box ap-dates">
                    <CalendarDays size={23} />
                    <span>
                      <small>{st('Arrival & departure')}</small>
                      <b style={css({ '--v': 'var(--d0, 1)' })}>
                        {day(short)} → {day(short, SAMPLE_PLAN.nights)}
                      </b>
                    </span>
                  </div>
                  <div className="ap-ways">
                    {[
                      { Icon: PlaneLanding, name: 'Arrival', note: '14:00' },
                      { Icon: PlaneTakeoff, name: 'Return', note: st('Optional') },
                    ].map(({ Icon, name, note }, i) => (
                      <div key={name} className="ap-box">
                        <i>
                          <Icon size={17} />
                        </i>
                        <span>
                          <small>{st(name)}</small>
                          <b>{city!.value}</b>
                          <small style={i === 0 ? css({ '--v': 'var(--d1, 1)' }) : undefined}>{note}</small>
                        </span>
                      </div>
                    ))}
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
                  <p>{st('Choose your cities and nights.')}</p>
                  <Foot step={1} tap="var(--t1, 0)">
                    {st('Continue')}
                  </Foot>
                </div>
                <div className="ap-pane" style={css({ '--at': 2 })}>
                  <p className="ap-label">
                    <b>6/9</b> {st('Your stay')}
                  </p>
                  <h4>{st('Where would you like to stay?')}</h4>
                  <div className="ap-seg">
                    <b>{st('Recommend for me')}</b>
                    <span>{st('Already booked')}</span>
                  </div>
                  <div className="ap-box ap-stay">
                    <NoPhoto className="ap-stay-shot" />
                    <span className="ap-best">
                      <Sparkles size={11} /> {st('Best match')}
                    </span>
                    <div>
                      <b>{s.plan.items[1]!.title}</b>
                      <small>
                        {st('Riad')} · {city!.value}
                      </small>
                      <p>
                        <b>{cost(SAMPLE_PLAN.items[1]!.unitPriceCents)}</b> <small>{st('average per night')}</small>
                      </p>
                      <small>
                        {cost(SAMPLE_PLAN.items[1]!.totalCents)} · {s.plan.items[1]!.meta}
                      </small>
                    </div>
                    <span className="ap-key">
                      <MapPin size={15} /> {st('Show on the map')}
                    </span>
                    <span className="ap-key ap-key--pick">
                      <span>{st('Choose')}</span>
                      <span>
                        <Check size={15} strokeWidth={3} /> {st('Selected')}
                      </span>
                    </span>
                  </div>
                  <Foot step={5} tap="var(--press, 0)">
                    {st('Continue')}
                  </Foot>
                </div>
              </div>
            </div>

            {/* Step 8: every line of the itinerary, and the key that sends it */}
            <div className="ap-rev">
              <div className="ap-rev-in">
                <p className="ap-label">
                  <b>8/9</b> {st('Review')}
                </p>
                <h4>{st('Review your proposed itinerary')}</h4>
                <p className="ap-rev-say">{st('Nothing is booked yet — change anything before you send your request.')}</p>
                <div className="ap-box ap-way">
                  <span>
                    <small>{st('Arrival')}</small>
                    <b>RAK</b>
                    <small>{day({ day: 'numeric', month: 'short' })} · 14:00</small>
                  </span>
                  <PlaneLanding size={26} />
                  <span>
                    <small>{st('Destination')}</small>
                    <b>{city!.value}</b>
                    <small>{s.plan.items[1]!.meta}</small>
                  </span>
                </div>
                {DAYS.map((rows, d) => (
                  <div key={d}>
                    <h5>
                      {st('Day {n}', { n: d + 1 })} <small>{day(short, d)}</small>
                    </h5>
                    <div className="ap-box ap-rows">
                      {rows.map((i) => {
                        const Icon = LINE_ICONS[i]!
                        return (
                          <div key={i} style={css({ '--l': `var(--l${i}, 1)` })}>
                            <i>
                              <Icon size={19} />
                            </i>
                            <span>
                              <small>{st(LINE_NAME[i]!)}</small>
                              <b>{s.plan.items[i]!.title}</b>
                              <b>{cost(SAMPLE_PLAN.items[i]!.totalCents)}</b>
                            </span>
                            <i>
                              <PenLine size={16} />
                            </i>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
              <div className="ap-rev-foot">
                <span>
                  <small>{st('Estimated total')}</small>
                  <b ref={refs.total}>{cost(totals.totalCents)}</b>
                </span>
                <span className="ap-next" style={css({ '--tap': 'var(--send, 0)' })}>
                  {st('Send my request')}
                  <i>
                    <Send size={16} className="rtl:-scale-x-100" />
                  </i>
                </span>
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
                      <div key={i} className="ap-line" style={css({ '--c': `var(--c${i}, 1)` })}>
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
              <p className="ap-total">
                <span>
                  {s.plan.total} <ChevronUp size={15} />
                </span>
                <b>{cost(totals.totalCents)}</b>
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
    </Body>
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
  const { locale } = useLanguage()
  const cost = usePrice()
  const st = useSt()
  const [service, dates, people, price] = c.rows
  const until = new Intl.DateTimeFormat(INTL_TAG[locale], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }).format(new Date('2027-02-21T19:36:00Z'))
  return (
    <Body className="hm-ph--partner">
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
              <NoPhoto className="wa-shot" />
              <p>
                <b>{c.intro}</b>
              </p>
              <p>
                {service![1]}
                <br />
                {dates![1]}
                <br />
                {people![0]}: {people![1]}
                <br />
                {price![0]}: <b>{said(price![1])}</b>
              </p>
              <p>{c.answer}</p>
              {[
                ['✅', c.yes, 'confirm'],
                ['❌', c.no, 'decline'],
                ['✏️', c.other, 'change'],
              ].map(([sign, text, to], i) => (
                <p key={to} className="wa-link" data-yes={i === 0 || undefined}>
                  {sign} <b>{text}</b>
                  <span dir="ltr">
                    <Link2 size={13} /> safar/answer/{to}
                  </span>
                </p>
              ))}
              <time>{TIMES[0]}</time>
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

          {/* The page the link opens: his answer is already given */}
          <div className="an-ph">
            <header>
              <ZelligePattern id="story-answer" size={92} className="an-ph-tiles" />
              <LogoMark label="" />
              <p>{st('Riad')}</p>
              <h4>{c.guest}</h4>
              <p>{dates![1]}</p>
              <span>
                <Hourglass size={14} /> {st('Answer before {time}', { time: until })}
              </span>
            </header>
            <main>
              <p className="an-ph-sent">
                <BadgeCheck size={22} /> {st('Your answer is sent. We tell the traveller now.')}
              </p>
              <div className="an-ph-card">
                <div>
                  <i>
                    <BedDouble size={19} />
                  </i>
                  <span>
                    <b>{service![1]}</b>
                    <small>{dates![1]}</small>
                  </span>
                  <b>{cost(SAMPLE_PLAN.items[1]!.totalCents)}</b>
                </div>
                <p className="an-ph-yes">
                  <i>
                    <Check size={16} strokeWidth={3.2} />
                  </i>
                  {s.confirmed}
                </p>
                <small>{st('You can cancel until {time}', { time: until })}</small>
              </div>
            </main>
            <Status dark time={TIMES[1]} />
          </div>
        </div>
    </Body>
  )
}
