import { z } from 'zod';
import type { RentalStatus } from '../modules.js';
import type { ItemStatus, PlanStatus, ServiceType } from '../types.js';
import type { PartnerBlockDto, ReviewDto } from './ops.js';
/** What an admin can do to one booking. Accept and decline are said for the partner, after a phone call for instance. */
export declare const bookingActionSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    action: z.ZodLiteral<"send">;
}, z.core.$strip>, z.ZodObject<{
    action: z.ZodLiteral<"remind">;
}, z.core.$strip>, z.ZodObject<{
    action: z.ZodLiteral<"replace">;
}, z.core.$strip>, z.ZodObject<{
    action: z.ZodLiteral<"accept">;
    priceCents: z.ZodNumber;
}, z.core.$strip>, z.ZodObject<{
    action: z.ZodLiteral<"decline">;
    reason: z.ZodString;
}, z.core.$strip>], "action">;
export type BookingAction = z.infer<typeof bookingActionSchema>;
export declare const adminServiceSchema: z.ZodObject<{
    type: z.ZodEnum<{
        stay: "stay";
        activity: "activity";
        transport: "transport";
    }>;
    title: z.ZodString;
    city: z.ZodString;
    description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    priceCents: z.ZodNumber;
    currency: z.ZodDefault<z.ZodEnum<{
        EUR: "EUR";
        MAD: "MAD";
        USD: "USD";
        GBP: "GBP";
        CHF: "CHF";
        CAD: "CAD";
        AED: "AED";
        SAR: "SAR";
    }>>;
    unit: z.ZodEnum<{
        day: "day";
        night: "night";
        person: "person";
        group: "group";
        trip: "trip";
    }>;
    capacity: z.ZodNumber;
    minNights: z.ZodDefault<z.ZodNumber>;
    season: z.ZodDefault<z.ZodEnum<{
        low: "low";
        high: "high";
        all: "all";
    }>>;
    active: z.ZodDefault<z.ZodBoolean>;
    location: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    lat: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    lon: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    interests: z.ZodOptional<z.ZodArray<z.ZodString>>;
    stayKind: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        riad: "riad";
        hotel: "hotel";
        villa: "villa";
    }>>>;
    level: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        essential: "essential";
        comfort: "comfort";
        vip: "vip";
    }>>>;
    details: z.ZodOptional<z.ZodNullable<z.ZodObject<{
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
    }, z.core.$strip>>>;
    imageUrl: z.ZodOptional<z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodString]>>>;
    partnerId: z.ZodString;
}, z.core.$strip>;
export type AdminBookingDto = {
    id: string;
    planId: string;
    status: ItemStatus;
    planStatus: PlanStatus;
    serviceId: string;
    title: string;
    type: ServiceType;
    unit: string;
    quantity: number;
    /** The day it is used, YYYY-MM-DD. */
    day: string;
    proposedTotalCents: number | null;
    confirmedPriceCents: number | null;
    offeredPriceCents: number | null;
    /** The other day and the other offer he proposes with it, when they change. */
    offeredDay: string | null;
    offeredTitle: string | null;
    offerNote: string | null;
    declineReason: string | null;
    sentAt: string | null;
    answeredAt: string | null;
    partnerId: string;
    partnerName: string;
    partnerWhatsapp: string;
    travellerName: string;
    travellerWhatsapp: string | null;
    city: string;
    startDate: string;
    nights: number;
    people: number;
};
export type AdminActivityDto = {
    id: string;
    /** `trip`: a step of a trip. `admin`: something an admin did here. */
    source: 'trip' | 'admin';
    /** The name of the step, or "PATCH /partners/:id". */
    type: string;
    who: string;
    /** What it was about: a traveller, a company, an account. */
    about: string | null;
    planId: string | null;
    at: string;
};
export type AdminDeskDto = {
    todo: {
        partners: number;
        toSend: number;
        waiting: number;
        late: number;
        offers: number;
        unanswered: number;
        failed: number;
        queued: number;
    };
    whatsapp: 'disconnected' | 'connecting' | 'qr_ready' | 'connected' | 'error';
    requests7: number;
    requestsBefore: number;
    /** Twelve months, this one last. Money counts in the month the partner said yes. */
    months: {
        month: string;
        requests: number;
        confirmedCents: number;
    }[];
    states: Record<ItemStatus | 'offered', number>;
    arrivals: {
        planId: string;
        travellerName: string;
        city: string;
        startDate: string;
        nights: number;
        people: number;
        status: PlanStatus;
    }[];
    activity: AdminActivityDto[];
};
export type AdminThreadDto = {
    planId: string;
    travellerName: string;
    city: string;
    startDate: string;
    lastBody: string;
    lastAuthor: 'traveller' | 'admin';
    lastAt: string;
    count: number;
};
export type AdminRentalDto = {
    id: string;
    partnerId: string;
    partnerName: string;
    city: string;
    car: string;
    clientName: string;
    clientPhone: string | null;
    startAt: string;
    endAt: string;
    status: RentalStatus;
    totalCents: number;
    depositCents: number;
    depositBack: boolean;
};
export type AdminFinanceDto = {
    year: number;
    years: number[];
    feeRate: number;
    months: {
        month: string;
        bookings: number;
        confirmedCents: number;
        feeCents: number;
    }[];
    partners: {
        partnerId: string;
        name: string;
        type: ServiceType;
        city: string;
        bookings: number;
        confirmedCents: number;
        feeCents: number;
    }[];
};
export type AdminQueueDto = {
    id: string;
    toNumber: string;
    message: string;
    kind: 'test' | 'partner' | 'client';
    status: 'pending' | 'sending' | 'sent' | 'failed';
    attempts: number;
    notBefore: string;
    error: string | null;
    planId: string | null;
    partnerName: string | null;
    createdAt: string;
    sentAt: string | null;
};
export type AdminPartnerFileDto = {
    account: {
        id: string;
        email: string;
        active: boolean;
        lastLoginAt: string | null;
    } | null;
    bookings: AdminBookingDto[];
    blocks: PartnerBlockDto[];
    reviews: ReviewDto[];
    /** Average time he takes to answer, null before his first answer. */
    answerHours: number | null;
};
export type AdminSystemDto = {
    startedAt: string;
    node: string;
    databaseMs: number;
    websiteUrl: string;
    /** False while links in WhatsApp messages only open on this computer or network. */
    websitePublic: boolean;
    whatsapp: AdminDeskDto['whatsapp'];
    whatsappNumber: string | null;
    queue: {
        pending: number;
        failed: number;
        sentToday: number;
    };
    placesKey: boolean;
    counts: Record<'travellers' | 'partners' | 'admins' | 'businesses' | 'services' | 'trips' | 'bookings' | 'reviews' | 'sessions', number>;
};
