const SLOT_ORDER = [
    'checkout',
    'arrival',
    'checkin',
    'fullday',
    'morning',
    'afternoon',
    'evening',
    'departure',
];
/** Activities that take the whole day (nothing else should be planned next to them). */
export function isFullDayTitle(title) {
    return /day trip|full[- ]day|excursion/i.test(title);
}
export const isEveningTitle = (title) => /dinner|sunset|evening|night|stargaz/i.test(title);
const isMorning = (title) => /balloon|sunrise|morning|breakfast/i.test(title);
export function addDaysIso(iso, days) {
    const date = new Date(`${iso}T00:00:00Z`);
    if (Number.isNaN(date.getTime()))
        return iso;
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
}
/** Drops the "DEMO " label from seeded titles for traveller-facing text. */
export function cleanServiceTitle(title) {
    return (title ?? '').replace(/^DEMO\s+/i, '').trim();
}
/** Orders plan items into days and parts of the day. Shared by the plan page and the WhatsApp messages. */
export function buildTimeline(items, startDate, nights) {
    return Array.from({ length: nights + 1 }, (_, dayIndex) => {
        const kind = dayIndex === 0 ? 'arrival' : dayIndex === nights ? 'return' : 'day';
        let daytime = 0;
        const entries = items
            .filter((item) => item.dayIndex === dayIndex)
            .map((item) => {
            const title = item.service?.title ?? '';
            if (item.service?.type === 'stay')
                return { item, slot: 'checkin' };
            if (item.service?.type === 'transport') {
                return { item, slot: kind === 'arrival' ? 'arrival' : kind === 'return' ? 'departure' : 'fullday' };
            }
            if (isFullDayTitle(title))
                return { item, slot: 'fullday' };
            if (isEveningTitle(title))
                return { item, slot: 'evening' };
            if (isMorning(title))
                return { item, slot: 'morning' };
            daytime += 1;
            return { item, slot: kind !== 'arrival' && daytime === 1 ? 'morning' : 'afternoon' };
        })
            .sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot));
        return { dayIndex, date: addDaysIso(startDate, dayIndex), kind, entries };
    });
}
