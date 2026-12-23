'use client'

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { CalendarDays, Check, ChevronRight, Inbox, MapPin, Moon, Sparkles, Users, Wallet, X } from 'lucide-react'
import type { PartnerItemRow } from '@safar/shared'
import { apiFetch, apiPath } from '@/lib/api'
import { cn } from '@/lib/utils'
import type { DashKey } from './dict'
import { useDash } from './i18n'
import {
  EmptyBlock,
  Fact,
  IconTile,
  PButton,
  PError,
  PField,
  PNotice,
  PSkeleton,
  PStatus,
  PT_CARD,
  PT_SCOPE,
  P_INPUT,
  PartnerTitle,
  TYPE_ICON,
  TYPE_TONE,
  TypeBadge,
  pButtonClass,
  refreshPartnerChrome,
} from './partner-kit'

const FILTERS = ['', 'sent', 'accepted', 'declined', 'expired'] as const
type Filter = (typeof FILTERS)[number]

const FILTER_KEY: Record<Filter, DashKey> = {
  '': 'inbox.filter.all',
  sent: 'inbox.filter.sent',
  accepted: 'inbox.filter.accepted',
  declined: 'inbox.filter.declined',
  expired: 'inbox.filter.expired',
}

/** /partner/inbox — request list on the start side, the selected request and its answer form on the end side. */
export function PartnerInbox() {
  const { t, money, date } = useDash()
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const statusParam = searchParams.get('status') ?? ''
  const filter: Filter = (FILTERS as readonly string[]).includes(statusParam) ? (statusParam as Filter) : ''

  const [items, setItems] = useState<PartnerItemRow[] | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(searchParams.get('item'))
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [prices, setPrices] = useState<Record<string, string>>({})
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  const load = useCallback(async () => {
    try {
      const query = filter ? `?status=${filter}` : ''
      const rows = await apiFetch<PartnerItemRow[]>(apiPath(`/partner/items${query}`))
      setItems(rows)
      setPrices((current) => {
        const next = { ...current }
        for (const row of rows) {
          if (next[row.item.id] === undefined && row.item.proposedTotalCents !== null) next[row.item.id] = (row.item.proposedTotalCents / 100).toFixed(2)
        }
        return next
      })
      setError(null)
    } catch {
      setError(t('common.connectionError'))
    }
  }, [filter, t])

  useEffect(() => {
    void load()
  }, [load, attempt])

  // Keep a valid selection: the requested item if it is in the list, otherwise the first one.
  useEffect(() => {
    if (!items) return
    if (items.length === 0) {
      setSelectedId(null)
      return
    }
    setSelectedId((current) => (current && items.some((row) => row.item.id === current) ? current : items[0]!.item.id))
  }, [items])

  function setFilter(next: Filter) {
    const params = new URLSearchParams(searchParams.toString())
    if (next) params.set('status', next)
    else params.delete('status')
    params.delete('item')
    const query = params.toString()
    router.replace(query ? `${pathname}?${query}` : pathname)
  }

  async function accept(row: PartnerItemRow) {
    const euros = Number(prices[row.item.id])
    if (!Number.isFinite(euros) || euros <= 0) {
      setError(t('inbox.invalidPrice'))
      return
    }
    setBusyId(row.item.id)
    setError(null)
    setNotice(null)
    try {
      await apiFetch(apiPath(`/partner/items/${row.item.id}/accept`), {
        method: 'POST',
        body: JSON.stringify({ confirmedPriceCents: Math.round(euros * 100), message: '' }),
      })
      setNotice(t('inbox.acceptSuccess'))
      refreshPartnerChrome()
      await load()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('common.errorTitle'))
    } finally {
      setBusyId(null)
    }
  }

  async function decline(row: PartnerItemRow) {
    const reason = (reasons[row.item.id] ?? '').trim()
    if (!reason) {
      setError(t('inbox.reasonRequired'))
      return
    }
    setBusyId(row.item.id)
    setError(null)
    setNotice(null)
    try {
      await apiFetch(apiPath(`/partner/items/${row.item.id}/decline`), {
        method: 'POST',
        body: JSON.stringify({ reason }),
      })
      setNotice(t('inbox.declineSuccess'))
      refreshPartnerChrome()
      await load()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('common.errorTitle'))
    } finally {
      setBusyId(null)
    }
  }

  const selected = items?.find((row) => row.item.id === selectedId) ?? null

  const detail = (row: PartnerItemRow, suffix: string) => (
    <RequestDetail
      row={row}
      suffix={suffix}
      busy={busyId === row.item.id}
      price={prices[row.item.id] ?? ''}
      reason={reasons[row.item.id] ?? ''}
      onPrice={(value) => setPrices((current) => ({ ...current, [row.item.id]: value }))}
      onReason={(value) => setReasons((current) => ({ ...current, [row.item.id]: value }))}
      onAccept={() => void accept(row)}
      onDecline={() => void decline(row)}
    />
  )

  return (
    <div className={PT_SCOPE}>
      <PartnerTitle title={t('inbox.title')} subtitle={t('inbox.subtitle')} />

      {/* Status tabs */}
      <div className="mb-5 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-partner-line" role="tablist" aria-label={t('inbox.title')}>
        {FILTERS.map((value) => {
          const active = filter === value
          return (
            <button
              key={value || 'all'}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(value)}
              className={cn(
                '-mb-px whitespace-nowrap border-b-2 px-3 pb-1.5 pt-1 text-sm font-semibold transition-colors',
                active
                  ? 'border-partner-brand text-partner-ink'
                  : 'border-transparent text-partner-muted hover:border-partner-lineStrong hover:text-partner-ink',
              )}
            >
              {t(FILTER_KEY[value])}
              {active && items ? (
                <span className="ms-1.5 rounded bg-partner-sunken px-1.5 py-0.5 text-[11px] tabular-nums text-partner-muted">
                  {items.length}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>

      {error || notice ? (
        <div className="mb-4 space-y-2">
          {error ? (
            <PError
              message={t('common.errorTitle')}
              hint={error}
              action={
                <PButton variant="secondary" size="sm" onClick={() => setAttempt((value) => value + 1)}>
                  {t('common.retry')}
                </PButton>
              }
            />
          ) : null}
          {notice ? <PNotice>{notice}</PNotice> : null}
        </div>
      ) : null}

      {items === null && !error ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
          <div className={cn(PT_CARD, 'divide-y divide-partner-line')}>
            {[0, 1, 2, 3].map((key) => (
              <div key={key} className="flex items-center gap-3 p-4">
                <PSkeleton className="h-9 w-9 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <PSkeleton className="h-3.5 w-2/3" />
                  <PSkeleton className="h-3 w-1/2" />
                </div>
              </div>
            ))}
          </div>
          <PSkeleton className="hidden h-[420px] rounded-xl xl:block" />
        </div>
      ) : null}

      {items && items.length === 0 ? (
        <div className={PT_CARD}>
          <EmptyBlock
            Icon={Inbox}
            className="py-16"
            title={filter ? t('inbox.emptyFiltered') : t('inbox.empty')}
            body={t('inbox.emptyBody')}
            action={
              filter ? (
                <PButton variant="secondary" onClick={() => setFilter('')}>
                  {t('inbox.emptyFilteredAction')}
                </PButton>
              ) : (
                <Link href="/partner" className={pButtonClass('secondary')}>
                  {t('inbox.emptyAction')}
                </Link>
              )
            }
          />
        </div>
      ) : null}

      {items && items.length > 0 ? (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
          {/* List */}
          <ul className={cn(PT_CARD, 'divide-y divide-partner-line overflow-hidden')}>
            {items.map((row) => {
              const { item, plan, service } = row
              const active = item.id === selectedId
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    aria-current={active ? 'true' : undefined}
                    className={cn(
                      'relative flex w-full items-start gap-3 px-4 py-3.5 text-start transition-colors',
                      active ? 'bg-partner-brandSoft/50' : 'hover:bg-partner-canvas',
                    )}
                  >
                    {active ? <span aria-hidden className="absolute inset-y-0 start-0 w-0.5 bg-partner-brand" /> : null}
                    <IconTile Icon={TYPE_ICON[service.type]} tone={TYPE_TONE[service.type]} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-partner-ink">{service.title}</p>
                        <p className="shrink-0 text-sm font-semibold tabular-nums text-partner-ink">
                          {money(item.proposedTotalCents)}
                        </p>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-partner-muted">
                        {plan.city} · {date(plan.startDate)}
                      </p>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <PStatus status={item.status} />
                        <span className="truncate text-[11px] text-partner-faint">
                          {item.sentAt ? t('inbox.sentOn', { date: date(item.sentAt) }) : ''}
                        </span>
                      </div>
                    </div>
                    <ChevronRight
                      className={cn(
                        'mt-2.5 h-4 w-4 shrink-0 transition-transform xl:hidden',
                        active ? 'rotate-90 text-partner-brand' : 'text-partner-faint rtl:rotate-180',
                      )}
                    />
                  </button>
                  {/* Small screens: the detail opens under its row. */}
                  {active ? <div className="border-t border-partner-line bg-partner-canvas/60 xl:hidden">{detail(row, 'm')}</div> : null}
                </li>
              )
            })}
          </ul>

          {/* Detail (large screens) */}
          <div className={cn(PT_CARD, 'sticky top-20 hidden overflow-hidden xl:block')}>
            {selected ? detail(selected, 'd') : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}

function RequestDetail({
  row,
  suffix,
  busy,
  price,
  reason,
  onPrice,
  onReason,
  onAccept,
  onDecline,
}: {
  row: PartnerItemRow
  suffix: string
  busy: boolean
  price: string
  reason: string
  onPrice: (value: string) => void
  onReason: (value: string) => void
  onAccept: () => void
  onDecline: () => void
}) {
  const { t, money, date, unit } = useDash()
  const { item, plan, service } = row

  return (
    <div>
      {/* Header (the inline small-screen version already shows it in the row above) */}
      <div className={cn('flex-wrap items-start justify-between gap-4 px-5 pb-4 pt-5 sm:px-6', suffix === 'd' ? 'flex' : 'hidden')}>
        <div className="flex min-w-0 items-start gap-3">
          <IconTile Icon={TYPE_ICON[service.type]} tone={TYPE_TONE[service.type]} size="lg" />
          <div className="min-w-0">
            <h2 className="text-lg font-semibold leading-tight tracking-tight text-partner-ink">{service.title}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-partner-muted">
              <TypeBadge type={service.type} />
              <span className="tabular-nums">
                {item.quantity} × {money(item.unitPriceCents)}
              </span>
              {item.sentAt ? <span>{t('inbox.sentOn', { date: date(item.sentAt) })}</span> : null}
            </div>
          </div>
        </div>
        <div className="text-end">
          <PStatus status={item.status} />
          <p className="mt-2 text-[11px] text-partner-faint">{t('inbox.proposedPrice')}</p>
          <p className="text-xl font-semibold leading-tight tracking-tight tabular-nums text-partner-ink">
            {money(item.proposedTotalCents)}
          </p>
        </div>
      </div>

      {/* Traveller request */}
      <div className={cn('border-partner-line bg-partner-canvas/70 px-5 py-4 sm:px-6', suffix === 'd' ? 'border-y' : 'border-b')}>
        <p className="text-xs font-semibold text-partner-ink">{t('inbox.request')}</p>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3">
          <Fact label={t('inbox.city')} Icon={MapPin}>
            {plan.city}
          </Fact>
          <Fact label={t('inbox.dates')} Icon={CalendarDays}>
            {date(plan.startDate)}{plan.arrivalClock ? ` · ${plan.arrivalClock}` : ''}
          </Fact>
          <Fact label={t('inbox.nights')} Icon={Moon}>
            {unit('night', plan.nights)}
          </Fact>
          <Fact label={t('inbox.people')} Icon={Users}>
            {unit('person', plan.people)}
          </Fact>
          <Fact label={t('inbox.budget')} Icon={Wallet}>
            <span className="tabular-nums">{money(plan.budgetCents)}</span>
          </Fact>
          <div className="col-span-full">
            <Fact label={t('inbox.activities')} Icon={Sparkles}>
              {plan.activities.length > 0 ? (
                <span className="flex flex-wrap gap-1.5 pt-0.5">
                  {plan.activities.map((activity) => (
                    <span
                      key={activity}
                      className="rounded-md border border-partner-line bg-partner-surface px-2 py-0.5 text-xs font-medium text-partner-ink"
                    >
                      {activity}
                    </span>
                  ))}
                </span>
              ) : (
                <span className="font-normal text-partner-muted">{t('plan.noActivities')}</span>
              )}
            </Fact>
          </div>
        </dl>
      </div>

      {/* Answer */}
      {item.status === 'sent' ? (
        <div className="px-5 py-5 sm:px-6">
          <p className="text-sm font-semibold text-partner-ink">{t('inbox.answerTitle')}</p>
          <div className="mt-3 grid gap-4 xl:grid-cols-2">
            <div className="rounded-lg border border-partner-ok/25 bg-partner-okSoft/40 p-4">
              <PField label={t('inbox.finalPrice')} htmlFor={`price-${item.id}-${suffix}`}>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-sm text-partner-faint">€</span>
                  <input
                    id={`price-${item.id}-${suffix}`}
                    type="number"
                    min="0.01"
                    step="0.01"
                    inputMode="decimal"
                    className={cn(P_INPUT, 'ps-7 tabular-nums')}
                    value={price}
                    onChange={(event) => onPrice(event.target.value)}
                  />
                </div>
              </PField>
              <PButton className="mt-3 w-full" disabled={busy} onClick={onAccept}>
                <Check className="h-4 w-4" />
                {busy ? t('inbox.accepting') : t('inbox.accept')}
              </PButton>
            </div>
            <div className="rounded-lg border border-partner-line p-4">
              <PField label={t('inbox.reason')} htmlFor={`reason-${item.id}-${suffix}`}>
                <input
                  id={`reason-${item.id}-${suffix}`}
                  className={P_INPUT}
                  placeholder={t('inbox.reasonPlaceholder')}
                  value={reason}
                  onChange={(event) => onReason(event.target.value)}
                />
              </PField>
              <PButton
                variant="secondary"
                className="mt-3 w-full hover:border-partner-bad/40 hover:bg-partner-badSoft hover:text-partner-bad"
                disabled={busy}
                onClick={onDecline}
              >
                <X className="h-4 w-4" />
                {busy ? t('inbox.declining') : t('inbox.decline')}
              </PButton>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4 text-sm sm:px-6">
          {item.status === 'accepted' && item.confirmedPriceCents != null ? (
            <span className="text-partner-muted">
              {t('plan.confirmed')}:{' '}
              <strong className="font-semibold tabular-nums text-partner-ok">{money(item.confirmedPriceCents)}</strong>
            </span>
          ) : null}
          {item.declineReason ? <span className="text-partner-ink">“{item.declineReason}”</span> : null}
          {item.answeredAt ? (
            <span className="text-xs text-partner-faint">{t('inbox.answeredOn', { date: date(item.answeredAt) })}</span>
          ) : null}
        </div>
      )}
    </div>
  )
}
