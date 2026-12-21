import type { UnitKey } from './dictionary'

/**
 * Sample plan shown on the landing page.
 *
 * These are the exact lines produced by apps/api/src/modules/plans/planner.ts for this request
 * against the seeded demo catalogue (Marrakech, low season):
 *   nights 3, people 2, budget EUR 900, activities ["Medina guided walk", "Atlas Mountains day trip"]
 * Verified against POST /v1/plans -> stay 22500, activities 23000, transport 15000,
 * subtotal 60500, service fee 9075 (15%), total 69575, remaining 20425.
 * If the seed prices change, regenerate the plan and update these numbers.
 */
export type SampleItem = {
  type: 'stay' | 'activity' | 'transport'
  title: string
  quantity: number
  unit: UnitKey
  unitPriceCents: number
  totalCents: number
  dayIndex: number
}

export const SAMPLE_PLAN = {
  city: 'Marrakech',
  startDate: '2027-03-10',
  nights: 3,
  people: 2,
  budgetCents: 90000,
  items: [
    {
      type: 'transport',
      title: 'DEMO Airport transfer',
      quantity: 1,
      unit: 'trip',
      unitPriceCents: 3000,
      totalCents: 3000,
      dayIndex: 0,
    },
    {
      type: 'stay',
      title: 'DEMO Riad double room',
      quantity: 3,
      unit: 'night',
      unitPriceCents: 7500,
      totalCents: 22500,
      dayIndex: 0,
    },
    {
      type: 'activity',
      title: 'DEMO Medina guided walk',
      quantity: 2,
      unit: 'person',
      unitPriceCents: 2500,
      totalCents: 5000,
      dayIndex: 1,
    },
    {
      type: 'activity',
      title: 'DEMO Atlas Mountains day trip',
      quantity: 2,
      unit: 'person',
      unitPriceCents: 9000,
      totalCents: 18000,
      dayIndex: 1,
    },
    {
      type: 'transport',
      title: 'DEMO Transport day',
      quantity: 1,
      unit: 'day',
      unitPriceCents: 12000,
      totalCents: 12000,
      dayIndex: 1,
    },
  ] satisfies SampleItem[],
  totals: {
    stayCents: 22500,
    activitiesCents: 23000,
    transportCents: 15000,
    baseCents: 60500,
    serviceFeeCents: 9075,
    totalCents: 69575,
    budgetCents: 90000,
    remainingCents: 20425,
  },
}

/** Day 1 (arrival), day 2, day 3 — the last one is a free day covered by the riad. Check-out is rendered separately. */
export const SAMPLE_DAYS = [0, 1, 2] as const
