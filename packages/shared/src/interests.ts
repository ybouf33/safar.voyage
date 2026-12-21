/** What a traveller enjoys. Partners tag their services with the same list. */
export const INTERESTS = ['culture', 'food', 'nature', 'adventure', 'shopping', 'wellness', 'desert', 'family'] as const
export type Interest = (typeof INTERESTS)[number]

export const STAY_KINDS = ['riad', 'hotel', 'villa'] as const
export type StayKind = (typeof STAY_KINDS)[number]

/** "booked": the traveller already has a place; "recommend": the planner picks one. */
export const STAY_MODES = ['recommend', 'booked'] as const
export type StayMode = (typeof STAY_MODES)[number]

export const PACES = ['relaxed', 'balanced', 'full'] as const
export type Pace = (typeof PACES)[number]

export const ARRIVAL_TIMES = ['morning', 'afternoon', 'evening'] as const
export type ArrivalTime = (typeof ARRIVAL_TIMES)[number]
/** Part of the day of a landing time such as "14:30"; it decides what still fits on the first day. */
export function arrivalTimeOf(clock: string): ArrivalTime {
  const hour = Number(clock.slice(0, 2))
  return hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'
}

/** Standard of service, cheapest first. */
export const LEVELS = ['essential', 'comfort', 'vip'] as const
export type Level = (typeof LEVELS)[number]

/** "set": the traveller gives a budget; "auto": the planner works it out from the level. */
export const BUDGET_MODES = ['set', 'auto'] as const
export type BudgetMode = (typeof BUDGET_MODES)[number]

/** Total in cents for each level, fee included. */
export type PlanEstimateDto = Record<Level, number>
