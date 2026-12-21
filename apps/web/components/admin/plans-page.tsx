'use client'

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { PLAN_STATUSES } from '@safar/shared'
import type { DashKey } from '@/components/dash/dict'
import { useDash } from '@/components/dash/i18n'
import { apiFetch, apiPath } from '@/lib/api'
import { cn } from '@/lib/utils'
import { BTN_OUTLINE, BTN_TEAL, CARD, INPUT, LABEL, TD, TH, TH_END, THEAD_ROW, TR } from './styles'
import { TripTools } from './edit-tools'
import type { AdminPartner, AdminPlan } from './types'
import {
  AdminEmpty,
  AdminError,
  AdminNotice,
  AdminPageHeader,
  AdminRefreshButton,
  AdminSkeleton,
  AdminStatusBadge,
} from './ui'

type ActionError = { message: string; detail?: string }

export function AdminPlansPage() {
  const { t, money, date } = useDash()
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const status = searchParams.get('status') ?? ''
  const city = searchParams.get('city') ?? ''
  const from = searchParams.get('from') ?? ''
  const selectedPlanId = searchParams.get('plan') ?? ''
  const filtered = Boolean(status || city || from)

  const [rows, setRows] = useState<AdminPlan[]>([])
  const [allPlans, setAllPlans] = useState<AdminPlan[]>([])
  const [partners, setPartners] = useState<AdminPartner[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [dispatching, setDispatching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<ActionError | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [selectedPartners, setSelectedPartners] = useState<string[]>([])

  const query = useMemo(() => {
    const params = new URLSearchParams()
    if (status) params.set('status', status)
    if (city) params.set('city', city)
    if (from) params.set('from', from)
    return params.toString()
  }, [status, city, from])

  const load = useCallback(
    async (initial: boolean) => {
      if (initial) setLoading(true)
      else setBusy(true)
      try {
        const [planRows, everyPlan, partnerRows] = await Promise.all([
          apiFetch<AdminPlan[]>(apiPath(`/admin/plans${query ? `?${query}` : ''}`)),
          apiFetch<AdminPlan[]>(apiPath('/admin/plans')),
          apiFetch<AdminPartner[]>(apiPath('/admin/partners')),
        ])
        setRows(planRows)
        setAllPlans(everyPlan)
        setPartners(partnerRows)
        setError(null)
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : '')
      } finally {
        setLoading(false)
        setBusy(false)
      }
    },
    [query],
  )

  useEffect(() => {
    void load(true)
  }, [load])

  useEffect(() => {
    setSelectedPartners([])
  }, [selectedPlanId])

  const updateParams = useCallback(
    (changes: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams.toString())
      for (const [key, value] of Object.entries(changes)) {
        if (value) params.set(key, value)
        else params.delete(key)
      }
      const next = params.toString()
      router.replace(next ? `${pathname}?${next}` : pathname, { scroll: false })
    },
    [pathname, router, searchParams],
  )

  const clearFilters = useCallback(() => {
    router.replace(pathname, { scroll: false })
  }, [pathname, router])

  const cityOptions = useMemo(() => {
    const cities = Array.from(new Set(allPlans.map((entry) => entry.plan.city))).sort()
    return city && !cities.includes(city) ? [city, ...cities] : cities
  }, [allPlans, city])

  const activePartners = useMemo(() => partners.filter((partner) => partner.active), [partners])
  const dispatchPlan = useMemo(
    () => rows.find((entry) => entry.plan.id === selectedPlanId) ?? allPlans.find((entry) => entry.plan.id === selectedPlanId),
    [rows, allPlans, selectedPlanId],
  )
  const proposedItems = useMemo(
    () => (dispatchPlan ? dispatchPlan.items.filter((item) => item.status === 'proposed') : []),
    [dispatchPlan],
  )

  async function dispatch() {
    if (!dispatchPlan || selectedPartners.length === 0 || proposedItems.length === 0) return
    setDispatching(true)
    setActionError(null)
    setNotice(null)
    try {
      await apiFetch(apiPath(`/admin/plans/${dispatchPlan.plan.id}/dispatch`), {
        method: 'POST',
        body: JSON.stringify({ partnerIds: selectedPartners }),
      })
      setSelectedPartners([])
      setNotice(t('admin.plans.dispatched'))
      await load(false)
    } catch (caught) {
      setActionError({ message: t('admin.actionError'), detail: caught instanceof Error ? caught.message : undefined })
    } finally {
      setDispatching(false)
    }
  }

  return (
    <div>
      <AdminPageHeader
        title={t('admin.plans.title')}
        subtitle={t('admin.plans.subtitle')}
        action={<AdminRefreshButton busy={busy} onClick={() => void load(false)} />}
      />

      {error !== null && <AdminError message={t('admin.loadError')} detail={error || undefined} className="mb-5" />}
      {notice ? <AdminNotice className="mb-5">{notice}</AdminNotice> : null}
      {actionError ? (
        <AdminError message={actionError.message} detail={actionError.detail} className="mb-5" />
      ) : null}

      {/* ---------- Filters (kept in the URL) ---------- */}
      <section className={`${CARD} p-5 sm:p-6`}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
          <label className="block">
            <span className={LABEL}>{t('admin.plans.filterStatus')}</span>
            <select
              id="filter-status"
              className={INPUT}
              value={status}
              onChange={(event) => updateParams({ status: event.target.value || null })}
            >
              <option value="">{t('admin.plans.all')}</option>
              {PLAN_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {t(`status.${value}` as DashKey)}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className={LABEL}>{t('admin.plans.filterCity')}</span>
            <select
              id="filter-city"
              className={INPUT}
              value={city}
              onChange={(event) => updateParams({ city: event.target.value || null })}
            >
              <option value="">{t('admin.plans.all')}</option>
              {cityOptions.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className={LABEL}>{t('admin.plans.filterFrom')}</span>
            <input
              id="filter-from"
              type="date"
              className={`${INPUT} [color-scheme:dark]`}
              value={from}
              onChange={(event) => updateParams({ from: event.target.value || null })}
            />
          </label>

          <div className="lg:justify-self-end">
            {filtered ? (
              <button type="button" onClick={clearFilters} className={BTN_OUTLINE}>
                {t('admin.plans.clear')}
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {/* ---------- Dispatch panel (opened from a row, plan kept in the URL) ---------- */}
      {dispatchPlan ? (
        <section className={`${CARD} mt-5 p-5 sm:p-6`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-medium text-sneat-ink">{t('admin.plans.dispatchTitle')}</h2>
              <p className="mt-0.5 text-sm text-sneat-muted">{t('admin.plans.dispatchHint')}</p>
            </div>
            <button type="button" onClick={() => updateParams({ plan: null })} className={BTN_OUTLINE}>
              {t('common.close')}
            </button>
          </div>

          <p className="mt-3 text-sm font-medium text-sneat-ink">
            {t('admin.plans.dispatchFor', {
              city: dispatchPlan.plan.city,
              traveller: dispatchPlan.plan.travellerName,
              status: t(`status.${dispatchPlan.plan.status}` as DashKey),
            })}
          </p>

          {proposedItems.length > 0 ? (
            <ul className="mt-3 flex flex-wrap gap-2">
              {proposedItems.map((item) => (
                <li key={item.id} className="rounded-md bg-sneat-sub px-3 py-1.5 text-xs text-sneat-muted">
                  <span className="text-sneat-ink">{item.service?.title ?? item.serviceId.slice(0, 8)}</span> · {item.quantity} ×{' '}
                  {money(item.unitPriceCents)}
                </li>
              ))}
            </ul>
          ) : null}

          <div className="mt-4">
            <span className={LABEL}>{t('admin.partners')}</span>
            <div className="grid max-h-48 gap-2 overflow-auto rounded-md border border-sneat-line bg-sneat-bg p-3 sm:grid-cols-2 lg:grid-cols-3">
              {activePartners.map((partner) => (
                <label key={partner.id} className="flex items-center gap-2 text-sm text-sneat-ink">
                  <input
                    type="checkbox"
                    className="h-4 w-4 shrink-0 accent-sneat-accent"
                    checked={selectedPartners.includes(partner.id)}
                    onChange={(event) =>
                      setSelectedPartners((current) =>
                        event.target.checked ? [...current, partner.id] : current.filter((id) => id !== partner.id),
                      )
                    }
                  />
                  <span className="min-w-0 truncate">{partner.name}</span>
                  <span className="hidden shrink-0 text-xs text-sneat-faint xl:inline">
                    · {t(`types.${partner.type}` as DashKey)}
                  </span>
                </label>
              ))}
              {activePartners.length === 0 ? (
                <p className="text-sm text-sneat-faint">{t('admin.plans.dispatchNoPartners')}</p>
              ) : null}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void dispatch()}
              disabled={dispatching || busy || proposedItems.length === 0 || selectedPartners.length === 0}
              className={BTN_TEAL}
            >
              {dispatching ? t('admin.plans.dispatching') : t('admin.plans.dispatchAction')}
            </button>
            {proposedItems.length === 0 ? (
              <p className="text-xs text-sneat-faint">{t('admin.plans.dispatchNoItems')}</p>
            ) : selectedPartners.length === 0 ? (
              <p className="text-xs text-sneat-faint">{t('admin.plans.dispatchNeedsPartner')}</p>
            ) : null}
          </div>
          <TripTools key={dispatchPlan.plan.id} planId={dispatchPlan.plan.id} status={dispatchPlan.plan.status} onChanged={() => void load(false)} />
        </section>
      ) : null}

      {/* ---------- Plans: table on desktop, cards on mobile ---------- */}
      <section className={`${CARD} mt-5 p-5 sm:p-6`}>
        {loading ? (
          <AdminSkeleton rows={5} />
        ) : rows.length === 0 ? (
          filtered ? (
            <AdminEmpty
              title={t('admin.plans.emptyFiltered')}
              action={
                <button type="button" onClick={clearFilters} className={BTN_OUTLINE}>
                  {t('admin.plans.emptyFilteredAction')}
                </button>
              }
            />
          ) : (
            <AdminEmpty title={t('admin.plans.empty')} body={t('admin.plans.emptyBody')} />
          )
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[980px] text-sm">
                <thead>
                  <tr className={THEAD_ROW}>
                    <th className={TH}>{t('admin.plans.colPlan')}</th>
                    <th className={TH}>{t('admin.plans.colCity')}</th>
                    <th className={TH}>{t('admin.plans.colTraveller')}</th>
                    <th className={TH}>{t('admin.plans.colDates')}</th>
                    <th className={TH}>{t('admin.plans.colPeople')}</th>
                    <th className={TH}>{t('admin.plans.colItems')}</th>
                    <th className={TH_END}>{t('admin.plans.colTotal')}</th>
                    <th className={cn(TH, 'ps-4')}>{t('admin.plans.colStatus')}</th>
                    <th className={TH}>{t('admin.plans.colCreated')}</th>
                    <th className={TH_END}>{t('admin.plans.colActions')}</th>
                  </tr>
                </thead>
                <tbody className="admin-feed">
                  {rows.map(({ plan, items, totals }) => (
                    <tr key={plan.id} className={cn(TR, plan.id === selectedPlanId && 'bg-sneat-hover')}>
                      <td className={cn(TD, 'font-medium text-sneat-ink')}>
                        <span dir="ltr">#{plan.id.slice(0, 8)}</span>
                        <span className="block text-xs font-normal text-sneat-faint">
                          {t('admin.plans.nights', { n: plan.nights })}
                        </span>
                      </td>
                      <td className={cn(TD, 'text-sneat-muted')}>{plan.city}</td>
                      <td className={cn(TD, 'text-sneat-muted')}>{plan.travellerName}</td>
                      <td className={cn(TD, 'whitespace-nowrap text-sneat-muted')}>{date(plan.startDate)}</td>
                      <td className={cn(TD, 'tabular-nums text-sneat-muted')}>{plan.people}</td>
                      <td className={cn(TD, 'tabular-nums text-sneat-muted')}>{items.length}</td>
                      <td className="py-3 pe-4 text-end tabular-nums text-sneat-ink">{money(totals.totalCents)}</td>
                      <td className="py-3 pe-4 ps-4">
                        <AdminStatusBadge status={plan.status} />
                      </td>
                      <td className={cn(TD, 'whitespace-nowrap text-sneat-muted')}>{date(plan.createdAt)}</td>
                      <td className="py-3">
                        <div className="flex items-center justify-end gap-3">
                          <Link
                            href={`/plan/${plan.id}`}
                            className="whitespace-nowrap text-xs font-medium text-sneat-teal hover:underline"
                          >
                            {t('admin.plans.open')}
                          </Link>
                          <button
                            type="button"
                            onClick={() => updateParams({ plan: plan.id })}
                            className={`${BTN_OUTLINE} h-7 px-2.5 text-[11px]`}
                          >
                            {t('admin.plans.dispatch')}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-3 md:hidden">
              {rows.map(({ plan, items, totals }) => (
                <article
                  key={plan.id}
                  className={cn(
                    'rounded-md bg-sneat-sub p-4',
                    plan.id === selectedPlanId && 'ring-1 ring-sneat-teal/60',
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-sneat-ink">{plan.city}</p>
                      <p className="mt-0.5 text-xs text-sneat-faint">
                        {plan.travellerName} · {t('admin.plans.nights', { n: plan.nights })} ·{' '}
                        {t('admin.plans.people', { n: plan.people })}
                      </p>
                    </div>
                    <AdminStatusBadge status={plan.status} />
                  </div>
                  <div className="mt-3 space-y-1 text-xs text-sneat-muted">
                    <p>
                      {t('admin.plans.colDates')}: <span className="text-sneat-ink">{date(plan.startDate)}</span>
                    </p>
                    <p>
                      {t('admin.plans.colTotal')}:{' '}
                      <span className="font-medium tabular-nums text-sneat-ink">{money(totals.totalCents)}</span> ·{' '}
                      {t('admin.plans.budget', { value: money(totals.budgetCents) })}
                    </p>
                    <p>
                      {t('admin.plans.colItems')}: <span className="text-sneat-ink">{items.length}</span> ·{' '}
                      {t('admin.plans.colCreated')}: <span className="text-sneat-ink">{date(plan.createdAt)}</span>
                    </p>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <Link href={`/plan/${plan.id}`} className="text-xs font-medium text-sneat-teal hover:underline">
                      {t('admin.plans.open')}
                    </Link>
                    <button
                      type="button"
                      onClick={() => updateParams({ plan: plan.id })}
                      className={`${BTN_OUTLINE} h-8`}
                    >
                      {t('admin.plans.dispatch')}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  )
}
