/**
 * Morocco's international airports (IATA code, city served, coordinates). The live list is the
 * airports table, edited in the admin; this one fills it and stands in when it cannot be read.
 */
export type Airport = {
    code: string;
    name: string;
    city: string;
    lat: number;
    lon: number;
};
export declare const AIRPORTS: Airport[];
/** Offered to a traveller until the admin says otherwise: the ones most flights land at. */
export declare const DEFAULT_AIRPORTS: Airport[];
/** Great-circle distance in km. */
export declare function distanceKm(aLat: number, aLon: number, bLat: number, bLon: number): number;
/** The airports of one city; when it has none, only the closest one. */
export declare function airportsForCity(name: string, lat: number, lon: number, list?: Airport[]): {
    inCity: boolean;
    airports: (Airport & {
        km: number;
    })[];
};
/**
 * Whether a city is reached from this airport: one of its own, or the closest one when it has none.
 * A traveller may land anywhere, but only these airports are covered by the city's transfers.
 */
export declare function airportServes(code: string, city: string, lat: number, lon: number, list?: Airport[]): boolean;
/** Airports ordered by distance from a point (road time is roughly 1 min per km here). */
export declare function airportsByDistance(lat: number, lon: number, list?: Airport[]): Array<Airport & {
    km: number;
}>;
