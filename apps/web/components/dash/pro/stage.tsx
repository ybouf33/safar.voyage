'use client'

import dynamic from 'next/dynamic'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ArrowRight, CalendarOff, CheckCircle2, ChevronRight, Plus, type LucideIcon } from 'lucide-react'
import { addDaysIso, cleanServiceTitle, moduleOf, type ServiceDto } from '@safar/shared'
import { LanguageProvider } from '@/components/landing/language'
import type { Cover, Pin, Shot } from '@/components/landing/planner/map'
import { moroccoToday } from '@/components/landing/planner/model'
import { PlacePage, sharePlace, usePlace } from '@/components/landing/planner/place-page'
import type { LonLat } from '@/components/landing/planner/road'
import { serviceSubject } from '@/components/landing/trip/trip-map'
import type { DashKey } from '../dict'
import { useDash } from '../i18n'
import { Lens, Ring, TYPE_ICON, TYPE_TONE, useDates, type Tone } from '../me/parts'
import { useW } from '../me/words'
import { useClock, useLeft, useRowSpan } from './parts'
import { useRoad, useRoadText } from './road-map'
import { covers, firstDay, isClosed, lastDay, nameOfRow, usePro, type Row } from './store'
import '@/components/landing/planner/planner.css'
import '@/components/landing/trip/trip.css'
import '../me/hq.css'

const PlannerMap = dynamic(() => import('@/components/landing/planner/map').then((module) => module.PlannerMap), { ssr: false })

/** From this width on the desk stands beside the map; below it, it is a sheet under the map. */
const ROOMY = 720
const PANEL = 372
const DAYS = 14

/** What happens with a booking on one day. */
export function momentOf(row: Row, day: string): string {
  if (row.service.type !== 'stay') return row.service.type === 'transport' ? 'Transport' : 'Activity'
  return day === firstDay(row) ? 'Check-in' : day === lastDay(row) ? 'Check-out' : 'Staying with you'
}

type Line = { key: string; tone: Tone; Icon: LucideIcon; when: string; title: string; note?: string; href: string; pin?: string }

function Desk() {
  const w = useW()
  const router = useRouter()
  const { t, dir, unit, money } = useDash()
  const { profile, waiting, ahead, services, blocks, summary, photoOf, spotOf, cityName, say } = usePro()
  const { show } = useDates()
  const span = useRowSpan()
  const left = useLeft()
  const now = useClock()
  const place = usePlace()
  const roadText = useRoadText()
  const module = profile ? moduleOf(profile) : 'stay'
  /** A house and an agency do not move: their day needs no map. */
  const plain = module === 'stay' || module === 'rental'
  const drives = module === 'driver'
  const markOf = (row: Row) => (drives ? row.item.id : row.service.id)
  const today = moroccoToday()
  const days = useMemo(() => Array.from({ length: DAYS }, (_, index) => addDaysIso(today, index)), [today])
  /** Null shows what waits for an answer. */
  const [day, setDay] = useState<string | null>(null)
  const [focus, setFocus] = useState<string | null>(null)
  const [lit, setLit] = useState<string | null>(null)
  const [works, setWorks] = useState<boolean | null>(null)

  const root = useRef<HTMLElement>(null)
  const rail = useRef<HTMLDivElement>(null)
  const [broad, setRoomy] = useState(false)
  const roomy = broad && !plain
  useLayoutEffect(() => {
    const node = root.current
    if (!node) return
    const watch = new ResizeObserver(() => setRoomy(node.clientWidth >= ROOMY))
    watch.observe(node)
    return () => watch.disconnect()
  }, [])
  // The rail follows the day, wherever it was picked. Later days push in from the end.
  const before = useRef(day ?? '')
  const way = (day ?? '') >= before.current ? 1 : -1
  useEffect(() => {
    before.current = day ?? ''
    setLit(null)
    const row = rail.current
    const chip = row?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (row && chip) row.scrollBy({ left: chip.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - chip.clientWidth) / 2, behavior: 'smooth' })
  }, [day])

  // ---- his services on the map; without a single place, the city he works in
  const city = profile?.city ?? ''
  const home = city ? spotOf(city) : null
  const placed = useMemo(() => (services ?? []).filter((one) => one.active && one.lat !== null && one.lon !== null), [services])
  const words = (service: ServiceDto) => ({
    type: t(`types.${service.type}` as DashKey),
    facts: service.level ? [t(`level.${service.level}` as DashKey)] : [],
    price: service.priceCents > 0 ? money(service.priceCents) : '',
  })
  const pins = useMemo<Pin[]>(() => {
    if (placed.length === 0) return home ? [{ id: 'home', kind: 'city', lat: home.lat, lon: home.lon, label: '', name: cityName(city), title: cityName(city), chosen: true }] : []
    return placed.map((service): Pin => {
      const title = cleanServiceTitle(service.title) || service.title
      const said = words(service)
      return {
        id: service.id,
        kind: service.type === 'stay' ? 'stay' : service.type === 'activity' ? 'activity' : 'place',
        lat: service.lat!,
        lon: service.lon!,
        label: said.price,
        name: title,
        title,
        active: focus === service.id,
        lit: lit === service.id,
        card: { title, price: said.price, meta: service.location ?? cityName(service.city), imageUrl: service.imageUrl, type: said.type, facts: said.facts, phone: service.phone, website: service.website, chooseLabel: t('common.edit') },
      }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `words` follows the language, as `t` does
  }, [placed, home?.lat, home?.lon, city, focus, lit, t, money, cityName])
  const shot = useMemo<Shot>(() => {
    const points = placed.map((one): LonLat => [one.lon!, one.lat!])
    const only: LonLat | null = points.length === 1 ? points[0]! : points.length === 0 && home ? [home.lon, home.lat] : null
    if (only) return { kind: 'spot', lat: only[1], lon: only[0], zoom: points.length ? 13.6 : 11, pitch: 30, bearing: 0 }
    return points.length ? { kind: 'way', id: `${points.join('|')}|${roomy}`, points } : { kind: 'all' }
  }, [placed, home?.lat, home?.lon, roomy]) // eslint-disable-line react-hooks/exhaustive-deps -- its numbers are what counts
  // ---- a driver sees the road of the order he looks at, or of the next one
  const orders = [...waiting, ...ahead].filter((row) => row.road && row.road.length > 1)
  const order = drives ? (orders.find((row) => row.item.id === lit) ?? orders.find((row) => day !== null && covers(row, day)) ?? orders[0]) : undefined
  const drive = useRoad(order?.road ?? [])
  const next = ahead.slice(0, 8)
  const many = next.length > 0
  const cover = useMemo<Cover>(() => {
    if (!roomy) return { top: 14, right: 6, bottom: many ? 124 : 44, left: 6 }
    const beside = PANEL + 28
    return { top: 16, bottom: many ? 104 : 18, left: dir === 'rtl' ? 14 : beside, right: dir === 'rtl' ? beside : 14 }
  }, [roomy, many, dir])

  // ---- one day of his diary
  const lines = useMemo<Line[]>(() => {
    if (!day) return []
    const own = ahead
      .filter((row) => covers(row, day))
      .map((row): Line => ({
        key: row.item.id,
        tone: TYPE_TONE[row.service.type],
        Icon: TYPE_ICON[row.service.type],
        when: w(momentOf(row, day)),
        title: `${row.plan.travellerName} · ${unit('person', row.plan.people)}`,
        note: roadText(row.road) ?? nameOfRow(row),
        href: `/partner/inbox?item=${row.item.id}`,
        pin: markOf(row),
      }))
    const shut = blocks
      .filter((block) => isClosed(block, day))
      .map((block): Line => ({
        key: block.id,
        tone: 'grey',
        Icon: CalendarOff,
        when: w('Closed'),
        title: block.serviceTitle ?? w('All my services'),
        note: block.note || undefined,
        href: `/partner/calendar?day=${day}`,
      }))
    return [...own, ...shut]
  }, [day, ahead, blocks, unit, w]) // eslint-disable-line react-hooks/exhaustive-deps -- the module of a business never changes

  const answered = (summary?.accepted ?? 0) + (summary?.declined ?? 0)
  const all = answered + waiting.length
  const photo = city ? photoOf(city) : null
  const pick = (row: Row) => {
    const at = firstDay(row) < today ? today : firstDay(row)
    if (days.includes(at)) setDay(at)
    else router.push(`/partner/calendar?day=${at}`)
  }

  return (
    <>
      <section ref={root} className="hq" data-plain={plain || undefined} data-roomy={roomy || undefined} data-deck={(many && !plain) || undefined} aria-label={profile?.name ?? t('partner.workspace')}>
        {!plain && (
        <div className="hq-scene tp-map">
          {photo && <Image src={photo} alt="" fill sizes="(max-width: 720px) 100vw, 1200px" priority />}
          {works !== false && pins.length > 0 && (
            <div className="tp-map-in" data-ready={works || undefined} style={{ '--cover-t': `${cover.top}px`, '--cover-b': `${cover.bottom}px` } as CSSProperties}>
              <PlannerMap
                pins={order ? drive.pins : pins}
                road={order ? drive.road : null}
                shot={order ? drive.shot : shot}
                cover={cover}
                shown
                calm
                onPin={(pin) => pin.card && setFocus(focus === pin.id ? null : pin.id)}
                onCard={(pin) => router.push(`/partner/services?edit=${pin.id}`)}
                onDetails={(pin, card) => {
                  if (pin.kind === 'spot') return place.show({ kind: 'spot', osm: pin.osm, title: pin.title, query: pin.card?.query, lat: pin.lat, lon: pin.lon, type: pin.card?.type }, card)
                  const service = placed.find((one) => one.id === pin.id)
                  const subject = service ? serviceSubject(service, words(service)) : null
                  if (subject) place.show(subject, card)
                }}
                onShare={(pin) => void sharePlace({ title: pin.title, meta: pin.card?.meta, lat: pin.lat, lon: pin.lon }).then((copied) => copied && say(w('Link copied')))}
                onBlank={() => setFocus(null)}
                onReady={setWorks}
              />
            </div>
          )}
        </div>
        )}

        {many && !plain && (
          <ul className="hq-deck" aria-label={w('Next bookings')}>
            {next.map((row) => {
              const image = photoOf(row.plan.city)
              return (
                <li key={row.item.id} onPointerEnter={() => setLit(markOf(row))} onFocus={() => setLit(markOf(row))} onPointerLeave={() => setLit(null)}>
                  <button type="button" aria-pressed={day !== null && covers(row, day)} onClick={() => pick(row)}>
                    <span className="hq-deck-photo">{image && <Image src={image} alt="" fill sizes="56px" />}</span>
                    <span className="sd-two"><b>{row.plan.travellerName}</b><small>{span(row)}</small></span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}

        <div className="hq-panel">
          <header>
            <Ring parts={[{ tone: 'mint', value: answered }]} total={all} label={w('{n} of {total} answered', { n: answered, total: all })}><b>{waiting.length}</b></Ring>
            <div>
              <h2>{profile?.name ?? '—'}</h2>
              <p>{cityName(city)}</p>
              <p className="hq-when">{waiting.length > 0 && <i aria-hidden="true" />}{waiting.length > 0 ? w('To answer: {n}', { n: waiting.length }) : w('Every request has its answer.')}</p>
            </div>
          </header>

          <div ref={rail} className="hq-rail" role="group" aria-label={t('nav.calendar')}>
            <Lens at={day ?? 'requests'} />
            <button type="button" aria-pressed={day === null} onClick={() => setDay(null)}>{w('To answer')}</button>
            {days.map((one) => (
              <button
                key={one}
                type="button"
                aria-pressed={one === day}
                aria-current={one === today ? 'date' : undefined}
                aria-label={show(one, { weekday: 'long', day: 'numeric', month: 'long' })}
                data-busy={ahead.some((row) => covers(row, one)) || undefined}
                data-off={blocks.some((block) => block.serviceId === null && isClosed(block, one)) || undefined}
                onClick={() => setDay(one)}
              >
                <small>{show(one, { weekday: 'short' })}</small>
                <b>{show(one, { day: 'numeric' })}</b>
              </button>
            ))}
          </div>

          <div className="hq-list" key={day ?? 'requests'} style={{ '--way': way } as CSSProperties}>
            {day === null ? (
              waiting.length === 0 ? (
                <div className="pro-clear">
                  <CheckCircle2 size={26} aria-hidden="true" />
                  <b>{t('partner.inboxEmpty')}</b>
                  <p>{t('partner.inboxEmptyBody')}</p>
                </div>
              ) : (
                <ol className="hq-days">
                  {waiting.map((row) => {
                    const Icon = TYPE_ICON[row.service.type]
                    const time = left(row, now)
                    return (
                      <li key={row.item.id} onPointerEnter={() => setLit(markOf(row))} onFocus={() => setLit(markOf(row))} onPointerLeave={() => setLit(null)}>
                        <Link href={`/partner/inbox?status=sent&item=${row.item.id}`} className="pro-ask">
                          <span className="sd-chip" data-tone={TYPE_TONE[row.service.type]}><Icon size={18} aria-hidden="true" /></span>
                          <span className="sd-two">
                            <b>{(drives && roadText(row.road)) || nameOfRow(row)}</b>
                            <small>{span(row)} · {unit('person', row.plan.people)}</small>
                            {time && <small className="pro-left" data-tone={time.tone}>{time.text}</small>}
                          </span>
                          <ChevronRight size={17} className="rtl:rotate-180" aria-hidden="true" />
                        </Link>
                      </li>
                    )
                  })}
                </ol>
              )
            ) : lines.length === 0 ? (
              <div className="pro-clear">
                <b>{w('Nothing planned this day')}</b>
                <Link href={`/partner/calendar?day=${day}`} className="sd-soft"><CalendarOff size={16} aria-hidden="true" />{w('Close this day')}</Link>
              </div>
            ) : (
              <ol className="hq-line">
                {lines.map(({ key, tone, Icon, when, title, note, href, pin }) => (
                  <li key={key} data-tone={tone}>
                    <Link className="hq-stop" href={href} onPointerEnter={() => setLit(pin ?? null)} onPointerLeave={() => setLit(null)}>
                      <i><Icon size={17} aria-hidden="true" /></i>
                      <span className="sd-two"><small>{when}</small><b>{title}</b>{note && <small>{note}</small>}</span>
                    </Link>
                    <ChevronRight size={17} className="pro-go rtl:rotate-180" aria-hidden="true" />
                  </li>
                ))}
              </ol>
            )}
          </div>

          <footer>
            <Link href={day === null ? '/partner/inbox' : '/partner/calendar'} className="sd-main">
              <span>{day === null ? t('partner.openInbox') : w('Open the calendar')}</span>
              <i><ArrowRight size={18} className="rtl:rotate-180" aria-hidden="true" /></i>
            </Link>
            {profile?.kind !== 'villa' && <Link href="/partner/services?new=1" className="hq-round" aria-label={t('partner.addService')} title={t('partner.addService')}><Plus size={20} aria-hidden="true" /></Link>}
            <Link href="/partner/calendar" className="hq-round" aria-label={w('Close dates')} title={w('Close dates')}><CalendarOff size={18} aria-hidden="true" /></Link>
          </footer>
        </div>
      </section>
      <PlacePage page {...place.page} side={roomy} onCopied={() => say(w('Link copied'))} />
    </>
  )
}

/** What waits for an answer and the next two weeks; for a driver and a guide, beside the map of where they go. */
export function DeskStage() {
  const { locale } = useDash()
  const { rows, services } = usePro()
  if (rows === null || services === null) return <div className="hq sd-wait" aria-busy="true"><span /></div>
  return (
    <LanguageProvider key={locale}>
      <Desk />
    </LanguageProvider>
  )
}
