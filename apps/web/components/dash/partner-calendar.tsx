'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { addDaysIso, type PartnerBlockDto, type PartnerItemRow, type ServiceDto } from '@safar/shared'
import { BTN_OUTLINE, BTN_TEAL, CARD, INPUT, LABEL } from '@/components/admin/styles'
import { AdminError, AdminPageHeader, AdminSkeleton } from '@/components/admin/ui'
import { useTx } from '@/components/admin/wa-i18n'
import { apiFetch, apiPath } from '@/lib/api'
import { useDash } from './i18n'

/** /partner/calendar — confirmed bookings by date, and the days the partner is closed. */
export function PartnerCalendar() {
  const tx = useTx()
  const { date, money } = useDash()
  const [bookings, setBookings] = useState<PartnerItemRow[] | null>(null)
  const [blocks, setBlocks] = useState<PartnerBlockDto[]>([])
  const [services, setServices] = useState<ServiceDto[]>([])
  const [form, setForm] = useState({ serviceId: '', startDate: '', endDate: '', note: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const today = new Date().toISOString().slice(0, 10)

  const load = useCallback(async () => {
    try {
      const [items, closed, own] = await Promise.all([
        apiFetch<PartnerItemRow[]>(apiPath('/partner/items?status=accepted')),
        apiFetch<PartnerBlockDto[]>(apiPath('/partner/blocks')),
        apiFetch<ServiceDto[]>(apiPath('/partner/services')),
      ])
      setBookings(items)
      setBlocks(closed)
      setServices(own)
      setError(null)
    } catch {
      setError(tx('Connection lost. Please try again.'))
    }
  }, [tx])
  useEffect(() => void load(), [load])

  async function change(path: string, init: RequestInit): Promise<boolean> {
    setBusy(true)
    setError(null)
    try {
      setBlocks(await apiFetch<PartnerBlockDto[]>(apiPath(path), init))
      return true
    } catch (caught) {
      setError(caught instanceof Error ? tx(caught.message) : tx('Something went wrong.'))
      return false
    } finally {
      setBusy(false)
    }
  }

  async function add(event: FormEvent) {
    event.preventDefault()
    const body = JSON.stringify({ ...form, serviceId: form.serviceId || null })
    if (await change('/partner/blocks', { method: 'POST', body })) setForm({ serviceId: '', startDate: '', endDate: '', note: '' })
  }

  const upcoming = (bookings ?? [])
    .filter(({ plan }) => plan.status !== 'cancelled')
    .map((row) => ({ ...row, day: row.service.type === 'stay' ? row.plan.startDate : addDaysIso(row.plan.startDate, Math.max(0, row.item.dayIndex)) }))
    .filter((row) => (row.service.type === 'stay' ? addDaysIso(row.plan.startDate, row.plan.nights) : row.day) >= today)
    .sort((a, b) => a.day.localeCompare(b.day))

  return (
    <div>
      <AdminPageHeader title={tx('Calendar')} subtitle={tx('Your confirmed bookings, and the days you cannot take guests.')} />
      {error ? <AdminError message={error} className="mb-5" /> : null}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section className={`${CARD} p-5 sm:p-6`}>
          <h2 className="text-lg font-semibold text-sneat-ink">{tx('Upcoming bookings')}</h2>
          {!bookings ? <div className="mt-4"><AdminSkeleton rows={3} /></div> : null}
          {bookings && upcoming.length === 0 ? <p className="mt-3 text-sm text-sneat-muted">{tx('No upcoming bookings.')}</p> : null}
          <ul className="mt-2 divide-y divide-sneat-line">
            {upcoming.map(({ item, plan, service, day }) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                <div className="min-w-0">
                  <p className="font-medium text-sneat-ink">{service.title}</p>
                  <p className="mt-0.5 text-[13px] text-sneat-muted">{date(day)} · {plan.travellerName} · {tx('{n} people', { n: plan.people })}</p>
                </div>
                <span dir="ltr" className="font-semibold tabular-nums text-sneat-ink">{money(item.confirmedPriceCents ?? item.proposedTotalCents)}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className={`${CARD} p-5 sm:p-6`}>
          <h2 className="text-lg font-semibold text-sneat-ink">{tx('Closed dates')}</h2>
          <p className="mt-1 text-sm text-sneat-muted">{tx('New trips on these days will not include your services.')}</p>
          <form onSubmit={add} className="mt-4 grid grid-cols-2 gap-3">
            <label className="col-span-2 block"><span className={LABEL}>{tx('Service')}</span>
              <select className={INPUT} value={form.serviceId} onChange={(event) => setForm({ ...form, serviceId: event.target.value })}>
                <option value="">{tx('All my services')}</option>
                {services.map((service) => <option key={service.id} value={service.id}>{service.title}</option>)}
              </select>
            </label>
            <label className="block"><span className={LABEL}>{tx('First day')}</span>
              <input type="date" required min={today} className={INPUT} value={form.startDate} onChange={(event) => setForm({ ...form, startDate: event.target.value, endDate: form.endDate < event.target.value ? event.target.value : form.endDate })} />
            </label>
            <label className="block"><span className={LABEL}>{tx('Last day')}</span>
              <input type="date" required min={form.startDate || today} className={INPUT} value={form.endDate} onChange={(event) => setForm({ ...form, endDate: event.target.value })} />
            </label>
            <label className="col-span-2 block"><span className={LABEL}>{tx('Note (only you see it)')}</span>
              <input maxLength={200} className={INPUT} value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} />
            </label>
            <button type="submit" disabled={busy} className={`${BTN_TEAL} col-span-2`}>{tx('Close these dates')}</button>
          </form>
          <ul className="mt-5 divide-y divide-sneat-line border-t border-sneat-line">
            {blocks.map((block) => (
              <li key={block.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-sneat-ink">{date(block.startDate)} → {date(block.endDate)}</p>
                  <p className="truncate text-[13px] text-sneat-muted">{block.serviceTitle ?? tx('All my services')}{block.note ? ` · ${block.note}` : ''}</p>
                </div>
                <button type="button" disabled={busy} onClick={() => void change(`/partner/blocks/${block.id}`, { method: 'DELETE' })} className={BTN_OUTLINE}>{tx('Open again')}</button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}
