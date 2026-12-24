'use client'

import Link from 'next/link'
import { Car } from 'lucide-react'
import type { AdminRentalDto, RentalStatus } from '@safar/shared'
import { useDash } from '@/components/dash/i18n'
import { Empty, Pill, type Tone } from '@/components/dash/me/parts'
import { Tabs } from '@/components/dash/pro/parts'
import { CsvButton, euros, FindBox, fits, Listed, PageHead, Refresh, saveCsv, Table, useFilters, useLoad, useMore, useTyped, waLink } from './kit'
import { useA } from './words'

const STATE: Record<RentalStatus, [string, Tone]> = { booked: ['Booked', 'sky'], out: ['Out now', 'sun'], back: ['Returned', 'mint'], cancelled: ['Cancelled', 'grey'] }
const late = (one: AdminRentalDto) => one.status === 'out' && Date.parse(one.endAt) < Date.now()

/** /admin/rentals: the cars of all agencies. The agencies hand them out and take them back. */
export function RentalsPage() {
  const a = useA()
  const { money, dateTime } = useDash()
  const list = useLoad<AdminRentalDto[]>('/admin/rentals')
  const { get, set } = useFilters()
  const [typed, setTyped] = useTyped()
  const rows = list.data ?? []
  const show = get('show')
  const inTab = (one: AdminRentalDto, tab: string) => !tab || tab === 'all' || (tab === 'late' ? late(one) : one.status === tab)
  const found = rows.filter((one) => fits(typed, one.car, one.partnerName, one.clientName, one.clientPhone, one.city))
  const kept = found.filter((one) => inTab(one, show))
  const { shown, more } = useMore(kept, `${show}|${typed}`)
  const left = (one: AdminRentalDto) => {
    if (one.status !== 'out') return null
    const days = Math.ceil((Date.parse(one.endAt) - Date.now()) / 86_400_000)
    return days < 1 ? a('Should be back') : a('Back in {n} days', { n: days })
  }
  return (
    <>
      <PageHead title={a('Car rentals')} body={a('Cars out now and cars due back')}>
        <CsvButton disabled={kept.length === 0} onClick={() => saveCsv('rentals', [[a('Car'), a('Agency'), a('Client'), a('Phone'), a('From'), a('Until'), a('Total (EUR)'), a('Deposit (EUR)'), a('State')], ...kept.map((one) => [one.car, one.partnerName, one.clientName, one.clientPhone, one.startAt.slice(0, 16), one.endAt.slice(0, 16), euros(one.totalCents), euros(one.depositCents), a(STATE[one.status][0])])])} />
        <Refresh busy={list.busy} onClick={() => void list.load()} />
      </PageHead>
      <Listed from={list} Icon={Car} empty={a('No car was rented yet.')} body={a('Rentals appear when an agency confirms one or writes one down.')}>
        {() => (
          <>
            <div className="ad-bar-row">
              <Tabs value={show || 'all'} label={a('State')} onPick={(id) => set({ show: id === 'all' ? '' : id })} options={[{ id: 'all', label: a('All') }, { id: 'out', label: a('Out now') }, { id: 'late', label: a('Late') }, { id: 'booked', label: a('Booked') }, { id: 'back', label: a('Returned') }].map((one) => ({ ...one, count: found.filter((row) => inTab(row, one.id)).length }))} />
              <FindBox value={typed} label={a('Car, agency or client')} onChange={setTyped} />
            </div>
            {kept.length === 0 ? <Empty Icon={Car} title={a('Nothing matches.')} /> : (
              <>
                <Table columns={[{ label: a('Car') }, { label: a('Client') }, { label: a('From') }, { label: a('Until') }, { label: a('Total'), num: true }, { label: a('Deposit'), num: true }, { label: a('State') }]}>
                  {shown.map((one) => {
                    const chat = waLink(one.clientPhone)
                    return (
                      <tr key={one.id} data-off={one.status === 'cancelled' || undefined}>
                        <td><span className="sd-two"><b>{one.car}</b><small><Link href={`/admin/partners/${one.partnerId}`} className="underline-offset-2 hover:underline">{one.partnerName}</Link> · {one.city}</small></span></td>
                        <td data-label={a('Client')}><span className="sd-two"><span>{one.clientName}</span>{one.clientPhone && <small dir="ltr">{chat ? <a href={chat} target="_blank" rel="noreferrer">{one.clientPhone}</a> : one.clientPhone}</small>}</span></td>
                        <td data-label={a('From')} className="ad-nowrap">{dateTime(one.startAt)}</td>
                        <td data-label={a('Until')}><span className="sd-two"><span>{dateTime(one.endAt)}</span>{left(one) && <small>{left(one)}</small>}</span></td>
                        <td data-label={a('Total')} className="ad-num">{money(one.totalCents)}</td>
                        <td data-label={a('Deposit')} className="ad-num"><span className="sd-two"><span>{money(one.depositCents)}</span>{one.depositCents > 0 && one.status === 'back' && <small>{a(one.depositBack ? 'Given back' : 'Not given back')}</small>}</span></td>
                        <td data-label={a('State')}>{late(one) ? <Pill tone="rose">{a('Late')}</Pill> : <Pill tone={STATE[one.status][1]}>{a(STATE[one.status][0])}</Pill>}</td>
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
