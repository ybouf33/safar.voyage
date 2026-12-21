'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, CalendarDays, CheckCircle2, Luggage, MapPin, Plane, Plus, Users, Wallet } from 'lucide-react'
import type { PlanDto, PlanItemDto, TotalsDto, UserDto } from '@safar/shared'
import { CountUp } from '@/components/admin/ui'
import { useTx } from '@/components/admin/wa-i18n'
import { apiFetch, apiPath } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useDash } from './i18n'
import { Button, Card, EmptyState, ErrorNote, Skeleton, StatusBadge, linkButtonClass } from './ui'

export type TravellerPlanRow = { plan: PlanDto; items: PlanItemDto[]; totals: TotalsDto }

const TILE = {
  brand: 'bg-dash-atlas/15 text-dash-atlas',
  ok: 'bg-dash-ok/15 text-dash-ok',
  warn: 'bg-dash-warn/15 text-dash-warn',
}

function Meter({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn('block h-1.5 overflow-hidden rounded-full bg-dash-ink/10', className)}>
      <span className="block h-full rounded-full bg-dash-atlas transition-[width] duration-700" style={{ width: `${value}%` }} />
    </span>
  )
}

/** /me — the traveller's desk: the next trip first, then the figures, then every trip. */
export function TravellerHome({ user }: { user: UserDto }) {
  const { t, money, date, unit } = useDash()
  const tx = useTx()
  const [plans, setPlans] = useState<TravellerPlanRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  const load = useCallback(async () => {
    setError(null)
    try {
      setPlans(await apiFetch<TravellerPlanRow[]>(apiPath('/me/plans')))
    } catch {
      setError(t('common.connectionError'))
    }
  }, [t])

  useEffect(() => {
    // "Save to my account" on a trip made without an account leads here with its id.
    const claim = new URLSearchParams(window.location.search).get('claim')
    if (!claim) {
      void load()
      return
    }
    window.history.replaceState(null, '', '/me')
    void apiFetch(apiPath(`/me/plans/${encodeURIComponent(claim)}/claim`), { method: 'POST' })
      .then(() => load())
      .catch(async () => {
        await load()
        setError(tx('This trip already belongs to another account.'))
      })
  }, [load, attempt, tx])

  const firstName = user.name.trim().split(/\s+/)[0] || user.name
  const rows = plans ?? []
  const allItems = rows.flatMap((row) => row.items)
  const accepted = allItems.filter((item) => item.status === 'accepted').length
  const today = new Date().toISOString().slice(0, 10)
  const next = rows
    .filter(({ plan }) => plan.startDate >= today && plan.status !== 'cancelled' && plan.status !== 'expired')
    .sort((a, b) => a.plan.startDate.localeCompare(b.plan.startDate))[0]
  const percent = (items: PlanItemDto[]) =>
    items.length > 0 ? Math.round((items.filter((item) => item.status === 'accepted').length / items.length) * 100) : 0

  const newTrip = (
    <Link href="/start" className={linkButtonClass('primary')}>
      <Plus className="h-4 w-4" aria-hidden="true" />
      {t('me.newTrip')}
    </Link>
  )

  return (
    <div className="space-y-6">
      {error ? (
        <ErrorNote
          message={t('common.errorTitle')}
          hint={error}
          action={<Button variant="secondary" size="sm" onClick={() => setAttempt((value) => value + 1)}>{t('common.retry')}</Button>}
        />
      ) : null}

      <div className="grid gap-6 xl:grid-cols-12">
        <Card className="flex flex-col justify-between gap-6 p-6 xl:col-span-6">
          <div>
            <h1 className="text-xl font-semibold text-dash-atlas sm:text-2xl">{t('me.welcome', { name: firstName })}</h1>
            <p className="mt-1 max-w-[60ch] text-sm leading-relaxed text-dash-muted">{t('me.subtitle')}</p>
          </div>
          {next ? (
            <div className="flex flex-wrap items-center gap-4 rounded-lg bg-dash-atlas/10 p-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-dash-atlas text-white"><Plane className="h-6 w-6" aria-hidden="true" /></span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-dash-muted">{t('me.nextTrip')}</p>
                <p className="truncate text-lg font-semibold text-dash-ink">{next.plan.city}</p>
                <p className="text-sm text-dash-muted">{date(next.plan.startDate)}{next.plan.arrivalClock ? ` · ${next.plan.arrivalClock}` : ''} · {unit('night', next.plan.nights)}</p>
              </div>
              <Link href={`/me/plans/${next.plan.id}`} className={linkButtonClass('primary', 'sm')}>
                {t('me.openPlan')}
                <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
              </Link>
            </div>
          ) : plans ? (
            <div>{newTrip}</div>
          ) : (
            <Skeleton className="h-20 w-full" />
          )}
        </Card>

        <div className="grid grid-cols-2 gap-4 sm:gap-6 xl:col-span-6 xl:grid-cols-3">
          <Card className="flex flex-col">
            <span className={cn('flex h-10 w-10 items-center justify-center rounded-md', TILE.brand)}><Luggage className="h-5 w-5" aria-hidden="true" /></span>
            <p className="mt-4 text-sm text-dash-muted">{t('me.tripsCount')}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-dash-ink"><CountUp value={rows.length} /></p>
          </Card>
          <Card className="flex flex-col">
            <span className={cn('flex h-10 w-10 items-center justify-center rounded-md', TILE.ok)}><CheckCircle2 className="h-5 w-5" aria-hidden="true" /></span>
            <p className="mt-4 text-sm text-dash-muted">{t('me.itemsSummary')}</p>
            <p dir="ltr" className="mt-1 text-2xl font-semibold tabular-nums text-dash-ink rtl:text-right"><CountUp value={accepted} /> / {allItems.length}</p>
          </Card>
          <Card className="col-span-2 flex flex-col xl:col-span-1">
            <span className={cn('flex h-10 w-10 items-center justify-center rounded-md', TILE.warn)}><Wallet className="h-5 w-5" aria-hidden="true" /></span>
            <p className="mt-4 text-sm text-dash-muted">{t('me.totalPlanned')}</p>
            <p dir="ltr" className="mt-1 truncate text-2xl font-semibold tabular-nums text-dash-ink rtl:text-right">{money(rows.reduce((sum, row) => sum + row.totals.totalCents, 0))}</p>
          </Card>
        </div>
      </div>

      {!plans && !error ? <Skeleton className="h-72 w-full" /> : null}
      {plans && plans.length === 0 ? <EmptyState title={t('me.emptyTitle')} body={t('me.emptyBody')} action={newTrip} /> : null}

      {rows.length > 0 ? (
        <Card className="p-0">
          <div className="flex items-center justify-between gap-3 px-5 py-4">
            <h2 className="text-lg font-semibold text-dash-ink">{t('sections.trips')}</h2>
            {next ? newTrip : null}
          </div>
          <ul className="admin-feed divide-y divide-dash-line border-t border-dash-line">
            {rows.map(({ plan, items, totals }) => {
              const progress = percent(items)
              const done = items.filter((item) => item.status === 'accepted').length
              return (
                <li key={plan.id}>
                  <Link href={`/me/plans/${plan.id}`} className="group grid gap-x-6 gap-y-3 px-5 py-4 transition-colors hover:bg-dash-ink/[0.04] md:grid-cols-[minmax(0,2.2fr)_minmax(0,1.4fr)_8.5rem_auto_1rem] md:items-center">
                    <span className="flex min-w-0 items-center gap-3">
                      <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-md', TILE.brand)}><MapPin className="h-5 w-5" aria-hidden="true" /></span>
                      <span className="min-w-0">
                        <span className="block truncate text-[15px] font-semibold text-dash-ink">{t('plan.title', { city: plan.city })}</span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-dash-muted">
                          <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />{date(plan.startDate)} · {unit('night', plan.nights)}</span>
                          <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" aria-hidden="true" />{plan.people}</span>
                        </span>
                      </span>
                    </span>
                    <span>
                      <span className="flex justify-between gap-2 text-xs text-dash-muted">{t('me.itemsConfirmed', { accepted: done, total: items.length })}<b className="font-semibold tabular-nums text-dash-ink">{progress}%</b></span>
                      <Meter value={progress} className="mt-2" />
                    </span>
                    <span className="flex items-baseline justify-between gap-2 md:block md:text-end">
                      <span className="block text-xs text-dash-muted">{t('me.total')}</span>
                      <span dir="ltr" className="text-[15px] font-semibold tabular-nums text-dash-ink">{money(totals.totalCents)}</span>
                    </span>
                    <span><StatusBadge status={plan.status} /></span>
                    <ArrowRight className="hidden h-4 w-4 text-dash-muted transition-transform group-hover:translate-x-1 group-hover:text-dash-atlas md:block rtl:rotate-180 rtl:group-hover:-translate-x-1" aria-hidden="true" />
                  </Link>
                </li>
              )
            })}
          </ul>
        </Card>
      ) : null}
    </div>
  )
}
