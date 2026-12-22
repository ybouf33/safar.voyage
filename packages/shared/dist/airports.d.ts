/** Morocco's international airports (IATA code, city served, coordinates). */
export type Airport = {
    code: string;
    name: string;
    city: string;
    lat: number;
    lon: number;
};
export declare const AIRPORTS: Airport[];
/** Great-circle distance in km. */
export declare function distanceKm(aLat: number, aLon: number, bLat: number, bLon: number): number;
/** The airports of one city; when it has none, only the closest one. */
export declare function airportsForCity(name: string, lat: number, lon: number): {
    inCity: boolean;
    airports: (Airport & {
        km: number;
    })[];
};
/**
 * Whether a city is reached from this airport: one of its own, or the closest one when it has none.
 * A traveller may land anywhere, but only these airports are covered by the city's transfers.
 */
export declare function airportServes(code: string, city: string, lat: number, lon: number): boolean;
/** Airports ordered by distance from a point (road time is roughly 1 min per km here). */
export declare function airportsByDistance(lat: number, lon: number): Array<Airport & {
    km: number;
}>;
