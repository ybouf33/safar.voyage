export declare const ONCF_SITE = "https://www.oncf-voyages.ma";
export declare const stationOf: (city: string) => string | null;
/** ONCF's own page with the two stations and the day filled in: he buys his ticket there. Noon, so no time zone moves the day. */
export declare function oncfBookUrl(fromCity: string, toCity: string, date: string): string | null;
