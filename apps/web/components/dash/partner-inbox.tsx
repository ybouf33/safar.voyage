'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import { CalendarDays, Check, ChevronLeft, Hourglass, House, Inbox, MapPin, MessageCircle, Phone, PlaneLanding, ReceiptText, Send, Sparkles, Users, X, type LucideIcon } from 'lucide-react'
import type { PartnerModule } from '@safar/shared'
import { apiFetch, apiPath } from '@/lib/api'
import type { DashKey } from './dict'
import { useDash } from './i18n'
import { Empty, Head, Pill, Ring, TYPE_ICON, TYPE_TONE, useDates } from './me/parts'
import { useW } from './me/words'
import { refreshPartnerChrome } from './partner-kit'
import { AnswerPill, DayStrip, Tabs, useClock, useLeft, useRowSpan } from './pro/parts'
import { OrderRoad, useRoadText } from './pro/road-map'
import { firstDay, isWaiting, lastDay, nameOfRow, stateOf, usePro, type Row } from './pro/store'

const FILTERS = ['all', 'sent', 'offered', 'accepted', 'declined', 'expired'] as const
type Filter = (typeof FILTERS)[number]

/** /partner/inbox — every request, with his own diary beside the answer. */
export function PartnerInbox() {
  const w = useW()
  const { t } = useDash()
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const { rows, waiting } = usePro()
  const asked = params.get('status') as Filter | null
  const filter: Filter = asked && FILTERS.includes(asked) ? asked : 'all'
  const wanted = params.get('item')

  const count = (status: Filter) => (rows ?? []).filter((row) => status === 'all' || stateOf(row) === status).length
  // What waits comes first, the oldest on top; the rest stays as it came, the newest first.
  const list = filter === 'sent' ? waiting : filter === 'all' ? [...waiting, ...(rows ?? []).filter((row) => !isWaiting(row))] : (rows ?? []).filter((row) => stateOf(row) === filter)
  const chosen = list.find(({ item }) => item.id === wanted) ?? list[0]

  const go = (status: Filter, item?: string) => {
    const next = new URLSearchParams()
    if (status !== 'all') next.set('status', status)
    if (item) next.set('item', item)
    const query = next.toString()
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
  }

  return (
    <>
      <Head title={t('inbox.title')} body={t('inbox.subtitle')} />
      <Tabs
        label={t('inbox.title')}
        value={filter}
        onPick={(id) => go(id)}
        options={[
          { id: 'all', label: t('inbox.filter.all'), count: count('all') },
          { id: 'sent', label: w('To answer'), count: count('sent') },
          ...(count('offered') > 0 || filter === 'offered' ? [{ id: 'offered' as const, label: w('The traveller decides'), count: count('offered') }] : []),
          { id: 'accepted', label: w('Accepted'), count: count('accepted') },
          { id: 'declined', label: w('Declined'), count: count('declined') },
          { id: 'expired', label: w('No answer'), count: count('expired') },
        ]}
      />
      {rows === null ? (
        <div className="sd-wait" aria-hidden="true"><span /><span /><span /><span /></div>
      ) : !chosen ? (
        <Empty
          Icon={Inbox}
          title={filter === 'all' ? t('inbox.empty') : t('inbox.emptyFiltered')}
          body={t('inbox.emptyBody')}
          action={filter === 'all' ? <Link href="/partner/services" className="sd-soft">{t('partner.shortcutServices')}</Link> : <button type="button" className="sd-soft" onClick={() => go('all')}>{t('inbox.emptyFilteredAction')}</button>}
        />
      ) : (
        <div className="pro-desk" data-open={wanted !== null || undefined}>
          <ul className="pro-list">
            {list.map((row) => <RequestRow key={row.item.id} row={row} on={row === chosen} onPick={() => go(filter, row.item.id)} />)}
          </ul>
          <div className="pro-side">
            <button type="button" className="sd-back pro-back" onClick={() => go(filter)}><ChevronLeft size={18} className="rtl:rotate-180" aria-hidden="true" />{t('common.back')}</button>
            <Request key={chosen.item.id} row={chosen} />
          </div>
        </div>
      )}
    </>
  )
}

function RequestRow({ row, on, onPick }: { row: Row; on: boolean; onPick: () => void }) {
  const { unit, money } = useDash()
  const span = useRowSpan()
  const left = useLeft()
  const now = useClock()
  const { item, plan, service } = row
  const roadText = useRoadText()
  const Icon = TYPE_ICON[service.type]
  const time = isWaiting(row) ? left(row, now) : null
  const price = item.confirmedPriceCents ?? item.offeredPriceCents ?? item.proposedTotalCents
  return (
    <li>
      <button type="button" className="pro-row" aria-pressed={on} onClick={onPick}>
        {time ? (
          <span className="pro-time"><Ring parts={[{ tone: time.tone, value: time.share }]} total={1} label={time.text} /><i data-tone={TYPE_TONE[service.type]}><Icon size={17} aria-hidden="true" /></i></span>
        ) : (
          <span className="sd-chip" data-tone={TYPE_TONE[service.type]}><Icon size={18} aria-hidden="true" /></span>
        )}
        <span className="sd-two">
          <b>{plan.travellerName}</b>
          <span>{roadText(row.road) ?? nameOfRow(row)}</span>
          <small>{span(row)} · {unit('person', plan.people)}</small>
        </span>
        <span className="pro-end">
          {price ? <b><bdi>{money(price)}</bdi></b> : null}
          {time ? <small className="pro-left" data-tone={time.tone}>{time.text}</small> : <AnswerPill row={row} />}
        </span>
      </button>
    </li>
  )
}

function Fact({ Icon, label, children }: { Icon: LucideIcon; label: string; children: ReactNode }) {
  return (
    <div>
      <Icon size={17} aria-hidden="true" />
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

/** Why he says no, in the words of his own business. */
const REASONS: Record<PartnerModule, string[]> = {
  stay: ['We are fully booked on these dates', 'We are closed on these dates', 'The group is too large for us'],
  driver: ['I already have a ride at this time', 'I do not drive this road', 'The group is too large for my car', 'I am not working that day'],
  rental: ['No car is free on these dates', 'This car is in repair', 'We are closed on these dates'],
  activity: ['The outing is full', 'There are too few participants', 'The weather does not allow it', 'We are closed on these dates'],
}
const moduleOfRow = ({ service }: Row): PartnerModule => (service.type === 'transport' ? (service.details?.car ? 'rental' : 'driver') : service.type)

const WORD: Record<PartnerModule, string> = { stay: 'High season, larger room…', driver: 'Toll, night hours, longer road…', rental: 'High season, delivery to the airport…', activity: 'Private outing, transport included…' }

function Request({ row }: { row: Row }) {
  const w = useW()
  const { t, unit, money } = useDash()
  const { show } = useDates()
  const { photoOf, cityName, say } = usePro()
  const span = useRowSpan()
  const left = useLeft()
  const now = useClock()
  const { item, plan, service } = row
  const offered = item.proposedTotalCents
  /** The other price he asked for, while the traveller thinks about it. */
  const asked = stateOf(row) === 'offered' ? item.offeredPriceCents : null
  const [changing, setChanging] = useState(false)
  const [word, setWord] = useState(item.offerNote ?? '')
  const [price, setPrice] = useState(asked ?? offered ? String((asked ?? offered)! / 100) : '')
  const [saying, setSaying] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const cents = Math.round(Number(price.replace(',', '.')) * 100)
  const valid = Number.isFinite(cents) && cents > 0
  const photo = photoOf(service.city) ?? photoOf(plan.city)
  const time = isWaiting(row) ? left(row, now) : null
  const fits = valid && cents === offered
  const cities = plan.cities?.length ? plan.cities : [plan.city]

  async function answer(path: 'accept' | 'decline', body: object, done: string) {
    setBusy(true)
    setError(null)
    try {
      const { state } = await apiFetch<{ state?: 'accepted' | 'offered' }>(apiPath(`/partner/items/${item.id}/${path}`), { method: 'POST', body: JSON.stringify(body) })
      say(state === 'offered' ? w('Your price is sent. The traveller accepts or refuses it.') : done)
      setChanging(false)
      setSaying(false)
      refreshPartnerChrome()
    } catch (caught) {
      setError(caught instanceof Error && !(caught instanceof TypeError) ? w(caught.message) : t('common.connectionError'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="pro-request">
      <header className="pro-hero">
        {photo && <Image src={photo} alt="" fill sizes="(max-width: 940px) 100vw, 900px" />}
        <div>
          <span className="pro-chips"><AnswerPill row={row} />{time && <Pill tone={time.tone}>{time.text}</Pill>}</span>
          <h2>{nameOfRow(row)}</h2>
          <p>{plan.travellerName} · {span(row)}</p>
        </div>
      </header>

      <dl className="pro-facts">
        <Fact Icon={CalendarDays} label={t('inbox.dates')}>{lastDay(row) !== firstDay(row) ? `${show(firstDay(row), { weekday: 'short', day: 'numeric', month: 'short' })} – ${show(lastDay(row), { weekday: 'short', day: 'numeric', month: 'short' })}` : show(firstDay(row), { weekday: 'long', day: 'numeric', month: 'long' })}</Fact>
        <Fact Icon={Users} label={t('inbox.people')}>{unit('person', plan.people)}{plan.children > 0 ? ` · ${w('children: {n}', { n: plan.children })}` : ''}</Fact>
        <Fact Icon={MapPin} label={w('The trip')}>{cities.map(cityName).join(' · ')} · {unit('night', plan.nights)}</Fact>
        {plan.arrivalClock && <Fact Icon={PlaneLanding} label={w('Landing')}>{show(plan.startDate)} · <bdi>{plan.arrivalClock}</bdi></Fact>}
        <Fact Icon={ReceiptText} label={t('inbox.proposedPrice')}>{offered ? <><bdi>{money(offered)}</bdi>{item.unitPriceCents && item.quantity > 1 ? <small> {item.quantity} × <bdi>{money(item.unitPriceCents)}</bdi></small> : null}</> : w('On request')}</Fact>
        {(plan.interests.length > 0 || plan.activities.length > 0) && <Fact Icon={Sparkles} label={w('Likes')}>{plan.interests.length > 0 ? plan.interests.map((one) => t(`interest.${one}` as DashKey)).join(' · ') : plan.activities.join(' · ')}</Fact>}
      </dl>

      {row.road && row.road.length > 0 && <OrderRoad stops={row.road} price={item.confirmedPriceCents ?? asked ?? offered ? money((item.confirmedPriceCents ?? asked ?? offered)!) : null} />}

      {row.contact && (
        <section className="pro-contact">
          {row.contact.phone && (
            <p>
              <span className="sd-two"><small>{w('Phone of {name}', { name: plan.travellerName })}</small><b><bdi dir="ltr">{row.contact.phone}</bdi></b></span>
              <a className="sd-icon" href={`tel:${row.contact.phone.replace(/[^\d+]/g, '')}`} aria-label={w('Call')}><Phone size={18} aria-hidden="true" /></a>
              <a className="sd-icon" href={`https://wa.me/${row.contact.phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" aria-label="WhatsApp"><MessageCircle size={18} aria-hidden="true" /></a>
            </p>
          )}
          {row.contact.stay && <p><House size={18} aria-hidden="true" /><span className="sd-two"><small>{w('Sleeps at')}</small><b>{row.contact.stay}</b></span></p>}
        </section>
      )}

      {isWaiting(row) && <DayStrip row={row} />}

      {asked !== null && !changing ? (
        <section className="pro-answer">
          <div className="pro-offer" role="status">
            <Hourglass size={20} aria-hidden="true" />
            <span className="sd-two"><b>{w('The traveller decides about your price')}</b><small>{offered ? <><s><bdi>{money(offered)}</bdi></s> <bdi>{money(asked)}</bdi></> : <bdi>{money(asked)}</bdi>}{item.offerNote ? ` · ${item.offerNote}` : ''}</small></span>
          </div>
          {error && <p role="alert" className="pro-error">{error}</p>}
          <div className="pro-acts">
            {offered ? <button type="button" className="sd-main" disabled={busy} onClick={() => void answer('accept', { confirmedPriceCents: offered, message: '' }, t('inbox.acceptSuccess'))}><span>{w('Accept at the first price')} · <bdi>{money(offered)}</bdi></span><i><Check size={18} aria-hidden="true" /></i></button> : null}
            <button type="button" className="sd-soft" disabled={busy} onClick={() => setChanging(true)}>{w('Change my price')}</button>
          </div>
        </section>
      ) : item.status === 'sent' ? (
        <section className="pro-answer">
          <h3>{t('inbox.answerTitle')}</h3>
          <div className="pro-price">
            <label htmlFor="pro-price">{t('inbox.finalPrice')}</label>
            <span><i aria-hidden="true">€</i><input id="pro-price" inputMode="decimal" dir="ltr" autoComplete="off" placeholder="0" value={price} onChange={(event) => setPrice(event.target.value)} /></span>
            {offered ? (
              <div role="group" aria-label={t('inbox.finalPrice')}>
                {[-10, 0, 10].map((step) => {
                  const value = Math.round((offered * (100 + step)) / 10_000)
                  return <button key={step} type="button" aria-pressed={cents === value * 100 || (step === 0 && cents === offered)} onClick={() => setPrice(String(step === 0 ? offered / 100 : value))}>{step === 0 ? w('As proposed') : <bdi>{step > 0 ? '+' : '−'}{Math.abs(step)}%</bdi>}</button>
                })}
              </div>
            ) : null}
          </div>
          {valid && !fits && (
            <div className="pro-field pro-word">
              <label htmlFor="pro-word">{w('Why this price (optional)')}</label>
              <input id="pro-word" className="pro-input" maxLength={300} placeholder={w(WORD[moduleOfRow(row)])} value={word} onChange={(event) => setWord(event.target.value)} />
              <p>{w('The traveller sees your price first and accepts or refuses it. Nothing is booked before.')}</p>
            </div>
          )}
          {error && <p role="alert" className="pro-error">{error}</p>}
          <div className="pro-acts">
            <button type="button" className="sd-main" disabled={busy || !valid} onClick={() => void answer('accept', { confirmedPriceCents: cents, message: fits ? '' : word.trim() }, t('inbox.acceptSuccess'))}>
              <span>{busy && !saying ? t('inbox.accepting') : valid ? <>{w(fits ? 'Accept' : 'Send my price')} · <bdi>{money(cents)}</bdi></> : w('Accept')}</span>
              <i>{valid && !fits ? <Send size={17} className="rtl:-scale-x-100" aria-hidden="true" /> : <Check size={18} aria-hidden="true" />}</i>
            </button>
            <button type="button" className="sd-soft pro-danger" aria-expanded={saying} disabled={busy} onClick={() => setSaying(!saying)}><X size={17} aria-hidden="true" />{t('inbox.decline')}</button>
          </div>
          {saying && (
            <form
              className="pro-no"
              onSubmit={(event) => {
                event.preventDefault()
                if (reason.trim()) void answer('decline', { reason: reason.trim() }, t('inbox.declineSuccess'))
              }}
            >
              <label htmlFor="pro-reason">{t('inbox.reason')}</label>
              <div className="pro-reasons">
                {REASONS[moduleOfRow(row)].map((one) => <button key={one} type="button" aria-pressed={reason === w(one)} onClick={() => setReason(w(one))}>{w(one)}</button>)}
              </div>
              <input id="pro-reason" className="pro-input" maxLength={500} placeholder={t('inbox.reasonPlaceholder')} value={reason} onChange={(event) => setReason(event.target.value)} />
              <button type="submit" className="sd-main pro-bad" disabled={busy || !reason.trim()}>{busy ? t('inbox.declining') : w('Decline the request')}</button>
            </form>
          )}
        </section>
      ) : (
        <section className="pro-answer pro-answer--done">
          {item.status === 'accepted' && item.confirmedPriceCents !== null && <p><span>{t('plan.confirmed')}</span><b><bdi>{money(item.confirmedPriceCents)}</bdi></b></p>}
          {item.declineReason && <p><span>{t('inbox.reason')}</span><b>{item.declineReason}</b></p>}
          {item.answeredAt && <p><span>{t('inbox.answeredOn', { date: show(item.answeredAt.slice(0, 10), { day: 'numeric', month: 'long', year: 'numeric' }) })}</span></p>}
          {item.status === 'expired' && <p><span>{w('This request closed without an answer.')}</span></p>}
          {item.status === 'accepted' && <Link href={`/partner/calendar?day=${firstDay(row)}`} className="sd-soft"><CalendarDays size={17} aria-hidden="true" />{w('See it in the calendar')}</Link>}
        </section>
      )}
    </article>
  )
}
