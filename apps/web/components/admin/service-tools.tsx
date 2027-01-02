'use client'

import { useState, type FormEvent } from 'react'
import { PenLine, Trash2 } from 'lucide-react'
import { FUELS, GEARBOXES, moduleOf, SEASONS, UNITS, type ServiceType } from '@safar/shared'
import type { DashKey } from '@/components/dash/dict'
import { useDash } from '@/components/dash/i18n'
import { Dots } from '@/components/dash/me/parts'
import { Switch } from '@/components/dash/pro/parts'
import { FUEL, GEARBOX } from '@/components/modules/labels'
import { CityField } from '@/components/places/city-field'
import { moduleSay } from '@/lib/module-words'
import { Dialog, Field, useAct, useHub } from './kit'
import { InterestChips, InterestIcons } from './interest-picker'
import type { AdminPartner, AdminService } from './types'
import { useA } from './words'

/** Switch on or off, change and delete a service. */
export function useServiceTools(onDone: () => void) {
  const a = useA()
  const { ask, say } = useHub()
  const { busy, act } = useAct()
  return {
    busy,
    flip: async (one: AdminService) => {
      if (await act(one.id, `/admin/services/${one.id}`, { method: 'PATCH', body: { active: !one.active } }, a(one.active ? '{name} left the planner.' : '{name} is in the planner.', { name: one.title }))) onDone()
    },
    remove: async (one: AdminService) => {
      if (!(await ask({ title: a('Delete {name}?', { name: one.title }), body: a('A service that is part of a trip is only taken off the planner, so the trip stays complete.'), yes: a('Delete'), bad: true }))) return
      const result = await act<{ deleted: boolean }>(one.id, `/admin/services/${one.id}`, { method: 'DELETE' })
      if (!result) return
      say(a(result.deleted ? '{name} is deleted.' : '{name} is part of a trip, so it was only switched off.', { name: one.title }))
      onDone()
    },
  }
}

/** The services of one partner, on his file. */
export function ServiceRows({ rows, partners, onDone }: { rows: AdminService[]; partners: AdminPartner[]; onDone: () => void }) {
  const a = useA()
  const { t, money } = useDash()
  const tools = useServiceTools(onDone)
  const [editing, setEditing] = useState<AdminService | null>(null)
  return (
    <>
      <ul className="ad-lines">
        {rows.map((one) => (
          <li key={one.id}>
            <p className="sd-two"><b>{one.title}</b><small>{one.city} · {money(one.priceCents)} / {t(`unit.${one.unit}.one` as DashKey)}</small><InterestIcons keys={one.interests} /></p>
            <Switch on={one.active} label={a('In the planner')} disabled={tools.busy !== null} onChange={() => void tools.flip(one)} />
            <Dots label={a('Actions')} actions={[{ label: t('common.edit'), Icon: PenLine, run: () => setEditing(one) }, { label: t('common.delete'), Icon: Trash2, bad: true, run: () => void tools.remove(one) }]} />
          </li>
        ))}
      </ul>
      {editing && <ServiceForm service={editing} partners={partners} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); onDone() }} />}
    </>
  )
}

const cents = (typed: string) => Math.round(Number(typed.replace(',', '.') || 0) * 100)
const CAR = { make: '', model: '', year: String(new Date().getFullYear()), plate: '', gearbox: 'manual' as (typeof GEARBOXES)[number], fuel: 'diesel' as (typeof FUELS)[number], doors: '5', bags: '2', ac: true, kmPerDay: '0', extraKm: '0', deposit: '0', weekPercent: '0' }

/** Adds a service for a partner, or changes one. A car of an agency also asks for the car. */
export function ServiceForm({ service, partners, onClose, onSaved }: { service?: AdminService; partners: AdminPartner[]; onClose: () => void; onSaved: () => void }) {
  const a = useA()
  const { t, locale } = useDash()
  const word = moduleSay(locale)
  const { say } = useHub()
  const { busy, act } = useAct()
  // The rides of a driver are made from his tariff, so nothing is added for him.
  const choices = partners.filter((one) => moduleOf({ type: one.type as ServiceType, kind: one.kind }) !== 'driver')
  const [partnerId, setPartnerId] = useState(service?.partnerId ?? (choices.length === 1 ? choices[0]!.id : ''))
  const [form, setForm] = useState({ title: service?.title ?? '', description: service?.description ?? '', city: service?.city ?? '', price: service ? String(service.priceCents / 100) : '', unit: service?.unit ?? 'night', capacity: String(service?.capacity ?? 2), minNights: String(service?.minNights ?? 1), season: service?.season ?? 'all', active: service?.active ?? true })
  const [car, setCar] = useState(CAR)
  // A new service starts from the partner's default interests; a saved one keeps its own.
  const [interests, setInterests] = useState<string[]>(service?.interests ?? (choices.length === 1 ? choices[0]!.defaultInterests ?? [] : []))
  const set = (patch: Partial<typeof form>) => setForm((now) => ({ ...now, ...patch }))
  const partner = partners.find((one) => one.id === partnerId)
  // The chef of a riad is no room: it keeps its own way of counting.
  const module = service && partner && service.type !== partner.type && service.type === 'activity' ? 'activity' : partner ? moduleOf({ type: partner.type as ServiceType, kind: partner.kind }) : null
  const rental = !service && module === 'rental'
  // The API sets these for stays and cars.
  const unit = module === 'stay' ? 'night' : module === 'rental' ? 'day' : form.unit

  async function submit(event: FormEvent) {
    event.preventDefault()
    const city = form.city || partner?.city || ''
    if (!city) return say(a('Choose the city from the list.'), true)
    if (!(cents(form.price) > 0)) return say(a('Fill in a price.'), true)
    const body = {
      title: rental ? `${car.make} ${car.model}`.trim() : form.title.trim(),
      description: form.description.trim() || null,
      city,
      priceCents: cents(form.price),
      unit,
      capacity: Number(form.capacity),
      minNights: Number(form.minNights),
      season: form.season,
      active: form.active,
      interests,
      ...(service ? {} : { partnerId, type: partner?.type }),
      ...(rental ? { details: { car: { make: car.make.trim(), model: car.model.trim(), year: Number(car.year), plate: car.plate.trim(), gearbox: car.gearbox, fuel: car.fuel, doors: Number(car.doors), bags: Number(car.bags), ac: car.ac, kmPerDay: Number(car.kmPerDay), extraKmCents: cents(car.extraKm), depositCents: cents(car.deposit), weekPercent: Number(car.weekPercent) } } } : {}),
    }
    if (await act('service', service ? `/admin/services/${service.id}` : '/admin/services', { method: service ? 'PATCH' : 'POST', body }, a('{name} is saved.', { name: body.title }))) onSaved()
  }
  const text = (key: keyof typeof CAR, label: string, more: object = {}) => (
    <Field label={word(label)}><input className="pro-input" required value={String(car[key])} onChange={(event) => setCar({ ...car, [key]: event.target.value })} {...more} /></Field>
  )
  const number = (key: keyof typeof CAR, label: string, max: number, min = 0) => text(key, label, { type: 'number', min, max })

  return (
    <Dialog title={service ? a('Edit {name}', { name: service.title }) : a('Add a service')} body={service?.partnerName} onClose={onClose}>
      <form className="ad-form" onSubmit={submit}>
        {!service && (
          <Field label={a('Company')} wide>
            <select className="pro-input" required value={partnerId} onChange={(event) => { setPartnerId(event.target.value); if (!service) setInterests(choices.find((one) => one.id === event.target.value)?.defaultInterests ?? []) }}>
              <option value="">{a('Choose a company')}</option>
              {choices.map((one) => <option key={one.id} value={one.id}>{one.name} · {one.city}</option>)}
            </select>
          </Field>
        )}
        {rental ? (
          <>
            {text('make', 'Make', { maxLength: 60, placeholder: 'Dacia' })}
            {text('model', 'Model', { maxLength: 60, placeholder: 'Duster' })}
            {number('year', 'Year', 2100, 1980)}
            {text('plate', 'Number plate', { maxLength: 20, placeholder: '12345-A-6' })}
            <Field label={word('Gearbox')}><select className="pro-input" value={car.gearbox} onChange={(event) => setCar({ ...car, gearbox: event.target.value as typeof car.gearbox })}>{GEARBOXES.map((one) => <option key={one} value={one}>{word(GEARBOX[one])}</option>)}</select></Field>
            <Field label={word('Fuel')}><select className="pro-input" value={car.fuel} onChange={(event) => setCar({ ...car, fuel: event.target.value as typeof car.fuel })}>{FUELS.map((one) => <option key={one} value={one}>{word(FUEL[one])}</option>)}</select></Field>
            {number('doors', 'Doors', 9)}
            {number('bags', 'Bags', 20)}
            {number('kmPerDay', 'Kilometres per day (0 is unlimited)', 5000)}
            {text('extraKm', 'Price of an extra kilometre', { inputMode: 'decimal' })}
            {text('deposit', 'Deposit', { inputMode: 'decimal' })}
            {number('weekPercent', 'Discount from 7 days, in %', 90)}
          </>
        ) : (
          <Field label={a('Name')} wide><input className="pro-input" required minLength={2} maxLength={200} placeholder={a('For example: Double room with patio')} value={form.title} onChange={(event) => set({ title: event.target.value })} /></Field>
        )}
        <Field label={`${a('Price')} (${service?.currency ?? 'EUR'})`}><input className="pro-input" required inputMode="decimal" placeholder="45" value={form.price} onChange={(event) => set({ price: event.target.value })} /></Field>
        <Field label={a('Price per')}><select className="pro-input" disabled={module === 'stay' || module === 'rental'} value={unit} onChange={(event) => set({ unit: event.target.value })}>{UNITS.map((one) => <option key={one} value={one}>{t(`unit.${one}.one` as DashKey)}</option>)}</select></Field>
        <Field label={a(module === 'rental' ? 'Seats' : 'People at most')}><input className="pro-input" type="number" required min={1} value={form.capacity} onChange={(event) => set({ capacity: event.target.value })} /></Field>
        {module === 'stay' && <Field label={a('Minimum nights')}><input className="pro-input" type="number" required min={1} value={form.minNights} onChange={(event) => set({ minNights: event.target.value })} /></Field>}
        <Field label={a('Season')}><select className="pro-input" value={form.season} onChange={(event) => set({ season: event.target.value })}>{SEASONS.map((one) => <option key={one} value={one}>{t(`seasons.${one}` as DashKey)}</option>)}</select></Field>
        <div className="adm-field" data-wide=""><label htmlFor="service-city">{a('City')}</label><CityField id="service-city" value={form.city || partner?.city || ''} onChange={(city) => set({ city })} locale={locale} inputClass="pro-input" /></div>
        <Field label={a('Description')} wide><textarea className="pro-input" rows={3} maxLength={2000} placeholder={a('What travellers should know')} value={form.description} onChange={(event) => set({ description: event.target.value })} /></Field>
        <div className="adm-field" data-wide=""><span>{a('What it is good for')}</span><InterestChips value={interests} onChange={setInterests} /></div>
        <div className="adm-field" data-wide=""><span>{a('In the planner')}</span><Switch on={form.active} label={a('In the planner')} onChange={() => set({ active: !form.active })} /></div>
        <footer>
          <button type="button" className="sd-soft" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" className="sd-main" disabled={busy !== null}>{t('common.save')}</button>
        </footer>
      </form>
    </Dialog>
  )
}
