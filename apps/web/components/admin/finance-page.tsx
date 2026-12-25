'use client'

import Link from 'next/link'
import { useState } from 'react'
import type { AdminFinanceDto } from '@safar/shared'
import type { DashKey } from '@/components/dash/dict'
import { useDash } from '@/components/dash/i18n'
import { useDates } from '@/components/dash/me/parts'
import { Tabs } from '@/components/dash/pro/parts'
import { Bars } from './desk'
import { CsvButton, euros, Failed, FindBox, fits, PageHead, Refresh, saveCsv, Table, useFilters, useLoad, useMore, useTyped, Wait } from './kit'
import { useA } from './words'

type What = 'confirmedCents' | 'feeCents' | 'bookings'

/** /admin/finance: what partners confirmed and the Safar fee on it, by month of arrival. */
export function FinancePage() {
  const a = useA()
  const { t, money } = useDash()
  const { show } = useDates()
  const { get, set } = useFilters()
  const asked = get('year')
  const list = useLoad<AdminFinanceDto>(`/admin/finance${/^\d{4}$/.test(asked) ? `?year=${asked}` : ''}`)
  const [what, setWhat] = useState<What>('confirmedCents')
  const [typed, setTyped] = useTyped()
  const data = list.data
  const partners = (data?.partners ?? []).filter((one) => fits(typed, one.name, one.city)).sort((x, y) => y.confirmedCents - x.confirmedCents)
  const { shown, more } = useMore(partners, `${asked}|${typed}`, 20)
  const sum = (key: What) => (data?.months ?? []).reduce((all, one) => all + one[key], 0)
  const month = (key: string) => show(`${key}-01`, { month: 'long' })
  return (
    <div className="adm-stack">
      <PageHead title={a('Finance')} body={a('Confirmed bookings and the Safar fee, by month of arrival')}>
        <CsvButton
          disabled={!data}
          onClick={() => data && saveCsv(`finance-${data.year}`, [
            [a('Month'), a('Bookings'), a('Confirmed (EUR)'), a('Safar fee (EUR)')],
            ...data.months.map((one) => [one.month, one.bookings, euros(one.confirmedCents), euros(one.feeCents)]),
            [],
            [a('Partner'), a('City'), a('Bookings'), a('Confirmed (EUR)'), a('Safar fee (EUR)')],
            ...data.partners.map((one) => [one.name, one.city, one.bookings, euros(one.confirmedCents), euros(one.feeCents)]),
          ])}
        />
        <Refresh busy={list.busy} onClick={() => void list.load()} />
      </PageHead>
      {!data ? (list.failed ? <Failed onRetry={() => void list.load()} /> : <Wait />) : (
        <>
          {data.years.length > 1 && <div className="ad-bar-row" style={{ margin: 0 }}><Tabs value={String(data.year)} label={a('Year')} onPick={(year) => set({ year })} options={data.years.map((year) => ({ id: String(year), label: String(year) }))} /></div>}
          <ul className="ad-stats">
            <li><span>{a('Confirmed prices')}</span><b>{money(sum('confirmedCents'))}</b><small>{a('What partners are paid')}</small></li>
            <li><span>{a('Safar fee')}</span><b>{money(sum('feeCents'))}</b><small>{a('{n}% on top of the prices', { n: Math.round(data.feeRate * 1000) / 10 })}</small></li>
            <li><span>{a('Confirmed bookings')}</span><b>{sum('bookings')}</b><small>{data.year}</small></li>
            <li><span>{a('Average booking')}</span><b>{sum('bookings') > 0 ? money(Math.round(sum('confirmedCents') / sum('bookings'))) : '—'}</b><small>{a('Without the fee')}</small></li>
          </ul>
          <section className="sd-card">
            <div className="sd-title">
              <h2>{a('By month')}</h2>
              <Tabs value={what} label={a('What to show')} onPick={setWhat} options={[{ id: 'confirmedCents', label: a('Confirmed') }, { id: 'feeCents', label: a('Safar fee') }, { id: 'bookings', label: a('Bookings') }]} />
            </div>
            <Bars columns={data.months.map((one) => ({ month: one.month, value: one[what] }))} write={(value) => (what === 'bookings' ? a('{n} bookings', { n: value }) : money(value))} label={a('By month')} />
          </section>
          <Table
            columns={[{ label: a('Month') }, { label: a('Bookings'), num: true }, { label: a('Confirmed'), num: true }, { label: a('Safar fee'), num: true }]}
            foot={<tr><td>{a('Total')}</td><td data-label={a('Bookings')} className="ad-num">{sum('bookings')}</td><td data-label={a('Confirmed')} className="ad-num">{money(sum('confirmedCents'))}</td><td data-label={a('Safar fee')} className="ad-num">{money(sum('feeCents'))}</td></tr>}
          >
            {data.months.filter((one) => one.bookings > 0).map((one) => (
              <tr key={one.month}><td><b>{month(one.month)}</b></td><td data-label={a('Bookings')} className="ad-num">{one.bookings}</td><td data-label={a('Confirmed')} className="ad-num">{money(one.confirmedCents)}</td><td data-label={a('Safar fee')} className="ad-num">{money(one.feeCents)}</td></tr>
            ))}
          </Table>
          {data.partners.length > 0 && (
            <section>
              <div className="ad-bar-row"><h2 className="me-auto">{a('By partner')}</h2><FindBox value={typed} label={a('Partner or city')} onChange={setTyped} /></div>
              <Table columns={[{ label: a('Partner') }, { label: a('City') }, { label: a('Bookings'), num: true }, { label: a('Confirmed'), num: true }, { label: a('Safar fee'), num: true }]}>
                {shown.map((one) => (
                  <tr key={one.partnerId}>
                    <td><Link href={`/admin/partners/${one.partnerId}`} className="sd-two"><b>{one.name}</b><small>{t(`types.${one.type}` as DashKey)}</small></Link></td>
                    <td data-label={a('City')}>{one.city}</td>
                    <td data-label={a('Bookings')} className="ad-num">{one.bookings}</td>
                    <td data-label={a('Confirmed')} className="ad-num">{money(one.confirmedCents)}</td>
                    <td data-label={a('Safar fee')} className="ad-num">{money(one.feeCents)}</td>
                  </tr>
                ))}
              </Table>
              {more}
            </section>
          )}
        </>
      )}
    </div>
  )
}
