import { z } from 'zod';
import { distanceKm } from './airports.js';
import { legOn, tripLegs } from './legs.js';
/**
 * How he gets from one city of his trip to the next. A private driver is a partner's service and is
 * priced in the plan; a rental car is his own; trains, buses and shared taxis are tickets he buys
 * himself, shown with their published fares and never part of a partner's total.
 */
export const JOURNEY_MODES = ['driver', 'rental', 'train', 'bus', 'taxi', 'own'];
export const PUBLIC_MODES = ['train', 'bus', 'taxi'];
export const isPublicMode = (mode) => PUBLIC_MODES.includes(mode);
export const journeyChoiceSchema = z.object({
    from: z.string().trim().min(1).max(120),
    to: z.string().trim().min(1).max(120),
    mode: z.enum(JOURNEY_MODES),
});
/** When the fares below were last compared with what is published. */
export const FARES_CHECKED = '2027-01-01';
/**
 * Fares published for 2026, one seat one way, second class on trains. No Moroccan operator offers
 * them through an open service, so they are kept here and have to be looked at again now and then.
 * Compared on moroccoprices.com/transport, lahbabiguide.com/morocco-bus-prices, medinart.ma,
 * moroccotravelvibe.com/morocco-train-prices, essaouiratourism.com and merzougaway.com.
 */
const FARES = [
    ['marrakech', 'casablanca', 'train', 'ONCF', 90, 150, 180],
    ['marrakech', 'rabat', 'train', 'ONCF', 110, 170, 240],
    ['marrakech', 'fes', 'train', 'ONCF', 220, 320, 420],
    ['marrakech', 'tangier', 'train', 'ONCF', 200, 340, 345],
    ['casablanca', 'rabat', 'train', 'ONCF', 40, 50, 60],
    ['casablanca', 'fes', 'train', 'ONCF', 110, 180, 250],
    ['casablanca', 'tangier', 'train', 'ONCF Al Boraq', 100, 250, 130],
    ['rabat', 'fes', 'train', 'ONCF', 60, 115, 180],
    ['rabat', 'tangier', 'train', 'ONCF Al Boraq', 90, 170, 80],
    ['fes', 'meknes', 'train', 'ONCF', 22, 33, 45],
    ['fes', 'tangier', 'train', 'ONCF', 150, 180, 270],
    ['marrakech', 'essaouira', 'bus', 'Supratours, CTM', 100, 140, 180],
    ['marrakech', 'agadir', 'bus', 'Supratours, CTM', 110, 150, 210],
    ['marrakech', 'ouarzazate', 'bus', 'Supratours, CTM', 90, 135, 270],
    ['marrakech', 'merzouga', 'bus', 'Supratours', 200, 260, 720],
    ['marrakech', 'casablanca', 'bus', 'CTM', 95, 150, 225],
    ['ouarzazate', 'merzouga', 'bus', 'Supratours', 150, 180, 450],
    ['fes', 'merzouga', 'bus', 'Supratours', 190, 270, 600],
    ['fes', 'chefchaouen', 'bus', 'CTM', 75, 150, 255],
    ['fes', 'casablanca', 'bus', 'CTM', 100, 170, 290],
    ['tangier', 'chefchaouen', 'bus', 'CTM', 45, 80, 165],
    ['agadir', 'essaouira', 'bus', 'Supratours, CTM', 80, 100, 180],
    ['agadir', 'casablanca', 'bus', 'CTM', 180, 250, 300],
    ['marrakech', 'essaouira', 'taxi', '', 70, 150, 150],
    ['marrakech', 'agadir', 'taxi', '', 80, 200, 180],
    ['marrakech', 'ouarzazate', 'taxi', '', 80, 100, 225],
    ['fes', 'casablanca', 'taxi', '', 150, 180, 240],
    ['fes', 'meknes', 'taxi', '', 25, 35, 60],
    ['tangier', 'chefchaouen', 'taxi', '', 80, 100, 150],
];
const ALIAS = { fez: 'fes', tanger: 'tangier', tangiers: 'tangier', marrakesh: 'marrakech', mogador: 'essaouira' };
const cityKey = (name) => {
    const plain = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    return ALIAS[plain] ?? plain;
};
/** The trains, buses and shared taxis that link two cities without a change we know nothing about. */
export function faresBetween(from, to) {
    const [a, b] = [cityKey(from), cityKey(to)];
    return FARES.flatMap(([one, other, mode, operator, lowMad, highMad, minutes]) => (one === a && other === b) || (one === b && other === a) ? [{ mode, operator, lowMad, highMad, minutes }] : []);
}
export const fareOf = (journey) => faresBetween(journey.from, journey.to).find((one) => one.mode === journey.mode) ?? null;
export const carDaysSchema = z.object({ from: z.number().int().min(0).max(60), to: z.number().int().min(1).max(60) }).refine((value) => value.to > value.from, 'A car is rented for at least one day.');
/** The days he has the car: all of the trip unless he said otherwise. */
export function carPeriod(nights, days) {
    const whole = { from: 0, to: Math.max(1, nights) };
    if (!days)
        return whole;
    const to = Math.min(days.to, whole.to);
    return days.from < to ? { from: days.from, to } : whole;
}
/** The same rental on a longer or shorter trip: one that ran to the last day still does. */
export function stretchCarDays(days, before, nights) {
    if (!days)
        return null;
    const next = carPeriod(nights, { from: days.from, to: days.to >= before ? nights : days.to });
    return next.from === 0 && next.to === nights ? null : next;
}
/** From here on the road from or to the airport is a journey he chooses, not a transfer. In a straight line. */
const FAR_KM = 60;
export function farEnds(airport, home, first, last) {
    if (!airport || !home)
        return null;
    const far = (airport, spot) => spot !== null && distanceKm(airport.lat, airport.lon, spot.lat, spot.lon) > FAR_KM;
    return { city: airport.city, home: home.city, first: far(airport, first), last: far(home, last) };
}
/** The day of a journey: when he reaches the next city, or the first or last day for the road from and to the airport. */
export function journeyDay(legs, nights, { from, to }) {
    const next = legs.find((leg, i) => i > 0 && leg.city === to && legs[i - 1].city === from);
    // Not between two cities of the trip: the road home from the last one, or the road in to the first.
    return next ? next.from : from === legs[legs.length - 1].city ? nights : 0;
}
/** What he can take on a journey: only what exists, and his own car only on the days he has it. */
export function journeyOptions(trip, journey) {
    const car = carPeriod(trip.nights, trip.carDays);
    const drives = trip.transportMode === 'rental' && journey.day >= car.from && journey.day <= car.to;
    return [...(drives ? ['rental'] : []), 'driver', ...faresBetween(journey.from, journey.to).map((one) => one.mode), 'own'];
}
/** Every journey of the trip with how he makes it: as he chose, or what goes with how he gets around. */
export function tripJourneys(trip, far = null) {
    const legs = tripLegs(trip);
    const roads = legs.slice(1).map((leg, i) => ({ day: leg.from, from: legs[i].city, to: leg.city }));
    if (far?.first && far.city !== legs[0].city)
        roads.unshift({ day: 0, from: far.city, to: legs[0].city });
    const end = legs[legs.length - 1].city;
    if (far?.last && far.home !== end)
        roads.push({ day: trip.nights, from: end, to: far.home });
    return roads.map((road) => {
        const options = journeyOptions(trip, road);
        const wanted = trip.journeys?.find((one) => one.from === road.from && one.to === road.to)?.mode;
        const usual = options[0] === 'rental' ? 'rental' : trip.transportMode === 'driver' ? 'driver' : (options.find(isPublicMode) ?? (trip.transportMode === 'rental' ? 'driver' : 'own'));
        return { ...road, mode: wanted && options.includes(wanted) ? wanted : usual };
    });
}
/** Where he picks the car up: on a day he travels, the city he leaves when he drives that road, otherwise the one he reaches. */
export function carCity(trip, far = null) {
    const legs = tripLegs(trip);
    const { from } = carPeriod(trip.nights, trip.carDays);
    const road = from > 0 ? tripJourneys(trip, far).find((one) => one.day === from) : undefined;
    return road?.mode === 'rental' ? road.from : legOn(legs, from).city;
}
/** Whether a journey leaves no time for anything else that day. `km` is the road, when nobody published how long it takes. */
export const fillsDay = (journey, km) => {
    const fare = fareOf(journey);
    return fare ? fare.minutes >= 240 : (km ?? 0) > 250;
};
/** What the tickets of a trip cost his whole group, in dirhams. Null without any. */
export function ticketsMad(journeys, people) {
    const fares = journeys.flatMap((one) => fareOf(one) ?? []);
    return fares.length === 0 ? null : { low: fares.reduce((sum, one) => sum + one.lowMad, 0) * people, high: fares.reduce((sum, one) => sum + one.highMad, 0) * people };
}
