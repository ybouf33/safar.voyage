'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { ArrowLeft, ExternalLink, FileText, MessageCircle, PenLine, Send, Trash2, XCircle } from 'lucide-react'
import type { AdminBookingDto, EventDto, PlanResponse } from '@safar/shared'
import type { DashKey } from '@/components/dash/dict'
import { useDash } from '@/components/dash/i18n'
import { Dots, Empty, TYPE_ICON, TYPE_TONE, useDates } from '@/components/dash/me/parts'
import { TripChat } from '@/components/dash/trip-care'
import { useStep } from './activity'
import { BookingPill, priceOf, useBookingTools } from './booking-tools'
import { Dialog, Failed, Field, TripState, useAct, useLoad, Wait, waLink } from './kit'
import { useTripTools } from './plans-page'
import { useAgo } from './wa-i18n'
import { useA } from './words'

type File = PlanResponse & { events: EventDto[]; adminNotes: string | null; hasAccount: boolean }

/** /admin/plans/[id]: one trip, with all an admin can do for it. */
export function TripPage({ id }: { id: string }) {
  const a = useA()
  const ago = useAgo()
  const step = useStep()
  const router = useRouter()
  const { t, money, date, dateTime } = useDash()
  const { show } = useDates()
  const file = useLoad<File>(`/admin/plans/${id}`)
  const bookings = useLoad<AdminBookingDto[]>(`/admin/bookings?plan=${id}`)
  const reload = () => {
    void file.load(true)
    void bookings.load(true)
  }
  const tools = useTripTools((gone) => (gone ? router.push('/admin/plans') : reload()))
  const { actionsOf, busy, layer } = useBookingTools((rows) => {
    bookings.setData(rows)
    void file.load(true)
  })
  const [editing, setEditing] = useState(false)

  const back = <Link href="/admin/plans" className="ad-back"><ArrowLeft size={18} className="rtl:rotate-180" aria-hidden="true" />{a('All trips')}</Link>
  if (!file.data) {
    if (!file.failed) return <Wait rows={6} />
    return file.failed.status === 404 || file.failed.status === 400
      ? <>{back}<Empty Icon={FileText} title={a('This trip does not exist any more.')} /></>
      : <>{back}<Failed onRetry={() => void file.load()} /></>
  }
  const { plan, items, totals, events, hasAccount } = file.data
  const rows = bookings.data
  const chat = waLink(plan.whatsapp ?? plan.travellerContact)
  const asks = plan.status !== 'cancelled' && items.some((item) => item.status === 'proposed')
  const facts: [string, string | null][] = [
    ['Arrival', [show(plan.startDate, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }), plan.arrivalClock].filter(Boolean).join(' · ')],
    ['Airport', [plan.arrivalAirport, plan.departureAirport].filter(Boolean).join(' → ') || null],
    ['Cities', plan.cities.join(' → ')],
    ['Nights', String(plan.nights)],
    ['People', plan.children > 0 ? a('{n}, {k} children', { n: plan.people, k: plan.children }) : String(plan.people)],
    ['Ages of the children', plan.childAges.join(', ') || null],
    ['Flight', [plan.flightNumber, plan.departureClock && a('home at {time}', { time: plan.departureClock })].filter(Boolean).join(' · ') || null],
    ['Age of the driver', plan.driverAge === null ? null : String(plan.driverAge)],
    ['Message to partners', plan.notes],
    ['Own place to stay', plan.cityBooked ? plan.cityBooked.flatMap((one, i) => (one ? [`${plan.cities[i]}: ${one}`] : [])).join(' · ') || null : plan.stayName],
    ['Reference', `#${plan.id.slice(0, 8)}`],
    ['Created', date(plan.createdAt)],
  ]

  return (
    <div className="adm-stack">
      <div>
        {back}
        <div className="sd-head">
          <div><h1 className="ad-mark">{a('Trip of {name}', { name: plan.travellerName })}<TripState status={plan.status} /></h1><p>{plan.cities.join(' → ')} · {show(plan.startDate, { day: 'numeric', month: 'long', year: 'numeric' })}</p></div>
          <div className="ad-acts">
            {asks && <button type="button" className="sd-main" disabled={tools.busy !== null} onClick={() => void tools.send(file.data!)}>{a('Send to partners')}<i aria-hidden="true"><Send size={17} /></i></button>}
            {chat && <a className="sd-soft" href={chat} target="_blank" rel="noreferrer"><MessageCircle size={17} aria-hidden="true" />WhatsApp</a>}
            <Dots
              label={a('Actions')}
              actions={[
                { label: a('Edit the traveller'), Icon: PenLine, run: () => setEditing(true) },
                { label: a('Page the traveller sees'), Icon: ExternalLink, href: `/status/${plan.publicToken}`, out: true },
                plan.status !== 'cancelled' && { label: a('Cancel this trip'), Icon: XCircle, bad: true, run: () => void tools.cancel({ plan }) },
                { label: a('Delete for good'), Icon: Trash2, bad: true, run: () => void tools.remove({ plan }) },
              ]}
            />
          </div>
        </div>
      </div>

      <div className="ad-pair">
        <div className="adm-stack">
          <section className="sd-card">
            <div className="sd-title"><h2>{a('Bookings')}</h2>{rows && <small>{a('{done} of {n} confirmed', { done: rows.filter((one) => one.status === 'accepted').length, n: rows.length })}</small>}</div>
            {!rows && (bookings.failed ? <Failed onRetry={() => void bookings.load()} /> : <Wait rows={3} />)}
            {rows?.length === 0 && <p className="ad-sub">{a('No bookings yet.')}</p>}
            <ul>
              {[...(rows ?? [])].sort((x, y) => x.day.localeCompare(y.day)).map((one) => {
                const Icon = TYPE_ICON[one.type]
                const said = one.offeredPriceCents !== null && one.status === 'sent' ? [[a('Asks for {price}', { price: money(one.offeredPriceCents) }), one.offeredTitle, one.offeredDay && show(one.offeredDay)].filter(Boolean).join(' · '), one.offerNote].filter(Boolean).join(': ') : one.status === 'declined' ? one.declineReason : null
                return (
                  <li key={one.id} className="adm-item">
                    <div>
                      <span className="sd-chip" data-tone={TYPE_TONE[one.type]}><Icon size={18} aria-hidden="true" /></span>
                      <p className="sd-two"><b>{one.title}</b><small><Link href={`/admin/partners/${one.partnerId}`} className="underline-offset-2 hover:underline">{one.partnerName}</Link> · {show(one.day)}{one.sentAt && ` · ${a('Asked {when}', { when: ago(one.sentAt) })}`}</small></p>
                      <span className="ad-price">{money(priceOf(one))}</span>
                      <BookingPill booking={one} />
                    </div>
                    {said && <p className="ad-said">{said}</p>}
                    <div className="ad-acts">
                      {actionsOf(one).map(({ label, Icon: Mark, href, run, bad }) => href
                        ? <a key={label} className="sd-soft" href={href} target="_blank" rel="noreferrer"><Mark size={15} aria-hidden="true" />{label}</a>
                        : <button key={label} type="button" className={bad ? 'sd-soft pro-danger' : 'sd-soft'} disabled={busy} onClick={run}><Mark size={15} aria-hidden="true" />{label}</button>)}
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
          {hasAccount ? <TripChat planId={plan.id} as="admin" /> : <p className="pro-note" data-tone="grey"><MessageCircle size={19} aria-hidden="true" />{a('This trip was made without an account, so use WhatsApp to reach the traveller.')}</p>}
        </div>

        <div className="adm-stack">
          <section className="sd-card">
            <div className="sd-title"><h2>{a('Traveller')}</h2><button type="button" className="sd-soft" onClick={() => setEditing(true)}><PenLine size={16} aria-hidden="true" />{t('common.edit')}</button></div>
            <dl className="ad-facts">
              <div><dt>{a('Name')}</dt><dd>{plan.travellerName}</dd></div>
              <div><dt>{a('Contact')}</dt><dd dir="ltr">{plan.travellerContact}</dd></div>
              {plan.whatsapp && <div><dt>WhatsApp</dt><dd dir="ltr">{plan.whatsapp}</dd></div>}
              {facts.filter(([, value]) => value).map(([label, value]) => <div key={label}><dt>{a(label)}</dt><dd>{value}</dd></div>)}
            </dl>
          </section>
          <section className="sd-card">
            <div className="sd-title"><h2>{a('Price')}</h2></div>
            <dl className="ad-facts">
              <div><dt>{t('types.stay' as DashKey)}</dt><dd>{money(totals.stayCents)}</dd></div>
              <div><dt>{t('types.activity' as DashKey)}</dt><dd>{money(totals.activitiesCents)}</dd></div>
              <div><dt>{t('types.transport' as DashKey)}</dt><dd>{money(totals.transportCents)}</dd></div>
              <div data-sum=""><dt>{a('Total')}</dt><dd>{money(totals.totalCents)}</dd></div>
              <div><dt>{a('Budget')}</dt><dd>{money(plan.budgetCents)}</dd></div>
            </dl>
          </section>
          <Notes id={plan.id} saved={file.data.adminNotes ?? ''} onSaved={() => void file.load(true)} />
          <section className="sd-card">
            <div className="sd-title"><h2>{a('History')}</h2></div>
            <ul className="ad-lines">
              {[...events].sort((x, y) => y.createdAt.localeCompare(x.createdAt)).map((event) => {
                const { text, Icon, tone } = step({ source: 'trip', type: event.type })
                return <li key={event.id}><span className="sd-chip" data-tone={tone}><Icon size={16} aria-hidden="true" /></span><p className="sd-two"><b>{text}</b><small>{dateTime(event.createdAt)}</small></p></li>
              })}
            </ul>
          </section>
        </div>
      </div>
      {layer}
      {editing && <EditTraveller plan={plan} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); reload() }} />}
    </div>
  )
}

function Notes({ id, saved, onSaved }: { id: string; saved: string; onSaved: () => void }) {
  const a = useA()
  const { t } = useDash()
  const { busy, act } = useAct()
  const [text, setText] = useState(saved)
  // A quiet refresh brings the saved notes again; what is being typed stays.
  const [seen, setSeen] = useState(saved)
  useEffect(() => {
    if (saved === seen) return
    setText((now) => (now === seen ? saved : now))
    setSeen(saved)
  }, [saved, seen])
  return (
    <section className="sd-card">
      <div className="sd-title"><h2>{a('Private notes')}</h2></div>
      <div className="adm-stack" style={{ gap: 12 }}>
        <textarea className="pro-input" rows={4} maxLength={4000} aria-label={a('Private notes')} placeholder={a('Only administrators read this')} value={text} onChange={(event) => setText(event.target.value)} />
        <div className="ad-acts"><button type="button" className="sd-main" disabled={busy !== null || text === saved} onClick={async () => { if (await act('notes', `/admin/plans/${id}`, { method: 'PATCH', body: { adminNotes: text } }, a('Notes saved.'))) onSaved() }}>{t('common.save')}</button></div>
      </div>
    </section>
  )
}

function EditTraveller({ plan, onClose, onSaved }: { plan: PlanResponse['plan']; onClose: () => void; onSaved: () => void }) {
  const a = useA()
  const { t } = useDash()
  const { busy, act } = useAct()
  const [form, setForm] = useState({ travellerName: plan.travellerName, travellerContact: plan.travellerContact, whatsapp: plan.whatsapp ?? '' })
  const input = (key: keyof typeof form) => ({ className: 'pro-input', value: form[key], onChange: (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value }) })
  return (
    <Dialog title={a('Edit the traveller')} body={a('Messages of this trip go to these contacts from now on.')} onClose={onClose}>
      <form className="ad-form" onSubmit={async (event) => { event.preventDefault(); if (await act('edit', `/admin/plans/${plan.id}`, { method: 'PATCH', body: form }, a('Traveller saved.'))) onSaved() }}>
        <Field label={a('Name')} wide><input {...input('travellerName')} required minLength={2} maxLength={120} placeholder={a('First and last name')} /></Field>
        <Field label={a('Email or phone')}><input {...input('travellerContact')} dir="ltr" required minLength={5} placeholder="name@example.com" /></Field>
        <Field label="WhatsApp"><input {...input('whatsapp')} dir="ltr" type="tel" placeholder="+212 6 12 34 56 78" /></Field>
        <footer>
          <button type="button" className="sd-soft" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" className="sd-main" disabled={busy !== null}>{t('common.save')}</button>
        </footer>
      </form>
    </Dialog>
  )
}
