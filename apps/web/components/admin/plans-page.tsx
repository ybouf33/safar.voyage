'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { Eye, FileText, MessageCircle, Send, Trash2, XCircle } from 'lucide-react'
import { PLAN_STATUSES } from '@safar/shared'
import type { DashKey } from '@/components/dash/dict'
import { useDash } from '@/components/dash/i18n'
import { Dots, Empty, useDates } from '@/components/dash/me/parts'
import { Tabs } from '@/components/dash/pro/parts'
import { moroccoToday } from '@/components/landing/planner/model'
import { CsvButton, euros, FindBox, fits, Listed, PageHead, Pick, Refresh, saveCsv, Table, TripState, useAct, useChoices, useFilters, useHub, useLoad, useMore, useTyped, waLink } from './kit'
import type { AdminPlan } from './types'
import { useA } from './words'

const OVER = ['cancelled', 'expired', 'draft']
/** Something of it was never asked to a partner, and there is still time. */
const toSend = ({ plan, items }: AdminPlan) => !OVER.includes(plan.status) && plan.startDate >= moroccoToday() && items.some((item) => item.status === 'proposed')
const SHOW = {
  all: () => true,
  toSend,
  coming: ({ plan }: AdminPlan) => !OVER.includes(plan.status) && plan.startDate >= moroccoToday(),
  past: ({ plan }: AdminPlan) => plan.startDate < moroccoToday(),
  cancelled: ({ plan }: AdminPlan) => plan.status === 'cancelled',
}
type Show = keyof typeof SHOW
const NAME: Record<Show, string> = { all: 'All', toSend: 'To send', coming: 'Coming', past: 'Started or over', cancelled: 'Cancelled' }

/** Questions before the three things that cannot be taken back, shared with the page of one trip. */
export function useTripTools(onDone: (gone: boolean) => void) {
  const a = useA()
  const { ask } = useHub()
  const { busy, act } = useAct()
  return {
    busy,
    send: async ({ plan, items }: Pick<AdminPlan, 'plan' | 'items'>) => {
      const partnerIds = [...new Set(items.filter((item) => item.status === 'proposed').map((item) => item.partnerId))]
      if (!(await ask({ title: a('Send this trip to {n} partners?', { n: partnerIds.length }), body: a('Each partner gets his request on WhatsApp, one message after the other.'), yes: a('Send') }))) return
      if (await act(`send${plan.id}`, `/admin/plans/${plan.id}/dispatch`, { body: { partnerIds } }, a('Trip sent to its partners.'))) onDone(false)
    },
    cancel: async ({ plan }: Pick<AdminPlan, 'plan'>) => {
      if (!(await ask({ title: a('Cancel the trip of {name}?', { name: plan.travellerName }), body: a('Requests still waiting on partners are closed.'), yes: a('Cancel this trip'), bad: true }))) return
      if (await act(`cancel${plan.id}`, `/admin/plans/${plan.id}`, { method: 'PATCH', body: { cancel: true } }, a('Trip cancelled.'))) onDone(false)
    },
    remove: async ({ plan }: Pick<AdminPlan, 'plan'>) => {
      if (!(await ask({ title: a('Delete the trip of {name}?', { name: plan.travellerName }), body: a('Its bookings, messages and history go with it. This cannot be undone.'), yes: a('Delete for good'), bad: true }))) return
      if (await act(`delete${plan.id}`, `/admin/plans/${plan.id}`, { method: 'DELETE' }, a('Trip deleted.'))) onDone(true)
    },
  }
}

/** /admin/plans: every trip. */
export function AdminPlansPage() {
  const a = useA()
  const { t, money, date } = useDash()
  const { show: day } = useDates()
  const router = useRouter()
  const list = useLoad<AdminPlan[]>('/admin/plans')
  const { get, set } = useFilters()
  const [typed, setTyped] = useTyped()
  const tools = useTripTools(() => void list.load(true))
  // Older links opened a trip inside this page.
  const old = get('plan')
  useEffect(() => {
    if (old) router.replace(`/admin/plans/${encodeURIComponent(old)}`)
  }, [old, router])

  const rows = list.data ?? []
  const asked = get('show') as Show
  const tab: Show = asked in SHOW ? asked : 'all'
  const [status, city, from] = [get('status'), get('city'), get('from')]
  const cities = useChoices(list.data, (one) => one.plan.city)
  const found = rows.filter(({ plan }) => (!status || plan.status === status) && (!city || plan.city === city) && (!from || plan.startDate >= from) && fits(typed, plan.travellerName, plan.travellerContact, plan.whatsapp, ...plan.cities, plan.id))
  const kept = found.filter(SHOW[tab])
  const { shown, more } = useMore(kept, `${tab}|${status}|${city}|${from}|${typed}`)

  return (
    <>
      <PageHead title={a('Trips')} body={a('Every request, from draft to confirmed')}>
        <CsvButton
          disabled={kept.length === 0}
          onClick={() => saveCsv('trips', [
            [a('Reference'), a('Traveller'), a('Contact'), a('Cities'), a('Arrival'), a('Nights'), a('People'), a('Total (EUR)'), a('State'), a('Created')],
            ...kept.map(({ plan, totals }) => [plan.id.slice(0, 8), plan.travellerName, plan.whatsapp ?? plan.travellerContact, plan.cities.join(' - '), plan.startDate, plan.nights, plan.people, euros(totals.totalCents), t(`status.${plan.status}` as DashKey), plan.createdAt.slice(0, 10)]),
          ])}
        />
        <Refresh busy={list.busy} onClick={() => void list.load()} />
      </PageHead>
      <Listed from={list} Icon={FileText} empty={a('No trips yet.')} body={a('They appear when a traveller asks for a plan.')}>
        {() => (
          <>
            <div className="ad-bar-row">
              <Tabs value={tab} label={a('Trips')} onPick={(id) => set({ show: id === 'all' ? '' : id })} options={(Object.keys(SHOW) as Show[]).map((id) => ({ id, label: a(NAME[id]), count: found.filter(SHOW[id]).length }))} />
            </div>
            <div className="ad-bar-row">
              <FindBox value={typed} label={a('Traveller, city or reference')} onChange={setTyped} />
              <Pick value={status} label={a('All states')} options={PLAN_STATUSES.map((one) => [one, t(`status.${one}` as DashKey)])} onPick={(value) => set({ status: value })} />
              <Pick value={city} label={a('All cities')} options={cities} onPick={(value) => set({ city: value })} />
              <label className="ad-date"><span>{a('Arriving from')}</span><input type="date" value={from} onChange={(event) => set({ from: event.target.value })} /></label>
            </div>
            {kept.length === 0 ? <Empty Icon={FileText} title={a('Nothing matches.')} body={a('Try another word or another filter.')} /> : (
              <>
                <Table columns={[{ label: a('Traveller') }, { label: a('Trip') }, { label: a('Arrival') }, { label: a('Bookings') }, { label: a('Total'), num: true }, { label: a('State') }, { label: a('Created') }, { label: a('Actions'), hidden: true }]}>
                  {shown.map((trip) => {
                    const { plan, items, totals } = trip
                    const chat = waLink(plan.whatsapp ?? plan.travellerContact)
                    const asks = toSend(trip)
                    return (
                      <tr key={plan.id} data-off={OVER.includes(plan.status) || undefined}>
                        <td><Link href={`/admin/plans/${plan.id}`} className="sd-two"><b>{plan.travellerName}</b><small dir="ltr">#{plan.id.slice(0, 8)}</small></Link></td>
                        <td data-label={a('Trip')}><span className="sd-two"><span>{plan.cities.join(' → ')}</span><small>{a('{n} nights', { n: plan.nights })} · {a('{n} people', { n: plan.people })}</small></span></td>
                        <td data-label={a('Arrival')} className="ad-nowrap">{day(plan.startDate, { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                        <td data-label={a('Bookings')}>{a('{done} of {n} confirmed', { done: items.filter((item) => item.status === 'accepted').length, n: items.length })}</td>
                        <td data-label={a('Total')} className="ad-num">{money(totals.totalCents)}</td>
                        <td data-label={a('State')}><TripState status={plan.status} /></td>
                        <td data-label={a('Created')} className="ad-nowrap">{date(plan.createdAt)}</td>
                        <td className="ad-end"><div>
                          {asks && <button type="button" className="sd-soft" disabled={tools.busy !== null} onClick={() => void tools.send(trip)}><Send size={16} aria-hidden="true" />{a('Send')}</button>}
                          <Dots
                            label={a('Actions')}
                            actions={[
                              { label: a('Open the trip'), Icon: Eye, href: `/admin/plans/${plan.id}` },
                              chat !== null && { label: a('Open WhatsApp'), Icon: MessageCircle, href: chat, out: true },
                              plan.status !== 'cancelled' && { label: a('Cancel this trip'), Icon: XCircle, bad: true, run: () => void tools.cancel(trip) },
                              { label: a('Delete for good'), Icon: Trash2, bad: true, run: () => void tools.remove(trip) },
                            ]}
                          />
                        </div></td>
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
    </>
  )
}
