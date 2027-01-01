'use client'

import Image from 'next/image'
import Link from 'next/link'
import { JOURNEY_INFO, useJourney } from '@/components/landing/planner/journeys'
import { useRouter } from 'next/navigation'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowRight, BedDouble, Car, Check, ChevronRight, Clock3, PlaneLanding, PlaneTakeoff, Plus, Send, Share2, Sparkles, Sunrise, Sunset, Tag, X, type LucideIcon } from 'lucide-react'
import { buildTimeline, homeAirport, legOn, tripLegs, type PlanItemDto, type TimelineSlot } from '@safar/shared'
import { useKnownAirports } from '@/lib/airports'
import { placeName } from '@/components/landing/home/names'
import { LanguageProvider } from '@/components/landing/language'
import type { Cover } from '@/components/landing/planner/map'
import { clockMinutes, moroccoNow } from '@/components/landing/planner/model'
import { PlacePage, usePlace } from '@/components/landing/planner/place-page'
import type { LonLat } from '@/components/landing/planner/road'
import { useDrive } from '@/components/landing/planner/when'
import { useSt } from '@/components/landing/start-i18n'
import { isLocked, isOff, isOffer, LEVEL_LABEL, paidFor, rowsOf, SLOT_LABEL, TYPE_LABEL, type Day, type FreePart, type Row } from '@/components/landing/trip/model'
import { spotOf, stayIn, TripMap, useLegs } from '@/components/landing/trip/trip-map'
import { useDash } from '../i18n'
import { indexOf, type Agenda } from './agenda'
import { pillOf, Lens, Ring, SLOT, titleOf, TripDots, tripHref, TYPE_ICON, TYPE_TONE, useDates, useShare, type Tone } from './parts'
import { isLive, isOpen, useMe, type Trip } from './store'
import { sunTimes } from './sun'
import { useW } from './words'
import '@/components/landing/planner/planner.css'
import '@/components/landing/trip/trip.css'
import './hq.css'

/** From this width on the plan stands beside the map; below it, the plan is a sheet under the map. */
const ROOMY = 720
const PANEL = 372

type Hours = [from: number, to: number]
/** When a row happens, in minutes. The parts of a day have no exact time, so these are the hours they cover. */
function hoursOf(row: Row, clock: string | null | undefined): Hours {
  const land = clock ? clockMinutes(clock) : 720
  if (row.kind === 'item') {
    const slots: Record<TimelineSlot, Hours> = { arrival: [land, land + 60], transfer: [600, 840], checkin: [land + 60, land + 180], morning: [540, 720], fullday: [540, 1080], afternoon: [840, 1080], evening: [1140, 1320], checkout: [600, 720], departure: [720, 840] }
    return slots[row.slot]
  }
  if (row.kind === 'free') {
    const parts: Record<FreePart, Hours> = { day: [540, 1080], afternoon: [840, 1080], evening: [1140, 1320] }
    return parts[row.part]
  }
  if (row.kind === 'journey') return row.at > 10 ? [720, 840] : [600, 840]
  if (row.kind === 'car-back') return [960, 1080]
  return row.kind === 'land' ? [land, land + 45] : row.kind === 'home' ? [840, 960] : [land + 60, land + 180]
}
const middle = ([from, to]: Hours) => Math.min(1425, (from + to) / 2)

/** The daylight of one day where he is, with his plans on it. The sun stands at the moment he looks at. */
function SunLine({ day, at, marks, place }: { day: string; at: number; marks: { key: string; at: number; tone: Tone }[]; place: LonLat }) {
  const w = useW()
  const { dir } = useDash()
  const { rise, set } = useMemo(() => sunTimes(day, place[1], place[0]), [day, place])
  const x = (minute: number) => {
    const along = 10 + ((Math.max(300, Math.min(1430, minute)) - 300) / 1130) * 300
    return dir === 'rtl' ? 320 - along : along
  }
  const y = (minute: number) => {
    const part = (minute - rise) / (set - rise)
    return part <= 0 || part >= 1 ? 58 : 58 - 4 * 46 * part * (1 - part)
  }
  const clock = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
  // A parabola is exactly one quadratic curve whose handle is twice as high.
  const arc = `M${x(rise)},58 Q${(x(rise) + x(set)) / 2},-34 ${x(set)},58`
  const night = at < rise || at > set
  return (
    <figure className="hq-sun" aria-label={w('Sunrise {from}, sunset {to}', { from: clock(rise), to: clock(set) })} role="img">
      <svg viewBox="0 0 320 66" aria-hidden="true">
        <path d={`${arc} Z`} className="hq-sun-sky" />
        <path d="M6,58 H314" className="hq-sun-ground" />
        <path d={arc} className="hq-sun-arc" />
        {marks.map((mark) => <circle key={mark.key} data-tone={mark.tone} cx={x(mark.at)} cy={y(mark.at)} r="4.5" />)}
      </svg>
      <i data-night={night || undefined} style={{ '--x': `${(x(at) / 320) * 100}%`, '--y': `${(y(at) / 66) * 100}%` } as CSSProperties} />
      <figcaption aria-hidden="true">
        <span style={{ '--x': `${(x(rise) / 320) * 100}%` } as CSSProperties}><Sunrise size={13} /><bdi>{clock(rise)}</bdi></span>
        <span style={{ '--x': `${(x(set) / 320) * 100}%` } as CSSProperties}><Sunset size={13} /><bdi>{clock(set)}</bdi></span>
      </figcaption>
    </figure>
  )
}

type Line = { key: string; row: Row; tone: Tone; Icon: LucideIcon; when: string; title: string; note?: ReactNode; pin?: string; href?: string; hours: Hours; off?: boolean }

const STATE_ICON: Partial<Record<PlanItemDto['status'], LucideIcon>> = { accepted: Check, sent: Clock3, proposed: Send, declined: X, expired: X }
const FREE: Record<FreePart, string> = { day: 'This day is free', afternoon: 'The afternoon is free', evening: 'The evening is free' }

function Stage({ agenda, trip, deck }: { agenda: Agenda; trip: Trip; deck: boolean }) {
  const w = useW()
  const st = useSt()
  const road = useJourney()
  const router = useRouter()
  const { locale, dir, unit, money } = useDash()
  const { nameOf, photoOf, upcoming, say } = useMe()
  const { show, span } = useDates()
  const { time, length } = useDrive()
  const share = useShare()
  const place = usePlace()
  const { plan, items } = trip
  const day = agenda.day === null ? null : indexOf(trip, agenda.day)
  const days = useMemo(() => buildTimeline(items, plan.startDate, plan.nights), [items, plan.startDate, plan.nights])
  const shown = day === null ? null : days[day] ?? null

  const root = useRef<HTMLElement>(null)
  const rail = useRef<HTMLDivElement>(null)
  const [roomy, setRoomy] = useState(false)
  useLayoutEffect(() => {
    const node = root.current
    if (!node) return
    const watch = new ResizeObserver(() => setRoomy(node.clientWidth >= ROOMY))
    watch.observe(node)
    return () => watch.disconnect()
  }, [])

  const [focus, setFocus] = useState<string | null>(null)
  const [lit, setLit] = useState<string | null>(null)
  useEffect(() => {
    setFocus(null)
    setLit(null)
  }, [day, plan.id])
  // The rail follows the day, wherever it was picked.
  useEffect(() => {
    const row = rail.current
    const chip = row?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (row && chip) row.scrollBy({ left: chip.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - chip.clientWidth) / 2, behavior: 'smooth' })
  }, [day, plan.id])
  const airports = useKnownAirports()
  // Later days push in from the end, earlier ones from the start.
  const before = useRef(day ?? -1)
  const way = (day ?? -1) >= before.current ? 1 : -1
  useEffect(() => {
    before.current = day ?? -1
  }, [day])

  const airport = airports.find((one) => one.code === plan.arrivalAirport)
  const leaves = airports.find((one) => one.code === homeAirport(plan))
  const open = items.filter(isOpen)
  const yes = open.filter((item) => item.status === 'accepted').length
  const now = moroccoNow()
  const at = indexOf(trip, now.day)
  const countdown = at < -1 ? w('In {n} days', { n: -at }) : at === -1 ? w('Tomorrow') : w('Day {n} of {total}', { n: at + 1, total: plan.nights + 1 })
  const dayName = (one: Day) => (one.kind === 'arrival' ? w('Landing') : one.kind === 'return' ? w('Departure') : w('Day {n}', { n: one.dayIndex + 1 }))

  // ---- the chosen day
  const route = tripLegs(plan)
  const bedItem = stayIn(items, route, legOn(route, shown?.dayIndex ?? 0))
  const bed = spotOf(bedItem)
  const lines = useMemo<Line[]>(() => {
    if (!shown) return []
    return rowsOf(shown, plan, isLive(trip) && plan.status === 'planned', items).map((row): Line => {
      const hours = hoursOf(row, plan.arrivalClock)
      if (row.kind === 'item') {
        const { item, slot } = row
        const type = item.service?.type ?? 'activity'
        const State = isOffer(item) ? Tag : STATE_ICON[item.status]
        return {
          key: item.id,
          row,
          hours,
          tone: TYPE_TONE[type],
          Icon: TYPE_ICON[type],
          when: w(SLOT[slot]),
          title: titleOf(item),
          note: <span data-tone={pillOf(item)[1]}>{State && <State size={13} strokeWidth={2.6} aria-hidden="true" />}{w(pillOf(item)[0])}</span>,
          pin: spotOf(item) ? item.id : undefined,
          href: tripHref(trip, `?do=item&item=${item.id}`),
          off: isOff(item),
        }
      }
      if (row.kind === 'free') return { key: `free-${row.part}`, row, hours, tone: 'grey', Icon: Plus, when: w(FREE[row.part]), title: w('Add something'), href: tripHref(trip, `?do=add&day=${shown.dayIndex}`) }
      if (row.kind === 'no-stay') return { key: 'no-stay', row, hours, tone: 'grey', Icon: Plus, when: w('No stay yet'), title: w('Choose where you sleep'), href: tripHref(trip) }
      if (row.kind === 'own-stay') return { key: 'own-stay', row, hours, tone: 'stay', Icon: BedDouble, when: w('Already booked by you'), title: row.name || w('Your own accommodation') }
      if (row.kind === 'journey') {
        const { label, Icon } = JOURNEY_INFO[row.journey.mode]
        return { key: `road-${row.journey.to}`, row, hours, tone: TYPE_TONE.transport, Icon, when: st(label), title: road.title(row.journey), note: road.about(row.journey) }
      }
      if (row.kind === 'car-back') return { key: `back-${row.item.id}`, row, hours, tone: TYPE_TONE.transport, Icon: TYPE_ICON.transport, when: st('Car return'), title: titleOf(row.item) }
      const land = row.kind === 'land'
      return {
        key: row.kind,
        row,
        hours,
        tone: 'sun',
        Icon: land ? PlaneLanding : PlaneTakeoff,
        when: land ? (plan.arrivalClock ?? w('Time to confirm')) : w('Departure'),
        title: land ? w('You land in {city}', { city: airport ? placeName(airport.city, locale) : nameOf(plan) }) : w('Time to head home'),
        pin: (land ? airport : leaves)?.code,
      }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `nameOf` changes with the locale
  }, [shown, trip, airport, leaves, locale, w])

  // The drives of the day, in the order of its places: the same stops the map draws.
  const stops = useMemo(() => {
    if (!shown) return []
    const list: { key: string; at: LonLat }[] = []
    if (shown.kind === 'arrival' && airport) list.push({ key: 'land', at: [airport.lon, airport.lat] })
    if (bed) list.push({ key: shown.kind === 'arrival' ? bedItem!.id : 'bed', at: [bed.lon, bed.lat] })
    for (const { item } of shown.entries) {
      const spot = item.service?.type === 'activity' && !isOff(item) ? spotOf(item) : null
      if (spot) list.push({ key: item.id, at: [spot.lon, spot.lat] })
    }
    if (shown.kind === 'return' && leaves) list.push({ key: 'home', at: [leaves.lon, leaves.lat] })
    return list
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `bed` follows `items`, which `shown` is made of
  }, [shown, airport, leaves])
  const legs = useLegs(useMemo(() => stops.map((stop) => stop.at), [stops]))
  const driveTo = (key: string) => {
    const index = stops.findIndex((stop) => stop.key === key)
    const leg = index > 0 ? legs[index - 1] : null
    return leg && leg.meters > 150 ? `${time(leg.seconds)} · ${length(leg.meters / 1000)}` : null
  }

  const today = shown?.date === now.day
  const current = today ? (lines.find(({ hours: [from, to] }) => from <= now.minutes && now.minutes < to) ?? lines.find(({ hours }) => hours[0] > now.minutes)) : undefined
  const looked = lines.find((line) => line.key === (lit ?? focus) || line.pin === focus)
  const sunAt = looked ? middle(looked.hours) : today ? now.minutes : lines[0] ? middle(lines[0].hours) : 720
  const marks = lines.filter(({ row, off }) => row.kind !== 'free' && row.kind !== 'no-stay' && !off).map(({ key, hours, tone }) => ({ key, at: middle(hours), tone }))
  const home = useMemo<LonLat | null>(() => (bed ? [bed.lon, bed.lat] : airport ? [airport.lon, airport.lat] : null), [bed?.lat, bed?.lon, airport]) // eslint-disable-line react-hooks/exhaustive-deps -- its numbers are what counts

  const look = (pin: string) => {
    setFocus(focus === pin ? null : pin)
    // On a phone the map can be out of sight above the list.
    if (!roomy && focus !== pin) root.current?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }
  const many = deck && upcoming.length > 1
  const cover = useMemo<Cover>(() => {
    if (!roomy) return { top: 14, right: 6, bottom: many ? 124 : 44, left: 6 }
    const beside = PANEL + 28
    return { top: 16, bottom: many ? 104 : 18, left: dir === 'rtl' ? 14 : beside, right: dir === 'rtl' ? beside : 14 }
  }, [roomy, many, dir])
  const photo = photoOf(plan.city)

  return (
    <>
      <section ref={root} className="hq" data-roomy={roomy || undefined} data-deck={many || undefined} aria-label={nameOf(plan)}>
        <div className="hq-scene tp-map">
          {photo && <Image src={photo} alt="" fill sizes="(max-width: 720px) 100vw, 1200px" priority />}
          <TripMap
            data={trip}
            days={days}
            day={day}
            airport={airport}
            home={leaves}
            focus={focus}
            lit={lit}
            slotLabel={SLOT_LABEL}
            words={(item) => ({
              type: item.service ? st(TYPE_LABEL[item.service.type]) : '',
              facts: item.service?.level ? [st(LEVEL_LABEL[item.service.level])] : [],
              price: paidFor(item) ? money(paidFor(item)) : '',
            })}
            changeable={(item) => isLive(trip) && !isLocked(item)}
            onFocus={setFocus}
            onChange={(item) => router.push(tripHref(trip, `?do=swap&item=${item.id}`))}
            onDetails={place.show}
            onCopied={() => say(w('Link copied'))}
            cover={cover}
            calm
          />
        </div>

        {many && (
          <ul className="hq-deck" aria-label={w('Upcoming')}>
            {upcoming.map((one) => {
              const live = one.items.filter(isOpen)
              const sure = live.filter((item) => item.status === 'accepted').length
              const image = photoOf(one.plan.city)
              return (
                <li key={one.plan.id}>
                  <button type="button" aria-pressed={one.plan.id === plan.id} onClick={() => agenda.pickTrip(one.plan.id)}>
                    <span className="hq-deck-photo">{image && <Image src={image} alt="" fill sizes="56px" />}</span>
                    <span className="sd-two"><b>{nameOf(one.plan)}</b><small>{span(one)}</small></span>
                    <Ring parts={[{ tone: 'mint', value: sure }]} total={live.length} label={w('{n} of {total} confirmed', { n: sure, total: live.length })} />
                  </button>
                </li>
              )
            })}
          </ul>
        )}

        <div className="hq-panel">
          <header>
            <Ring parts={[{ tone: 'mint', value: yes }]} total={open.length} label={w('{n} of {total} confirmed', { n: yes, total: open.length })}><b>{yes}<small>/{open.length}</small></b></Ring>
            <div>
              <h2>{nameOf(plan)}</h2>
              <p>{span(trip)} · {unit('person', plan.people)}</p>
              <p className="hq-when"><i aria-hidden="true" />{countdown}</p>
            </div>
            <TripDots trip={trip} />
          </header>

          <div ref={rail} className="hq-rail" role="group" aria-label={w('Schedule')}>
            <Lens at={`${plan.id}${day}`} />
            <button type="button" aria-pressed={day === null} onClick={agenda.pickAll}>{w('Whole trip')}</button>
            {days.map((one) => (
              <button key={one.dayIndex} type="button" aria-pressed={one.dayIndex === day} aria-current={one.date === now.day ? 'date' : undefined} aria-label={show(one.date, { weekday: 'long', day: 'numeric', month: 'long' })} onClick={() => agenda.pickDay(one.date)}>
                <small>{show(one.date, { weekday: 'short' })}</small>
                <b>{show(one.date, { day: 'numeric' })}</b>
              </button>
            ))}
          </div>

          <div className="hq-list" key={`${plan.id}-${day}`} style={{ '--way': way } as CSSProperties}>
            {shown ? (
              <>
                {home && <SunLine day={shown.date} at={sunAt} marks={marks} place={home} />}
                {lines.length === 0 && <p className="sd-quiet">{w('Nothing planned this day')}</p>}
                <ol className="hq-line">
                  {lines.map((line) => {
                    const { key, tone, Icon, when, title, note, pin, href, off, hours, row } = line
                    const drive = driveTo(key)
                    const state = today ? (line === current ? (hours[0] <= now.minutes ? 'now' : 'next') : hours[1] <= now.minutes ? 'done' : undefined) : undefined
                    const inside = (
                      <>
                        <i><Icon size={17} aria-hidden="true" /></i>
                        <span className="sd-two">
                          <small><bdi>{when}</bdi>{state === 'now' ? <em>{w('Now')}</em> : state === 'next' ? <em>{w('Next')}</em> : null}</small>
                          <b>{title}</b>
                          {note && <small className="hq-state">{note}</small>}
                        </span>
                      </>
                    )
                    const lead = { onPointerEnter: () => setLit(key), onPointerLeave: () => setLit(null), onFocus: () => setLit(key), onBlur: () => setLit(null) }
                    return (
                      <li key={key} data-tone={tone} data-off={off || undefined} data-free={row.kind === 'free' || row.kind === 'no-stay' || undefined} data-state={state} data-lit={(focus !== null && focus === pin) || undefined}>
                        {drive && <p className="hq-drive"><Car size={13} aria-hidden="true" /><bdi>{drive}</bdi></p>}
                        {pin ? (
                          <button type="button" className="hq-stop" aria-pressed={focus === pin} {...lead} onClick={() => look(pin)}>{inside}</button>
                        ) : href ? (
                          <Link className="hq-stop" href={href} {...lead}>{inside}</Link>
                        ) : (
                          <div className="hq-stop">{inside}</div>
                        )}
                        {pin && href && <Link className="sd-icon" href={href} aria-label={`${w('Open')} – ${title}`}><ChevronRight size={18} className="rtl:rotate-180" aria-hidden="true" /></Link>}
                      </li>
                    )
                  })}
                </ol>
              </>
            ) : (
              <ol className="hq-days">
                {days.map((one) => {
                  const live = one.entries.filter(({ item }) => !isOff(item))
                  return (
                    <li key={one.dayIndex}>
                      <button type="button" onClick={() => agenda.pickDay(one.date)}>
                        <span className="hq-date"><small>{show(one.date, { weekday: 'short' })}</small><b>{show(one.date, { day: 'numeric' })}</b></span>
                        <span className="sd-two">
                          <b>{dayName(one)}</b>
                          <small>{live.length ? live.map(({ item }) => titleOf(item)).join(' · ') : w('Nothing planned this day')}</small>
                        </span>
                        <span className="hq-dots" aria-hidden="true">{live.slice(0, 4).map(({ item }) => <i key={item.id} data-tone={TYPE_TONE[item.service?.type ?? 'activity']} />)}</span>
                        <ChevronRight size={17} className="rtl:rotate-180" aria-hidden="true" />
                      </button>
                    </li>
                  )
                })}
              </ol>
            )}
          </div>

          <footer>
            <Link href={tripHref(trip)} className="sd-main"><span>{w('Open the trip')}</span><i><ArrowRight size={18} className="rtl:rotate-180" aria-hidden="true" /></i></Link>
            <Link href={tripHref(trip, `?do=add&day=${day ?? Math.max(0, Math.min(1, plan.nights - 1))}`)} className="hq-round" aria-label={w('Add something')} title={w('Add something')}><Plus size={20} aria-hidden="true" /></Link>
            <button type="button" className="hq-round" aria-label={w('Share my trip')} title={w('Share my trip')} onClick={() => void share(trip)}><Share2 size={18} aria-hidden="true" /></button>
          </footer>
        </div>
      </section>
      <PlacePage page {...place.page} side={roomy} onCopied={() => say(w('Link copied'))} />
    </>
  )
}

/** The trip as /start would show it: its map first, the days on glass beside it, the other trips as cards. */
export function TripStage({ agenda, deck = true }: { agenda: Agenda; deck?: boolean }) {
  const w = useW()
  const { locale } = useDash()
  const { trips, photoOf } = useMe()
  if (trips === null) return <div className="hq sd-wait" aria-busy="true"><span /></div>
  if (!agenda.trip) {
    const photo = photoOf('Marrakech')
    return (
      <section className="hq hq--none">
        {photo && <Image src={photo} alt="" fill sizes="(max-width: 720px) 100vw, 1200px" priority />}
        <div className="hq-panel">
          <Sparkles size={26} aria-hidden="true" />
          <h2>{w('Where in Morocco next?')}</h2>
          <p>{w('Pick your airport, your cities and your dates. Your map and your days appear here.')}</p>
          <Link href="/me/new" className="sd-main"><span>{w('Plan a trip')}</span><i><ArrowRight size={18} className="rtl:rotate-180" aria-hidden="true" /></i></Link>
        </div>
      </section>
    )
  }
  return (
    <LanguageProvider key={locale}>
      <Stage agenda={agenda} trip={agenda.trip} deck={deck} />
    </LanguageProvider>
  )
}
