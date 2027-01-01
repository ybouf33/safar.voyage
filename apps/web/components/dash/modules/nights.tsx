'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { BedDouble, ChevronLeft, ChevronRight, MoonStar, Pencil, X } from 'lucide-react'
import { addDaysIso, nightCents, type ServiceDetails, type ServiceDto } from '@safar/shared'
import { INTL_TAG } from '@/components/landing/format'
import { moroccoToday } from '@/components/landing/planner/model'
import { apiFetch, apiPath } from '@/lib/api'
import { useDash } from '../i18n'
import { Empty, Head, useDates } from '../me/parts'
import { useW } from '../me/words'
import { PButton, refreshPartnerChrome } from '../partner-kit'
import { Tabs, useSpan } from '../pro/parts'
import { covers, isClosed, lastDay, sleepsOn, usePro } from '../pro/store'
import { Field, Num, PricesIn } from './fields'
import type { Quote } from '@safar/shared'
import { IN_EUROS, useCurrency, writePrice } from '@/lib/currency'

/** /partner/nights — every night with its own price and the rooms already taken. */
export function PartnerNights() {
  const w = useW()
  const { services, profile } = usePro()
  const villa = profile?.kind === 'villa'
  const rooms = (services ?? []).filter((one) => one.type === 'stay')
  const [picked, setPicked] = useState<string | null>(null)
  const room = rooms.find((one) => one.id === picked) ?? rooms[0]
  return (
    <>
      <Head title={w('Night prices')} body={w('Pick one night or several, then give them their price.')} />
      {services === null ? (
        <div className="sd-wait" aria-hidden="true"><span /><span /><span /></div>
      ) : !room ? (
        <Empty Icon={BedDouble} title={w(villa ? 'Add the house' : 'Add your first room')} body={w('Its nights appear here with their prices.')} action={<Link href="/partner/services?new=1" className="sd-main">{w(villa ? 'Add the house' : 'Add a room')}</Link>} />
      ) : (
        <>
          {rooms.length > 1 && <Tabs label={w('My rooms')} value={room.id} onPick={setPicked} options={rooms.map((one) => ({ id: one.id, label: one.title }))} />}
          <Nights key={room.id} room={room} />
        </>
      )}
    </>
  )
}

function Nights({ room }: { room: ServiceDto }) {
  const w = useW()
  const { t, locale, unit } = useDash()
  const { show } = useDates()
  const span = useSpan()
  const { booked, blocks, outside, say } = usePro()
  // This page speaks the currency the room is priced in.
  const { exchange: his } = useCurrency()
  const quote = room.details?.quote ?? null
  const exchange = quote ? { currency: quote.currency, rates: his.rates } : IN_EUROS
  const whole = (cents: number) => writePrice(cents, INTL_TAG[locale], exchange, { minimumFractionDigits: 0, maximumFractionDigits: 0 })
  const money = (cents: number) => writePrice(cents, INTL_TAG[locale], exchange)
  /** What he wrote for these nights, in the currency of the room. */
  const [written, setWritten] = useState<Quote | null>(null)
  const today = moroccoToday()
  const [month, setMonth] = useState(today.slice(0, 7))
  const [range, setRange] = useState<{ from: string; to: string } | null>(null)
  const [price, setPrice] = useState<number | undefined>()
  const [busy, setBusy] = useState(false)
  const total = room.details?.rooms ?? 1
  const special = room.details?.nightPrices ?? {}
  const cells = useMemo(() => {
    const first = `${month}-01`
    const start = addDaysIso(first, -((new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7))
    const days = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate()
    const last = `${month}-${String(days).padStart(2, '0')}`
    const list = Array.from({ length: 42 }, (_, index) => addDaysIso(start, index))
    return list.slice(0, Math.ceil((list.indexOf(last) + 1) / 7) * 7)
  }, [month])
  const turn = (step: number) => {
    const [year, index] = month.split('-').map(Number)
    setMonth(new Date(Date.UTC(year!, index! - 1 + step, 1)).toISOString().slice(0, 7))
  }
  /** The morning he leaves is not a night. */
  const takenOn = (day: string) => booked.filter((row) => row.service.id === room.id && covers(row, day) && day < lastDay(row)).length + outside.filter((one) => one.serviceId === room.id && sleepsOn(one, day)).length
  const closedOn = (day: string) => blocks.some((block) => (block.serviceId === null || block.serviceId === room.id) && isClosed(block, day))

  const pick = (day: string) => {
    const next = !range || range.from !== range.to ? { from: day, to: day } : day === range.from ? null : { from: day < range.from ? day : range.from, to: day < range.from ? range.from : day }
    setRange(next)
    if (next) setPrice(nightCents(room, next.from))
    setWritten(quote && { currency: quote.currency, cents: {} })
  }
  const nights: string[] = []
  if (range) for (let day = range.from; day <= range.to; day = addDaysIso(day, 1)) nights.push(day)
  const own = nights.filter((day) => special[day])

  const save = async (cents: number | null) => {
    setBusy(true)
    // Nights that are over have no price to keep.
    const next = Object.fromEntries(Object.entries(special).filter(([day]) => day >= today))
    for (const day of nights) {
      if (cents === null) delete next[day]
      else next[day] = cents
    }
    // Nights without an amount of his own are counted from their euros by the API.
    const kept = quote && { currency: quote.currency, cents: Object.fromEntries(Object.entries(quote.cents).filter(([path]) => !nights.some((day) => path === `nightPrices.${day}`))) }
    if (kept && cents !== null && written?.cents.night) for (const day of nights) kept.cents[`nightPrices.${day}`] = written.cents.night
    try {
      const details: ServiceDetails = { ...(room.details ?? {}), nightPrices: next, quote: kept }
      await apiFetch(apiPath(`/partner/services/${room.id}`), { method: 'PATCH', body: JSON.stringify({ details }) })
      say(w('Prices saved'))
      setRange(null)
      refreshPartnerChrome()
    } catch (caught) {
      say(caught instanceof Error && !(caught instanceof TypeError) ? w(caught.message) : t('common.connectionError'), { bad: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="pro-cal">
      <section className="sd-card">
        <header>
          <h2>{new Intl.DateTimeFormat(INTL_TAG[locale], { month: 'long', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`))} <span>{month.slice(0, 4)}</span></h2>
          <button type="button" className="sd-icon" aria-label={w('Previous month')} disabled={month <= today.slice(0, 7)} onClick={() => turn(-1)}><ChevronLeft size={19} className="rtl:rotate-180" aria-hidden="true" /></button>
          <button type="button" className="sd-icon" aria-label={w('Next month')} onClick={() => turn(1)}><ChevronRight size={19} className="rtl:rotate-180" aria-hidden="true" /></button>
        </header>
        <div className="pro-week" aria-hidden="true">{cells.slice(0, 7).map((day) => <span key={day}>{show(day, { weekday: 'short' })}</span>)}</div>
        <div key={month} className="pro-month pm-nights">
          {cells.map((day) => {
            const taken = takenOn(day)
            const inside = range !== null && range.from <= day && day <= range.to
            return (
              <button
                key={day}
                type="button"
                disabled={day < today}
                data-out={day.slice(0, 7) !== month || undefined}
                data-past={day < today || undefined}
                data-off={closedOn(day) ? 'all' : undefined}
                data-own={special[day] ? true : undefined}
                data-full={taken >= total || undefined}
                data-edge={(inside && (day === range.from || day === range.to)) || undefined}
                aria-pressed={inside}
                aria-current={day === today ? 'date' : undefined}
                aria-label={`${show(day, { weekday: 'long', day: 'numeric', month: 'long' })}, ${money(nightCents(room, day))}`}
                onClick={() => pick(day)}
              >
                <b>{Number(day.slice(8))}</b>
                <strong><bdi>{whole(nightCents(room, day))}</bdi></strong>
                {taken > 0 && <small>{taken >= total ? w('Full') : w('{n} of {total} taken', { n: taken, total })}</small>}
              </button>
            )
          })}
        </div>
      </section>
      <div className="sd-stack">
        {range ? (
          <section className="sd-card pro-pane">
            <header><h2>{span(range.from, range.to)}</h2><button type="button" className="sd-icon" aria-label={w('Close')} onClick={() => setRange(null)}><X size={19} aria-hidden="true" /></button></header>
            <p>{range.from === range.to ? w('Tap another day to pick several nights.') : unit('night', nights.length)}</p>
            <PricesIn target={{}} quote={written} onQuote={(change) => setWritten(change)}><Field label="Price of each night" id="n-price"><Num key={range.from} id="n-price" money path="night" placeholder="60" value={price} onChange={setPrice} /></Field></PricesIn>
            <PButton disabled={busy || !price} onClick={() => price && void save(price)}>{busy ? w('Saving…') : w('Save the price')}</PButton>
            {own.length > 0 && <PButton variant="secondary" disabled={busy} onClick={() => void save(null)}>{w('Back to the usual price')}</PButton>}
          </section>
        ) : null}
        <section className="sd-card pro-pane">
          <header><h2>{w('Usual prices')}</h2><Link href={`/partner/services?edit=${room.id}`} className="sd-icon" aria-label={w('Change the usual prices')}><Pencil size={18} aria-hidden="true" /></Link></header>
          <dl className="pm-lines">
            <div><dt>{w('Every night')}</dt><dd><bdi>{money(room.priceCents)}</bdi></dd></div>
            {room.details?.weekendCents ? <div><dt>{w('Friday and Saturday')}</dt><dd><bdi>{money(room.details.weekendCents)}</bdi></dd></div> : null}
            {room.details?.highCents ? <div><dt>{w('June to September')}</dt><dd><bdi>{money(room.details.highCents)}</bdi></dd></div> : null}
            <div><dt>{w('Minimum stay')}</dt><dd>{unit('night', room.minNights)}</dd></div>
            <div><dt>{w('Rooms of this kind')}</dt><dd>{total}</dd></div>
          </dl>
          <p className="pm-hint"><MoonStar size={15} aria-hidden="true" />{w('A price you give to a night always wins over the usual ones.')}</p>
        </section>
      </div>
    </div>
  )
}
