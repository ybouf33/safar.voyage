/** What a traveller enjoys. Partners tag their services with the same list. */
export declare const INTERESTS: readonly ["culture", "food", "nature", "adventure", "shopping", "wellness", "desert", "family"];
export type Interest = (typeof INTERESTS)[number];
export declare const STAY_KINDS: readonly ["riad", "hotel", "villa"];
export type StayKind = (typeof STAY_KINDS)[number];
/** "booked": the traveller already has a place; "recommend": the planner picks one. */
export declare const STAY_MODES: readonly ["recommend", "booked"];
export type StayMode = (typeof STAY_MODES)[number];
export declare const PACES: readonly ["relaxed", "balanced", "full"];
export type Pace = (typeof PACES)[number];
export declare const ARRIVAL_TIMES: readonly ["morning", "afternoon", "evening"];
export type ArrivalTime = (typeof ARRIVAL_TIMES)[number];
/** Part of the day of a landing time such as "14:30"; it decides what still fits on the first day. */
export declare function arrivalTimeOf(clock: string): ArrivalTime;
/** Standard of service, cheapest first. */
export declare const LEVELS: readonly ["essential", "comfort", "vip"];
export type Level = (typeof LEVELS)[number];
/** "set": the traveller gives a budget; "auto": the planner works it out from the level. */
export declare const BUDGET_MODES: readonly ["set", "auto"];
export type BudgetMode = (typeof BUDGET_MODES)[number];
/** Total in cents for each level, fee included. */
export type PlanEstimateDto = Record<Level, number>;
