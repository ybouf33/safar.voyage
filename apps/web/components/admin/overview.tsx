'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { AdminSummaryDto, UserDto } from '@safar/shared'
import type { DashKey } from '@/components/dash/dict'
import { useDash } from '@/components/dash/i18n'
import { apiFetch, apiPath } from '@/lib/api'
import { cn } from '@/lib/utils'
import { AreaChart, Gauge, GroupedBars, MiniBars, Sparkline } from './charts'
import { IconCard, IconCheck, IconCoins, IconDots, IconFile, IconLayers, IconSend, IconUsers, IconWallet } from './icons'
import { computeMetrics, FEE_RATE } from './metrics'
import { BTN_OUTLINE, BTN_TEAL, CARD, TD, TH, TH_END, THEAD_ROW, TR } from './styles'
import { Trophy } from './trophy'
import type { AdminPartner, AdminPlan, AdminService } from './types'
import { AdminError, AdminRefreshButton, AdminSkeleton, AdminStatusBadge, CountUp } from './ui'

export function AdminOverview({ user }: { user: UserDto }) {
  const { t, locale, money, dateTime } = useDash()
  const [summary, setSummary] = useState<AdminSummaryDto | null>(null)
  const [plans, setPlans] = useState<AdminPlan[]>([])
  const [partners, setPartners] = useState<AdminPartner[]>([])
  const [services, setServices] = useState<AdminService[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (initial: boolean) => {
    if (initial) setLoading(true)
    else setBusy(true)
    try {
      const [summaryRow, planRows, partnerRows, serviceRows] = await Promise.all([
        apiFetch<AdminSummaryDto>(apiPath('/admin/summary')),
        apiFetch<AdminPlan[]>(apiPath('/admin/plans')),
        apiFetch<AdminPartner[]>(apiPath('/admin/partners')),
        apiFetch<AdminService[]>(apiPath('/admin/services')),
      ])
      setSummary(summaryRow)
      setPlans(planRows)
      setPartners(partnerRows)
      setServices(serviceRows)
      setError(null)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '')
    } finally {
      setLoading(false)
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    void load(true)
  }, [load])

  // Overview cards describe the live catalogue: only active services are counted.
  const activeServices = useMemo(() => services.filter((service) => service.active), [services])
  const m = useMemo(() => computeMetrics(plans, partners, activeServices), [plans, partners, activeServices])

  const weekdayLabels = useMemo(() => {
    const format = new Intl.DateTimeFormat(locale, { weekday: 'short' })
    const today = new Date()
    return Array.from({ length: 7 }, (_, index) =>
      format.format(new Date(today.getFullYear(), today.getMonth(), today.getDate() - (6 - index))),
    )
  }, [locale])

  const monthLabels = useMemo(() => {
    const format = new Intl.DateTimeFormat(locale, { month: 'short' })
    return m.monthly.map((_, index) => format.format(new Date(m.year, index, 1)))
  }, [locale, m.monthly, m.year])

  const firstName = user.name.trim().split(/\s+/)[0] || user.name
  const delta = m.requestDeltaPct
  const waiting = summary?.longestWaiting ?? []

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className={`${CARD} p-5`}>
              <AdminSkeleton rows={1} />
            </div>
          ))}
        </div>
        <div className={`${CARD} p-5 sm:p-6`}>
          <AdminSkeleton rows={5} />
        </div>
      </div>
    )
  }

  const stats = summary
    ? [
        {
          key: 'plansToday',
          label: t('admin.plansToday'),
          value: summary.plansToday,
          Icon: IconFile,
          tile: 'bg-sneat-tileSky text-sneat-sky',
        },
        {
          key: 'awaitingPartners',
          label: t('admin.awaitingPartners'),
          value: summary.awaitingPartners,
          Icon: IconSend,
          tile: 'bg-sneat-tileGold text-sneat-gold',
        },
        {
          key: 'confirmed',
          label: t('admin.confirmedPlans'),
          value: summary.confirmed,
          Icon: IconCheck,
          tile: 'bg-sneat-teal/15 text-sneat-teal',
        },
        {
          key: 'partnersActive',
          label: t('admin.partnersActive'),
          value: summary.partnersActive,
          Icon: IconUsers,
          tile: 'bg-sneat-tilePurple text-sneat-purple',
        },
      ]
    : []

  return (
    <div>
      {error !== null && <AdminError message={t('admin.loadError')} detail={error || undefined} className="mb-5" />}

      {/* ---------- Four numbers from /admin/summary ---------- */}
      <div className="grid grid-cols-2 gap-4 sm:gap-6 xl:grid-cols-4">
        {stats.map(({ key, label, value, Icon, tile }) => (
          <section
            key={key}
            className={`${CARD} group flex items-center justify-between gap-3 p-5 transition-transform duration-300 hover:-translate-y-1`}
          >
            <div className="min-w-0">
              <p className="text-sm text-sneat-muted">{label}</p>
              <p className="mt-1.5 text-[28px] font-semibold leading-none tabular-nums text-sneat-ink">
                <CountUp value={value} />
              </p>
            </div>
            <span
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-md transition-transform duration-300 group-hover:rotate-[-6deg] group-hover:scale-110 ${tile}`}
            >
              <Icon className="h-5 w-5" />
            </span>
          </section>
        ))}
      </div>

      {/* ---------- Plans waiting on a partner the longest ---------- */}
      <section className={`${CARD} mt-5 p-5 sm:p-6`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 className="text-lg font-medium text-sneat-ink">{t('admin.waiting.title')}</h2>
          <div className="flex items-center gap-2">
            <AdminRefreshButton busy={busy} onClick={() => void load(false)} />
            <Link href="/admin/plans" className={BTN_OUTLINE}>
              {t('admin.viewPlans')}
            </Link>
          </div>
        </div>

        {waiting.length === 0 ? (
          <p className="mt-4 text-sm text-sneat-faint">{t('admin.waiting.empty')}</p>
        ) : (
          <>
            <div className="mt-4 hidden overflow-x-auto md:block">
              <table className="w-full min-w-[760px] text-sm">
                <thead>
                  <tr className={THEAD_ROW}>
                    <th className={TH}>{t('admin.waiting.plan')}</th>
                    <th className={TH}>{t('admin.waiting.city')}</th>
                    <th className={TH}>{t('admin.waiting.traveller')}</th>
                    <th className={TH}>{t('admin.waiting.status')}</th>
                    <th className={TH}>{t('admin.waiting.waiting')}</th>
                    <th className={TH}>{t('admin.waiting.items')}</th>
                    <th className={TH_END}>
                      <span className="sr-only">{t('admin.waiting.open')}</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="admin-feed">
                  {waiting.map((row) => (
                    <tr key={row.planId} className={TR}>
                      <td className={cn(TD, 'font-medium text-sneat-ink')}>
                        <span dir="ltr">#{row.planId.slice(0, 8)}</span>
                      </td>
                      <td className={cn(TD, 'text-sneat-muted')}>{row.city}</td>
                      <td className={cn(TD, 'text-sneat-muted')}>{row.travellerName}</td>
                      <td className={TD}>
                        <AdminStatusBadge status={row.status} />
                      </td>
                      <td className={TD}>
                        <p className="font-medium tabular-nums text-sneat-ink">
                          {t('admin.waiting.hours', { n: row.waitingHours })}
                        </p>
                        {row.waitingSince ? (
                          <p className="text-xs text-sneat-faint">
                            {t('admin.waiting.since', { date: dateTime(row.waitingSince) })}
                          </p>
                        ) : null}
                      </td>
                      <td className={cn(TD, 'tabular-nums text-sneat-muted')}>{row.itemsWaiting}</td>
                      <td className="py-3 text-end">
                        <Link
                          href={`/admin/plans?plan=${row.planId}`}
                          className="text-xs font-medium text-sneat-teal hover:underline"
                        >
                          {t('admin.waiting.open')}
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 space-y-3 md:hidden">
              {waiting.map((row) => (
                <article key={row.planId} className="rounded-md bg-sneat-sub p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-sneat-ink">{row.city}</p>
                      <p className="mt-0.5 text-xs text-sneat-faint">
                        <span dir="ltr">#{row.planId.slice(0, 8)}</span> · {row.travellerName}
                      </p>
                    </div>
                    <AdminStatusBadge status={row.status} />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-sneat-muted">
                    <span className="font-medium text-sneat-ink">
                      {t('admin.waiting.hours', { n: row.waitingHours })}
                    </span>
                    {row.waitingSince ? (
                      <span>{t('admin.waiting.since', { date: dateTime(row.waitingSince) })}</span>
                    ) : null}
                    <span>
                      {t('admin.waiting.items')}: <span className="text-sneat-ink">{row.itemsWaiting}</span>
                    </span>
                  </div>
                  <Link
                    href={`/admin/plans?plan=${row.planId}`}
                    className="mt-3 inline-block text-xs font-medium text-sneat-teal hover:underline"
                  >
                    {t('admin.waiting.open')}
                  </Link>
                </article>
              ))}
            </div>
          </>
        )}
      </section>

      {/* ---------- Row 1: Activity + New requests + Trophy ---------- */}
      <div className="mt-5 grid grid-cols-12 gap-5">
        <section className={`${CARD} col-span-12 xl:col-span-8`}>
          <div className="grid h-full grid-cols-1 sm:grid-cols-2">
            <div className="flex items-stretch justify-between gap-5 border-b border-sneat-line p-5 sm:border-b-0 sm:border-e sm:p-6">
              <div className="flex min-w-0 flex-1 flex-col justify-between">
                <p className="text-xs text-sneat-muted">{t('admin.last7')}</p>
                <div className="mt-4">
                  <Sparkline values={m.activitySeries.map((point) => point.value)} />
                  <div className="mt-2 flex gap-2">
                    {weekdayLabels.map((label, index) => (
                      <span key={index} className="flex-1 text-center text-[11px] leading-none text-sneat-faint">
                        {label}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-end justify-between text-end">
                <p className="text-base font-medium text-sneat-ink">{t('admin.activity')}</p>
                <div>
                  <p className="text-[32px] font-semibold leading-none text-sneat-ink">{m.activityRatePct}%</p>
                  <p className={`mt-2 text-xs font-medium ${m.itemCount > 0 ? 'text-sneat-green' : 'text-sneat-faint'}`}>
                    {m.itemCount > 0
                      ? t('admin.acceptedWaiting', { accepted: m.acceptedCount, waiting: m.waitingCount })
                      : t('admin.nothingProposed')}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-stretch justify-between gap-5 p-5 sm:p-6">
              <div className="flex min-w-0 flex-1 flex-col justify-between">
                <p className="text-xs text-sneat-muted">{t('admin.last7')}</p>
                <div className="mt-4">
                  <MiniBars
                    values={m.requestSeries.map((point) => point.value)}
                    labels={weekdayLabels}
                  />
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-end justify-between text-end">
                <p className="text-base font-medium text-sneat-ink">{t('admin.newRequests')}</p>
                <div>
                  <p className="text-[32px] font-semibold leading-none text-sneat-ink">{m.plansLast7}</p>
                  {delta === null ? (
                    <p className={`mt-2 text-xs font-medium ${m.plansLast7 > 0 ? 'text-sneat-green' : 'text-sneat-faint'}`}>
                      {m.plansLast7 > 0 ? t('admin.newThisWeek', { n: m.plansLast7 }) : t('admin.noneThisWeek')}
                    </p>
                  ) : (
                    <p className={`mt-2 text-xs font-medium ${delta >= 0 ? 'text-sneat-green' : 'text-sneat-red'}`}>
                      {Math.abs(delta)}% {delta >= 0 ? '↑' : '↓'}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          className={`${CARD} col-span-12 flex flex-col-reverse items-center justify-between gap-5 p-6 sm:flex-row sm:items-center xl:col-span-4`}
        >
          <div className="text-center sm:text-start">
            <p className="text-lg font-semibold text-sneat-ink">🎉 {t('admin.congrats', { name: firstName })}</p>
            <p className="mt-1 text-sm text-sneat-muted">{t('admin.pipelineOverview')}</p>
            <p className="mt-3 text-2xl font-semibold text-sneat-teal">{money(m.pipelineCents)}</p>
            <p className="mt-1 text-sm text-sneat-muted">
              🚀 {m.planCount === 1 ? t('admin.acrossOne') : t('admin.across', { n: m.planCount })}
            </p>
            <Link href="/admin/plans" className={`${BTN_TEAL} mt-4 h-9 px-4`}>
              {t('admin.viewPlans')}
            </Link>
          </div>
          <Trophy className="h-[150px] w-auto shrink-0" />
        </section>
      </div>

      {/* ---------- Row 2: Report + Pipeline chart + 2x2 side cards ---------- */}
      <div className="mt-5 grid grid-cols-12 gap-5">
        <section className={`${CARD} col-span-12 flex flex-col p-5 sm:p-6 md:col-span-6 xl:col-span-3`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-medium text-sneat-ink">{t('admin.report')}</h2>
              <p className="mt-0.5 text-sm text-sneat-muted">{t('admin.avgPlan', { value: money(m.avgPlanCents) })}</p>
            </div>
            <IconDots className="h-5 w-5 shrink-0 text-sneat-faint/70" />
          </div>

          <div className="mt-5 flex flex-1 flex-col justify-between gap-3">
            <ReportRow
              icon={<IconCoins className="h-5 w-5 text-sneat-purple" />}
              label={t('admin.proposedValue')}
              value={money(m.proposedValueCents)}
              badge={t('admin.itemsCount', { n: m.itemCount })}
              badgeClass="text-sneat-green"
            />
            <ReportRow
              icon={<IconCard className="h-5 w-5 text-sneat-gold" />}
              label={t('admin.confirmedValue')}
              value={money(m.confirmedValueCents)}
              badge={t('admin.acceptedCount', { n: m.acceptedCount })}
              badgeClass="text-sneat-red"
            />
            <ReportRow
              icon={<IconWallet className="h-5 w-5 text-sneat-sky" />}
              label={t('admin.serviceFee')}
              value={money(m.feeConfirmedCents)}
              badge={`${Math.round(FEE_RATE * 100)}%`}
              badgeClass="text-sneat-green"
            />
          </div>
        </section>

        <section className={`${CARD} col-span-12 p-5 sm:p-6 md:col-span-6 xl:col-span-5`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-medium text-sneat-ink">{t('admin.pipelineValue')}</h2>
              <p className="mt-0.5 text-sm text-sneat-muted">{t('admin.plansPerMonth', { year: m.year })}</p>
            </div>
            <IconDots className="h-5 w-5 shrink-0 text-sneat-faint/70" />
          </div>
          <AreaChart
            values={m.monthly.map((point) => point.value / 100)}
            labels={monthLabels}
            formatTick={(value) =>
              value >= 1000
                ? `€${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)}k`
                : `€${Math.round(value).toLocaleString('en-GB')}`
            }
          />
        </section>

        <div className="col-span-12 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:col-span-4">
          <section className={`${CARD} p-5`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm text-sneat-muted">{t('admin.partners')}</p>
                <p className="mt-1 text-2xl font-semibold leading-none text-sneat-ink">{m.activePartnerCount}</p>
                <p className="mt-1 text-[11px] text-sneat-faint">
                  {t('admin.activeOf', { total: m.partnerCount })}
                  {m.applicationCount > 0 ? ` · ${t('admin.applications', { n: m.applicationCount })}` : ''}
                </p>
              </div>
              <IconDots className="h-5 w-5 shrink-0 text-sneat-faint/70" />
            </div>
            <div className="mt-4">
              <GroupedBars
                groups={m.partnersByType.map((group) => ({
                  label: t(`types.${group.key}` as DashKey),
                  primary: group.partners,
                  secondary: group.services,
                }))}
              />
            </div>
            <div className="mt-2 flex items-center gap-4 text-[11px] text-sneat-faint">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-sneat-green" /> {t('admin.legendPartners')}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-sneat-barSecondary" /> {t('admin.legendServices')}
              </span>
            </div>
          </section>

          <section className={`${CARD} flex flex-col p-5`}>
            <div className="flex items-start justify-between gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-md bg-sneat-tileSky text-sneat-sky">
                <IconLayers className="h-5 w-5" />
              </span>
              <IconDots className="h-5 w-5 shrink-0 text-sneat-faint/70" />
            </div>
            <div className="mt-4">
              <p className="text-sm text-sneat-muted">{t('admin.services')}</p>
              <p className="mt-1 text-2xl font-semibold leading-none text-sneat-ink">{m.serviceCount}</p>
              <p className={`mt-2 text-xs font-medium ${m.serviceCount > 0 ? 'text-sneat-green' : 'text-sneat-faint'}`}>
                {m.serviceCount > 0 ? t('admin.activeIn', { cities: m.cityLabel }) : t('admin.noActiveServices')}
              </p>
            </div>
          </section>

          <section className={`${CARD} flex flex-col p-5`}>
            <div className="flex items-start justify-between gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-md bg-sneat-tilePurple text-sneat-purple">
                <IconFile className="h-5 w-5" />
              </span>
              <IconDots className="h-5 w-5 shrink-0 text-sneat-faint/70" />
            </div>
            <div className="mt-4">
              <p className="text-sm text-sneat-muted">{t('admin.planItems')}</p>
              <p className="mt-1 text-2xl font-semibold leading-none text-sneat-ink">{m.itemCount}</p>
              <p className={`mt-2 text-xs font-medium ${m.itemCount > 0 ? 'text-sneat-green' : 'text-sneat-faint'}`}>
                {m.itemCount > 0
                  ? t('admin.acceptedWaiting', { accepted: m.acceptedCount, waiting: m.waitingCount })
                  : t('admin.nothingProposed')}
              </p>
            </div>
          </section>

          <section className={`${CARD} p-5`}>
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm text-sneat-muted">{t('admin.acceptance')}</p>
              <IconDots className="h-5 w-5 shrink-0 text-sneat-faint/70" />
            </div>
            <div className="mt-3">
              <Gauge value={m.acceptanceRatePct} />
            </div>
            <p className="mt-1 text-center text-xs text-sneat-muted">
              {m.itemCount > 0
                ? t('admin.acceptedOf', { accepted: m.acceptedCount, total: m.itemCount })
                : t('admin.nothingProposed')}
            </p>
          </section>
        </div>
      </div>

      {/* ---------- Row 3 ---------- */}
      <div className="mt-5 grid grid-cols-12 gap-5">
        <section className={`${CARD} col-span-12 flex items-center justify-between gap-4 p-5 sm:col-span-6 xl:col-span-3`}>
          <Link
            href="/start"
            className="inline-flex h-10 shrink-0 items-center rounded-md bg-sneat-red px-4 text-sm font-semibold text-white shadow-[0_4px_14px_0_rgba(255,62,29,0.45)] transition-colors hover:bg-[#e5350f]"
          >
            {t('admin.newPlan')}
          </Link>
          <div className="text-end">
            <p className="text-sm text-sneat-muted">{t('admin.nav.plans')}</p>
            <p className="mt-1 text-2xl font-semibold leading-none text-sneat-ink">{m.planCount}</p>
          </div>
        </section>

        <section className={`${CARD} col-span-12 flex items-start justify-between gap-3 p-5 sm:col-span-6 xl:col-span-3`}>
          <div>
            <p className="text-sm text-sneat-muted">{t('admin.confirmedValue')}</p>
            <p className="mt-1 text-2xl font-semibold leading-none text-sneat-ink">{money(m.confirmedValueCents)}</p>
            <p className="mt-2 text-xs text-sneat-faint">{t('admin.pricesConfirmed')}</p>
          </div>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-sneat-tileGold text-sneat-gold">
            <IconCoins className="h-5 w-5" />
          </span>
        </section>

        <section className={`${CARD} col-span-12 p-5 sm:col-span-6 xl:col-span-3`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-lg font-medium text-sneat-ink">{t('admin.dispatchRate')}</p>
              <p className="mt-0.5 text-sm text-sneat-muted">{t('admin.dispatchRateSub')}</p>
            </div>
            <IconDots className="h-5 w-5 shrink-0 text-sneat-faint/70" />
          </div>
          <p className="mt-3 text-2xl font-semibold leading-none text-sneat-ink">{m.activityRatePct}%</p>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-sneat-tint">
            <div className="h-full rounded-full bg-sneat-teal" style={{ width: `${m.activityRatePct}%` }} />
          </div>
        </section>

        <section className={`${CARD} col-span-12 p-5 sm:col-span-6 xl:col-span-3`}>
          <div className="flex items-start justify-between gap-3">
            <p className="text-lg font-medium text-sneat-ink">{t('admin.performance')}</p>
            <IconDots className="h-5 w-5 shrink-0 text-sneat-faint/70" />
          </div>
          <div className="mt-3 space-y-1.5 text-sm">
            <p className="flex items-center justify-between gap-3 text-sneat-muted">
              <span>{t('admin.pipelineLabel')}:</span>
              <span className="font-medium text-sneat-ink">{money(m.pipelineCents)}</span>
            </p>
            <p className="flex items-center justify-between gap-3 text-sneat-muted">
              <span>{t('admin.feesLabel', { rate: Math.round(FEE_RATE * 100) })}:</span>
              <span className="font-medium text-sneat-teal">{money(m.feeProposedCents)}</span>
            </p>
          </div>
        </section>
      </div>
    </div>
  )
}

function ReportRow({
  icon,
  label,
  value,
  badge,
  badgeClass,
}: {
  icon: React.ReactNode
  label: string
  value: string
  badge: string
  badgeClass: string
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-md bg-sneat-sub px-3 py-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-sneat-tint">{icon}</span>
        <div className="min-w-0">
          <p className="text-xs text-sneat-muted">{label}</p>
          <p className="text-lg font-semibold leading-tight text-sneat-ink">{value}</p>
        </div>
      </div>
      <span className={`shrink-0 text-xs font-medium ${badgeClass}`}>{badge}</span>
    </div>
  )
}
