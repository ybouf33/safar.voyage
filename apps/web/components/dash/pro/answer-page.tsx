'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { BadgeCheck, Check, Hourglass, Link2Off, LoaderCircle, MessageCircle, PenLine, Phone, PlaneLanding, Send, X } from 'lucide-react'
import type { PartnerRequestDto, RequestAnswer } from '@safar/shared'
import { ADMIN_THEME_KEY } from '@/components/admin/theme'
import { Logo } from '@/components/brand/logo'
import { ZelligePattern } from '@/components/landing/bits'
import { placeName } from '@/components/landing/home/names'
import { ApiError, apiFetch, apiPath } from '@/lib/api'
import { DashLanguageSwitch, useDash } from '../i18n'
import { TYPE_ICON, TYPE_TONE, useDates } from '../me/parts'
import { useW } from '../me/words'
import { ChangeFields, draftOf, ProposalNote, readDraft, ReasonFields, type Draft } from './change-fields'
import { AnswerPill, useRowSpan } from './parts'
import { OrderRoad } from './road-map'
import { isOffered, nameOfRow } from './store'
import '../me/me.css'
import './pro.css'
import './answer.css'

type Line = PartnerRequestDto['rows'][number]
type Kind = RequestAnswer['answer']
type Choice = { kind: Kind; draft: Draft; reason: string }

/** Two boxes, one answer: ticking one closes the other until it is cleared. */
const BOXES: { kind: Kind; label: string; Icon: typeof Check }[] = [
  { kind: 'accept', label: 'Confirm', Icon: Check },
  { kind: 'decline', label: 'Decline', Icon: X },
]

/** What he would send for a line, or null while something is missing. */
function answerOf(row: Line, { kind, draft, reason }: Choice): RequestAnswer | null {
  const itemId = row.item.id
  if (kind === 'accept') return { itemId, answer: 'accept' }
  if (kind === 'decline') return { itemId, answer: 'decline', reason: reason.trim() || 'Declined by the partner' }
  const { valid, same, body } = readDraft(row, draft)
  return valid && !same ? { itemId, answer: 'change', ...body } : null
}

/**
 * /answer/<key>: where the link of a WhatsApp request leads. He confirms or declines every booking he
 * was asked for, without signing in. `change` opens it on a proposal, `cancel` on a confirmation he
 * takes back: that link works for a day. `now` is an answer he already gave by tapping its link: it is
 * sent as the page opens, for every booking that waits for him.
 */
export function AnswerPage({ token, change, cancel = false, now }: { token: string; change: boolean; cancel?: boolean; now?: 'accept' | 'decline' }) {
  const w = useW()
  const { t, unit, money, dateTime, locale, dir } = useDash()
  const { show } = useDates()
  const [data, setData] = useState<PartnerRequestDto | null>(null)
  const [choices, setChoices] = useState<Record<string, Choice>>({})
  const [failed, setFailed] = useState<'gone' | 'offline' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<'answer' | 'cancel' | null>(null)
  const answered = useRef(false)
  const path = apiPath(`/partner-request/${encodeURIComponent(token)}`)

  const load = useCallback(async () => {
    setFailed(null)
    try {
      const found = await apiFetch<PartnerRequestDto>(path)
      const asked = found.rows.filter((row) => row.item.status === 'sent' && !isOffered(row))
      if (now && !answered.current && asked.length > 0) {
        answered.current = true
        try {
          const answers = asked.map((row) => ({ itemId: row.item.id, answer: now, ...(now === 'decline' ? { reason: 'Declined by the partner' } : {}) }))
          setData(await apiFetch<PartnerRequestDto>(path, { method: 'POST', body: JSON.stringify({ answers }) }))
          setSent('answer')
          // Opened again later, the page shows where the booking stands and answers nothing.
          window.history.replaceState(null, '', window.location.pathname)
        } catch (caught) {
          // Not saved: he sees why, and answers on the page.
          setError(caught instanceof ApiError ? w(caught.message) : t('common.connectionError'))
          setData(await apiFetch<PartnerRequestDto>(path).catch(() => found))
        }
        return
      }
      // The page opened twice at once: the other one is sending his answer.
      if (now && answered.current) return
      setData(found)
      const open = found.rows.filter((row) => row.item.status === 'sent')
      // One booking: "Modify" can only be about that one.
      if (change && open.length === 1) setChoices({ [open[0]!.item.id]: { kind: 'change', draft: draftOf(open[0]!), reason: '' } })
    } catch (caught) {
      setFailed(caught instanceof ApiError && caught.status === 404 ? 'gone' : 'offline')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, change, now])
  useEffect(() => void load(), [load])

  // Light unless he chose otherwise, like his dashboard.
  useEffect(() => {
    try {
      if (!localStorage.getItem(ADMIN_THEME_KEY)) document.documentElement.dataset.adminTheme = 'light'
    } catch {
      document.documentElement.dataset.adminTheme = 'light'
    }
  }, [])

  const rows = data?.rows ?? []
  const plan = rows[0]?.plan
  const open = rows.filter((row) => row.item.status === 'sent')
  const waiting = open.filter((row) => !isOffered(row))
  const chosen = open.filter((row) => choices[row.item.id])
  const answers = chosen.map((row) => answerOf(row, choices[row.item.id]!))
  const ready = answers.length > 0 && answers.every((one) => one !== null)
  const only = chosen.length === 1 ? choices[chosen[0]!.item.id]!.kind : null
  const closes = waiting.flatMap((row) => row.closesAt ?? []).sort()[0]

  const choose = (row: Line, next: Partial<Choice> | null) => {
    setError(null)
    setSent(null)
    if (!next) return setChoices(({ [row.item.id]: _cleared, ...rest }) => rest)
    setChoices((all) => ({ ...all, [row.item.id]: { ...(all[row.item.id] ?? { kind: 'accept', draft: draftOf(row), reason: '' }), ...next } }))
  }

  async function submit() {
    if (!ready || busy) return
    setBusy(true)
    setError(null)
    try {
      setData(await apiFetch<PartnerRequestDto>(path, { method: 'POST', body: JSON.stringify({ answers }) }))
      setChoices({})
      setSent('answer')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (caught) {
      setError(caught instanceof ApiError ? w(caught.message) : t('common.connectionError'))
      // Something may have been answered elsewhere: he goes on from what is true now.
      if (caught instanceof ApiError && caught.status === 409) await apiFetch<PartnerRequestDto>(path).then(setData, () => undefined)
    } finally {
      setBusy(false)
    }
  }

  async function takeBack(row: Line) {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      setData(await apiFetch<PartnerRequestDto>(`${path}/cancel`, { method: 'POST', body: JSON.stringify({ itemId: row.item.id }) }))
      setSent('cancel')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (caught) {
      setError(caught instanceof ApiError ? w(caught.message) : t('common.connectionError'))
      if (caught instanceof ApiError && caught.status === 409) await apiFetch<PartnerRequestDto>(path).then(setData, () => undefined)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div dir={dir} lang={locale} className="sd sd--pro an role-scope role-partner">
      <header className="an-top">
        <ZelligePattern id="an-ground" size={92} className="an-tiles" />
        <div className="an-bar">
          <Link href="/" aria-label="Safar"><Logo label="" /></Link>
          <DashLanguageSwitch tone="glass" />
        </div>
        {plan && (
          <div className="an-who">
            <p>{data?.partner}</p>
            <h1 dir="auto">{plan.travellerName}</h1>
            <p>
              {placeName(plan.city, locale)} · {show(plan.startDate)} · {unit('night', plan.nights)} · {unit('person', plan.people)}
              {plan.children > 0 && ` · ${w('children: {n}', { n: plan.children })}`}
            </p>
            {closes && <p className="an-until"><Hourglass size={15} aria-hidden="true" />{w('Answer before {time}', { time: dateTime(closes) })}</p>}
          </div>
        )}
      </header>

      <main className="an-main">
        {failed ? (
          <section className="an-card an-end">
            <Link2Off size={30} aria-hidden="true" />
            <h2>{w(failed === 'gone' ? 'This link no longer works' : 'We could not open this request')}</h2>
            <p>{failed === 'gone' ? w('The request is over, or the link is not complete. Everything is in your dashboard.') : t('common.connectionError')}</p>
            {failed === 'gone' ? <Link href="/partner/inbox" className="sd-main">{w('Open my dashboard')}</Link> : <button type="button" className="sd-main" onClick={() => void load()}>{w('Try again')}</button>}
          </section>
        ) : !data ? (
          <div className="sd-wait" aria-busy="true"><span /><span /><span /></div>
        ) : (
          <>
            {sent && (
              <p className="an-sent" role="status"><BadgeCheck size={22} aria-hidden="true" />{w(sent === 'cancel' ? 'Booking cancelled. The traveller has been informed.' : 'Your answer is sent. We tell the traveller now.')}</p>
            )}
            {error && chosen.length === 0 && <p role="alert" className="pro-error">{error}</p>}
            {rows.map((row) => <Booking key={row.item.id} row={row} choice={choices[row.item.id]} busy={busy} cancelFirst={cancel} onChoose={(next) => choose(row, next)} onCancel={() => void takeBack(row)} />)}
            {open.length === 0 && <Link href="/partner/inbox" className="sd-soft an-home">{w('Open my dashboard')}</Link>}
          </>
        )}
      </main>

      {chosen.length > 0 && (
        <footer className="an-foot">
          {error ? <p role="alert" className="pro-error">{error}</p> : waiting.length > chosen.length && <p>{w('Still without an answer: {n}', { n: waiting.filter((row) => !choices[row.item.id]).length })}</p>}
          <button type="button" className={only === 'decline' ? 'sd-main pro-bad' : 'sd-main'} disabled={!ready || busy} onClick={() => void submit()}>
            <span>
              {!ready ? w(only === 'change' ? 'Change something first' : 'Finish your answers first') : only === 'accept' ? <>{w('Confirm')} · <bdi>{money(chosen[0]!.item.proposedTotalCents ?? 0)}</bdi></> : only === 'decline' ? w('Decline the request') : only === 'change' ? <>{w('Send my proposal')} · <bdi>{money(readDraft(chosen[0]!, choices[chosen[0]!.item.id]!.draft).cents)}</bdi></> : w('Send my {n} answers', { n: chosen.length })}
            </span>
            <i>{busy ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : <Send size={17} className="rtl:-scale-x-100" aria-hidden="true" />}</i>
          </button>
        </footer>
      )}
    </div>
  )
}

function Booking({ row, choice, busy, cancelFirst, onChoose, onCancel }: { row: Line; choice: Choice | undefined; busy: boolean; cancelFirst: boolean; onChoose: (next: Partial<Choice> | null) => void; onCancel: () => void }) {
  const w = useW()
  const { t, unit, money, dateTime } = useDash()
  const [asking, setAsking] = useState(cancelFirst)
  const span = useRowSpan()
  const { item, plan, service, contact } = row
  const Icon = TYPE_ICON[service.type]
  const open = item.status === 'sent'
  const price = item.confirmedPriceCents ?? item.proposedTotalCents
  const amount = service.unit === 'night' ? unit('night', item.quantity) : service.details?.car ? unit('day', item.quantity) : null
  return (
    <article className="an-card" data-state={item.status}>
      <header>
        <span className="sd-chip" data-tone={TYPE_TONE[service.type]}><Icon size={19} aria-hidden="true" /></span>
        <div>
          <h2>{nameOfRow(row)}</h2>
          <p>{span(row)}{amount && ` · ${amount}`}</p>
          {service.type !== 'activity' && item.dayIndex === 0 && <p><PlaneLanding size={15} aria-hidden="true" />{w('Landing')} {plan.arrivalClock ? <bdi>{plan.arrivalClock}</bdi> : w('Time to confirm')}{plan.arrivalAirport && ` · ${plan.arrivalAirport}`}</p>}
        </div>
        <b>{price ? <bdi>{money(price)}</bdi> : w('Price on request')}</b>
      </header>

      {row.road && row.road.length > 0 && <OrderRoad stops={row.road} price={price ? money(price) : null} />}

      {open && isOffered(row) && <div className="pro-offer" role="status"><Hourglass size={20} aria-hidden="true" /><ProposalNote row={row} /></div>}
      {open ? (
        <>
          <div className="an-two" role="group" aria-label={t('inbox.answerTitle')}>
            {BOXES.map(({ kind, label, Icon: Sign }) => {
              const on = choice?.kind === kind
              return (
                <button key={kind} type="button" role="checkbox" data-kind={kind} aria-checked={on} disabled={busy || (choice !== undefined && !on) || (kind === 'accept' && item.proposedTotalCents === null)} onClick={() => onChoose(on ? null : { kind })}>
                  <i>{on && <Sign size={16} strokeWidth={3} aria-hidden="true" />}</i>
                  {w(label)}
                </button>
              )
            })}
          </div>
          {(!choice || choice.kind === 'change') && (
            <button type="button" className="an-other" aria-expanded={choice?.kind === 'change'} disabled={busy} onClick={() => onChoose(choice ? null : { kind: 'change' })}>
              <PenLine size={15} aria-hidden="true" />
              {w(choice ? 'Keep the request as it is' : 'Propose a change')}
            </button>
          )}
          {choice?.kind === 'change' && <div className="pro-no"><ChangeFields row={row} options={row.options} draft={choice.draft} onChange={(draft) => onChoose({ draft })} /></div>}
          {choice?.kind === 'decline' && <div className="pro-no"><ReasonFields row={row} optional reason={choice.reason} onChange={(reason) => onChoose({ reason })} /></div>}
        </>
      ) : (
        <div className="an-over">
          <AnswerPill row={row} />
          {item.declineReason && <span dir="auto">{w(item.declineReason)}</span>}
          {contact?.phone && (
            <p>
              <bdi dir="ltr">{contact.phone}</bdi>
              <a className="sd-icon" href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`} aria-label={w('Call')}><Phone size={18} aria-hidden="true" /></a>
              <a className="sd-icon" href={`https://wa.me/${contact.phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" aria-label="WhatsApp"><MessageCircle size={18} aria-hidden="true" /></a>
            </p>
          )}
          {row.cancelUntil && (
            <div className="an-back">
              <span>{w('You can cancel until {time}', { time: dateTime(row.cancelUntil) })}</span>
              {asking ? (
                <div>
                  <button type="button" className="sd-main pro-bad" disabled={busy} onClick={onCancel}>{w('Yes, cancel this booking')}</button>
                  <button type="button" className="sd-soft" disabled={busy} onClick={() => setAsking(false)}>{w('Keep the booking')}</button>
                </div>
              ) : (
                <button type="button" className="sd-soft" onClick={() => setAsking(true)}>{w('Cancel this booking')}</button>
              )}
            </div>
          )}
          {cancelFirst && item.status === 'accepted' && !row.cancelUntil && <p className="an-late">{w('The 24 hours to cancel are over. Contact Safar if you have a problem.')}</p>}
        </div>
      )}
    </article>
  )
}
