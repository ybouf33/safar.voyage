'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Layers, PenLine, Plus, Trash2 } from 'lucide-react'
import { SERVICE_TYPES } from '@safar/shared'
import type { DashKey } from '@/components/dash/dict'
import { useDash } from '@/components/dash/i18n'
import { Dots, Empty, TYPE_ICON, TYPE_TONE } from '@/components/dash/me/parts'
import { Switch, Tabs } from '@/components/dash/pro/parts'
import { CsvButton, euros, FindBox, fits, Listed, PageHead, Pick, Refresh, saveCsv, Table, useChoices, useFilters, useLoad, useMore, useTyped } from './kit'
import { ServiceForm, useServiceTools } from './service-tools'
import { InterestIcons } from './interest-picker'
import type { AdminPartner, AdminService } from './types'
import { useA } from './words'

/** In the planner: switched on, and its partner too. */
const live = (one: AdminService) => one.active && one.partnerActive !== false

/** /admin/catalogue: everything partners offer. */
export function AdminCataloguePage() {
  const a = useA()
  const { t, money } = useDash()
  const list = useLoad<AdminService[]>('/admin/services')
  const partners = useLoad<AdminPartner[]>('/admin/partners')
  const { get, set } = useFilters()
  const [typed, setTyped] = useTyped()
  const [open, setOpen] = useState<'new' | AdminService | null>(null)
  const tools = useServiceTools(() => void list.load(true))
  const rows = list.data ?? []
  const [show, type, city] = [get('show'), get('type'), get('city')]
  const cities = useChoices(list.data, (one) => one.city)
  const found = rows.filter((one) => (!type || one.type === type) && (!city || one.city === city) && fits(typed, one.title, one.partnerName, one.city))
  const kept = found.filter((one) => !show || live(one) === (show === 'on'))
  const { shown, more } = useMore(kept, `${show}|${type}|${city}|${typed}`)
  return (
    <>
      <PageHead title={a('Services')} body={a('Rooms, activities, rides and cars')}>
        <CsvButton disabled={kept.length === 0} onClick={() => saveCsv('services', [[a('Service'), a('Type'), a('Partner'), a('City'), a('Price (EUR)'), a('Price per'), a('People at most'), a('In the planner')], ...kept.map((one) => [one.title, t(`types.${one.type}` as DashKey), one.partnerName ?? '', one.city, euros(one.priceCents), t(`unit.${one.unit}.one` as DashKey), one.capacity, a(live(one) ? 'Yes' : 'No')])])} />
        <Refresh busy={list.busy} onClick={() => void list.load()} />
        <button type="button" className="sd-main" disabled={!partners.data} onClick={() => setOpen('new')}>{a('Add a service')}<i aria-hidden="true"><Plus size={18} /></i></button>
      </PageHead>
      <Listed from={list} Icon={Layers} empty={a('No services yet.')} body={a('Partners add them, or you add them for a partner.')}>
        {() => (
          <>
            <div className="ad-bar-row"><Tabs value={show || 'all'} label={a('State')} onPick={(id) => set({ show: id === 'all' ? '' : id })} options={[{ id: 'all', label: a('All'), count: found.length }, { id: 'on', label: a('In the planner'), count: found.filter(live).length }, { id: 'off', label: a('Not in the planner'), count: found.filter((one) => !live(one)).length }]} /></div>
            <div className="ad-bar-row">
              <FindBox value={typed} label={a('Service, partner or city')} onChange={setTyped} />
              <Pick value={type} label={a('All types')} options={SERVICE_TYPES.map((one) => [one, t(`types.${one}` as DashKey)])} onPick={(value) => set({ type: value })} />
              <Pick value={city} label={a('All cities')} options={cities} onPick={(value) => set({ city: value })} />
            </div>
            {kept.length === 0 ? <Empty Icon={Layers} title={a('Nothing matches.')} body={a('Try another word or another filter.')} /> : (
              <>
                <Table columns={[{ label: a('Service') }, { label: a('Partner') }, { label: a('City') }, { label: a('Price'), num: true }, { label: a('People at most'), num: true }, { label: a('Season') }, { label: a('In the planner') }, { label: a('Actions'), hidden: true }]}>
                  {shown.map((one) => {
                    const Icon = TYPE_ICON[one.type as keyof typeof TYPE_ICON]
                    return (
                      <tr key={one.id} data-off={!live(one) || undefined}>
                        <td><span className="ad-who"><span className="sd-chip" data-tone={TYPE_TONE[one.type as keyof typeof TYPE_TONE]}><Icon size={18} aria-hidden="true" /></span><span className="sd-two"><b>{one.title}</b><small>{t(`types.${one.type}` as DashKey)}</small><InterestIcons keys={one.interests} /></span></span></td>
                        <td data-label={a('Partner')}><Link href={`/admin/partners/${one.partnerId}`} className="sd-two"><b>{one.partnerName}</b>{one.partnerActive === false && <small>{a('Switched off')}</small>}</Link></td>
                        <td data-label={a('City')}>{one.city}</td>
                        <td data-label={a('Price')} className="ad-num"><span className="sd-two"><b>{money(one.priceCents)}</b><small>/ {t(`unit.${one.unit}.one` as DashKey)}</small></span></td>
                        <td data-label={a('People at most')} className="ad-num">{one.capacity}</td>
                        <td data-label={a('Season')}>{t(`seasons.${one.season}` as DashKey)}</td>
                        <td data-label={a('In the planner')}><Switch on={one.active} label={a('In the planner')} disabled={tools.busy !== null} onChange={() => void tools.flip(one)} /></td>
                        <td className="ad-end"><div><Dots label={a('Actions')} actions={[{ label: t('common.edit'), Icon: PenLine, run: () => setOpen(one) }, { label: t('common.delete'), Icon: Trash2, bad: true, run: () => void tools.remove(one) }]} /></div></td>
                      </tr>
                    )
                  })}
                </Table>
                {more}
              </>
            )}
          </>
        )}
      </Listed>
      {open && <ServiceForm service={open === 'new' ? undefined : open} partners={partners.data ?? []} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); void list.load(true) }} />}
    </>
  )
}
