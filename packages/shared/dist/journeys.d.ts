import { z } from 'zod';
import { type TripLeg } from './legs.js';
/**
 * How he gets from one city of his trip to the next. A private driver is a partner's service and is
 * priced in the plan; a rental car is his own; trains, buses and shared taxis are tickets he buys
 * himself, shown with their published fares and never part of a partner's total.
 */
export declare const JOURNEY_MODES: readonly ["driver", "rental", "train", "bus", "taxi", "own"];
export type JourneyMode = (typeof JOURNEY_MODES)[number];
export declare const PUBLIC_MODES: readonly ["train", "bus", "taxi"];
export type PublicMode = (typeof PUBLIC_MODES)[number];
export declare const isPublicMode: (mode: JourneyMode) => mode is PublicMode;
export declare const journeyChoiceSchema: z.ZodObject<{
    from: z.ZodString;
    to: z.ZodString;
    mode: z.ZodEnum<{
        driver: "driver";
        rental: "rental";
        train: "train";
        bus: "bus";
        taxi: "taxi";
        own: "own";
    }>;
}, z.core.$strip>;
export type JourneyChoice = z.infer<typeof journeyChoiceSchema>;
/** One journey of a trip, on its day. */
export type Journey = JourneyChoice & {
    day: number;
};
export type PublicFare = {
    mode: PublicMode;
    /** Who runs it. */
    operator: string;
    /** One seat one way, in whole dirhams: from the lowest to the highest published fare. */
    lowMad: number;
    highMad: number;
    minutes: number;
};
/** When the fares below were last compared with what is published. */
export declare const FARES_CHECKED = "2027-01-01";
/** The trains, buses and shared taxis that link two cities without a change we know nothing about. */
export declare function faresBetween(from: string, to: string): PublicFare[];
export declare const fareOf: (journey: JourneyChoice) => PublicFare | null;
/** Pick-up and return, as days of the trip. */
export type CarDays = {
    from: number;
    to: number;
};
export declare const carDaysSchema: z.ZodObject<{
    from: z.ZodNumber;
    to: z.ZodNumber;
}, z.core.$strip>;
/** The days he has the car: all of the trip unless he said otherwise. */
export declare function carPeriod(nights: number, days?: CarDays | null): CarDays;
/** The same rental on a longer or shorter trip: one that ran to the last day still does. */
export declare function stretchCarDays(days: CarDays | null | undefined, before: number, nights: number): CarDays | null;
type Route = {
    city: string;
    cities?: string[] | null;
    cityNights?: number[] | null;
    nights: number;
};
type Travel = Route & {
    transportMode: string;
    journeys?: JourneyChoice[] | null;
    carDays?: CarDays | null;
};
/** The cities of the airports he lands at and leaves from, and the ends of the trip that are too far from them for a transfer. */
export type FarEnds = {
    city: string;
    home: string;
    first: boolean;
    last: boolean;
} | null;
type Spot = {
    lat: number;
    lon: number;
};
export declare function farEnds(airport: (Spot & {
    city: string;
}) | null, home: (Spot & {
    city: string;
}) | null, first: Spot | null, last: Spot | null): FarEnds;
/** The day of a journey: when he reaches the next city, or the first or last day for the road from and to the airport. */
export declare function journeyDay(legs: TripLeg[], nights: number, { from, to }: Pick<JourneyChoice, 'from' | 'to'>): number;
/** What he can take on a journey: only what exists, and his own car only on the days he has it. */
export declare function journeyOptions(trip: Travel, journey: Pick<Journey, 'from' | 'to' | 'day'>): JourneyMode[];
/** Every journey of the trip with how he makes it: as he chose, or what goes with how he gets around. */
export declare function tripJourneys(trip: Travel, far?: FarEnds): Journey[];
/** Where he picks the car up: on a day he travels, the city he leaves when he drives that road, otherwise the one he reaches. */
export declare function carCity(trip: Travel, far?: FarEnds): string;
/** Whether a journey leaves no time for anything else that day. `km` is the road, when nobody published how long it takes. */
export declare const fillsDay: (journey: JourneyChoice, km: number | null) => boolean;
/** What the tickets of a trip cost his whole group, in dirhams. Null without any. */
export declare function ticketsMad(journeys: JourneyChoice[], people: number): {
    low: number;
    high: number;
} | null;
export {};
