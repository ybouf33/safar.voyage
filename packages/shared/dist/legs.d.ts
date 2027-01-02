/** One city of a trip: the day he gets there, counted from the first day, and how many nights he sleeps there. */
export type TripLeg = {
    city: string;
    from: number;
    nights: number;
};
type Nights = {
    cities?: string[] | null;
    cityNights?: number[] | null;
    nights: number;
};
/**
 * The cities he sleeps in with their nights, in order. A trip without nights per city was planned in its
 * first city from the first day to the last, and is read that way.
 */
export declare function tripLegs(trip: Nights & {
    city: string;
}): TripLeg[];
/** Further than this by road, a place is not seen in a day and back. */
export declare const DAY_TRIP_KM = 230;
/** A day out in another city, back in the evening to the one he sleeps in. */
export type DayTrip = {
    city: string;
    day: number;
    base: string;
};
/**
 * The cities without a night: each is seen in a day from the city before it in the list, on the days
 * between reaching that one and leaving it. One that finds no free day is not visited.
 */
export declare function dayTrips(trip: Nights): DayTrip[];
/** The city he wakes up in tomorrow: on the day he travels, the one he arrives in. */
export declare const legOn: (legs: TripLeg[], day: number) => TripLeg;
/** Where he is on a day: on the day he travels, both the city he leaves and the one he reaches. */
export declare const citiesOn: (legs: TripLeg[], day: number, trips?: DayTrip[]) => string[];
type Spot = {
    lat: number;
    lon: number;
};
/**
 * The order to visit places in: the shortest way from where he lands, through all of them, to where he
 * flies home from. Of two ways as long, such as a round trip, the one that starts closer to the landing.
 */
export declare function routeOrder(stops: Spot[], from: Spot | null, to: Spot | null): number[];
/** The airport he flies home from: where he landed, unless he said otherwise. */
export declare const homeAirport: (trip: {
    arrivalAirport?: string | null;
    departureAirport?: string | null;
}) => string | null;
/** Nights shared out evenly, the first cities taking what is left over. */
export declare function shareNights(nights: number, cities: number): number[];
/** The same cities on a longer or shorter trip: the last city he sleeps in gives or takes, and each keeps a night. Null when they no longer fit. */
export declare function stretchNights(shares: number[], nights: number): number[] | null;
type OwnStays = {
    city: string;
    cities?: string[] | null;
    cityNights?: number[] | null;
    nights: number;
    stayMode: string;
    stayName?: string | null;
    cityBooked?: (string | null)[] | null;
};
/** The place he booked himself in a city: null when Safar finds it, empty when it has no name here. */
export declare function ownStayIn(trip: OwnStays, city: string): string | null;
export {};
