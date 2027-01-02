import { z } from 'zod';
import type { PartnerKind, PartnerModule } from './modules.js';
/** Every sort of outing. */
export declare const OUTINGS: readonly ["city_walk", "day_trip", "quad", "camel", "balloon", "hammam", "cooking", "water", "trek", "bike", "desert", "workshop", "private_chef"];
export type OutingKind = (typeof OUTINGS)[number];
/** What a private chef cooks. */
export declare const CUISINES: readonly ["moroccan", "mediterranean", "french_cuisine", "seafood", "barbecue_grill", "plant_based", "pastry"];
export type Cuisine = (typeof CUISINES)[number];
/** The classes of a rental fleet. */
export declare const CAR_GROUPS: readonly ["city_car", "suv", "luxury", "van", "motorbike", "camper"];
export type CarGroup = (typeof CAR_GROUPS)[number];
/** What a business is exactly, within its kind. */
export declare const SPECIALTIES: {
    readonly riad: readonly ["traditional_riad", "guest_house", "kasbah"];
    readonly hotel: readonly ["classic_hotel", "residence", "hostel", "desert_camp"];
    readonly villa: readonly ["whole_villa", "apartment", "country_house"];
    readonly driver: readonly ["tourist_car", "grand_taxi", "off_road", "minibus", "coach"];
    readonly rental: readonly ["city_car", "suv", "luxury", "van", "motorbike", "camper"];
    readonly guide: readonly ["city_guide", "nature_guide"];
    readonly company: readonly ["city_walk", "day_trip", "quad", "camel", "balloon", "hammam", "cooking", "water", "trek", "bike", "desert", "workshop", "private_chef"];
    readonly chef: readonly ["moroccan", "mediterranean", "french_cuisine", "seafood", "barbecue_grill", "plant_based", "pastry"];
};
export type Specialty = (typeof SPECIALTIES)[PartnerKind][number];
export declare const ALL_SPECIALTIES: [Specialty, ...Specialty[]];
/** A fleet has several classes, a company several activities and a chef several cuisines; anything else is one thing. */
export declare const manySpecialties: (kind: PartnerKind) => kind is "rental" | "company" | "chef";
/** The seats a vehicle of this class usually has, to start with. */
export declare const USUAL_SEATS: Partial<Record<Specialty, number>>;
/** Where the API keeps what a partner uploads: a folder of his own, one name per photo. */
export declare const PARTNER_PHOTO: RegExp;
export declare const partnerPhotoSchema: z.ZodString;
export declare const MAX_PHOTOS = 40;
export declare const MAX_OFFER_PHOTOS = 12;
/** Photos a business needs before travellers see it. */
export declare const MIN_PHOTOS: Record<PartnerModule, number>;
export declare const BEDS: readonly ["double", "single", "sofa", "bunk"];
export type BedKind = (typeof BEDS)[number];
export declare const sleepsSchema: z.ZodObject<{
    double: z.ZodOptional<z.ZodNumber>;
    single: z.ZodOptional<z.ZodNumber>;
    sofa: z.ZodOptional<z.ZodNumber>;
    bunk: z.ZodOptional<z.ZodNumber>;
}, z.core.$strip>;
export type Sleeps = z.infer<typeof sleepsSchema>;
export declare const bedsIn: (sleeps: Sleeps | undefined) => number;
export declare const sleepersIn: (sleeps: Sleeps | undefined) => number;
export declare const STAFF: readonly ["housekeeper", "cook", "concierge", "guard", "reception_24h"];
export declare const homeSchema: z.ZodObject<{
    bedrooms: z.ZodOptional<z.ZodNumber>;
    salons: z.ZodOptional<z.ZodNumber>;
    bathrooms: z.ZodOptional<z.ZodNumber>;
    floors: z.ZodOptional<z.ZodNumber>;
    areaM2: z.ZodOptional<z.ZodNumber>;
    guests: z.ZodOptional<z.ZodNumber>;
    stars: z.ZodOptional<z.ZodNumber>;
    sleeps: z.ZodOptional<z.ZodArray<z.ZodObject<{
        double: z.ZodOptional<z.ZodNumber>;
        single: z.ZodOptional<z.ZodNumber>;
        sofa: z.ZodOptional<z.ZodNumber>;
        bunk: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strip>>>;
    salonSleeps: z.ZodOptional<z.ZodObject<{
        double: z.ZodOptional<z.ZodNumber>;
        single: z.ZodOptional<z.ZodNumber>;
        sofa: z.ZodOptional<z.ZodNumber>;
        bunk: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strip>>;
    staff: z.ZodOptional<z.ZodArray<z.ZodEnum<{
        housekeeper: "housekeeper";
        cook: "cook";
        concierge: "concierge";
        guard: "guard";
        reception_24h: "reception_24h";
    }>>>;
    cleaningCents: z.ZodOptional<z.ZodNumber>;
    depositCents: z.ZodOptional<z.ZodNumber>;
}, z.core.$strip>;
export type Home = z.infer<typeof homeSchema>;
export declare const ROOM_FEATURES: readonly ["private_bathroom", "air_conditioning", "heating", "balcony", "patio_view", "tv", "safe", "minibar", "kettle", "desk"];
export declare const ONBOARD: readonly ["wifi", "water", "charger", "child_seat", "screen", "microphone", "fridge", "wheelchair"];
/** The roads a driver takes. */
export declare const ROADS: readonly ["airport", "city", "between_cities", "mountains", "desert"];
export declare const CAR_FEATURES: readonly ["gps", "bluetooth", "camera", "cruise", "four_wheel", "sunroof", "roof_rack", "helmets"];
export declare const EFFORTS: readonly ["easy", "moderate", "hard"];
export declare const GEAR: readonly ["helmet", "goggles", "gloves", "life_jacket", "wetsuit", "board", "poles", "tent", "apron", "towel", "materials"];
export declare const MEALS: readonly ["tea", "breakfast", "lunch", "dinner"];
export declare const NOT_FOR: readonly ["pregnancy", "back", "heart", "small_children", "reduced_mobility"];
export declare const outingSchema: z.ZodObject<{
    kind: z.ZodOptional<z.ZodEnum<{
        desert: "desert";
        hammam: "hammam";
        water: "water";
        city_walk: "city_walk";
        day_trip: "day_trip";
        quad: "quad";
        camel: "camel";
        balloon: "balloon";
        cooking: "cooking";
        trek: "trek";
        bike: "bike";
        workshop: "workshop";
        private_chef: "private_chef";
    }>>;
    effort: z.ZodOptional<z.ZodEnum<{
        easy: "easy";
        moderate: "moderate";
        hard: "hard";
    }>>;
    distanceKm: z.ZodOptional<z.ZodNumber>;
    ascentM: z.ZodOptional<z.ZodNumber>;
    driverAge: z.ZodOptional<z.ZodNumber>;
    maxKg: z.ZodOptional<z.ZodNumber>;
    minHeightCm: z.ZodOptional<z.ZodNumber>;
    gear: z.ZodOptional<z.ZodArray<z.ZodEnum<{
        helmet: "helmet";
        goggles: "goggles";
        gloves: "gloves";
        life_jacket: "life_jacket";
        wetsuit: "wetsuit";
        board: "board";
        poles: "poles";
        tent: "tent";
        apron: "apron";
        towel: "towel";
        materials: "materials";
    }>>>;
    meals: z.ZodOptional<z.ZodArray<z.ZodEnum<{
        breakfast: "breakfast";
        tea: "tea";
        lunch: "lunch";
        dinner: "dinner";
    }>>>;
    notFor: z.ZodOptional<z.ZodArray<z.ZodEnum<{
        pregnancy: "pregnancy";
        back: "back";
        heart: "heart";
        small_children: "small_children";
        reduced_mobility: "reduced_mobility";
    }>>>;
    cuisines: z.ZodOptional<z.ZodArray<z.ZodEnum<{
        moroccan: "moroccan";
        mediterranean: "mediterranean";
        french_cuisine: "french_cuisine";
        seafood: "seafood";
        barbecue_grill: "barbecue_grill";
        plant_based: "plant_based";
        pastry: "pastry";
    }>>>;
    licence: z.ZodOptional<z.ZodBoolean>;
    swim: z.ZodOptional<z.ZodBoolean>;
    separate: z.ZodOptional<z.ZodBoolean>;
    market: z.ZodOptional<z.ZodBoolean>;
    vegetarian: z.ZodOptional<z.ZodBoolean>;
    keep: z.ZodOptional<z.ZodBoolean>;
    tickets: z.ZodOptional<z.ZodBoolean>;
    overnight: z.ZodOptional<z.ZodBoolean>;
    beginners: z.ZodOptional<z.ZodBoolean>;
    groceries: z.ZodOptional<z.ZodBoolean>;
    cleanup: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strip>;
export type Outing = z.infer<typeof outingSchema>;
type Ask = {
    numbers?: ('distanceKm' | 'ascentM' | 'driverAge' | 'maxKg' | 'minHeightCm')[];
    yes?: ('licence' | 'swim' | 'separate' | 'market' | 'vegetarian' | 'keep' | 'tickets' | 'overnight' | 'beginners' | 'groceries' | 'cleanup')[];
    gear?: (typeof GEAR)[number][];
    effort?: boolean;
    meals?: boolean;
    notFor?: boolean;
    cuisines?: boolean;
};
/** What each sort of outing is asked. A camel ride has a weight limit, a cooking class a market. */
export declare const OUTING_ASKS: Record<OutingKind, Ask>;
export declare const EXTRA_UNITS: readonly ["person", "night", "day", "once"];
export type ExtraUnit = (typeof EXTRA_UNITS)[number];
/** What this sort of business usually offers on top, with the way it is usually counted. */
export declare const EXTRAS: {
    readonly stay: readonly [readonly ["breakfast", "person"], readonly ["lunch", "person"], readonly ["dinner", "person"], readonly ["private_cook", "day"], readonly ["airport_transfer", "once"], readonly ["hammam", "person"], readonly ["massage", "person"], readonly ["laundry", "once"], readonly ["extra_bed", "night"], readonly ["baby_cot", "night"], readonly ["parking", "night"], readonly ["pool_heating", "day"], readonly ["late_check_out", "once"]];
    readonly driver: readonly [readonly ["child_seat", "once"], readonly ["name_sign", "once"], readonly ["extra_stop", "once"], readonly ["extra_luggage", "once"], readonly ["driver_night", "night"]];
    readonly rental: readonly [readonly ["second_driver", "day"], readonly ["full_insurance", "day"], readonly ["gps", "day"], readonly ["child_seat", "day"], readonly ["wifi_router", "day"], readonly ["roof_rack", "day"], readonly ["one_way", "once"], readonly ["night_pickup", "once"]];
    readonly activity: readonly [readonly ["hotel_pickup", "person"], readonly ["private_group", "once"], readonly ["photos", "once"], readonly ["lunch", "person"], readonly ["equipment", "person"], readonly ["travel_insurance", "person"]];
};
export type ExtraId = (typeof EXTRAS)[PartnerModule][number][0];
export declare const extraSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodOptional<z.ZodString>;
    cents: z.ZodNumber;
    per: z.ZodEnum<{
        day: "day";
        night: "night";
        person: "person";
        once: "once";
    }>;
}, z.core.$strip>;
export type Extra = z.infer<typeof extraSchema>;
export declare const papersSchema: z.ZodObject<{
    licenceUntil: z.ZodOptional<z.ZodUnion<readonly [z.ZodLiteral<"">, z.ZodString]>>;
    register: z.ZodOptional<z.ZodString>;
    taxId: z.ZodOptional<z.ZodString>;
    vehiclePermit: z.ZodOptional<z.ZodString>;
    inspectedUntil: z.ZodOptional<z.ZodUnion<readonly [z.ZodLiteral<"">, z.ZodString]>>;
    insurer: z.ZodOptional<z.ZodString>;
    policy: z.ZodOptional<z.ZodString>;
    insuredUntil: z.ZodOptional<z.ZodUnion<readonly [z.ZodLiteral<"">, z.ZodString]>>;
}, z.core.$strip>;
export type Papers = z.infer<typeof papersSchema>;
export declare const PAPERS: Record<PartnerKind, readonly (keyof Papers)[]>;
export declare const SETUP_STEPS: {
    readonly riad: readonly ["photos", "home", "place", "offers", "extras", "rules", "papers"];
    readonly hotel: readonly ["photos", "home", "place", "offers", "extras", "rules", "papers"];
    readonly villa: readonly ["photos", "home", "place", "price", "extras", "rules", "papers"];
    readonly driver: readonly ["photos", "vehicle", "tariff", "extras", "rules", "papers"];
    readonly rental: readonly ["photos", "place", "offers", "extras", "rules", "papers"];
    readonly guide: readonly ["photos", "team", "place", "offers", "extras", "rules", "papers"];
    readonly company: readonly ["photos", "team", "place", "offers", "extras", "rules", "papers"];
    readonly chef: readonly ["photos", "team", "offers", "rules", "papers"];
};
export type SetupStep = (typeof SETUP_STEPS)[PartnerKind][number];
export declare const setupSchema: z.ZodObject<{
    step: z.ZodNumber;
    done: z.ZodBoolean;
}, z.core.$strip>;
export type Setup = z.infer<typeof setupSchema>;
export declare const NEW_SETUP: Setup;
export {};
