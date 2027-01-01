'use client'

import { useState, type FormEvent } from 'react'
import { Pencil, Plane, Plus, Trash2 } from 'lucide-react'
import type { AdminCityDto, AirportDto } from '@safar/shared'
import { placeName } from '../landing/home/names'
import { useDash } from '../dash/i18n'
import { Switch } from '../dash/pro/parts'
import { Dialog, Field, Listed, PageHead, Refresh, Table, useAct, useHub, useLoad } from './kit'
import { useA } from './words'

type Draft = { [K in keyof Omit<AirportDto, 'active'>]: string } & { active: boolean; saved: boolean }

/** Where travellers can land: what is shown here is what the planner's cards and map show. */
export function AirportsPage() {
  const a = useA()
  const { locale, t } = useDash()
  const { ask } = useHub()
  const { busy, act } = useAct()
  const list = useLoad<AirportDto[]>('/admin/airports')
  const cities = useLoad<AdminCityDto[]>('/admin/cities')
  const [draft, setDraft] = useState<Draft | null>(null)

  const add = () =>
    setDraft({ code: '', name: '', city: '', lat: '', lon: '', sortOrder: String(Math.min(999, Math.max(0, ...(list.data ?? []).map((one) => one.sortOrder)) + 10)), active: true, saved: false })
  const edit = (one: AirportDto) => setDraft({ ...one, lat: String(one.lat), lon: String(one.lon), sortOrder: String(one.sortOrder), saved: true })

  const show = async (one: AirportDto) => {
    const done = a(one.active ? '{name} is hidden.' : '{name} is shown to travellers.', { name: one.name })
    if (await act(one.code, `/admin/airports/${one.code}`, { method: 'PATCH', body: { active: !one.active } }, done)) void list.load()
  }
  const remove = async (one: AirportDto) => {
    if (!(await ask({ title: a('Delete {name}?', { name: one.name }), body: a('Travellers can no longer choose it.'), yes: a('Delete'), bad: true }))) return
    if (await act(one.code, `/admin/airports/${one.code}`, { method: 'DELETE' }, a('Airport deleted.'))) void list.load()
  }
  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!draft) return
    const { saved, code, ...rest } = draft
    const body = { ...rest, lat: Number(draft.lat), lon: Number(draft.lon), sortOrder: Number(draft.sortOrder) }
    const sent = saved ? act('save', `/admin/airports/${code}`, { method: 'PATCH', body }, a('Airport saved.')) : act('save', '/admin/airports', { body: { ...body, code } }, a('Airport saved.'))
    if (!(await sent)) return
    setDraft(null)
    void list.load()
  }
  const input = (key: keyof Omit<AirportDto, 'active'>, more: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input className="pro-input" required autoComplete="off" value={draft![key]} onChange={(event) => setDraft({ ...draft!, [key]: key === 'code' ? event.target.value.toUpperCase() : event.target.value })} {...more} />
  )

  return (
    <>
      <PageHead title={a('Airports')} body={a('The ones shown here are the choices of the trip planner and the pins on its map, in this order.')}>
        <Refresh busy={list.busy} onClick={() => void list.load()} />
        <button type="button" className="sd-main" onClick={add}><Plus size={17} aria-hidden="true" />{a('Add an airport')}</button>
      </PageHead>
      <Listed from={list} Icon={Plane} empty={a('No airport yet.')}>
        {(rows) => (
          <Table columns={[{ label: a('Airport') }, { label: a('City it serves') }, { label: a('Position') }, { label: a('Show in the planner') }, { label: a('Edit'), hidden: true }]}>
            {rows.map((one) => (
              <tr key={one.code}>
                <td><span className="sd-two"><b>{one.name}</b><small dir="ltr">{one.code}</small></span></td>
                <td data-label={a('City it serves')}>{placeName(one.city, locale)}</td>
                <td data-label={a('Position')}><bdi dir="ltr">{one.lat.toFixed(2)}, {one.lon.toFixed(2)}</bdi></td>
                <td data-label={a('Show in the planner')}><Switch on={one.active} label={a('Show {name} in the planner', { name: one.name })} disabled={busy !== null} onChange={() => void show(one)} /></td>
                <td>
                  <div className="ad-acts" style={{ justifyContent: 'flex-end' }}>
                    <button type="button" className="sd-icon" aria-label={`${a('Edit')}: ${one.name}`} onClick={() => edit(one)}><Pencil size={17} aria-hidden="true" /></button>
                    <button type="button" className="sd-icon" aria-label={`${a('Delete')}: ${one.name}`} disabled={busy !== null} onClick={() => void remove(one)}><Trash2 size={17} aria-hidden="true" /></button>
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Listed>
      {draft && (
        <Dialog title={a(draft.saved ? 'Edit the airport' : 'Add an airport')} onClose={() => setDraft(null)}>
          <form className="ad-form" onSubmit={(event) => void save(event)}>
            <Field label={a('Three-letter code')}>{input('code', { dir: 'ltr', disabled: draft.saved, maxLength: 3, pattern: '[A-Z]{3}', placeholder: 'RAK', autoFocus: !draft.saved })}</Field>
            <Field label={a('City it serves')}>{input('city', { list: 'airport-cities', maxLength: 120 })}</Field>
            <datalist id="airport-cities">{(cities.data ?? []).map((one) => <option key={one.id} value={one.name} />)}</datalist>
            <Field label={a('Airport name')} wide>{input('name', { maxLength: 120 })}</Field>
            <Field label={a('Latitude')}>{input('lat', { dir: 'ltr', type: 'number', step: 'any', min: -90, max: 90, placeholder: '31.6069' })}</Field>
            <Field label={a('Longitude')}>{input('lon', { dir: 'ltr', type: 'number', step: 'any', min: -180, max: 180, placeholder: '-8.0363' })}</Field>
            <Field label={a('Place in the list')}>{input('sortOrder', { dir: 'ltr', type: 'number', min: 0, max: 999 })}</Field>
            <div className="adm-field">
              <span>{a('Show in the planner')}</span>
              <Switch on={draft.active} label={a('Show in the planner')} onChange={() => setDraft({ ...draft, active: !draft.active })} />
            </div>
            <footer>
              <button type="button" className="sd-soft" onClick={() => setDraft(null)}>{t('common.cancel')}</button>
              <button type="submit" className="sd-main" disabled={busy !== null}>{a('Save')}</button>
            </footer>
          </form>
        </Dialog>
      )}
    </>
  )
}
