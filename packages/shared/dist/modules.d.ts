import { z } from 'zod';
import type { ServiceType } from './types.js';
/**
 * Every partner runs one kind of business. It is chosen once, in the form on the landing page, and
 * decides which module of the partner dashboard he works with: what he sells, how it is priced,
 * what he asks from a traveller and what his home page watches over.
 */
export declare const PARTNER_KINDS: {
    readonly stay: readonly ["riad", "hotel", "villa"];
    readonly transport: readonly ["driver", "rental"];
    readonly activity: readonly ["guide", "company", "chef"];
};
export type PartnerKind = (typeof PARTNER_KINDS)[ServiceType][number];
export declare const ALL_PARTNER_KINDS: readonly ["riad", "hotel", "villa", "driver", "rental", "guide", "company", "chef"];
export declare const kindFits: (type: ServiceType, kind: PartnerKind) => boolean;
export type PartnerModule = 'stay' | 'driver' | 'rental' | 'activity';
export declare const moduleOf: (partner: {
    type: ServiceType;
    kind?: PartnerKind | null;
}) => PartnerModule;
/** What a traveller must bring. The partner decides; nothing here is presented as the law. */
export declare const DOCUMENTS: readonly ["passport", "id_card", "marriage_certificate", "driving_licence", "international_licence", "credit_card", "medical_certificate", "travel_insurance"];
export type DocumentKind = (typeof DOCUMENTS)[number];
export declare const HOUSE_RULES: readonly ["no_smoking", "no_parties", "no_pets", "quiet_hours", "no_visitors", "children_welcome"];
export declare const AMENITIES: readonly ["wifi", "breakfast", "pool", "air_conditioning", "heating", "parking", "hammam", "terrace", "kitchen", "restaurant", "washing_machine", "step_free", "garden", "barbecue", "fireplace", "tv", "spa", "gym", "lift", "sea_view"];
export declare const SPOKEN: readonly ["ar", "fr", "en", "es", "de", "it"];
export declare const GEARBOXES: readonly ["manual", "automatic"];
export declare const FUELS: readonly ["diesel", "petrol", "hybrid", "electric"];
export declare const FUEL_POLICIES: readonly ["full_full", "same_level"];
export declare const PICKUPS: readonly ["agency", "airport", "stay"];
export declare const TRANSPORT_MODES: readonly ["driver", "rental", "none"];
export type TransportMode = (typeof TRANSPORT_MODES)[number];
export declare const tariffSchema: z.ZodObject<{
    baseCents: z.ZodNumber;
    perKmCents: z.ZodNumber;
    minimumCents: z.ZodNumber;
    freeWaitMinutes: z.ZodNumber;
    waitHourCents: z.ZodNumber;
    nightPercent: z.ZodNumber;
    nightFrom: z.ZodString;
    nightUntil: z.ZodString;
    returnPercent: z.ZodNumber;
    dayCents: z.ZodNumber;
    dayKm: z.ZodNumber;
}, z.core.$strip>;
export type Tariff = z.infer<typeof tariffSchema>;
export declare const NEW_TARIFF: Tariff;
export declare const vehicleSchema: z.ZodObject<{
    make: z.ZodString;
    model: z.ZodString;
    year: z.ZodNumber;
    plate: z.ZodString;
    seats: z.ZodNumber;
    bags: z.ZodNumber;
    level: z.ZodEnum<{
        essential: "essential";
        comfort: "comfort";
        vip: "vip";
    }>;
    ac: z.ZodBoolean;
    onboard: z.ZodArray<z.ZodEnum<{
        wifi: "wifi";
        water: "water";
        charger: "charger";
        child_seat: "child_seat";
        screen: "screen";
        microphone: "microphone";
        fridge: "fridge";
        wheelchair: "wheelchair";
    }>>;
}, z.core.$strip>;
export type Vehicle = z.infer<typeof vehicleSchema>;
export declare const partnerDetailsSchema: z.ZodObject<{
    documents: z.ZodOptional<z.ZodArray<z.ZodEnum<{
        passport: "passport";
        id_card: "id_card";
        marriage_certificate: "marriage_certificate";
        driving_licence: "driving_licence";
        international_licence: "international_licence";
        credit_card: "credit_card";
        medical_certificate: "medical_certificate";
        travel_insurance: "travel_insurance";
    }>>>;
    languages: z.ZodOptional<z.ZodArray<z.ZodEnum<{
        ar: "ar";
        fr: "fr";
        en: "en";
        es: "es";
        de: "de";
        it: "it";
    }>>>;
    cancelHours: z.ZodOptional<z.ZodNumber>;
    licence: z.ZodOptional<z.ZodString>;
    address: z.ZodOptional<z.ZodString>;
    fromCents: z.ZodOptional<z.ZodNumber>;
    checkIn: z.ZodOptional<z.ZodString>;
    checkInUntil: z.ZodOptional<z.ZodString>;
    checkOut: z.ZodOptional<z.ZodString>;
    rules: z.ZodOptional<z.ZodArray<z.ZodEnum<{
        no_smoking: "no_smoking";
        no_parties: "no_parties";
        no_pets: "no_pets";
        quiet_hours: "quiet_hours";
        no_visitors: "no_visitors";
        children_welcome: "children_welcome";
    }>>>;
    moreRules: z.ZodOptional<z.ZodString>;
    amenities: z.ZodOptional<z.ZodArray<z.ZodEnum<{
        wifi: "wifi";
        breakfast: "breakfast";
        pool: "pool";
        air_conditioning: "air_conditioning";
        heating: "heating";
        parking: "parking";
        hammam: "hammam";
        terrace: "terrace";
        kitchen: "kitchen";
        restaurant: "restaurant";
        washing_machine: "washing_machine";
        step_free: "step_free";
        garden: "garden";
        barbecue: "barbecue";
        fireplace: "fireplace";
        tv: "tv";
        spa: "spa";
        gym: "gym";
        lift: "lift";
        sea_view: "sea_view";
    }>>>;
    touristTaxCents: z.ZodOptional<z.ZodNumber>;
    roomCount: z.ZodOptional<z.ZodNumber>;
    tariff: z.ZodOptional<z.ZodObject<{
        baseCents: z.ZodNumber;
        perKmCents: z.ZodNumber;
        minimumCents: z.ZodNumber;
        freeWaitMinutes: z.ZodNumber;
        waitHourCents: z.ZodNumber;
        nightPercent: z.ZodNumber;
        nightFrom: z.ZodString;
        nightUntil: z.ZodString;
        returnPercent: z.ZodNumber;
        dayCents: z.ZodNumber;
        dayKm: z.ZodNumber;
    }, z.core.$strip>>;
    vehicle: z.ZodOptional<z.ZodObject<{
        make: z.ZodOptional<z.ZodString>;
        model: z.ZodOptional<z.ZodString>;
        year: z.ZodOptional<z.ZodNumber>;
        plate: z.ZodOptional<z.ZodString>;
        seats: z.ZodOptional<z.ZodNumber>;
        bags: z.ZodOptional<z.ZodNumber>;
        level: z.ZodOptional<z.ZodEnum<{
            essential: "essential";
            comfort: "comfort";
            vip: "vip";
        }>>;
        ac: z.ZodOptional<z.ZodBoolean>;
        onboard: z.ZodOptional<z.ZodArray<z.ZodEnum<{
            wifi: "wifi";
            water: "water";
            charger: "charger";
            child_seat: "child_seat";
            screen: "screen";
            microphone: "microphone";
            fridge: "fridge";
            wheelchair: "wheelchair";
        }>>>;
    }, z.core.$strip>>;
    fleetCount: z.ZodOptional<z.ZodNumber>;
    minAge: z.ZodOptional<z.ZodNumber>;
    licenceYears: z.ZodOptional<z.ZodNumber>;
    openFrom: z.ZodOptional<z.ZodString>;
    openUntil: z.ZodOptional<z.ZodString>;
    pickups: z.ZodOptional<z.ZodArray<z.ZodEnum<{
        stay: "stay";
        agency: "agency";
        airport: "airport";
    }>>>;
    deliveryCents: z.ZodOptional<z.ZodNumber>;
    fuelPolicy: z.ZodOptional<z.ZodEnum<{
        full_full: "full_full";
        same_level: "same_level";
    }>>;
    pickupIncluded: z.ZodOptional<z.ZodBoolean>;
    insured: z.ZodOptional<z.ZodBoolean>;
    firstAid: z.ZodOptional<z.ZodBoolean>;
    specialties: z.ZodOptional<z.ZodArray<z.ZodEnum<{
        desert: "desert";
        coach: "coach";
        hammam: "hammam";
        water: "water";
        traditional_riad: "traditional_riad";
        guest_house: "guest_house";
        kasbah: "kasbah";
        classic_hotel: "classic_hotel";
        residence: "residence";
        hostel: "hostel";
        desert_camp: "desert_camp";
        whole_villa: "whole_villa";
        apartment: "apartment";
        country_house: "country_house";
        tourist_car: "tourist_car";
        grand_taxi: "grand_taxi";
        off_road: "off_road";
        minibus: "minibus";
        city_car: "city_car";
        suv: "suv";
        luxury: "luxury";
        van: "van";
        motorbike: "motorbike";
        camper: "camper";
        city_guide: "city_guide";
        nature_guide: "nature_guide";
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
        moroccan: "moroccan";
        mediterranean: "mediterranean";
        french_cuisine: "french_cuisine";
        seafood: "seafood";
        barbecue_grill: "barbecue_grill";
        plant_based: "plant_based";
        pastry: "pastry";
    }>>>;
    intro: z.ZodOptional<z.ZodString>;
    photos: z.ZodOptional<z.ZodArray<z.ZodString>>;
    place: z.ZodOptional<z.ZodNullable<z.ZodObject<{
        lat: z.ZodNumber;
        lon: z.ZodNumber;
    }, z.core.$strip>>>;
    home: z.ZodOptional<z.ZodObject<{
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
    }, z.core.$strip>>;
    extras: z.ZodOptional<z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        name: z.ZodOptional<z.ZodString>;
        cents: z.ZodNumber;
        per: z.ZodEnum<{
            day: "day";
            night: "night";
            person: "person";
            once: "once";
        }>;
    }, z.core.$strip>>>;
    roads: z.ZodOptional<z.ZodArray<z.ZodEnum<{
        desert: "desert";
        city: "city";
        airport: "airport";
        between_cities: "between_cities";
        mountains: "mountains";
    }>>>;
    years: z.ZodOptional<z.ZodNumber>;
    teamSize: z.ZodOptional<z.ZodNumber>;
    papers: z.ZodOptional<z.ZodObject<{
        licenceUntil: z.ZodOptional<z.ZodUnion<readonly [z.ZodLiteral<"">, z.ZodString]>>;
        register: z.ZodOptional<z.ZodString>;
        taxId: z.ZodOptional<z.ZodString>;
        vehiclePermit: z.ZodOptional<z.ZodString>;
        inspectedUntil: z.ZodOptional<z.ZodUnion<readonly [z.ZodLiteral<"">, z.ZodString]>>;
        insurer: z.ZodOptional<z.ZodString>;
        policy: z.ZodOptional<z.ZodString>;
        insuredUntil: z.ZodOptional<z.ZodUnion<readonly [z.ZodLiteral<"">, z.ZodString]>>;
    }, z.core.$strip>>;
    email: z.ZodOptional<z.ZodUnion<readonly [z.ZodLiteral<"">, z.ZodEmail]>>;
    locale: z.ZodOptional<z.ZodEnum<{
        ar: "ar";
        fr: "fr";
        en: "en";
        es: "es";
    }>>;
    setup: z.ZodOptional<z.ZodObject<{
        step: z.ZodNumber;
        done: z.ZodBoolean;
    }, z.core.$strip>>;
    quote: z.ZodOptional<z.ZodNullable<z.ZodObject<{
        currency: z.ZodEnum<{
            EUR: "EUR";
            MAD: "MAD";
            USD: "USD";
            GBP: "GBP";
            CHF: "CHF";
            CAD: "CAD";
            AED: "AED";
            SAR: "SAR";
        }>;
        cents: z.ZodRecord<z.ZodString, z.ZodNumber>;
    }, z.core.$strip>>>;
}, z.core.$strip>;
export type PartnerDetails = z.infer<typeof partnerDetailsSchema>;
/** The part of it a traveller reads before he books: never the papers, the plate or the private numbers. */
export type PartnerTerms = Omit<PartnerDetails, 'licence' | 'fromCents' | 'roomCount' | 'fleetCount' | 'vehicle' | 'papers' | 'email' | 'locale' | 'setup' | 'quote'> & {
    name: string;
    kind: PartnerKind | null;
    vehicle?: Omit<Partial<Vehicle>, 'plate'>;
};
export declare function termsOf(partner: {
    name: string;
    kind: PartnerKind | null;
    details: PartnerDetails | null;
}): PartnerTerms;
/** An approved partner fills in his business before he works with the dashboard. */
export declare const needsSetup: (partner: {
    kind: PartnerKind | null;
    active: boolean;
    details: PartnerDetails | null;
}) => boolean;
export declare const carSchema: z.ZodObject<{
    make: z.ZodString;
    model: z.ZodString;
    year: z.ZodNumber;
    plate: z.ZodString;
    gearbox: z.ZodEnum<{
        manual: "manual";
        automatic: "automatic";
    }>;
    fuel: z.ZodEnum<{
        diesel: "diesel";
        petrol: "petrol";
        hybrid: "hybrid";
        electric: "electric";
    }>;
    doors: z.ZodNumber;
    bags: z.ZodNumber;
    ac: z.ZodBoolean;
    kmPerDay: z.ZodNumber;
    extraKmCents: z.ZodNumber;
    depositCents: z.ZodNumber;
    weekPercent: z.ZodNumber;
    group: z.ZodOptional<z.ZodEnum<{
        city_car: "city_car";
        suv: "suv";
        luxury: "luxury";
        van: "van";
        motorbike: "motorbike";
        camper: "camper";
    }>>;
    features: z.ZodOptional<z.ZodArray<z.ZodEnum<{
        gps: "gps";
        bluetooth: "bluetooth";
        camera: "camera";
        cruise: "cruise";
        four_wheel: "four_wheel";
        sunroof: "sunroof";
        roof_rack: "roof_rack";
        helmets: "helmets";
    }>>>;
}, z.core.$strip>;
export type Car = z.infer<typeof carSchema>;
declare const townSchema: z.ZodObject<{
    name: z.ZodString;
    lat: z.ZodNumber;
    lon: z.ZodNumber;
}, z.core.$strip>;
export type Town = z.infer<typeof townSchema>;
export declare const serviceDetailsSchema: z.ZodObject<{
    photos: z.ZodOptional<z.ZodArray<z.ZodString>>;
    rooms: z.ZodOptional<z.ZodNumber>;
    beds: z.ZodOptional<z.ZodNumber>;
    sleeps: z.ZodOptional<z.ZodObject<{
        double: z.ZodOptional<z.ZodNumber>;
        single: z.ZodOptional<z.ZodNumber>;
        sofa: z.ZodOptional<z.ZodNumber>;
        bunk: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strip>>;
    areaM2: z.ZodOptional<z.ZodNumber>;
    features: z.ZodOptional<z.ZodArray<z.ZodEnum<{
        air_conditioning: "air_conditioning";
        heating: "heating";
        tv: "tv";
        private_bathroom: "private_bathroom";
        balcony: "balcony";
        patio_view: "patio_view";
        safe: "safe";
        minibar: "minibar";
        kettle: "kettle";
        desk: "desk";
    }>>>;
    baths: z.ZodOptional<z.ZodNumber>;
    weekendCents: z.ZodOptional<z.ZodNumber>;
    highCents: z.ZodOptional<z.ZodNumber>;
    nightPrices: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodNumber>>;
    car: z.ZodOptional<z.ZodObject<{
        make: z.ZodString;
        model: z.ZodString;
        year: z.ZodNumber;
        plate: z.ZodString;
        gearbox: z.ZodEnum<{
            manual: "manual";
            automatic: "automatic";
        }>;
        fuel: z.ZodEnum<{
            diesel: "diesel";
            petrol: "petrol";
            hybrid: "hybrid";
            electric: "electric";
        }>;
        doors: z.ZodNumber;
        bags: z.ZodNumber;
        ac: z.ZodBoolean;
        kmPerDay: z.ZodNumber;
        extraKmCents: z.ZodNumber;
        depositCents: z.ZodNumber;
        weekPercent: z.ZodNumber;
        group: z.ZodOptional<z.ZodEnum<{
            city_car: "city_car";
            suv: "suv";
            luxury: "luxury";
            van: "van";
            motorbike: "motorbike";
            camper: "camper";
        }>>;
        features: z.ZodOptional<z.ZodArray<z.ZodEnum<{
            gps: "gps";
            bluetooth: "bluetooth";
            camera: "camera";
            cruise: "cruise";
            four_wheel: "four_wheel";
            sunroof: "sunroof";
            roof_rack: "roof_rack";
            helmets: "helmets";
        }>>>;
    }, z.core.$strip>>;
    ride: z.ZodOptional<z.ZodEnum<{
        day: "day";
        fare: "fare";
    }>>;
    route: z.ZodOptional<z.ZodObject<{
        from: z.ZodObject<{
            name: z.ZodString;
            lat: z.ZodNumber;
            lon: z.ZodNumber;
        }, z.core.$strip>;
        to: z.ZodObject<{
            name: z.ZodString;
            lat: z.ZodNumber;
            lon: z.ZodNumber;
        }, z.core.$strip>;
    }, z.core.$strip>>;
    outing: z.ZodOptional<z.ZodObject<{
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
    }, z.core.$strip>>;
    excludes: z.ZodOptional<z.ZodString>;
    minutes: z.ZodOptional<z.ZodNumber>;
    slots: z.ZodOptional<z.ZodArray<z.ZodString>>;
    weekdays: z.ZodOptional<z.ZodArray<z.ZodNumber>>;
    minPeople: z.ZodOptional<z.ZodNumber>;
    minAge: z.ZodOptional<z.ZodNumber>;
    languages: z.ZodOptional<z.ZodArray<z.ZodEnum<{
        ar: "ar";
        fr: "fr";
        en: "en";
        es: "es";
        de: "de";
        it: "it";
    }>>>;
    includes: z.ZodOptional<z.ZodString>;
    bring: z.ZodOptional<z.ZodString>;
    meeting: z.ZodOptional<z.ZodString>;
    cutoffHours: z.ZodOptional<z.ZodNumber>;
    guide: z.ZodOptional<z.ZodString>;
    private: z.ZodOptional<z.ZodBoolean>;
    menu: z.ZodOptional<z.ZodString>;
    house: z.ZodOptional<z.ZodBoolean>;
    quote: z.ZodOptional<z.ZodNullable<z.ZodObject<{
        currency: z.ZodEnum<{
            EUR: "EUR";
            MAD: "MAD";
            USD: "USD";
            GBP: "GBP";
            CHF: "CHF";
            CAD: "CAD";
            AED: "AED";
            SAR: "SAR";
        }>;
        cents: z.ZodRecord<z.ZodString, z.ZodNumber>;
    }, z.core.$strip>>>;
}, z.core.$strip>;
export type ServiceDetails = z.infer<typeof serviceDetailsSchema>;
/** June to September, as everywhere in the catalogue. */
export declare function isHighSeason(date: string): boolean;
export declare const weekdayOf: (day: string) => number;
type Offer = {
    priceCents: number | null;
    details?: ServiceDetails | null;
};
/** One night: its own price, or the highest of the usual, weekend (Friday, Saturday) and high season ones. */
export declare function nightCents({ priceCents, details }: Offer, day: string): number;
export declare function nightsCents(offer: Offer, startDate: string, nights: number): number;
/** One day of a rental, with the reduction of a long one. */
export declare const carDayCents: ({ priceCents, details }: Offer, days: number) => number;
export declare function isNightRide(tariff: Tariff, at: string | null | undefined): boolean;
/** The price of a road: start and kilometres, the way back, the night, the waiting, never under the minimum. */
export declare function rideCents(tariff: Tariff, km: number, options?: {
    at?: string | null;
    back?: boolean;
    waitMinutes?: number;
}): number;
export declare const RENTAL_STATUSES: readonly ["booked", "out", "back", "cancelled"];
export type RentalStatus = (typeof RENTAL_STATUSES)[number];
export declare const rentalInputSchema: z.ZodObject<{
    serviceId: z.ZodString;
    clientName: z.ZodString;
    clientPhone: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    licenceNo: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    startAt: z.ZodString;
    endAt: z.ZodString;
    totalCents: z.ZodNumber;
    depositCents: z.ZodDefault<z.ZodNumber>;
    note: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export declare const rentalUpdateSchema: z.ZodObject<{
    status: z.ZodOptional<z.ZodEnum<{
        out: "out";
        booked: "booked";
        cancelled: "cancelled";
        back: "back";
    }>>;
    clientName: z.ZodOptional<z.ZodString>;
    clientPhone: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    licenceNo: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    startAt: z.ZodOptional<z.ZodString>;
    endAt: z.ZodOptional<z.ZodString>;
    totalCents: z.ZodOptional<z.ZodNumber>;
    depositCents: z.ZodOptional<z.ZodNumber>;
    depositBack: z.ZodOptional<z.ZodBoolean>;
    kmOut: z.ZodOptional<z.ZodNumber>;
    kmBack: z.ZodOptional<z.ZodNumber>;
    fuelOut: z.ZodOptional<z.ZodNumber>;
    fuelBack: z.ZodOptional<z.ZodNumber>;
    note: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export type RentalInput = z.infer<typeof rentalInputSchema>;
export type RentalUpdate = z.infer<typeof rentalUpdateSchema>;
export type RentalDto = {
    id: string;
    serviceId: string;
    /** Set when the rental comes from a Safar trip. */
    planItemId: string | null;
    clientName: string;
    clientPhone: string | null;
    licenceNo: string | null;
    startAt: string;
    endAt: string;
    status: RentalStatus;
    totalCents: number;
    depositCents: number;
    depositBack: boolean;
    kmOut: number | null;
    kmBack: number | null;
    fuelOut: number | null;
    fuelBack: number | null;
    note: string | null;
};
export declare const rentalDays: (startAt: string, endAt: string) => number;
/** What the kilometres over the allowance cost at the return. */
export declare function extraKmCents(car: Car | undefined, rental: Pick<RentalDto, 'startAt' | 'endAt' | 'kmOut' | 'kmBack'>): number;
export {};
