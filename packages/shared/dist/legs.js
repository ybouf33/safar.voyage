import { distanceKm } from './airports.js';
/**
 * The cities of a trip with their nights, in order. A trip without nights per city was planned in its
 * first city from the first day to the last, and is read that way.
 */
export function tripLegs(trip) {
    const cities = trip.cities ?? [];
    const nights = trip.cityNights ?? [];
    const split = cities.length > 1 && nights.length === cities.length && nights.every((one) => one >= 1) && nights.reduce((sum, one) => sum + one, 0) === trip.nights;
    if (!split)
        return [{ city: trip.city, from: 0, nights: trip.nights }];
    let from = 0;
    return cities.map((city, i) => {
        const leg = { city, from, nights: nights[i] };
        from += leg.nights;
        return leg;
    });
}
/** The city he wakes up in tomorrow: on the day he travels, the one he arrives in. */
export const legOn = (legs, day) => [...legs].reverse().find((leg) => leg.from <= day) ?? legs[0];
/** Where he is on a day: on the day he travels, both the city he leaves and the one he reaches. */
export const citiesOn = (legs, day) => legs.filter((leg, i) => leg.from <= day && (day <= leg.from + leg.nights || i === legs.length - 1)).map((leg) => leg.city);
/**
 * The order to visit places in: the shortest way from where he lands, through all of them, to where he
 * flies home from. Of two ways as long, such as a round trip, the one that starts closer to the landing.
 */
export function routeOrder(stops, from, to) {
    const km = (a, b) => (a && b ? distanceKm(a.lat, a.lon, b.lat, b.lon) : 0);
    let best = { order: stops.map((_, i) => i), length: Infinity, first: Infinity };
    const walk = (order, length) => {
        if (length > best.length + 1)
            return;
        const here = order.length > 0 ? stops[order[order.length - 1]] : from;
        if (order.length === stops.length) {
            const whole = length + km(here, to);
            const first = km(from, stops[order[0]] ?? null);
            if (whole < best.length - 1 || (whole <= best.length + 1 && first < best.first))
                best = { order, length: whole, first };
            return;
        }
        const rest = stops.map((_, i) => i).filter((i) => !order.includes(i)).sort((a, b) => km(here, stops[a]) - km(here, stops[b]));
        // Every order of a few cities; on a long list only the closest ones are tried at each step.
        for (const i of rest.slice(0, stops.length > 7 ? 2 : rest.length))
            walk([...order, i], length + km(here, stops[i]));
    };
    walk([], 0);
    return best.order;
}
/** The airport he flies home from: where he landed, unless he said otherwise. */
export const homeAirport = (trip) => trip.departureAirport ?? trip.arrivalAirport ?? null;
/** Nights shared out evenly, the first cities taking what is left over. */
export function shareNights(nights, cities) {
    const count = Math.max(1, cities);
    return Array.from({ length: count }, (_, i) => Math.floor(nights / count) + (i < nights % count ? 1 : 0));
}
/** The same cities on a longer or shorter trip: the last city gives or takes, and each keeps a night. Null when they no longer fit. */
export function stretchNights(shares, nights) {
    if (nights < shares.length)
        return null;
    const next = [...shares];
    let over = next.reduce((sum, one) => sum + one, 0) - nights;
    if (over < 0)
        next[next.length - 1] -= over;
    for (let i = next.length - 1; over > 0 && i >= 0; i -= 1) {
        const cut = Math.min(over, next[i] - 1);
        next[i] -= cut;
        over -= cut;
    }
    return next;
}
/** The place he booked himself in a city: null when Safar finds it, empty when it has no name here. */
export function ownStayIn(trip, city) {
    const legs = tripLegs(trip);
    if (legs.length === 1 || !trip.cityBooked)
        return trip.stayMode === 'booked' ? (trip.stayName ?? '') : null;
    return trip.cityBooked[legs.findIndex((leg) => leg.city === city)] ?? null;
}
