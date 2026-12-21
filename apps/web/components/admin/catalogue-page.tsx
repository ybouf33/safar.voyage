'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { SERVICE_TYPES } from '@safar/shared'
import type { DashKey } from '@/components/dash/dict'
import { useDash } from '@/components/dash/i18n'
import { apiFetch, apiPath } from '@/lib/api'
import { cn } from '@/lib/utils'
import { BTN_OUTLINE, CARD, INPUT, LABEL, TD, TH, TH_END, THEAD_ROW, TR } from './styles'
import { ServiceEdit } from './edit-tools'
import type { AdminService } from './types'
import { AdminEmpty, AdminError, AdminPageHeader, AdminRefreshButton, AdminSkeleton } from './ui'

type CatalogueRow = AdminService & { partnerName: string; partnerActive: boolean }

export function AdminCataloguePage() {
  const { t, money } = useDash()
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const city = searchParams.get('city') ?? ''
  const type = searchParams.get('type') ?? ''
  const active = searchParams.get('active') ?? ''
  const filtered = Boolean(city || type || active)

  const [rows, setRows] = useState<CatalogueRow[]>([])
  const [allRows, setAllRows] = useState<CatalogueRow[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const query = useMemo(() => {
    const params = new URLSearchParams()
    if (city) params.set('city', city)
    if (type) params.set('type', type)
    if (active) params.set('active', active)
    return params.toString()
  }, [city, type, active])

  const load = useCallback(
    async (initial: boolean) => {
      if (initial) setLoading(true)
      else setBusy(true)
      try {
        const [serviceRows, everyService] = await Promise.all([
          apiFetch<CatalogueRow[]>(apiPath(`/admin/services${query ? `?${query}` : ''}`)),
          apiFetch<CatalogueRow[]>(apiPath('/admin/services')),
        ])
        setRows(serviceRows)
        setAllRows(everyService)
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
    const cities = Array.from(new Set(allRows.map((row) => row.city))).sort()
    return city && !cities.includes(city) ? [city, ...cities] : cities
  }, [allRows, city])

  const unitLabel = (unit: string) => t(`unit.${unit}.one` as DashKey)

  return (
    <div>
      <AdminPageHeader
        title={t('admin.catalogue.title')}
        subtitle={t('admin.catalogue.subtitle')}
        action={<AdminRefreshButton busy={busy} onClick={() => void load(false)} />}
      />

      {error !== null && <AdminError message={t('admin.loadError')} detail={error || undefined} className="mb-5" />}

      {/* ---------- Filters (kept in the URL) ---------- */}
      <section className={`${CARD} p-5 sm:p-6`}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
          <label className="block">
            <span className={LABEL}>{t('admin.catalogue.filterCity')}</span>
            <select
              id="catalogue-city"
              className={INPUT}
              value={city}
              onChange={(event) => updateParams({ city: event.target.value || null })}
            >
              <option value="">{t('admin.catalogue.all')}</option>
              {cityOptions.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className={LABEL}>{t('admin.catalogue.filterType')}</span>
            <select
              id="catalogue-type"
              className={INPUT}
              value={type}
              onChange={(event) => updateParams({ type: event.target.value || null })}
            >
              <option value="">{t('admin.catalogue.all')}</option>
              {SERVICE_TYPES.map((value) => (
                <option key={value} value={value}>
                  {t(`types.${value}` as DashKey)}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className={LABEL}>{t('admin.catalogue.filterActive')}</span>
            <select
              id="catalogue-active"
              className={INPUT}
              value={active}
              onChange={(event) => updateParams({ active: event.target.value || null })}
            >
              <option value="">{t('admin.catalogue.all')}</option>
              <option value="true">{t('admin.catalogue.activeOnly')}</option>
              <option value="false">{t('admin.catalogue.inactiveOnly')}</option>
            </select>
          </label>

          <div className="lg:justify-self-end">
            {filtered ? (
              <button type="button" onClick={clearFilters} className={BTN_OUTLINE}>
                {t('admin.catalogue.clear')}
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {/* ---------- Services: table on desktop, cards on mobile ---------- */}
      <section className={`${CARD} mt-5 p-5 sm:p-6`}>
        {loading ? (
          <AdminSkeleton rows={6} />
        ) : rows.length === 0 ? (
          filtered ? (
            <AdminEmpty
              title={t('admin.catalogue.emptyFiltered')}
              action={
                <button type="button" onClick={clearFilters} className={BTN_OUTLINE}>
                  {t('admin.catalogue.clear')}
                </button>
              }
            />
          ) : (
            <AdminEmpty title={t('admin.catalogue.empty')} body={t('admin.catalogue.emptyBody')} />
          )
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[960px] text-sm">
                <thead>
                  <tr className={THEAD_ROW}>
                    <th className={TH}>{t('admin.catalogue.colService')}</th>
                    <th className={TH}>{t('admin.catalogue.colPartner')}</th>
                    <th className={TH}>{t('admin.catalogue.colType')}</th>
                    <th className={TH}>{t('admin.catalogue.colCity')}</th>
                    <th className={TH_END}>{t('admin.catalogue.colPrice')}</th>
                    <th className={cn(TH, 'ps-4')}>{t('admin.catalogue.colCapacity')}</th>
                    <th className={TH}>{t('admin.catalogue.colSeason')}</th>
                    <th className={TH}>{t('admin.catalogue.colStatus')}</th>
                    <th className={TH_END}>{t('admin.plans.colActions')}</th>
                  </tr>
                </thead>
                <tbody className="admin-feed">
                  {rows.map((row) => (
                    <tr key={row.id} className={TR}>
                      <td className="py-3 pe-4">
                        <p className="font-medium text-sneat-ink">{row.title}</p>
                        {row.description ? (
                          <p className="max-w-[320px] truncate text-xs text-sneat-faint" title={row.description}>
                            {row.description}
                          </p>
                        ) : null}
                      </td>
                      <td className={cn(TD, 'text-sneat-muted')}>
                        <span>{row.partnerName}</span>
                        {row.partnerActive ? null : (
                          <span className="mt-0.5 block text-[11px] text-sneat-gold">{t('admin.partners.inactive')}</span>
                        )}
                      </td>
                      <td className={cn(TD, 'text-sneat-muted')}>{t(`types.${row.type}` as DashKey)}</td>
                      <td className={cn(TD, 'text-sneat-muted')}>{row.city}</td>
                      <td className="py-3 pe-4 ps-4 text-end">
                        <span className="whitespace-nowrap tabular-nums text-sneat-ink">{money(row.priceCents)}</span>
                        <span className="block text-[11px] text-sneat-faint">/ {unitLabel(row.unit)}</span>
                      </td>
                      <td className={cn(TD, 'tabular-nums text-sneat-muted')}>{row.capacity}</td>
                      <td className={cn(TD, 'whitespace-nowrap text-sneat-muted')}>
                        {t(`seasons.${row.season}` as DashKey)}
                      </td>
                      <td className={TD}>
                        <span
                          className={cn(
                            'inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                            row.active ? 'bg-sneat-green/10 text-sneat-green' : 'bg-sneat-tint text-sneat-faint',
                          )}
                        >
                          {row.active ? t('admin.catalogue.active') : t('admin.catalogue.inactive')}
                        </span>
                      </td>
                      <td className="py-3 text-end"><ServiceEdit service={row} onSaved={() => void load(false)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-3 md:hidden">
              {rows.map((row) => (
                <article key={row.id} className="rounded-md bg-sneat-sub p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-sneat-ink">{row.title}</p>
                      <p className="mt-0.5 text-xs text-sneat-faint">
                        {t(`types.${row.type}` as DashKey)} · {row.city} · {row.partnerName}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                        row.active ? 'bg-sneat-green/10 text-sneat-green' : 'bg-sneat-tint text-sneat-faint',
                      )}
                    >
                      {row.active ? t('admin.catalogue.active') : t('admin.catalogue.inactive')}
                    </span>
                  </div>
                  {row.description ? <p className="mt-2 text-xs text-sneat-muted">{row.description}</p> : null}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-sneat-muted">
                    <span>
                      {t('admin.catalogue.colPrice')}:{' '}
                      <span className="font-medium tabular-nums text-sneat-ink">
                        {money(row.priceCents)} / {unitLabel(row.unit)}
                      </span>
                    </span>
                    <span>
                      {t('admin.catalogue.colCapacity')}: <span className="text-sneat-ink">{row.capacity}</span> ·{' '}
                      {t(`seasons.${row.season}` as DashKey)}
                    </span>
                  </div>
                  <div className="mt-3"><ServiceEdit service={row} onSaved={() => void load(false)} /></div>
                </article>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  )
}
