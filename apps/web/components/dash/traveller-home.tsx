'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, CalendarDays, CheckCircle2, Clock, Luggage, MapPin, Moon, Plus, Users, Wallet } from 'lucide-react'
import type { PlanDto, PlanItemDto, TotalsDto, UserDto } from '@safar/shared'
import { CountUp } from '@/components/admin/ui'
import { useTx } from '@/components/admin/wa-i18n'
import { apiFetch, apiPath } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useDash } from './i18n'
import { Button, ErrorNote, Skeleton, StatusBadge } from './ui'
import { useCities } from './use-cities'

export type TravellerPlanRow = { plan: PlanDto; items: PlanItemDto[]; totals: TotalsDto }

/** The orange call to action of the /start steps. */
const CTA =
  'inline-flex h-11 items-center justify-center gap-2 rounded-full bg-gradient-to-b from-[#fb923c] to-[#ea580c] px-5 text-[13.5px] font-bold text-white shadow-[0_12px_24px_-12px_rgba(234,88,12,0.95)] transition-all hover:-translate-y-px active:scale-[0.97]'

/** Small caps label in orange, like "YOUR ARRIVAL" in the planner. */
function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn('text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#ea580c]', className)}>{children}</p>
}

function Meter({ value, light }: { value: number; light?: boolean }) {
  return (
    <span className={cn('block h-1.5 overflow-hidden rounded-full', light ? 'bg-white/25' : 'bg-dash-ink/10')}>
      <span className="block h-full rounded-full bg-gradient-to-r from-[#fb923c] to-[#ea580c] transition-[width] duration-700" style={{ width: `${value}%` }} />
    </span>
  )
}

/** /me — the traveller's desk, in the look of the trip planner: next trip first, figures, then every trip. */
export function TravellerHome({ user }: { user: UserDto }) {
  const { t, money, date, unit } = useDash()
  const tx = useTx()
  const { cities } = useCities()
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

  // Partner answers change trip statuses: check again quietly while the page is open.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== 'visible') return
      apiFetch<TravellerPlanRow[]>(apiPath('/me/plans'))
        .then(setPlans)
        .catch(() => undefined)
    }
    const timer = window.setInterval(refresh, 30_000)
    window.addEventListener('focus', refresh)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [])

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

  const photo = (city: string) => {
    const row = cities.find((c) => c.city.toLowerCase() === city.toLowerCase())
    return row?.image ? { src: row.image, focus: row.focus || 'center' } : null
  }
  const anyPhoto = cities.find((c) => c.image && !c.comingSoon)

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
  const daysTo = (iso: string) => Math.max(0, Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000))

  const newTrip = (
    <Link href="/me/new" className={CTA}>
      <Plus className="h-4 w-4" strokeWidth={2.6} aria-hidden="true" />
      {t('me.newTrip')}
    </Link>
  )

  const heroPhoto = next ? photo(next.plan.city) : anyPhoto ? { src: anyPhoto.image, focus: anyPhoto.focus || 'center' } : null

  return (
    <div className="space-y-7">
      {error ? (
        <ErrorNote
          message={t('common.errorTitle')}
          hint={error}
          action={<Button variant="secondary" size="sm" onClick={() => setAttempt((value) => value + 1)}>{t('common.retry')}</Button>}
        />
      ) : null}

      {/* Greeting */}
      <div className="tw-step flex flex-wrap items-end justify-between gap-4">
        <div>
          <Eyebrow>{t('traveller.badge')}</Eyebrow>
          <h1 className="mt-1 font-serif text-[28px] font-bold leading-tight text-dash-ink sm:text-[34px]">{t('me.welcome', { name: firstName })}</h1>
          <p className="mt-1 max-w-[60ch] text-[14px] leading-relaxed text-dash-muted">{t('me.subtitle')}</p>
        </div>
        {newTrip}
      </div>

      {/* Next trip: a photo card like the city cards of the planner */}
      {plans === null && !error ? (
        <Skeleton className="h-[260px] w-full rounded-[26px]" />
      ) : (
        <section className="tw-step relative isolate overflow-hidden rounded-[26px] bg-[#1e2139] text-white shadow-[0_30px_60px_-34px_rgba(30,33,57,0.8)]">
          {heroPhoto ? (
            <Image src={heroPhoto.src} alt="" fill priority sizes="(min-width: 1280px) 1200px, 100vw" className="-z-10 object-cover" style={{ objectPosition: heroPhoto.focus }} />
          ) : null}
          <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-[#0f1424]/95 via-[#0f1424]/55 to-[#0f1424]/10" />
          <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-[#0f1424]/70 to-transparent" />
          <div className="flex min-h-[260px] flex-col justify-end gap-5 p-5 sm:min-h-[300px] sm:p-7">
            {next ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="tw-glass inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-bold text-white">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    {t('me.nextTrip')} · {daysTo(next.plan.startDate) === 0 ? tx('Today') : tx('In {n} days', { n: daysTo(next.plan.startDate) })}
                  </span>
                  <StatusBadge status={next.plan.status} />
                </div>
                <div>
                  <h2 className="flex items-center gap-2 font-serif text-[32px] font-bold leading-none sm:text-[44px]">
                    <MapPin className="h-6 w-6 shrink-0 text-[#fb923c] sm:h-8 sm:w-8" aria-hidden="true" />
                    {next.plan.city}
                  </h2>
                  <div className="mt-3 flex flex-wrap gap-2 text-[12.5px] font-semibold">
                    <span className="tw-glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5"><CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />{date(next.plan.startDate)}{next.plan.arrivalClock ? ` · ${next.plan.arrivalClock}` : ''}</span>
                    <span className="tw-glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5"><Moon className="h-3.5 w-3.5" aria-hidden="true" />{unit('night', next.plan.nights)}</span>
                    <span className="tw-glass inline-flex items-center gap-1.5 rounded-full px-3 py-1.5"><Users className="h-3.5 w-3.5" aria-hidden="true" />{next.plan.people}</span>
                  </div>
                </div>
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="w-full max-w-sm">
                    <p className="mb-1.5 flex justify-between text-[12px] text-white/80">
                      {t('me.itemsConfirmed', { accepted: next.items.filter((i) => i.status === 'accepted').length, total: next.items.length })}
                      <b className="tabular-nums text-white">{percent(next.items)}%</b>
                    </p>
                    <Meter value={percent(next.items)} light />
                  </div>
                  <Link
                    href={`/me/plans/${next.plan.id}`}
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-[13.5px] font-bold text-[#1e2139] shadow-[0_12px_24px_-12px_rgba(0,0,0,0.6)] transition-all hover:-translate-y-px active:scale-[0.97]"
                  >
                    {t('me.openPlan')}
                    <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                  </Link>
                </div>
              </>
            ) : (
              <div className="max-w-md">
                <h2 className="font-serif text-[28px] font-bold leading-tight sm:text-[36px]">{rows.length === 0 ? t('me.emptyTitle') : t('me.newTrip')}</h2>
                <p className="mt-2 text-[14px] leading-relaxed text-white/80">{t('me.emptyBody')}</p>
                <div className="mt-5">{newTrip}</div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Figures: glass tiles with the planner's orange icon tiles */}
      {rows.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
          {[
            { Icon: Luggage, label: t('me.tripsCount'), value: <CountUp value={rows.length} /> },
            { Icon: CheckCircle2, label: t('me.itemsSummary'), value: <><CountUp value={accepted} /> / {allItems.length}</> },
            { Icon: Wallet, label: t('me.totalPlanned'), value: money(rows.reduce((sum, row) => sum + row.totals.totalCents, 0)), wide: true },
          ].map(({ Icon, label, value, wide }) => (
            <div key={label} className={cn('admin-card flex items-center gap-3.5 bg-dash-card p-4', wide && 'col-span-2 lg:col-span-1')}>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-b from-[#fb923c] to-[#ea580c] text-white shadow-[0_10px_20px_-12px_rgba(234,88,12,0.9)]">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[12px] font-semibold text-dash-muted">{label}</p>
                <p dir="ltr" className="truncate text-[22px] font-extrabold tabular-nums leading-tight text-dash-ink rtl:text-right">{value}</p>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {/* Every trip as a city card */}
      {rows.length > 0 ? (
        <section>
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <Eyebrow>{t('sections.trips')}</Eyebrow>
              <h2 className="font-serif text-[22px] font-bold text-dash-ink">{tx('Your trips')}</h2>
            </div>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
            {rows.map(({ plan, items, totals }) => {
              const progress = percent(items)
              const done = items.filter((item) => item.status === 'accepted').length
              const pic = photo(plan.city)
              return (
                <li key={plan.id} className="tw-step">
                  <Link
                    href={`/me/plans/${plan.id}`}
                    className="group block overflow-hidden rounded-[18px] border border-dash-line bg-dash-card transition-all hover:-translate-y-0.5 hover:border-[#f7c7a4] hover:shadow-[0_22px_40px_-28px_rgba(143,63,31,0.6)] active:scale-[0.99]"
                  >
                    <span className="relative block h-32 overflow-hidden bg-[#1e2139]">
                      {pic ? (
                        <Image src={pic.src} alt="" fill sizes="(min-width: 1280px) 400px, (min-width: 640px) 50vw, 100vw" className="object-cover transition-transform duration-500 group-hover:scale-105" style={{ objectPosition: pic.focus }} />
                      ) : null}
                      <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#0f1424]/85 via-[#0f1424]/15 to-transparent" />
                      <span className="absolute end-2.5 top-2.5"><StatusBadge status={plan.status} /></span>
                      <span className="absolute inset-x-3 bottom-2.5 flex items-center gap-1.5 text-[16px] font-bold text-white">
                        <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{t('plan.title', { city: plan.city })}</span>
                      </span>
                    </span>
                    <span className="block p-3.5">
                      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] font-semibold text-dash-muted">
                        <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5 text-[#ea580c]" aria-hidden="true" />{date(plan.startDate)}</span>
                        <span className="inline-flex items-center gap-1"><Moon className="h-3.5 w-3.5 text-[#ea580c]" aria-hidden="true" />{unit('night', plan.nights)}</span>
                        <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5 text-[#ea580c]" aria-hidden="true" />{plan.people}</span>
                      </span>
                      <span className="mt-3 flex justify-between gap-2 text-[11.5px] text-dash-muted">
                        {t('me.itemsConfirmed', { accepted: done, total: items.length })}
                        <b className="font-bold tabular-nums text-dash-ink">{progress}%</b>
                      </span>
                      <span className="mt-1.5 block"><Meter value={progress} /></span>
                      <span className="mt-3 flex items-center justify-between border-t border-dash-line pt-3">
                        <span>
                          <span className="block text-[11px] font-semibold text-dash-muted">{t('me.total')}</span>
                          <span dir="ltr" className="text-[16px] font-extrabold tabular-nums text-dash-ink">{money(totals.totalCents)}</span>
                        </span>
                        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#fff1e6] text-safar-orangeInk transition-all group-hover:bg-[#ea580c] group-hover:text-white">
                          <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                        </span>
                      </span>
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
