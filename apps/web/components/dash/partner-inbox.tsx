'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import { CalendarDays, Check, ChevronLeft, Hourglass, House, Inbox, MapPin, MessageCircle, PenLine, Phone, PlaneLanding, ReceiptText, Send, Sparkles, Users, X, type LucideIcon } from 'lucide-react'
import { apiFetch, apiPath } from '@/lib/api'
import type { DashKey } from './dict'
import { useDash } from './i18n'
import { Empty, Head, Pill, Ring, TYPE_ICON, TYPE_TONE, useDates } from './me/parts'
import { useW } from './me/words'
import { refreshPartnerChrome } from './partner-kit'
import { ChangeFields, draftOf, ProposalNote, readDraft, ReasonFields, useChangeOptions } from './pro/change-fields'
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
  /** What he proposed instead, while the traveller thinks about it. */
  const asked = stateOf(row) === 'offered' ? item.offeredPriceCents : null
  // Without a price there is nothing to accept yet: he starts with his own.
  const [mode, setMode] = useState<'change' | 'no' | null>(offered === null && asked === null ? 'change' : null)
  const [draft, setDraft] = useState(() => draftOf(row))
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const options = useChangeOptions(row, mode === 'change' && item.status === 'sent')
  const proposal = readDraft(row, draft)

  const photo = photoOf(service.city) ?? photoOf(plan.city)
  const time = isWaiting(row) ? left(row, now) : null
  const cities = plan.cities?.length ? plan.cities : [plan.city]

  async function answer(path: 'accept' | 'decline' | 'change', body: object, done: string) {
    setBusy(true)
    setError(null)
    try {
      const { state } = await apiFetch<{ state?: 'accepted' | 'offered' }>(apiPath(`/partner/items/${item.id}/${path}`), { method: 'POST', body: JSON.stringify(body) })
      say(state === 'offered' ? w('Your proposal is sent. The traveller accepts or refuses it.') : done)
      setMode(null)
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
        {row.item.dayIndex === 0 && <Fact Icon={PlaneLanding} label={w('Landing')}>{show(plan.startDate)} · {plan.arrivalClock ? <bdi>{plan.arrivalClock}</bdi> : w('Time to confirm')}{plan.flightNumber && <> · <bdi>{plan.flightNumber}</bdi></>}</Fact>}
        {(plan.departureClock || plan.departureAirport) && <Fact Icon={PlaneLanding} label={w('Flight home')}><bdi>{[plan.departureAirport, plan.departureClock].filter(Boolean).join(' · ')}</bdi></Fact>}
        {plan.childAges.length > 0 && <Fact Icon={Users} label={w('Ages of the children')}>{plan.childAges.join(', ')}</Fact>}
        {plan.driverAge !== null && row.service.details?.car && <Fact Icon={Users} label={w('Age of the driver')}>{plan.driverAge}</Fact>}
        {plan.notes && <Fact Icon={Sparkles} label={w('Message from the traveller')}><span dir="auto">{plan.notes}</span></Fact>}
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

      {item.status === 'sent' ? (
        <section className="pro-answer">
          {asked !== null ? (
            <div className="pro-offer" role="status">
              <Hourglass size={20} aria-hidden="true" />
              <ProposalNote row={row} />
            </div>
          ) : (
            <h3>{t('inbox.answerTitle')}</h3>
          )}
          <div className="pro-three">
            {offered !== null && (
              <button type="button" className="sd-main" disabled={busy} onClick={() => void answer('accept', { confirmedPriceCents: offered, message: '' }, t('inbox.acceptSuccess'))}>
                <span>{busy && mode === null ? t('inbox.accepting') : <>{w(asked === null ? 'Confirm' : 'Confirm the first request')} · <bdi>{money(offered)}</bdi></>}</span>
                <i><Check size={18} aria-hidden="true" /></i>
              </button>
            )}
            <button type="button" className="sd-soft" aria-expanded={mode === 'change'} disabled={busy} onClick={() => setMode(mode === 'change' ? null : 'change')}><PenLine size={17} aria-hidden="true" />{w(asked === null ? 'Modify' : 'Change my proposal')}</button>
            <button type="button" className="sd-soft pro-danger" aria-expanded={mode === 'no'} disabled={busy} onClick={() => setMode(mode === 'no' ? null : 'no')}><X size={17} aria-hidden="true" />{t('inbox.decline')}</button>
          </div>
          {mode === 'change' && (
            <form
              className="pro-no"
              onSubmit={(event) => {
                event.preventDefault()
                if (proposal.valid && !proposal.same) void answer('change', proposal.body, t('inbox.acceptSuccess'))
              }}
            >
              <ChangeFields row={row} options={options} draft={draft} onChange={setDraft} />
              <button type="submit" className="sd-main" disabled={busy || !proposal.valid || proposal.same}>
                <span>{proposal.same ? w('Change something first') : <>{w('Send my proposal')}{proposal.valid && <> · <bdi>{money(proposal.cents)}</bdi></>}</>}</span>
                <i><Send size={17} className="rtl:-scale-x-100" aria-hidden="true" /></i>
              </button>
            </form>
          )}
          {mode === 'no' && (
            <form
              className="pro-no"
              onSubmit={(event) => {
                event.preventDefault()
                if (reason.trim()) void answer('decline', { reason: reason.trim() }, t('inbox.declineSuccess'))
              }}
            >
              <ReasonFields row={row} reason={reason} onChange={setReason} />
              <button type="submit" className="sd-main pro-bad" disabled={busy || !reason.trim()}>{busy ? t('inbox.declining') : w('Decline the request')}</button>
            </form>
          )}
          {error && <p role="alert" className="pro-error">{error}</p>}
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
