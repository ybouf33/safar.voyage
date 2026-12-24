'use client'

import Link from 'next/link'
import { ListChecks } from 'lucide-react'
import { SERVICE_TYPES, type AdminBookingDto } from '@safar/shared'
import type { DashKey } from '@/components/dash/dict'
import { useDash } from '@/components/dash/i18n'
import { Dots, Empty, TYPE_ICON, TYPE_TONE, useDates } from '@/components/dash/me/parts'
import { Tabs } from '@/components/dash/pro/parts'
import { BookingPill, priceOf, useBookingTools } from './booking-tools'
import { BOOKING_STATE, bookingState, CsvButton, euros, FindBox, fits, Listed, PageHead, Pick, Refresh, saveCsv, Table, useChoices, useFilters, useLoad, useMore, useTyped, type BookingState } from './kit'
import { useAgo } from './wa-i18n'
import { useA } from './words'

const TABS: BookingState[] = ['proposed', 'sent', 'offered', 'accepted', 'declined', 'expired']
const SHORT: Record<BookingState, string> = { proposed: 'To send', sent: 'Waiting', offered: 'Proposal', accepted: 'Confirmed', declined: 'Declined', expired: 'No answer' }

/** /admin/bookings: every service of every trip, and what its partner said. */
export function BookingsPage() {
  const a = useA()
  const ago = useAgo()
  const { t, money } = useDash()
  const { show } = useDates()
  const list = useLoad<AdminBookingDto[]>('/admin/bookings', 30_000)
  const { get, set } = useFilters()
  const [typed, setTyped] = useTyped()
  const rows = list.data ?? []
  const state = get('state') as BookingState | ''
  const [type, city] = [get('type'), get('city')]
  const cities = useChoices(list.data, (one) => one.city)
  // A cancelled trip asks nothing of anyone, so its bookings only show in the whole list.
  const inTab = (one: AdminBookingDto, tab: BookingState | '') => !tab || (one.planStatus !== 'cancelled' && bookingState(one) === tab)
  const found = rows.filter((one) => (!type || one.type === type) && (!city || one.city === city) && fits(typed, one.title, one.partnerName, one.travellerName, one.city))
  const kept = found.filter((one) => inTab(one, state))
  const { shown, more } = useMore(kept, `${state}|${type}|${city}|${typed}`)
  const { actionsOf, layer } = useBookingTools((changed) => list.setData((old) => {
    const trip = changed[0]?.planId
    return old && trip ? [...changed, ...old.filter((one) => one.planId !== trip)].sort((x, y) => (y.sentAt ?? '').localeCompare(x.sentAt ?? '')) : old
  }))

  return (
    <>
      <PageHead title={a('Bookings')} body={a('What each partner was asked and answered')}>
        <CsvButton
          disabled={kept.length === 0}
          onClick={() => saveCsv('bookings', [
            [a('Service'), a('Type'), a('Traveller'), a('Partner'), a('City'), a('Day'), a('Price (EUR)'), a('State')],
            ...kept.map((one) => [one.title, t(`types.${one.type}` as DashKey), one.travellerName, one.partnerName, one.city, one.day, euros(priceOf(one)), a(BOOKING_STATE[bookingState(one)][0])]),
          ])}
        />
        <Refresh busy={list.busy} onClick={() => void list.load()} />
      </PageHead>
      <Listed from={list} Icon={ListChecks} empty={a('No bookings yet.')} body={a('They appear when a traveller builds a trip.')}>
        {() => (
          <>
            <div className="ad-bar-row">
              <Tabs value={state || 'all'} label={a('State')} onPick={(id) => set({ state: id === 'all' ? '' : id })} options={[{ id: 'all', label: a('All'), count: found.length }, ...TABS.map((id) => ({ id, label: a(SHORT[id]), count: found.filter((one) => inTab(one, id)).length }))]} />
            </div>
            <div className="ad-bar-row">
              <FindBox value={typed} label={a('Service, partner or traveller')} onChange={setTyped} />
              <Pick value={type} label={a('All types')} options={SERVICE_TYPES.map((one) => [one, t(`types.${one}` as DashKey)])} onPick={(value) => set({ type: value })} />
              <Pick value={city} label={a('All cities')} options={cities} onPick={(value) => set({ city: value })} />
            </div>
            {kept.length === 0 ? <Empty Icon={ListChecks} title={a('Nothing matches.')} body={a('Try another word or another filter.')} /> : (
              <>
                <Table columns={[{ label: a('Service') }, { label: a('Traveller') }, { label: a('Partner') }, { label: a('Day') }, { label: a('Price'), num: true }, { label: a('State') }, { label: a('Actions'), hidden: true }]}>
                  {shown.map((one) => {
                    const Icon = TYPE_ICON[one.type]
                    return (
                      <tr key={one.id} data-off={one.planStatus === 'cancelled' || undefined}>
                        <td><span className="ad-who"><span className="sd-chip" data-tone={TYPE_TONE[one.type]}><Icon size={18} aria-hidden="true" /></span><span className="sd-two"><b>{one.title}</b><small>{one.city}</small></span></span></td>
                        <td data-label={a('Traveller')}><Link href={`/admin/plans/${one.planId}`} className="sd-two"><b>{one.travellerName}</b><small>{one.planStatus === 'cancelled' ? t('status.cancelled') : a('Trip from {day}', { day: show(one.startDate) })}</small></Link></td>
                        <td data-label={a('Partner')}><Link href={`/admin/partners/${one.partnerId}`} className="sd-two"><b>{one.partnerName}</b></Link></td>
                        <td data-label={a('Day')} className="ad-nowrap">{show(one.day)}</td>
                        <td data-label={a('Price')} className="ad-num">{money(priceOf(one))}</td>
                        <td data-label={a('State')}><span className="sd-two"><BookingPill booking={one} />{one.status === 'sent' && one.sentAt && <small>{a('Asked {when}', { when: ago(one.sentAt) })}</small>}</span></td>
                        <td className="ad-end"><div><Dots label={a('Actions')} actions={actionsOf(one)} /></div></td>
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
      {layer}
    </>
  )
}
