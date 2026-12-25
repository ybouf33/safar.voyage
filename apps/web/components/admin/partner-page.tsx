'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { ArrowLeft, Building2, Check, Mail, MessageCircle, PenLine, Plus, Power, Trash2 } from 'lucide-react'
import { moduleOf, PAPERS, termsOf, type AdminPartnerFileDto, type ServiceType } from '@safar/shared'
import { useDash } from '@/components/dash/i18n'
import { Dots, Empty, useDates } from '@/components/dash/me/parts'
import { LICENCE, PAPER } from '@/components/modules/labels'
import { Terms } from '@/components/modules/terms'
import { moduleSay } from '@/lib/module-words'
import { BookingPill, priceOf, useBookingTools } from './booking-tools'
import { Failed, useLoad, useMore, Wait, waLink } from './kit'
import { InviteForm, InviteLink, PartnerForm, useKindName, usePartnerTools } from './partner-tools'
import { PartnerState } from './partners-page'
import { ReviewItem } from './reviews-page'
import { ServiceForm, ServiceRows } from './service-tools'
import type { AdminPartner, AdminService } from './types'
import type { CreatedInviteDto } from '@safar/shared'
import { isWaiting } from './waiting-partners'
import { useA } from './words'

/** /admin/partners/[id]: the file of one company. */
export function PartnerPage({ id }: { id: string }) {
  const a = useA()
  const router = useRouter()
  const { t, locale, money, dateTime, date } = useDash()
  const say = moduleSay(locale)
  const { show } = useDates()
  const kindName = useKindName()
  const list = useLoad<AdminPartner[]>('/admin/partners')
  const file = useLoad<AdminPartnerFileDto>(`/admin/partners/${id}`)
  const services = useLoad<AdminService[]>('/admin/services')
  const [open, setOpen] = useState<'edit' | 'invite' | 'service' | null>(null)
  const [made, setMade] = useState<CreatedInviteDto | null>(null)
  const reload = () => {
    void list.load(true)
    void file.load(true)
    void services.load(true)
  }
  const tools = usePartnerTools({ onDone: (gone) => (gone ? router.push('/admin/partners') : reload()) })
  const { actionsOf, layer } = useBookingTools(() => void file.load(true))
  const bookings = useMore(file.data?.bookings ?? [], id, 10)

  const back = <Link href="/admin/partners" className="ad-back"><ArrowLeft size={18} className="rtl:rotate-180" aria-hidden="true" />{a('All partners')}</Link>
  if (!list.data || !file.data) {
    if (file.failed && file.failed.status !== 0) return <>{back}<Empty Icon={Building2} title={a('This partner does not exist any more.')} /></>
    return list.failed || file.failed ? <>{back}<Failed onRetry={() => { void list.load(); void file.load() }} /></> : <Wait rows={6} />
  }
  const partner = list.data.find((one) => one.id === id)
  if (!partner) return <>{back}<Empty Icon={Building2} title={a('This partner does not exist any more.')} /></>

  const { account, blocks, reviews, answerHours } = file.data
  const { details, kind } = partner
  const his = (services.data ?? []).filter((one) => one.partnerId === id)
  const accepted = file.data.bookings.filter((one) => one.status === 'accepted')
  const answered = accepted.length + file.data.bookings.filter((one) => one.status === 'declined').length
  const chat = waLink(partner.whatsapp)
  const waits = isWaiting(partner)
  const papers: [string, string | undefined][] = !details || !kind ? [] : [
    [LICENCE[kind], details.licence],
    ...PAPERS[kind].map((key): [string, string | undefined] => [PAPER[key], details.papers?.[key]]),
    ['Number plate', details.vehicle?.plate],
    ['Number of rooms', details.roomCount ? String(details.roomCount) : undefined],
    ['Number of cars', details.fleetCount ? String(details.fleetCount) : undefined],
    ['Price, from', details.fromCents ? money(details.fromCents) : undefined],
  ]
  const filled = papers.filter(([, value]) => value)

  return (
    <div className="adm-stack">
      <div>
        {back}
        <div className="sd-head">
          <div><h1 className="ad-mark">{partner.name}<PartnerState partner={partner} /></h1><p>{kindName(partner)} · {partner.city}</p></div>
          <div className="ad-acts">
            {!partner.active && <button type="button" className="sd-main" disabled={tools.busy !== null} onClick={() => void tools.approve(partner)}>{a(waits ? 'Approve' : 'Switch on')}<i aria-hidden="true"><Check size={17} /></i></button>}
            {!account && !waits && <button type="button" className="sd-soft" onClick={() => setOpen('invite')}><Mail size={17} aria-hidden="true" />{a('Invite')}</button>}
            {chat && <a className="sd-soft" href={chat} target="_blank" rel="noreferrer"><MessageCircle size={17} aria-hidden="true" />WhatsApp</a>}
            <Dots label={a('Actions')} actions={[
              { label: t('common.edit'), Icon: PenLine, run: () => setOpen('edit') },
              partner.active && { label: a('Switch off'), Icon: Power, run: () => void tools.stop(partner) },
              { label: a(waits ? 'Refuse and delete' : 'Delete for good'), Icon: Trash2, bad: true, run: () => void tools.remove(partner) },
            ]} />
          </div>
        </div>
      </div>
      {waits && <p className="pro-note" data-tone="sun"><Check size={20} aria-hidden="true" />{a('This business registered itself. Read its papers and details, then approve it or refuse it.')}</p>}

      <ul className="ad-stats">
        <li><span>{a('Confirmed bookings')}</span><b>{accepted.length}</b><small>{a('of {n} asked', { n: file.data.bookings.filter((one) => one.status !== 'proposed').length })}</small></li>
        <li><span>{a('Confirmed prices')}</span><b>{money(accepted.reduce((sum, one) => sum + (priceOf(one) ?? 0), 0))}</b><small>{a('For all his bookings')}</small></li>
        <li><span>{a('Says yes')}</span><b>{answered > 0 ? `${Math.round((accepted.length / answered) * 100)}%` : '—'}</b><small>{a('Of the bookings he answered')}</small></li>
        <li><span>{a('Usual answer time')}</span><b>{answerHours === null ? '—' : a('{n} h', { n: answerHours })}</b><small>{a('Goal: {n} h', { n: partner.responseTargetHours })}</small></li>
      </ul>

      <div className="ad-pair">
        <div className="adm-stack">
          <section className="sd-card">
            <div className="sd-title">
              <h2>{a('Services')}</h2>
              {moduleOf({ type: partner.type as ServiceType, kind }) !== 'driver' && <button type="button" className="sd-soft" onClick={() => setOpen('service')}><Plus size={16} aria-hidden="true" />{a('Add a service')}</button>}
            </div>
            {!services.data ? <Wait rows={2} /> : his.length === 0 ? <p className="ad-sub">{a('No services yet.')}</p> : <ServiceRows rows={his} partners={list.data} onDone={() => void services.load(true)} />}
          </section>
          <section className="sd-card">
            <div className="sd-title"><h2>{a('Bookings')}</h2></div>
            {file.data.bookings.length === 0 ? <p className="ad-sub">{a('No bookings yet.')}</p> : (
              <ul className="ad-lines">
                {bookings.shown.map((one) => (
                  <li key={one.id}>
                    <Link href={`/admin/plans/${one.planId}`} className="sd-two"><b>{one.title}</b><small>{one.travellerName} · {show(one.day)} · {money(priceOf(one))}</small></Link>
                    <BookingPill booking={one} />
                    <Dots label={a('Actions')} actions={actionsOf(one)} />
                  </li>
                ))}
              </ul>
            )}
            {bookings.more}
          </section>
          {reviews.length > 0 && <section className="sd-card"><div className="sd-title"><h2>{a('Reviews')}</h2></div><ul>{reviews.map((one) => <ReviewItem key={one.id} review={one} />)}</ul></section>}
        </div>

        <div className="adm-stack">
          <section className="sd-card">
            <div className="sd-title"><h2>{a('Contact')}</h2><button type="button" className="sd-soft" onClick={() => setOpen('edit')}><PenLine size={16} aria-hidden="true" />{t('common.edit')}</button></div>
            <dl className="ad-facts">
              <div><dt>{a('Phone')}</dt><dd dir="ltr">{partner.phone}</dd></div>
              <div><dt>WhatsApp</dt><dd dir="ltr">{partner.whatsapp}</dd></div>
              {details?.email && <div><dt>{a('Email')}</dt><dd dir="ltr">{details.email}</dd></div>}
              <div><dt>{a('Account')}</dt><dd>{account ? <Link className="underline underline-offset-2" href={`/admin/users?q=${encodeURIComponent(account.email)}`}>{account.email}</Link> : a('No account')}</dd></div>
              {account && <div><dt>{a('Last sign-in')}</dt><dd>{account.lastLoginAt ? dateTime(account.lastLoginAt) : a('Never')}</dd></div>}
              <div><dt>{a('Since')}</dt><dd>{date(partner.createdAt)}</dd></div>
            </dl>
            {partner.notes && <p className="ad-said mt-3" style={{ marginInlineStart: 0 }}>{partner.notes}</p>}
          </section>
          <section className="sd-card">
            <div className="sd-title"><h2>{say('Papers and private details')}</h2></div>
            {filled.length === 0 ? <p className="ad-sub">{say('Nothing filled in yet.')}</p> : <dl className="ad-facts">{filled.map(([label, value]) => <div key={label}><dt>{say(label)}</dt><dd dir="auto">{value}</dd></div>)}</dl>}
          </section>
          {details && kind && <section className="sd-card"><div className="sd-title"><h2>{a('What travellers read')}</h2></div><Terms terms={termsOf({ name: partner.name, kind, details })} type={partner.type as ServiceType} say={say} money={money} /></section>}
          {blocks.length > 0 && (
            <section className="sd-card">
              <div className="sd-title"><h2>{a('Closed days')}</h2></div>
              <ul className="ad-lines">{blocks.map((one) => <li key={one.id}><p className="sd-two"><b>{show(one.startDate)} – {show(one.endDate)}</b><small>{[one.serviceTitle ?? a('Everything'), one.note].filter(Boolean).join(' · ')}</small></p></li>)}</ul>
            </section>
          )}
        </div>
      </div>

      {open === 'edit' && <PartnerForm partner={partner} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); reload() }} />}
      {open === 'invite' && <InviteForm partners={[partner]} onClose={() => setOpen(null)} onMade={(invite) => { setOpen(null); setMade(invite) }} />}
      {open === 'service' && <ServiceForm partners={[partner]} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); void services.load(true) }} />}
      {made && <InviteLink invite={made} partner={partner} onClose={() => setMade(null)} />}
      {tools.layer}
      {layer}
    </div>
  )
}
