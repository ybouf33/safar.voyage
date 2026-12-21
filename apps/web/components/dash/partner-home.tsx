'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Inbox,
  Layers,
  MapPin,
  Plus,
  RotateCcw,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { PartnerItemRow, PartnerProfileDto, PartnerSummaryDto, UserDto } from '@safar/shared'
import { apiFetch, apiPath, ApiError } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useDash } from './i18n'
import {
  ActivityBars,
  EmptyBlock,
  IconTile,
  Panel,
  PSkeleton,
  PT_CARD,
  TONE,
  TypeBadge,
  TYPE_ICON,
  TYPE_TONE,
  pButtonClass,
  type Tone,
} from './partner-kit'

const DAY_MS = 24 * 60 * 60 * 1000

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

/** Duration in the active language, rounded to the most useful unit. */
function formatDuration(minutes: number, t: ReturnType<typeof useDash>['t']): string {
  if (minutes <= 0) return `0 ${t('unit.minutes')}`
  if (minutes < 60) return `${minutes} ${t('unit.minutes')}`
  if (minutes < 1440) return `${Math.round(minutes / 60)} ${t('unit.hours')}`
  const days = Math.round(minutes / 1440)
  return `${days} ${days === 1 ? t('unit.day.one') : t('unit.day.other')}`
}

/** /partner — the partner's desk: what needs an answer first, then how they are doing. */
export function PartnerHome({ user }: { user: UserDto }) {
  const { t, money, date, unit, locale } = useDash()
  const [summary, setSummary] = useState<PartnerSummaryDto | null>(null)
  const [profile, setProfile] = useState<PartnerProfileDto | null>(null)
  const [items, setItems] = useState<PartnerItemRow[] | null>(null)
  const [error, setError] = useState(false)
  const [missingProfile, setMissingProfile] = useState(false)
  const [attempt, setAttempt] = useState(0)

  const load = useCallback(async () => {
    setError(false)
    setMissingProfile(false)
    try {
      const [summaryRow, profileRow, itemRows] = await Promise.all([
        apiFetch<PartnerSummaryDto>(apiPath('/partner/summary')),
        apiFetch<PartnerProfileDto>(apiPath('/partners/me')),
        apiFetch<PartnerItemRow[]>(apiPath('/partner/items')),
      ])
      setSummary(summaryRow)
      setProfile(profileRow)
      setItems(itemRows)
    } catch (caught) {
      // The API answers 404 when the account has no company linked to it.
      if (caught instanceof ApiError && caught.status === 404) {
        setMissingProfile(true)
        return
      }
      setError(true)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load, attempt])

  const firstName = user.name.trim().split(/\s+/)[0] || user.name
  const awaiting = summary?.awaitingAnswer ?? 0

  // Six rolling weeks (Monday-based, current week last) derived from the items list.
  const weeks = useMemo(() => {
    const rows = items ?? []
    const today = new Date()
    const day = today.getDay() === 0 ? 7 : today.getDay()
    const mondayThisWeek = startOfDay(today) - (day - 1) * DAY_MS
    const format = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' })
    return Array.from({ length: 6 }, (_, index) => {
      const start = mondayThisWeek - (5 - index) * 7 * DAY_MS
      const end = start + 7 * DAY_MS
      const count = rows.filter(({ item }) => {
        if (!item.sentAt) return false
        const stamp = new Date(item.sentAt).getTime()
        return stamp >= start && stamp < end
      }).length
      return { label: format.format(new Date(start)), count }
    })
  }, [items, locale])

  // Requests still waiting for an answer, oldest first: the queue to clear.
  const queue = useMemo(() => {
    const rows = (items ?? []).filter(({ item }) => item.status === 'sent')
    rows.sort((a, b) => new Date(a.item.sentAt ?? 0).getTime() - new Date(b.item.sentAt ?? 0).getTime())
    return rows
  }, [items])

  const totalAnswered = summary ? summary.accepted + summary.declined : 0
  const acceptRate = totalAnswered > 0 ? Math.round(((summary?.accepted ?? 0) / totalAnswered) * 100) : null
  const targetHours = profile?.responseTargetHours ?? 24
  const avg = summary?.averageResponseMinutes ?? 0
  const hasAvg = avg > 0
  const diffPct = hasAvg ? Math.round((Math.abs(targetHours * 60 - avg) / (targetHours * 60)) * 100) : 0
  const onTrack = hasAvg && avg <= targetHours * 60
  const weeksTotal = weeks.reduce((sum, week) => sum + week.count, 0)

  if (missingProfile) {
    return (
      <div className={cn(PT_CARD, 'mx-auto max-w-2xl overflow-hidden')}>
        <div className="partner-grid h-24 border-b border-partner-line bg-partner-brandSoft/50" />
        <div className="-mt-8 px-6 pb-7 sm:px-8">
          <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-partner-brand text-white ring-4 ring-partner-surface">
            <Building2 className="h-6 w-6" />
          </span>
          <h1 className="mt-4 text-xl font-semibold tracking-tight text-partner-ink">{t('partner.noProfileTitle')}</h1>
          <p className="mt-1.5 max-w-lg text-sm leading-relaxed text-partner-muted">{t('partner.noProfileBody')}</p>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-partner-line pt-5">
            <p className="text-xs text-partner-faint">{t('partner.targetLine', { hours: 24 })}</p>
            <Link href="/partner/profile" className={pButtonClass('primary')}>
              {t('partner.noProfileAction')}
              <ArrowRight className="h-4 w-4 rtl:rotate-180" />
            </Link>
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className={cn(PT_CARD, 'mx-auto max-w-lg')}>
        <EmptyBlock
          Icon={RotateCcw}
          tone="bad"
          title={t('common.errorTitle')}
          body={t('common.connectionError')}
          action={
            <button type="button" className={pButtonClass('secondary')} onClick={() => setAttempt((value) => value + 1)}>
              {t('common.retry')}
            </button>
          }
        />
      </div>
    )
  }

  if (!summary) return <HomeSkeleton />

  const kpis: { label: string; value: string; hint: string; Icon: LucideIcon; tone: Tone; hot?: boolean }[] = [
    {
      label: t('partner.statAwaiting'),
      value: String(summary.awaitingAnswer),
      hint: t('partner.kpiAwaitingHint'),
      Icon: Clock3,
      tone: 'accent',
      hot: summary.awaitingAnswer > 0,
    },
    { label: t('partner.statNew'), value: String(summary.newItems), hint: t('partner.kpiNewHint'), Icon: Inbox, tone: 'info' },
    { label: t('partner.statAccepted'), value: String(summary.accepted), hint: t('partner.kpiAcceptedHint'), Icon: CheckCircle2, tone: 'ok' },
    { label: t('partner.statDeclined'), value: String(summary.declined), hint: t('partner.kpiDeclinedHint'), Icon: RotateCcw, tone: 'bad' },
    {
      label: t('partner.statAvg'),
      value: hasAvg ? formatDuration(avg, t) : '—',
      hint: hasAvg ? t('partner.kpiAvgHint') : t('partner.avgNone'),
      Icon: Clock3,
      tone: 'brand',
    },
  ]

  const split = [
    { label: t('partner.statAccepted'), value: summary.accepted, tone: 'ok' as Tone },
    { label: t('partner.statDeclined'), value: summary.declined, tone: 'bad' as Tone },
    { label: t('partner.statAwaiting'), value: summary.awaitingAnswer, tone: 'accent' as Tone },
  ]
  const splitTotal = split.reduce((sum, part) => sum + part.value, 0)

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <div className={cn(PT_CARD, 'flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between')}>
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-medium text-partner-faint">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-partner-ok opacity-50" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-partner-ok" />
            </span>
            {profile ? t('partner.heroKicker', { city: profile.city }) : t('partner.heroKickerNoCity')}
          </p>
          <h1 className="mt-1.5 text-xl font-semibold text-partner-brand sm:text-2xl">
            {t('partner.welcome', { name: firstName })}
          </h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-partner-muted">
            {awaiting > 0
              ? t(awaiting === 1 ? 'partner.heroAwaitingOne' : 'partner.heroAwaitingMany', { count: awaiting })
              : t('partner.heroClear')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/partner/services?new=1" className={pButtonClass('secondary')}>
            <Plus className="h-4 w-4" />
            {t('partner.addService')}
          </Link>
          {awaiting > 0 ? (
            <Link href="/partner/inbox?status=sent" className={pButtonClass('primary')}>
              <Inbox className="h-4 w-4" />
              {t('partner.heroInbox')}
              <span className="rounded bg-white/20 px-1.5 text-xs tabular-nums">{awaiting}</span>
            </Link>
          ) : null}
        </div>
      </div>

      {/* KPI strip */}
      <section className={"grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-5"}>
        {kpis.map((kpi, index) => (
          <div
            key={kpi.label}
            className={cn(PT_CARD, 'relative overflow-hidden p-4 sm:p-5', index === 0 && 'col-span-2 lg:col-span-1')}
          >
            {kpi.hot ? <span aria-hidden className="absolute inset-x-0 top-0 h-0.5 bg-partner-accent" /> : null}
            <IconTile Icon={kpi.Icon} tone={kpi.tone} size="lg" />
            <p className="mt-4 text-sm leading-snug text-partner-muted">{kpi.label}</p>
            <p
              className={cn(
                'mt-1.5 text-2xl font-semibold leading-none tabular-nums',
                kpi.hot ? 'text-partner-accent' : 'text-partner-ink',
              )}
            >
              {kpi.value}
            </p>
            <p className="mt-1.5 truncate text-[11px] text-partner-faint">{kpi.hint}</p>
          </div>
        ))}
      </section>

      <div className="grid gap-6 xl:grid-cols-12">
        {/* Main column */}
        <div className="space-y-6 xl:col-span-8">
          <Panel
            title={t('partner.statAwaiting')}
            sub={t('partner.kpiAwaitingHint')}
            action={
              <Link
                href="/partner/inbox"
                className="inline-flex items-center gap-1 text-xs font-semibold text-partner-brand hover:text-partner-brandDeep"
              >
                {t('partner.inboxOpen')}
                <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
              </Link>
            }
          >
            {!items ? null : queue.length === 0 ? (
              <EmptyBlock
                Icon={CheckCircle2}
                tone="ok"
                title={t('partner.inboxEmpty')}
                body={t('partner.inboxEmptyBody')}
                action={
                  <Link href="/partner/services" className={pButtonClass('secondary', 'sm')}>
                    <Layers className="h-3.5 w-3.5" />
                    {t('partner.shortcutServices')}
                  </Link>
                }
              />
            ) : (
              <ul className="divide-y divide-partner-line">
                {queue.slice(0, 5).map(({ item, plan, service }) => (
                  <li key={item.id}>
                    <Link
                      href={`/partner/inbox?status=sent&item=${item.id}`}
                      className="group flex items-center gap-3.5 px-5 py-3.5 transition-colors hover:bg-partner-canvas"
                    >
                      <IconTile Icon={TYPE_ICON[service.type]} tone={TYPE_TONE[service.type]} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-sm font-semibold text-partner-ink">{service.title}</p>
                          <TypeBadge type={service.type} />
                        </div>
                        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-partner-muted">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3" />
                            {plan.city}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <CalendarDays className="h-3 w-3" />
                            {date(plan.startDate)} · {unit('night', plan.nights)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3 w-3" />
                            {unit('person', plan.people)}
                          </span>
                        </p>
                      </div>
                      <div className="hidden text-end sm:block">
                        <p className="text-sm font-semibold tabular-nums text-partner-ink">{money(item.proposedTotalCents)}</p>
                        <p className="mt-0.5 text-[11px] text-partner-faint">
                          {item.sentAt ? t('inbox.sentOn', { date: date(item.sentAt) }) : ''}
                        </p>
                      </div>
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-partner-line text-partner-muted transition-colors group-hover:border-partner-brand group-hover:bg-partner-brand group-hover:text-white">
                        <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel
            title={t('partner.scaleTitle')}
            bodyClassName="p-5"
            sub={t('partner.scaleSub')}
            action={
              <span className="rounded-md bg-partner-sunken px-2 py-1 text-[11px] font-semibold tabular-nums text-partner-muted">
                {t('partner.scaleTotal', { count: weeksTotal })}
              </span>
            }
          >
            <ActivityBars values={weeks.map((week) => week.count)} labels={weeks.map((week) => week.label)} />
            {weeksTotal === 0 ? <p className="mt-3 text-xs text-partner-faint">{t('partner.scaleEmpty')}</p> : null}
          </Panel>
        </div>

        {/* Side column */}
        <aside className="grid content-start gap-6 md:grid-cols-2 xl:col-span-4 xl:grid-cols-1">
          {/* Response goal */}
          <section className={cn(PT_CARD, 'p-5')}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-partner-ink">{t('partner.goalTitle')}</h2>
                <p className="mt-0.5 text-xs text-partner-muted">{t('partner.goalSub')}</p>
              </div>
              <span
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-[3px] text-[11px] font-semibold',
                  !hasAvg ? TONE.neutral.tile : onTrack ? TONE.ok.tile : TONE.accent.tile,
                )}
              >
                {!hasAvg ? t('partner.goalNoData') : onTrack ? t('partner.goalOnTrack') : t('partner.goalOverdue')}
              </span>
            </div>

            <div className="mt-5 flex items-end justify-between gap-4">
              <div>
                <p className="text-[11px] text-partner-faint">{t('partner.goalActual')}</p>
                <p className="mt-1 text-xl font-semibold leading-none tracking-tight tabular-nums text-partner-ink">
                  {hasAvg ? formatDuration(avg, t) : '—'}
                </p>
              </div>
              <div className="text-end">
                <p className="text-[11px] text-partner-faint">{t('partner.goalTargetLabel')}</p>
                <p className="mt-1 text-sm font-semibold tabular-nums text-partner-ink">
                  {targetHours} {t('unit.hours')}
                </p>
              </div>
            </div>

            <div className="relative mt-4">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-partner-sunken">
                <div
                  className={cn('h-full rounded-full transition-[width] duration-700', onTrack ? 'bg-partner-ok' : 'bg-partner-accent')}
                  style={{ width: `${hasAvg ? Math.min(100, (avg / (targetHours * 60 * 2)) * 100) : 0}%` }}
                />
              </div>
              <div aria-hidden className="absolute start-1/2 top-1/2 h-3.5 w-0.5 -translate-y-1/2 rounded-full bg-partner-ink/60" />
            </div>
            <div className="mt-1.5 flex justify-between text-[10px] tabular-nums text-partner-faint">
              <span>0</span>
              <span>{targetHours * 2} {t('unit.hours')}</span>
            </div>
            {hasAvg ? (
              <p className="mt-3 border-t border-partner-line pt-3 text-xs text-partner-muted">
                {t(onTrack ? 'partner.goalCompareFast' : 'partner.goalCompareSlow', { pct: diffPct })}
              </p>
            ) : null}
          </section>

          {/* Reply split */}
          <section className={cn(PT_CARD, 'p-5')}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-partner-ink">{t('partner.replySplit')}</h2>
                <p className="mt-0.5 text-xs text-partner-muted">{t('partner.replySplitSub')}</p>
              </div>
              <div className="text-end">
                <p className="text-xl font-semibold leading-none tabular-nums text-partner-ink">
                  {acceptRate === null ? '—' : `${acceptRate}%`}
                </p>
                <p className="mt-1 text-[11px] text-partner-faint">{t('partner.acceptRate')}</p>
              </div>
            </div>
            <div className="mt-5 flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-partner-sunken">
              {splitTotal > 0
                ? split
                    .filter((part) => part.value > 0)
                    .map((part) => (
                      <div
                        key={part.label}
                        className={cn('h-full first:rounded-s-full last:rounded-e-full', TONE[part.tone].dot)}
                        style={{ width: `${(part.value / splitTotal) * 100}%` }}
                      />
                    ))
                : null}
            </div>
            <ul className="mt-4 space-y-2.5">
              {split.map((part) => (
                <li key={part.label} className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-2 text-partner-muted">
                    <span className={cn('h-2 w-2 rounded-sm', TONE[part.tone].dot)} />
                    {part.label}
                  </span>
                  <span className="font-semibold tabular-nums text-partner-ink">{part.value}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* Shortcuts */}
          <nav className={cn(PT_CARD, 'divide-y divide-partner-line overflow-hidden md:col-span-2 xl:col-span-1')}>
            <Shortcut href="/partner/inbox" Icon={Inbox} tone="accent" title={t('partner.shortcutInbox')} meta={`${t('partner.statAwaiting')} · ${summary.awaitingAnswer}`} />
            <Shortcut href="/partner/services" Icon={Layers} tone="info" title={t('partner.shortcutServices')} meta={`${t('partner.statNew')} · ${summary.newItems}`} />
            <Shortcut href="/partner/profile" Icon={Building2} tone="brand" title={t('partner.shortcutProfile')} meta={profile ? `${profile.name} · ${profile.city}` : '—'} />
          </nav>
        </aside>
      </div>
    </div>
  )
}

function Shortcut({ href, Icon, tone, title, meta }: { href: string; Icon: LucideIcon; tone: Tone; title: string; meta: string }) {
  return (
    <Link href={href} className="group flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-partner-canvas">
      <IconTile Icon={Icon} tone={tone} size="md" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-partner-ink">{title}</p>
        <p className="mt-0.5 truncate text-[11px] text-partner-muted">{meta}</p>
      </div>
      <ArrowRight className="h-4 w-4 shrink-0 text-partner-faint transition-transform group-hover:translate-x-0.5 group-hover:text-partner-brand rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
    </Link>
  )
}

function HomeSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <PSkeleton className="h-3 w-40" />
        <PSkeleton className="h-7 w-72" />
        <PSkeleton className="h-4 w-96 max-w-full" />
      </div>
      <PSkeleton className="h-[108px] w-full rounded-xl" />
      <div className="grid gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-8">
          <PSkeleton className="h-72 w-full rounded-xl" />
          <PSkeleton className="h-52 w-full rounded-xl" />
        </div>
        <div className="grid gap-6 md:grid-cols-2 xl:col-span-4 xl:grid-cols-1">
          <PSkeleton className="h-52 w-full rounded-xl" />
          <PSkeleton className="h-44 w-full rounded-xl" />
        </div>
      </div>
    </div>
  )
}
