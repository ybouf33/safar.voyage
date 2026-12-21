/** What a traveller enjoys. Partners tag their services with the same list. */
export const INTERESTS = ['culture', 'food', 'nature', 'adventure', 'shopping', 'wellness', 'desert', 'family'];
export const STAY_KINDS = ['riad', 'hotel', 'villa'];
/** "booked": the traveller already has a place; "recommend": the planner picks one. */
export const STAY_MODES = ['recommend', 'booked'];
export const PACES = ['relaxed', 'balanced', 'full'];
export const ARRIVAL_TIMES = ['morning', 'afternoon', 'evening'];
/** Part of the day of a landing time such as "14:30"; it decides what still fits on the first day. */
export function arrivalTimeOf(clock) {
    const hour = Number(clock.slice(0, 2));
    return hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
}
/** Standard of service, cheapest first. */
export const LEVELS = ['essential', 'comfort', 'vip'];
/** "set": the traveller gives a budget; "auto": the planner works it out from the level. */
export const BUDGET_MODES = ['set', 'auto'];
