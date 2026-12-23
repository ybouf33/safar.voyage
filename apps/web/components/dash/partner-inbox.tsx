'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import { CalendarDays, Check, ChevronLeft, Inbox, MapPin, PlaneLanding, ReceiptText, Sparkles, Users, X, type LucideIcon } from 'lucide-react'
import { addDaysIso, type ItemStatus } from '@safar/shared'
import { apiFetch, apiPath } from '@/lib/api'
import type { DashKey } from './dict'
import { useDash } from './i18n'
import { Empty, Head, Pill, Ring, TYPE_ICON, TYPE_TONE, useDates } from './me/parts'
import { useW } from './me/words'
import { refreshPartnerChrome } from './partner-kit'
import { AnswerPill, DayStrip, Tabs, useClock, useLeft, useRowSpan } from './pro/parts'
import { firstDay, nameOfRow, usePro, type Row } from './pro/store'

const FILTERS = ['all', 'sent', 'accepted', 'declined', 'expired'] as const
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

  const count = (status: Filter) => (rows ?? []).filter(({ item }) => status === 'all' || item.status === (status as ItemStatus)).length
  // What waits comes first, the oldest on top; the rest stays as it came, the newest first.
  const list = filter === 'sent' ? waiting : filter === 'all' ? [...waiting, ...(rows ?? []).filter(({ item }) => item.status !== 'sent')] : (rows ?? []).filter(({ item }) => item.status === filter)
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
  const Icon = TYPE_ICON[service.type]
  const time = item.status === 'sent' ? left(row, now) : null
  const price = item.confirmedPriceCents ?? item.proposedTotalCents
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
          <span>{nameOfRow(row)}</span>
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

const REASONS = ['We are fully booked on these dates', 'We are closed on these dates', 'The group is too large for us', 'The price has changed']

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
  const [price, setPrice] = useState(offered ? String(offered / 100) : '')
  const [saying, setSaying] = useState(false)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const cents = Math.round(Number(price.replace(',', '.')) * 100)
  const valid = Number.isFinite(cents) && cents > 0
  const photo = photoOf(service.city) ?? photoOf(plan.city)
  const time = item.status === 'sent' ? left(row, now) : null
  const cities = plan.cities?.length ? plan.cities : [plan.city]

  async function answer(path: 'accept' | 'decline', body: object, done: string) {
    setBusy(true)
    setError(null)
    try {
      await apiFetch(apiPath(`/partner/items/${item.id}/${path}`), { method: 'POST', body: JSON.stringify(body) })
      say(done)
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
        <Fact Icon={CalendarDays} label={t('inbox.dates')}>{service.type === 'stay' ? `${show(plan.startDate, { weekday: 'short', day: 'numeric', month: 'short' })} – ${show(addDaysIso(plan.startDate, plan.nights), { weekday: 'short', day: 'numeric', month: 'short' })}` : show(firstDay(row), { weekday: 'long', day: 'numeric', month: 'long' })}</Fact>
        <Fact Icon={Users} label={t('inbox.people')}>{unit('person', plan.people)}{plan.children > 0 ? ` · ${w('children: {n}', { n: plan.children })}` : ''}</Fact>
        <Fact Icon={MapPin} label={w('The trip')}>{cities.map(cityName).join(' · ')} · {unit('night', plan.nights)}</Fact>
        {plan.arrivalClock && <Fact Icon={PlaneLanding} label={w('Landing')}>{show(plan.startDate)} · <bdi>{plan.arrivalClock}</bdi></Fact>}
        <Fact Icon={ReceiptText} label={t('inbox.proposedPrice')}>{offered ? <><bdi>{money(offered)}</bdi>{item.unitPriceCents && item.quantity > 1 ? <small> {item.quantity} × <bdi>{money(item.unitPriceCents)}</bdi></small> : null}</> : w('On request')}</Fact>
        {(plan.interests.length > 0 || plan.activities.length > 0) && <Fact Icon={Sparkles} label={w('Likes')}>{plan.interests.length > 0 ? plan.interests.map((one) => t(`interest.${one}` as DashKey)).join(' · ') : plan.activities.join(' · ')}</Fact>}
      </dl>

      {item.status === 'sent' && <DayStrip row={row} />}

      {item.status === 'sent' ? (
        <section className="pro-answer">
          <h3>{t('inbox.answerTitle')}</h3>
          <div className="pro-price">
            <label htmlFor="pro-price">{t('inbox.finalPrice')}</label>
            <span><i aria-hidden="true">€</i><input id="pro-price" inputMode="decimal" dir="ltr" autoComplete="off" value={price} onChange={(event) => setPrice(event.target.value)} /></span>
            {offered ? (
              <div role="group" aria-label={t('inbox.finalPrice')}>
                {[-10, 0, 10].map((step) => {
                  const value = Math.round((offered * (100 + step)) / 10_000)
                  return <button key={step} type="button" aria-pressed={cents === value * 100 || (step === 0 && cents === offered)} onClick={() => setPrice(String(step === 0 ? offered / 100 : value))}>{step === 0 ? w('As proposed') : <bdi>{step > 0 ? '+' : '−'}{Math.abs(step)}%</bdi>}</button>
                })}
              </div>
            ) : null}
          </div>
          {error && <p role="alert" className="pro-error">{error}</p>}
          <div className="pro-acts">
            <button type="button" className="sd-main" disabled={busy || !valid} onClick={() => void answer('accept', { confirmedPriceCents: cents, message: '' }, t('inbox.acceptSuccess'))}>
              <span>{busy && !saying ? t('inbox.accepting') : valid ? <>{w('Accept')} · <bdi>{money(cents)}</bdi></> : w('Accept')}</span>
              <i><Check size={18} aria-hidden="true" /></i>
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
                {REASONS.map((one) => <button key={one} type="button" aria-pressed={reason === w(one)} onClick={() => setReason(w(one))}>{w(one)}</button>)}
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
