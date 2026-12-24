'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { PARTNER_KINDS, SEASONS, SERVICE_TYPES, UNITS, type PartnerKind, type ServiceType } from '@safar/shared'
import type { DashKey } from '@/components/dash/dict'
import { useDash } from '@/components/dash/i18n'
import { TripChat } from '@/components/dash/trip-care'
import { KIND } from '@/components/modules/labels'
import { CityField } from '@/components/places/city-field'
import { apiFetch, apiPath } from '@/lib/api'
import { moduleSay } from '@/lib/module-words'
import { BTN_OUTLINE, BTN_TEAL, INPUT, LABEL } from './styles'
import type { AdminPartner, AdminService } from './types'
import { AdminError, AdminModal } from './ui'
import { useTx } from './wa-i18n'

function useSave(done: () => void) {
  const tx = useTx()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function save(path: string, body: unknown, method = 'PATCH') {
    setBusy(true)
    setError(null)
    try {
      await apiFetch(apiPath(path), { method, body: JSON.stringify(body) })
      done()
    } catch (caught) {
      setError(caught instanceof Error ? tx(caught.message) : tx('Something went wrong.'))
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, save }
}

/** What a company is, as exactly as we know it: "Car rental agency", or only "Transport". */
export function useKindName() {
  const { t, locale } = useDash()
  return (partner: Pick<AdminPartner, 'type' | 'kind'>) => (partner.kind ? moduleSay(locale)(KIND[partner.kind].label) : t(`types.${partner.type}` as DashKey))
}

/** The kind of business inside a type. Left open, the partner chooses it once himself. */
export function KindSelect({ type, value, onChange }: { type: string; value: PartnerKind | null; onChange: (kind: PartnerKind | null) => void }) {
  const { locale } = useDash()
  const say = moduleSay(locale)
  return (
    <label className="block">
      <span className={LABEL}>{say('Kind of business')}</span>
      <select className={INPUT} value={value ?? ''} onChange={(event) => onChange((event.target.value || null) as PartnerKind | null)}>
        <option value="">{say('The partner chooses')}</option>
        {(PARTNER_KINDS[type as ServiceType] as readonly PartnerKind[]).map((kind) => (
          <option key={kind} value={kind}>
            {say(KIND[kind].label)}
          </option>
        ))}
      </select>
    </label>
  )
}

/** "Edit" button of a partner row with its popup. */
export function PartnerEdit({ partner, onSaved }: { partner: AdminPartner; onSaved: () => void }) {
  const tx = useTx()
  const { t, locale } = useDash()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(partner)
  const close = useCallback(() => setOpen(false), [])
  const { busy, error, save } = useSave(() => {
    close()
    onSaved()
  })
  const set = (patch: Partial<AdminPartner>) => setForm((current) => ({ ...current, ...patch }))

  function submit(event: FormEvent) {
    event.preventDefault()
    const { name, type, kind, city, phone, whatsapp, notes, responseTargetHours } = form
    void save(`/admin/partners/${partner.id}`, { name, type, kind: kind ?? undefined, city, phone, whatsapp, notes: notes || null, responseTargetHours })
  }

  return (
    <>
      <button type="button" onClick={() => { setForm(partner); setOpen(true) }} className={`${BTN_OUTLINE} me-2 h-8`}>{tx('Edit')}</button>
      <AdminModal open={open} onClose={close} title={partner.name}>
        <form onSubmit={submit} className="mt-5 grid gap-4 text-start sm:grid-cols-2">
          <label className="block sm:col-span-2"><span className={LABEL}>{tx('Name')}</span><input required minLength={2} className={INPUT} value={form.name} onChange={(event) => set({ name: event.target.value })} /></label>
          <label className="block"><span className={LABEL}>{t('admin.partners.colType')}</span>
            <select className={INPUT} value={form.type} onChange={(event) => set({ type: event.target.value, kind: null })}>{SERVICE_TYPES.map((type) => <option key={type} value={type}>{t(`types.${type}` as DashKey)}</option>)}</select>
          </label>
          <KindSelect type={form.type} value={form.kind} onChange={(kind) => set({ kind })} />
          <div><label className={LABEL} htmlFor="partner-edit-city">{t('admin.partners.colCity')}</label>
            <CityField id="partner-edit-city" value={form.city} onChange={(city) => set({ city })} locale={locale} inputClass={INPUT} />
          </div>
          <label className="block"><span className={LABEL}>{tx('Phone')}</span><input required dir="ltr" className={INPUT} value={form.phone} onChange={(event) => set({ phone: event.target.value })} /></label>
          <label className="block"><span className={LABEL}>WhatsApp</span><input required dir="ltr" className={INPUT} value={form.whatsapp} onChange={(event) => set({ whatsapp: event.target.value })} /></label>
          <label className="block sm:col-span-2"><span className={LABEL}>{tx('Answer within (hours)')}</span><input type="number" min={1} max={168} required className={INPUT} value={form.responseTargetHours} onChange={(event) => set({ responseTargetHours: Number(event.target.value) })} /></label>
          <label className="block sm:col-span-2"><span className={LABEL}>{tx('Notes')}</span><textarea rows={3} maxLength={2000} className={`${INPUT} h-auto py-2`} value={form.notes ?? ''} onChange={(event) => set({ notes: event.target.value })} /></label>
          {error ? <AdminError message={error} className="sm:col-span-2" /> : null}
          <button type="submit" disabled={busy} className={`${BTN_TEAL} sm:col-span-2`}>{tx('Save')}</button>
        </form>
      </AdminModal>
    </>
  )
}

/** "Edit" button of a catalogue row with its popup. */
export function ServiceEdit({ service, onSaved }: { service: AdminService; onSaved: () => void }) {
  const tx = useTx()
  const { t } = useDash()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ ...service, price: '' })
  const close = useCallback(() => setOpen(false), [])
  const { busy, error, save } = useSave(() => {
    close()
    onSaved()
  })
  const set = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }))

  function submit(event: FormEvent) {
    event.preventDefault()
    const { title, description, unit, capacity, minNights, season, active, price } = form
    void save(`/admin/services/${service.id}`, { title, description: description || null, unit, capacity, minNights, season, active, priceCents: Math.round(Number(price) * 100) })
  }

  return (
    <>
      <button type="button" onClick={() => { setForm({ ...service, price: String(service.priceCents / 100) }); setOpen(true) }} className={`${BTN_OUTLINE} h-8`}>{tx('Edit')}</button>
      <AdminModal open={open} onClose={close} title={service.title} subtitle={service.partnerName}>
        <form onSubmit={submit} className="mt-5 grid grid-cols-2 gap-4 text-start">
          <label className="col-span-2 block"><span className={LABEL}>{tx('Name')}</span><input required minLength={2} maxLength={200} className={INPUT} value={form.title} onChange={(event) => set({ title: event.target.value })} /></label>
          <label className="block"><span className={LABEL}>{t('admin.catalogue.colPrice')} ({service.currency})</span><input type="number" required min="0.01" step="0.01" className={INPUT} value={form.price} onChange={(event) => set({ price: event.target.value })} /></label>
          <label className="block"><span className={LABEL}>{tx('Price per')}</span>
            <select className={INPUT} value={form.unit} onChange={(event) => set({ unit: event.target.value })}>{UNITS.map((unit) => <option key={unit} value={unit}>{t(`unit.${unit}.one` as DashKey)}</option>)}</select>
          </label>
          <label className="block"><span className={LABEL}>{t('admin.catalogue.colCapacity')}</span><input type="number" required min={1} className={INPUT} value={form.capacity} onChange={(event) => set({ capacity: Number(event.target.value) })} /></label>
          <label className="block"><span className={LABEL}>{tx('Minimum nights')}</span><input type="number" required min={1} className={INPUT} value={form.minNights} onChange={(event) => set({ minNights: Number(event.target.value) })} /></label>
          <label className="col-span-2 block"><span className={LABEL}>{t('admin.catalogue.colSeason')}</span>
            <select className={INPUT} value={form.season} onChange={(event) => set({ season: event.target.value })}>{SEASONS.map((season) => <option key={season} value={season}>{t(`seasons.${season}` as DashKey)}</option>)}</select>
          </label>
          <label className="col-span-2 block"><span className={LABEL}>{tx('Description')}</span><textarea rows={3} maxLength={2000} className={`${INPUT} h-auto py-2`} value={form.description ?? ''} onChange={(event) => set({ description: event.target.value })} /></label>
          <label className="col-span-2 flex items-center gap-2 text-sm text-sneat-ink"><input type="checkbox" className="h-4 w-4 accent-sneat-accent" checked={form.active} onChange={(event) => set({ active: event.target.checked })} />{tx('Offered to travellers')}</label>
          {error ? <AdminError message={error} className="col-span-2" /> : null}
          <button type="submit" disabled={busy} className={`${BTN_TEAL} col-span-2`}>{tx('Save')}</button>
        </form>
      </AdminModal>
    </>
  )
}

/** Deletes an invite that nobody has used yet; its link stops working. */
export function InviteRevoke({ id, onSaved }: { id: string; onSaved: () => void }) {
  const tx = useTx()
  const [busy, setBusy] = useState(false)
  return (
    <button
      type="button"
      disabled={busy}
      className={`${BTN_OUTLINE} h-8`}
      onClick={() => {
        setBusy(true)
        void apiFetch(apiPath(`/admin/invites/${id}`), { method: 'DELETE' }).then(onSaved).catch(() => undefined).finally(() => setBusy(false))
      }}
    >
      {tx('Cancel invite')}
    </button>
  )
}

/** Tools of the opened trip: private notes, cancelling, and messages with the traveller. */
export function TripTools({ planId, status, hasAccount, onChanged }: { planId: string; status: string; hasAccount?: boolean; onChanged: () => void }) {
  const tx = useTx()
  const [notes, setNotes] = useState('')
  const [saved, setSaved] = useState(false)
  const [account, setAccount] = useState(hasAccount ?? false)
  const { busy, error, save } = useSave(() => {
    setSaved(true)
    onChanged()
  })
  useEffect(() => {
    let stale = false
    setSaved(false)
    apiFetch<{ adminNotes: string | null; hasAccount: boolean }>(apiPath(`/admin/plans/${planId}`))
      .then((plan) => {
        if (stale) return
        setNotes(plan.adminNotes ?? '')
        setAccount(plan.hasAccount)
      })
      .catch(() => undefined)
    return () => {
      stale = true
    }
  }, [planId])

  return (
    <div className="mt-6 grid items-start gap-6 border-t border-sneat-line pt-6 lg:grid-cols-2">
      <div>
        <label className="block"><span className={LABEL}>{tx('Private notes (only administrators see them)')}</span>
          <textarea rows={5} maxLength={4000} className={`${INPUT} h-auto py-2`} value={notes} onChange={(event) => { setNotes(event.target.value); setSaved(false) }} />
        </label>
        {error ? <AdminError message={error} className="mt-3" /> : null}
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" disabled={busy} onClick={() => void save(`/admin/plans/${planId}`, { adminNotes: notes })} className={BTN_TEAL}>{tx('Save notes')}</button>
          {status !== 'cancelled' ? (
            <button type="button" disabled={busy} onClick={() => window.confirm(tx('Cancel this trip? Requests still waiting on partners are closed.')) && void save(`/admin/plans/${planId}`, { cancel: true })} className={`${BTN_OUTLINE} h-10 hover:!border-sneat-red hover:!text-sneat-red`}>{tx('Cancel trip')}</button>
          ) : null}
          {saved ? <span role="status" className="text-sm text-sneat-green">{tx('Saved')}</span> : null}
        </div>
      </div>
      {account ? <TripChat planId={planId} as="admin" /> : <p className="text-sm text-sneat-muted">{tx('This trip was made without an account, so use WhatsApp to reach the traveller.')}</p>}
    </div>
  )
}
