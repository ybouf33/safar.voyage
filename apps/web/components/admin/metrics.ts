import type { AdminPartner, AdminPlan, AdminService } from './types'

// The service fee is gone from the product; admin revenue figures carry no fee any more.
export const FEE_RATE = 0

export type SeriesPoint = { label: string; value: number }

export type DashboardMetrics = {
  planCount: number
  itemCount: number
  proposedCount: number
  sentCount: number
  acceptedCount: number
  declinedCount: number
  expiredCount: number
  waitingCount: number
  partnerCount: number
  activePartnerCount: number
  applicationCount: number
  serviceCount: number
  cityCount: number
  cityLabel: string
  /** Share of plan items that have been sent to a partner (sent, accepted, declined or expired). */
  activityRatePct: number
  /** Share of plan items accepted by their partner. */
  acceptanceRatePct: number
  /** Partner subtotal of all active (not declined/expired) items across plans. */
  proposedValueCents: number
  /** Sum of the prices partners confirmed for accepted items. */
  confirmedValueCents: number
  /** 15% service fee on the confirmed value. */
  feeConfirmedCents: number
  /** 15% service fee on the proposed value (what the fee would be if everything is confirmed as proposed). */
  feeProposedCents: number
  /** Sum of plan totals (proposed subtotal + service fee). */
  pipelineCents: number
  avgPlanCents: number
  plansLast7: number
  plansPrev7: number
  requestDeltaPct: number | null
  activitySeries: SeriesPoint[]
  requestSeries: SeriesPoint[]
  monthly: SeriesPoint[]
  year: number
  partnersByType: { key: string; label: string; partners: number; services: number }[]
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const TYPE_LABELS: Record<string, string> = { stay: 'Stay', activity: 'Activity', transport: 'Transport' }

function startOfDay(date: Date): Date {
  const copy = new Date(date)
  copy.setHours(0, 0, 0, 0)
  return copy
}

function addDays(date: Date, days: number): Date {
  const copy = new Date(date)
  copy.setDate(copy.getDate() + days)
  return copy
}

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

/** All dashboard numbers are computed here from the real admin data; nothing is hard-coded. */
export function computeMetrics(
  plans: AdminPlan[],
  partners: AdminPartner[],
  services: AdminService[],
  now: Date = new Date(),
): DashboardMetrics {
  const items = plans.flatMap((entry) => entry.items)
  const countBy = (status: string) => items.filter((item) => item.status === status).length
  const proposedCount = countBy('proposed')
  const sentCount = countBy('sent')
  const acceptedCount = countBy('accepted')
  const declinedCount = countBy('declined')
  const expiredCount = countBy('expired')
  const dispatched = sentCount + acceptedCount + declinedCount + expiredCount

  const proposedValueCents = plans.reduce((sum, entry) => sum + entry.totals.baseCents, 0)
  const pipelineCents = plans.reduce((sum, entry) => sum + entry.totals.totalCents, 0)
  const confirmedValueCents = items
    .filter((item) => item.status === 'accepted')
    .reduce((sum, item) => sum + (item.confirmedPriceCents ?? item.proposedTotalCents ?? 0), 0)

  const today = startOfDay(now)
  const days = Array.from({ length: 7 }, (_, index) => addDays(today, index - 6))
  const activityCounts = new Map<string, number>()
  const requestCounts = new Map<string, number>()

  for (const item of items) {
    for (const raw of [item.sentAt, item.answeredAt]) {
      const date = parseDate(raw)
      if (!date) continue
      const key = dayKey(date)
      activityCounts.set(key, (activityCounts.get(key) ?? 0) + 1)
    }
  }
  for (const entry of plans) {
    const date = parseDate(entry.plan.createdAt)
    if (!date) continue
    const key = dayKey(date)
    requestCounts.set(key, (requestCounts.get(key) ?? 0) + 1)
  }

  const activitySeries = days.map((day) => ({ label: WEEKDAYS[day.getDay()]!, value: activityCounts.get(dayKey(day)) ?? 0 }))
  const requestSeries = days.map((day) => ({ label: WEEKDAYS[day.getDay()]!, value: requestCounts.get(dayKey(day)) ?? 0 }))
  const plansLast7 = requestSeries.reduce((sum, point) => sum + point.value, 0)

  const previousStart = addDays(today, -13).getTime()
  const previousEnd = addDays(today, -6).getTime()
  const plansPrev7 = plans.filter((entry) => {
    const date = parseDate(entry.plan.createdAt)
    if (!date) return false
    const time = startOfDay(date).getTime()
    return time >= previousStart && time < previousEnd
  }).length

  const requestDeltaPct = plansPrev7 > 0 ? Math.round(((plansLast7 - plansPrev7) / plansPrev7) * 100) : null

  const year = now.getFullYear()
  const monthlyValues = MONTHS.map(() => 0)
  for (const entry of plans) {
    const date = parseDate(entry.plan.createdAt)
    if (!date || date.getFullYear() !== year) continue
    monthlyValues[date.getMonth()]! += entry.totals.totalCents
  }
  const monthly = MONTHS.map((label, index) => ({ label, value: monthlyValues[index] ?? 0 }))

  const cityList = Array.from(new Set(services.map((service) => service.city))).sort()

  const partnersByType = ['stay', 'activity', 'transport'].map((key) => ({
    key,
    label: TYPE_LABELS[key] ?? key,
    partners: partners.filter((partner) => partner.active && partner.type === key).length,
    services: services.filter((service) => service.type === key).length,
  }))

  return {
    planCount: plans.length,
    itemCount: items.length,
    proposedCount,
    sentCount,
    acceptedCount,
    declinedCount,
    expiredCount,
    waitingCount: sentCount,
    partnerCount: partners.length,
    activePartnerCount: partners.filter((partner) => partner.active).length,
    applicationCount: partners.filter((partner) => partner.userId === null).length,
    serviceCount: services.length,
    cityCount: cityList.length,
    cityLabel: cityList.join(', '),
    activityRatePct: items.length > 0 ? Math.round((dispatched / items.length) * 100) : 0,
    acceptanceRatePct: items.length > 0 ? Math.round((acceptedCount / items.length) * 100) : 0,
    proposedValueCents,
    confirmedValueCents,
    feeConfirmedCents: Math.round(confirmedValueCents * FEE_RATE),
    feeProposedCents: Math.round(proposedValueCents * FEE_RATE),
    pipelineCents,
    avgPlanCents: plans.length > 0 ? Math.round(pipelineCents / plans.length) : 0,
    plansLast7,
    plansPrev7,
    requestDeltaPct,
    activitySeries,
    requestSeries,
    monthly,
    year,
    partnersByType,
  }
}

/** Four round steps above the largest value, for the area chart grid. */
export function niceScale(max: number): { ticks: number[]; top: number } {
  if (!Number.isFinite(max) || max <= 0) {
    return { ticks: [0, 25, 50, 75, 100], top: 100 }
  }
  const rawStep = max / 4
  const magnitude = 10 ** Math.floor(Math.log10(rawStep))
  const normalized = rawStep / magnitude
  const niceNormalized = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10
  const step = niceNormalized * magnitude
  const top = step * 4
  return { ticks: [0, step, step * 2, step * 3, top], top }
}
