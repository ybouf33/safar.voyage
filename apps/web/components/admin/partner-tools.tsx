'use client'

import { useState, type FormEvent } from 'react'
import { MessageCircle } from 'lucide-react'
import { PARTNER_KINDS, SERVICE_TYPES, type CreatedInviteDto, type InviteDto, type PartnerKind, type ServiceType } from '@safar/shared'
import type { DashKey } from '@/components/dash/dict'
import { useDash } from '@/components/dash/i18n'
import { PhoneField } from '@/components/landing/phone-field'
import { KIND } from '@/components/modules/labels'
import { CityField } from '@/components/places/city-field'
import { moduleSay } from '@/lib/module-words'
import { CopyLine, Dialog, Field, useAct, useHub, waLink } from './kit'
import { InterestChips } from './interest-picker'
import type { AdminPartner } from './types'
import { useA } from './words'

/** What a company is, as exactly as we know it: "Car rental agency", or only "Transport". */
export function useKindName() {
  const { t, locale } = useDash()
  return (partner: Pick<AdminPartner, 'type' | 'kind'>) => (partner.kind ? moduleSay(locale)(KIND[partner.kind].label) : t(`types.${partner.type}` as DashKey))
}

export const inviteState = (invite: InviteDto): 'accepted' | 'pending' | 'expired' => (invite.acceptedAt ? 'accepted' : Date.parse(invite.expiresAt) < Date.now() ? 'expired' : 'pending')

type Link = { invite: CreatedInviteDto; partner?: AdminPartner }

/** Approve, switch off and delete a partner, with the questions and windows that go with it. */
export function usePartnerTools({ onDone }: { onDone: (gone: boolean) => void }) {
  const a = useA()
  const { ask } = useHub()
  const { busy, act } = useAct()
  const [link, setLink] = useState<Link | null>(null)
  const invite = async (partner: AdminPartner, email: string) => {
    const made = await act<CreatedInviteDto>(partner.id, '/admin/invites', { body: { email, role: 'partner', partnerId: partner.id } })
    if (made) setLink({ invite: made, partner })
    return Boolean(made)
  }
  return {
    busy,
    invite,
    /** The approval writes to him on WhatsApp, with the link to his account when he has none yet. */
    approve: async (partner: AdminPartner) => {
      if (!(await act(partner.id, `/admin/partners/${partner.id}`, { method: 'PATCH', body: { active: true } }, a('{name} is approved.', { name: partner.name })))) return
      onDone(false)
    },
    stop: async (partner: AdminPartner) => {
      if (!(await ask({ title: a('Switch off {name}?', { name: partner.name }), body: a('Its services leave the planner. Bookings that are already made stay.'), yes: a('Switch off'), bad: true }))) return
      if (await act(partner.id, `/admin/partners/${partner.id}`, { method: 'PATCH', body: { active: false } }, a('{name} is switched off.', { name: partner.name }))) onDone(false)
    },
    remove: async (partner: AdminPartner) => {
      if (!(await ask({ title: a('Delete {name}?', { name: partner.name }), body: a('The company goes with its services, its pictures and its account. This cannot be undone.'), yes: a('Delete for good'), bad: true }))) return
      if (await act(partner.id, `/admin/partners/${partner.id}`, { method: 'DELETE' }, a('{name} is deleted.', { name: partner.name }))) onDone(true)
    },
    layer: link && <InviteLink {...link} onClose={() => setLink(null)} />,
  }
}

/** The link of a new invite. It is shown once, so it can be copied or sent on WhatsApp from here. */
export function InviteLink({ invite, partner, onClose }: Link & { onClose: () => void }) {
  const a = useA()
  const { t, dateTime } = useDash()
  const chat = partner && waLink(partner.whatsapp, a('Hello {name}, your Safar account is ready. Open this link to choose your password: {link}', { name: partner.name, link: invite.link }))
  return (
    <Dialog title={a('Invite link for {email}', { email: invite.email })} body={t('admin.partners.inviteExpires', { date: dateTime(invite.expiresAt) })} onClose={onClose}>
      <div className="ad-form">
        <div data-wide=""><CopyLine value={invite.link} label={a('Invite link')} /></div>
        <footer>
          {chat && <a className="sd-soft" href={chat} target="_blank" rel="noreferrer"><MessageCircle size={17} aria-hidden="true" />{a('Send on WhatsApp')}</a>}
          <button type="button" className="sd-main" onClick={onClose}>{a('Done')}</button>
        </footer>
      </div>
    </Dialog>
  )
}

/** Invites a partner to his company, or another administrator. */
export function InviteForm({ partners, role: fixed, onClose, onMade }: { partners: AdminPartner[]; role?: 'admin'; onClose: () => void; onMade: (invite: CreatedInviteDto, partner?: AdminPartner) => void }) {
  const a = useA()
  const { t } = useDash()
  const { busy, act } = useAct()
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<'partner' | 'admin'>(fixed ?? 'partner')
  const [partnerId, setPartnerId] = useState('')
  const free = partners.filter((one) => one.userId === null)
  async function submit(event: FormEvent) {
    event.preventDefault()
    const made = await act<CreatedInviteDto>('invite', '/admin/invites', { body: { email: email.trim(), role, partnerId: role === 'partner' ? partnerId : undefined } })
    if (made) onMade(made, partners.find((one) => one.id === partnerId))
  }
  return (
    <Dialog title={a(fixed ? 'Invite an administrator' : 'Invite someone')} body={a('You get a link to send. The person chooses a password with it.')} onClose={onClose}>
      <form className="ad-form" onSubmit={submit}>
        <Field label={a('Email')} wide><input className="pro-input" type="email" dir="ltr" required autoFocus autoComplete="off" placeholder="name@example.com" value={email} onChange={(event) => setEmail(event.target.value)} /></Field>
        {!fixed && <Field label={a('Role')} wide={role === 'admin'}>
          <select className="pro-input" value={role} onChange={(event) => setRole(event.target.value as typeof role)}><option value="partner">{a('Partner')}</option><option value="admin">{a('Administrator')}</option></select>
        </Field>}
        {role === 'partner' ? (
          <Field label={a('Company')}>
            <select className="pro-input" required value={partnerId} onChange={(event) => { setPartnerId(event.target.value); if (!email) setEmail(partners.find((one) => one.id === event.target.value)?.details?.email ?? '') }}>
              <option value="">{a(free.length > 0 ? 'Choose a company' : 'Every company has an account')}</option>
              {free.map((one) => <option key={one.id} value={one.id}>{one.name} · {one.city}</option>)}
            </select>
          </Field>
        ) : <p className="pro-note" data-tone="sun">{a('An administrator can see and change everything here.')}</p>}
        <footer>
          <button type="button" className="sd-soft" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" className="sd-main" disabled={busy !== null}>{a('Make the link')}</button>
        </footer>
      </form>
    </Dialog>
  )
}

const EMPTY = { name: '', type: 'stay', kind: null as PartnerKind | null, city: '', phone: '', whatsapp: '', notes: '', responseTargetHours: 24, defaultInterests: [] as string[] }

/** Adds a company, or changes one. */
export function PartnerForm({ partner, onClose, onSaved }: { partner?: AdminPartner; onClose: () => void; onSaved: () => void }) {
  const a = useA()
  const { t, locale } = useDash()
  const say = moduleSay(locale)
  const { say: tell } = useHub()
  const { busy, act } = useAct()
  const [form, setForm] = useState(partner ? { ...EMPTY, ...partner, notes: partner.notes ?? '' } : EMPTY)
  const set = (patch: Partial<typeof EMPTY>) => setForm((now) => ({ ...now, ...patch }))
  async function submit(event: FormEvent) {
    event.preventDefault()
    const { name, type, kind, city, phone, whatsapp, notes, responseTargetHours } = form
    const defaultInterests = form.defaultInterests ?? []
    if (!city) return tell(a('Choose the city from the list.'), true)
    if (waLink(phone) === null || waLink(whatsapp) === null) return tell(a('Fill in both phone numbers.'), true)
    const body = { name: name.trim(), type, kind: kind ?? undefined, city, phone, whatsapp, defaultInterests, ...(partner ? { notes: notes.trim() || null, responseTargetHours } : {}) }
    if (await act('partner', partner ? `/admin/partners/${partner.id}` : '/admin/partners', { method: partner ? 'PATCH' : 'POST', body }, a('{name} is saved.', { name }))) onSaved()
  }
  const phone = (key: 'phone' | 'whatsapp', label: string) => (
    <div className="adm-field">
      <label htmlFor={`company-${key}`}>{label}</label>
      <PhoneField id={`company-${key}`} value={form[key]} onChange={(value) => set({ [key]: value })} locale={locale} searchLabel={a('Search a country or code')} noResults={a('No country found')} inputClassName="pro-input" look="pro-phone" />
    </div>
  )
  return (
    <Dialog title={partner ? a('Edit {name}', { name: partner.name }) : a('New company')} body={partner ? undefined : a('For a company you sign up yourself. Invite its owner afterwards.')} onClose={onClose}>
      <form className="ad-form" onSubmit={submit}>
        <Field label={a('Name')} wide><input className="pro-input" required minLength={2} maxLength={200} placeholder={a('For example: Riad Atlas')} value={form.name} onChange={(event) => set({ name: event.target.value })} /></Field>
        <Field label={a('Type')}>
          <select className="pro-input" value={form.type} onChange={(event) => set({ type: event.target.value, kind: null })}>{SERVICE_TYPES.map((type) => <option key={type} value={type}>{t(`types.${type}` as DashKey)}</option>)}</select>
        </Field>
        <Field label={say('Kind of business')}>
          <select className="pro-input" value={form.kind ?? ''} onChange={(event) => set({ kind: (event.target.value || null) as PartnerKind | null })}>
            <option value="">{say('The partner chooses')}</option>
            {(PARTNER_KINDS[form.type as ServiceType] as readonly PartnerKind[]).map((kind) => <option key={kind} value={kind}>{say(KIND[kind].label)}</option>)}
          </select>
        </Field>
        <div className="adm-field" data-wide=""><label htmlFor="company-city">{a('City')}</label><CityField id="company-city" value={form.city} onChange={(city) => set({ city })} locale={locale} inputClass="pro-input" /></div>
        {phone('phone', a('Phone'))}
        {phone('whatsapp', 'WhatsApp')}
        <div className="adm-field" data-wide=""><span>{a('What his services are usually for')}</span><InterestChips value={form.defaultInterests ?? []} onChange={(next) => set({ defaultInterests: next })} /></div>
        {partner && (
          <>
            <Field label={a('Answers within (hours)')} wide><input className="pro-input" type="number" min={1} max={168} required value={form.responseTargetHours} onChange={(event) => set({ responseTargetHours: Number(event.target.value) })} /></Field>
            <Field label={a('Private notes')} wide><textarea className="pro-input" rows={3} maxLength={2000} placeholder={a('Only administrators read this')} value={form.notes} onChange={(event) => set({ notes: event.target.value })} /></Field>
          </>
        )}
        <footer>
          <button type="button" className="sd-soft" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" className="sd-main" disabled={busy !== null}>{t('common.save')}</button>
        </footer>
      </form>
    </Dialog>
  )
}
