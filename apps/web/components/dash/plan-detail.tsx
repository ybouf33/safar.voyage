'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Check, Clock3, Copy, ExternalLink, RefreshCw, X as XIcon } from 'lucide-react'
import type { PlanItemDto, PlanResponse, ServiceDto } from '@safar/shared'
import { ApiError, apiFetch, apiPath } from '@/lib/api'
import { cn } from '@/lib/utils'
import { planNote, translateSt } from '@/components/landing/start-i18n'
import type { DashKey } from './dict'
import { useDash } from './i18n'
import { useTx } from '@/components/admin/wa-i18n'
import { TripChat, TripReviews } from './trip-care'
import {
  Button,
  Card,
  ErrorNote,
  Notice,
  PageHeader,
  Skeleton,
  StatusBadge,
  inputClass,
  linkButtonClass,
} from './ui'

/** /me/plans/[id] — the plan day by day, item statuses, budget with the fee line, edit/remove, status link. */
export function PlanDetail({ planId }: { planId: string }) {
  const { t, money, date, unit, locale } = useDash()
  const st = (text: string, vars?: Record<string, string | number>) => translateSt(locale, text, vars)
  const [data, setData] = useState<PlanResponse | null>(null)
  const [catalog, setCatalog] = useState<ServiceDto[]>([])
  const [error, setError] = useState<string | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [busy, setBusy] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editServiceId, setEditServiceId] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [linkBusy, setLinkBusy] = useState(false)
  const [origin, setOrigin] = useState('')

  useEffect(() => {
    setOrigin(window.location.origin)
  }, [])

  const load = useCallback(async () => {
    setError(null)
    setNotFound(false)
    try {
      const response = await apiFetch<PlanResponse>(apiPath(`/me/plans/${planId}`))
      setData(response)
      const services = await apiFetch<ServiceDto[]>(
        apiPath(`/catalog/services?city=${encodeURIComponent(response.plan.city)}`),
      )
      setCatalog(services)
    } catch (caught) {
      if (caught instanceof ApiError && (caught.status === 404 || caught.status === 403)) setNotFound(true)
      else setError(t('common.connectionError'))
    }
  }, [planId, t])

  useEffect(() => {
    void load()
  }, [load])

  // Partners answer on WhatsApp or in their inbox at any moment: while a booking is
  // waiting, the page checks again on its own and when the traveller comes back to it.
  const tx = useTx()
  const statusesRef = useRef<Map<string, string> | null>(null)
  const [changed, setChanged] = useState<Set<string>>(new Set())
  const waiting = data?.items.some((item) => item.status === 'sent') ?? false
  useEffect(() => {
    if (!data) return
    const before = statusesRef.current
    const now = new Map(data.items.map((item) => [item.id, item.status]))
    statusesRef.current = now
    if (!before) return
    const moved = data.items.filter((item) => before.get(item.id) === 'sent' && item.status !== 'sent')
    if (moved.length === 0) return
    const accepted = moved.filter((item) => item.status === 'accepted').length
    const declined = moved.filter((item) => item.status === 'declined').length
    setNotice(
      [
        accepted ? tx('{n} booking(s) confirmed by the partner.', { n: accepted }) : '',
        declined ? tx('{n} booking(s) declined by the partner.', { n: declined }) : '',
      ]
        .filter(Boolean)
        .join(' '),
    )
    setChanged(new Set(moved.map((item) => item.id)))
    const timer = window.setTimeout(() => setChanged(new Set()), 6000)
    return () => window.clearTimeout(timer)
  }, [data, tx])
  useEffect(() => {
    if (!waiting) return
    const refresh = () => {
      if (document.visibilityState !== 'visible') return
      apiFetch<PlanResponse>(apiPath(`/me/plans/${planId}`))
        .then(setData)
        .catch(() => undefined) // A missed check is tried again on the next tick.
    }
    const timer = window.setInterval(refresh, 10_000)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [waiting, planId])

  async function patchItems(nextItems: PlanItemDto[], successKey?: DashKey): Promise<boolean> {
    if (!data) return false
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const updated = await apiFetch<PlanResponse>(apiPath(`/plans/${data.plan.id}`), {
        method: 'PATCH',
        body: JSON.stringify({ items: nextItems.map((item) => ({ id: item.id, serviceId: item.serviceId })) }),
      })
      setData(updated)
      if (successKey) setNotice(t(successKey))
      return true
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('common.errorTitle'))
      return false
    } finally {
      setBusy(false)
    }
  }

  async function postAction(path: string, successKey?: DashKey) {
    if (!data) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const updated = await apiFetch<PlanResponse>(apiPath(`/plans/${data.plan.id}${path}`), { method: 'POST' })
      setData(updated)
      if (successKey) setNotice(t(successKey))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('common.errorTitle'))
    } finally {
      setBusy(false)
    }
  }

  async function rotateLink() {
    if (!data) return
    setLinkBusy(true)
    setError(null)
    try {
      const result = await apiFetch<{ publicToken: string }>(apiPath(`/me/plans/${data.plan.id}/share`), {
        method: 'POST',
      })
      setData({ ...data, plan: { ...data.plan, publicToken: result.publicToken } })
      setCopied(false)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('common.errorTitle'))
    } finally {
      setLinkBusy(false)
    }
  }

  async function copyLink() {
    if (!data) return
    const url = `${origin}/status/${data.plan.publicToken}`
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setError(t('common.connectionError'))
    }
  }

  const days = useMemo(() => {
    if (!data) return []
    const grouped = new Map<number, PlanItemDto[]>()
    for (const item of data.items) {
      const list = grouped.get(item.dayIndex) ?? []
      list.push(item)
      grouped.set(item.dayIndex, list)
    }
    return [...grouped.entries()].sort((a, b) => a[0] - b[0])
  }, [data])

  if (notFound) {
    return (
      <div>
        <Link href="/me" className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-dash-atlas hover:underline">
          <ArrowLeft className="h-4 w-4" />
          {t('plan.notFoundAction')}
        </Link>
        <div className="mt-6">
          <ErrorNote message={t('plan.notFound')} hint={t('me.emptyBody')} />
        </div>
      </div>
    )
  }

  if (!data) {
    if (error) {
      return (
        <ErrorNote
          message={t('common.errorTitle')}
          hint={error}
          action={
            <Button variant="secondary" size="sm" onClick={() => void load()}>
              {t('common.retry')}
            </Button>
          }
        />
      )
    }
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-56" />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <Skeleton className="h-72 w-full rounded-2xl" />
          <Skeleton className="h-72 w-full rounded-2xl" />
        </div>
      </div>
    )
  }

  const { plan, items, totals } = data
  const proposedCount = items.filter((item) => item.status === 'proposed').length
  const statusUrl = `${origin}/status/${plan.publicToken}`

  return (
    <div>
      <Link href="/me" className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-dash-atlas hover:underline">
        <ArrowLeft className="h-4 w-4" />
        {t('plan.back')}
      </Link>

      <PageHeader
        title={t('plan.title', { city: plan.city })}
        subtitle={`${date(plan.startDate)} · ${unit('night', plan.nights)} · ${unit('person', plan.people)}`}
        action={
          <div className="flex items-center gap-2">
            <StatusBadge status={plan.status} />
            {proposedCount > 0 && plan.status !== 'cancelled' ? (
              <Button onClick={() => void postAction('/send')} disabled={busy}>
                {busy ? t('plan.sending') : t('plan.send')}
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="space-y-4">
        {error ? (
          <ErrorNote
            message={t('common.errorTitle')}
            hint={error}
            action={
              <Button variant="secondary" size="sm" onClick={() => setError(null)}>
                {t('common.close')}
              </Button>
            }
          />
        ) : null}
        {notice ? <Notice>{notice}</Notice> : null}
        {(() => {
          const asked = items.filter((item) => item.status !== 'proposed')
          if (asked.length === 0) return null
          const yes = asked.filter((item) => item.status === 'accepted').length
          const no = asked.filter((item) => item.status === 'declined' || item.status === 'expired').length
          const open = asked.length - yes - no
          return (
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-dash-ink">{tx('Partner answers')}</p>
                  <p className="mt-0.5 text-xs text-dash-muted">
                    {open > 0 ? tx('Updates here as soon as a partner answers.') : tx('Every partner has answered.')}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs font-semibold">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-emerald-600 dark:text-emerald-400">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" /> {tx('{n} confirmed', { n: yes })}
                  </span>
                  {open > 0 ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-1 text-amber-600">
                      <Clock3 className="h-3.5 w-3.5 animate-pulse" aria-hidden="true" /> {tx('{n} waiting', { n: open })}
                    </span>
                  ) : null}
                  {no > 0 ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 px-2.5 py-1 text-rose-600">
                      <XIcon className="h-3.5 w-3.5" aria-hidden="true" /> {tx('{n} declined', { n: no })}
                    </span>
                  ) : null}
                </div>
              </div>
              <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-dash-line">
                <span className="bg-emerald-500 transition-all duration-700" style={{ width: `${(yes / asked.length) * 100}%` }} />
                <span className="bg-rose-500 transition-all duration-700" style={{ width: `${(no / asked.length) * 100}%` }} />
              </div>
            </Card>
          )
        })()}
        {plan.status === 'cancelled' ? <Notice>{t('status.cancelled')}</Notice> : null}
        {proposedCount > 0 && plan.status !== 'cancelled' ? (
          <p className="text-xs text-dash-faint">
            {t('plan.sendHint', { disclaimer: t('plan.disclaimer') })}
          </p>
        ) : null}
        {totals.messages.map((message) => (
          <Notice key={planNote(st, message)}>{message}</Notice>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <h3 className="text-sm font-semibold text-dash-ink">{t('plan.dayByDay')}</h3>

          {days.length === 0 ? (
            <Card>
              <p className="py-6 text-center text-sm text-dash-muted">{t('plan.noItems')}</p>
            </Card>
          ) : null}

          {days.map(([day, dayItems]) => (
            <Card key={day}>
              <h4 className="text-sm font-semibold text-dash-ink">
                {day === 0 ? t('plan.arrivalDay') : t('plan.day', { n: day })}
              </h4>
              <div className="mt-3 space-y-3">
                {dayItems.map((item) => {
                  const service = item.service
                  const editable = item.status === 'proposed' && plan.status !== 'cancelled'
                  const alternatives = catalog.filter(
                    (candidate) => candidate.id !== item.serviceId && (!service || candidate.type === service.type),
                  )
                  const editing = editingId === item.id
                  return (
                    <div
                      key={item.id}
                      className={cn(
                        'rounded-xl border border-dash-line p-4 transition-[box-shadow,border-color] duration-700',
                        changed.has(item.id) &&
                          (item.status === 'accepted'
                            ? 'border-emerald-500 shadow-[0_0_0_4px_rgba(16,185,129,0.18)]'
                            : 'border-rose-500 shadow-[0_0_0_4px_rgba(244,63,94,0.16)]'),
                      )}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-medium text-dash-ink">{service?.title ?? '—'}</p>
                          <p className="mt-0.5 text-xs text-dash-muted">
                            {service ? t(`types.${service.type}` as DashKey) : ''} · {item.quantity} ×{' '}
                            {money(item.unitPriceCents)}
                          </p>
                          <div className="mt-2 flex flex-wrap items-center gap-2">
                            <StatusBadge status={item.status} />
                            {item.status === 'accepted' && item.confirmedPriceCents != null ? (
                              <span className="text-xs text-dash-muted">
                                {t('plan.confirmed')}:{' '}
                                <strong className="font-semibold text-dash-ink">
                                  {money(item.confirmedPriceCents)}
                                </strong>
                              </span>
                            ) : null}
                            {item.status === 'declined' && item.declineReason ? (
                              <span className="text-xs text-dash-muted">{tx(item.declineReason)}</span>
                            ) : null}
                          </div>
                        </div>
                        <div className="text-end">
                          <p className="font-semibold text-dash-ink">{money(item.proposedTotalCents)}</p>
                          {editable ? (
                            <div className="mt-2 flex justify-end gap-1.5">
                              <Button
                                variant="secondary"
                                size="sm"
                                disabled={busy}
                                onClick={() => {
                                  setEditingId(editing ? null : item.id)
                                  setEditServiceId(item.serviceId)
                                }}
                              >
                                {t('plan.change')}
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={busy}
                                onClick={() => void patchItems(items.filter((entry) => entry.id !== item.id))}
                              >
                                {t('plan.remove')}
                              </Button>
                            </div>
                          ) : null}
                        </div>
                      </div>

                      {editing ? (
                        <div className="mt-3 rounded-xl bg-dash-sand p-3">
                          <p className="text-xs text-dash-muted">{t('plan.editHint', { city: plan.city })}</p>
                          {alternatives.length === 0 ? (
                            <p className="mt-2 text-xs text-dash-muted">{t('plan.noAlternative')}</p>
                          ) : (
                            <>
                              <select
                                id={`edit-${item.id}`}
                                aria-label={t('plan.editTitle')}
                                className={cn(inputClass, 'mt-2')}
                                value={editServiceId}
                                onChange={(event) => setEditServiceId(event.target.value)}
                              >
                                {alternatives.map((candidate) => (
                                  <option key={candidate.id} value={candidate.id}>
                                    {candidate.title} — {money(candidate.priceCents)} /{' '}
                                    {t(`unit.${candidate.unit}.other` as DashKey)}
                                  </option>
                                ))}
                              </select>
                              <div className="mt-3 flex gap-2">
                                <Button
                                  size="sm"
                                  disabled={busy || editServiceId === item.serviceId}
                                  onClick={() => {
                                    void patchItems(
                                      items.map((entry) =>
                                        entry.id === item.id ? { ...entry, serviceId: editServiceId } : entry,
                                      ),
                                      'plan.updated',
                                    ).then((ok) => {
                                      if (ok) setEditingId(null)
                                    })
                                  }}
                                >
                                  {t('plan.saveChanges')}
                                </Button>
                                <Button variant="ghost" size="sm" onClick={() => setEditingId(null)}>
                                  {t('plan.discard')}
                                </Button>
                              </div>
                            </>
                          )}
                        </div>
                      ) : null}

                      {!editable && item.status !== 'proposed' ? (
                        <p className="mt-2 text-[11px] text-dash-faint">
                          {item.status === 'accepted' ? t('plan.confirmedOnly') : t('plan.itemLocked')}
                        </p>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            </Card>
          ))}
          <TripReviews items={items} startDate={plan.startDate} cancelled={plan.status === 'cancelled'} />
          <TripChat planId={plan.id} as="traveller" />
        </div>

        <div className="space-y-4">
          <Card>
            <h3 className="text-sm font-semibold text-dash-ink">{t('plan.budget')}</h3>
            <dl className="mt-4 space-y-2.5 text-sm">
              <BudgetLine label={t('plan.stayLine')} value={money(totals.stayCents)} />
              <BudgetLine label={t('plan.activitiesLine')} value={money(totals.activitiesCents)} />
              <BudgetLine label={t('plan.transportLine')} value={money(totals.transportCents)} />
              <BudgetLine label={t('plan.subtotal')} value={money(totals.baseCents)} />
              <div className="rounded-xl bg-dash-sand px-3 py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <dt className="flex items-center gap-2 text-dash-ink">
                    {t('plan.fee')}
                    <span className="rounded-full bg-dash-ember/10 px-2 py-0.5 text-[10px] font-semibold text-dash-ember">
                      {t('plan.feeTag')}
                    </span>
                  </dt>
                  <dd className="font-medium text-dash-ink">{money(totals.serviceFeeCents)}</dd>
                </div>
              </div>
              <div className="border-t border-dash-line pt-2.5">
                <div className="flex items-center justify-between gap-3 text-base font-semibold text-dash-ink">
                  <dt>{t('plan.total')}</dt>
                  <dd>{money(totals.totalCents)}</dd>
                </div>
              </div>
              <BudgetLine label={t('plan.budgetLabel')} value={money(totals.budgetCents)} />
              <BudgetLine
                label={totals.remainingCents >= 0 ? t('plan.remaining') : t('plan.overBudget')}
                value={money(Math.abs(totals.remainingCents))}
              />
            </dl>
          </Card>

          <Card>
            <h3 className="text-sm font-semibold text-dash-ink">{t('plan.linkTitle')}</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-dash-muted">{t('plan.linkBody')}</p>
            <code
              dir="ltr"
              className="mt-3 block truncate rounded-lg border border-dash-line bg-dash-sand px-3 py-2 text-xs text-dash-ink"
            >
              {statusUrl || `/status/${plan.publicToken}`}
            </code>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={() => void copyLink()}>
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? t('common.copied') : t('plan.copyLink')}
              </Button>
              <Link
                href={`/status/${plan.publicToken}`}
                target="_blank"
                className={linkButtonClass('ghost', 'sm')}
              >
                <ExternalLink className="h-3.5 w-3.5" />
                {t('plan.openStatus')}
              </Link>
            </div>
            <div className="mt-3 border-t border-dash-line pt-3">
              <Button variant="ghost" size="sm" disabled={linkBusy} onClick={() => void rotateLink()}>
                <RefreshCw className="h-3.5 w-3.5" />
                {linkBusy ? t('plan.rotating') : t('plan.rotate')}
              </Button>
              <p className="mt-1 text-xs text-dash-faint">{t('plan.rotateHint')}</p>
            </div>
          </Card>

          <Card>
            <h3 className="text-sm font-semibold text-dash-ink">{t('plan.details')}</h3>
            <dl className="mt-4 space-y-2.5 text-sm">
              <BudgetLine label={t('plan.dates')} value={`${date(plan.startDate)}${plan.arrivalClock ? ` · ${plan.arrivalClock}` : ''}`} />
              <BudgetLine label={t('plan.nights')} value={String(plan.nights)} />
              <BudgetLine label={t('plan.people')} value={String(plan.people)} />
              <div className="border-t border-dash-line pt-2.5">
                <dt className="text-xs text-dash-faint">{t('plan.activities')}</dt>
                <dd className="mt-1 text-dash-ink">
                  {plan.activities.length > 0 ? plan.activities.join(', ') : t('plan.noActivities')}
                </dd>
              </div>
            </dl>
            {plan.status !== 'cancelled' ? (
              <div className="mt-4 border-t border-dash-line pt-3">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm(t('plan.cancelConfirm'))) void postAction('/cancel')
                  }}
                >
                  {busy ? t('plan.cancelling') : t('plan.cancelPlan')}
                </Button>
              </div>
            ) : null}
          </Card>
        </div>
      </div>
    </div>
  )
}

function BudgetLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-dash-muted">{label}</dt>
      <dd className="font-medium text-dash-ink">{value}</dd>
    </div>
  )
}
