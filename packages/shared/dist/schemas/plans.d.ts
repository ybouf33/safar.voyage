import { z } from 'zod';
/** Languages of the WhatsApp messages sent to travellers. */
export declare const tripLocaleSchema: z.ZodEnum<{
    ar: "ar";
    fr: "fr";
    en: "en";
    es: "es";
}>;
export declare const planLocaleSchema: z.ZodObject<{
    locale: z.ZodEnum<{
        ar: "ar";
        fr: "fr";
        en: "en";
        es: "es";
    }>;
}, z.core.$strip>;
/** Airline code and number: "AT 1234", "FR8842". */
export declare const FLIGHT_NUMBER: RegExp;
export declare const createPlanSchema: z.ZodObject<{
    travellerName: z.ZodString;
    travellerContact: z.ZodString;
    whatsapp: z.ZodOptional<z.ZodString>;
    city: z.ZodString;
    cities: z.ZodDefault<z.ZodArray<z.ZodString>>;
    cityNights: z.ZodOptional<z.ZodArray<z.ZodNumber>>;
    cityStays: z.ZodOptional<z.ZodArray<z.ZodNullable<z.ZodString>>>;
    cityBooked: z.ZodOptional<z.ZodArray<z.ZodNullable<z.ZodString>>>;
    startDate: z.ZodString;
    nights: z.ZodNumber;
    people: z.ZodNumber;
    children: z.ZodDefault<z.ZodNumber>;
    activities: z.ZodDefault<z.ZodArray<z.ZodString>>;
    interests: z.ZodDefault<z.ZodArray<z.ZodString>>;
    dayPicks: z.ZodOptional<z.ZodArray<z.ZodObject<{
        day: z.ZodNumber;
        serviceId: z.ZodString;
    }, z.core.$strip>>>;
    pace: z.ZodDefault<z.ZodEnum<{
        relaxed: "relaxed";
        balanced: "balanced";
        full: "full";
    }>>;
    arrivalTime: z.ZodDefault<z.ZodEnum<{
        morning: "morning";
        afternoon: "afternoon";
        evening: "evening";
    }>>;
    arrivalClock: z.ZodOptional<z.ZodString>;
    stayMode: z.ZodDefault<z.ZodEnum<{
        recommend: "recommend";
        booked: "booked";
    }>>;
    stayKind: z.ZodOptional<z.ZodEnum<{
        riad: "riad";
        hotel: "hotel";
        villa: "villa";
    }>>;
    stayServiceId: z.ZodOptional<z.ZodString>;
    stayName: z.ZodOptional<z.ZodString>;
    transportMode: z.ZodDefault<z.ZodEnum<{
        driver: "driver";
        rental: "rental";
        none: "none";
    }>>;
    carServiceId: z.ZodOptional<z.ZodString>;
    carDays: z.ZodOptional<z.ZodObject<{
        from: z.ZodNumber;
        to: z.ZodNumber;
    }, z.core.$strip>>;
    journeys: z.ZodOptional<z.ZodArray<z.ZodObject<{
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
        day: z.ZodOptional<z.ZodNumber>;
        ticket: z.ZodOptional<z.ZodObject<{
            date: z.ZodString;
            departs: z.ZodString;
            arrives: z.ZodString;
            minutes: z.ZodNumber;
            priceMad: z.ZodNumber;
            changes: z.ZodNumber;
            by: z.ZodEnum<{
                train: "train";
                coach: "coach";
                both: "both";
            }>;
            fast: z.ZodOptional<z.ZodBoolean>;
        }, z.core.$strip>>;
    }, z.core.$strip>>>;
    airportRides: z.ZodOptional<z.ZodObject<{
        in: z.ZodOptional<z.ZodEnum<{
            driver: "driver";
            rental: "rental";
            own: "own";
        }>>;
        out: z.ZodOptional<z.ZodEnum<{
            driver: "driver";
            rental: "rental";
            own: "own";
        }>>;
    }, z.core.$strip>>;
    chef: z.ZodOptional<z.ZodObject<{
        evenings: z.ZodEnum<{
            one: "one";
            all: "all";
        }>;
        serviceId: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
    level: z.ZodDefault<z.ZodEnum<{
        essential: "essential";
        comfort: "comfort";
        vip: "vip";
    }>>;
    budgetMode: z.ZodDefault<z.ZodEnum<{
        set: "set";
        auto: "auto";
    }>>;
    budgetCents: z.ZodOptional<z.ZodNumber>;
    arrivalAirport: z.ZodOptional<z.ZodString>;
    departureAirport: z.ZodOptional<z.ZodString>;
    departureClock: z.ZodOptional<z.ZodString>;
    flightNumber: z.ZodOptional<z.ZodString>;
    returnFlightNumber: z.ZodOptional<z.ZodString>;
    childAges: z.ZodDefault<z.ZodArray<z.ZodNumber>>;
    driverAge: z.ZodOptional<z.ZodNumber>;
    notes: z.ZodOptional<z.ZodString>;
    locale: z.ZodDefault<z.ZodEnum<{
        ar: "ar";
        fr: "fr";
        en: "en";
        es: "es";
    }>>;
    previewToken: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
/** Trip choices only, used to show a price per level before any contact details are given. */
export declare const estimatePlanSchema: z.ZodObject<{
    cities: z.ZodDefault<z.ZodArray<z.ZodString>>;
    cityNights: z.ZodOptional<z.ZodArray<z.ZodNumber>>;
    nights: z.ZodNumber;
    city: z.ZodString;
    chef: z.ZodOptional<z.ZodObject<{
        evenings: z.ZodEnum<{
            one: "one";
            all: "all";
        }>;
        serviceId: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
    departureClock: z.ZodOptional<z.ZodString>;
    cityBooked: z.ZodOptional<z.ZodArray<z.ZodNullable<z.ZodString>>>;
    startDate: z.ZodString;
    people: z.ZodNumber;
    activities: z.ZodDefault<z.ZodArray<z.ZodString>>;
    arrivalAirport: z.ZodOptional<z.ZodString>;
    departureAirport: z.ZodOptional<z.ZodString>;
    arrivalClock: z.ZodOptional<z.ZodString>;
    interests: z.ZodDefault<z.ZodArray<z.ZodString>>;
    stayMode: z.ZodDefault<z.ZodEnum<{
        recommend: "recommend";
        booked: "booked";
    }>>;
    transportMode: z.ZodDefault<z.ZodEnum<{
        driver: "driver";
        rental: "rental";
        none: "none";
    }>>;
    carDays: z.ZodOptional<z.ZodObject<{
        from: z.ZodNumber;
        to: z.ZodNumber;
    }, z.core.$strip>>;
    journeys: z.ZodOptional<z.ZodArray<z.ZodObject<{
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
        day: z.ZodOptional<z.ZodNumber>;
        ticket: z.ZodOptional<z.ZodObject<{
            date: z.ZodString;
            departs: z.ZodString;
            arrives: z.ZodString;
            minutes: z.ZodNumber;
            priceMad: z.ZodNumber;
            changes: z.ZodNumber;
            by: z.ZodEnum<{
                train: "train";
                coach: "coach";
                both: "both";
            }>;
            fast: z.ZodOptional<z.ZodBoolean>;
        }, z.core.$strip>>;
    }, z.core.$strip>>>;
    stayKind: z.ZodOptional<z.ZodEnum<{
        riad: "riad";
        hotel: "hotel";
        villa: "villa";
    }>>;
    cityStays: z.ZodOptional<z.ZodArray<z.ZodNullable<z.ZodString>>>;
    dayPicks: z.ZodOptional<z.ZodArray<z.ZodObject<{
        day: z.ZodNumber;
        serviceId: z.ZodString;
    }, z.core.$strip>>>;
    pace: z.ZodDefault<z.ZodEnum<{
        relaxed: "relaxed";
        balanced: "balanced";
        full: "full";
    }>>;
    arrivalTime: z.ZodDefault<z.ZodEnum<{
        morning: "morning";
        afternoon: "afternoon";
        evening: "evening";
    }>>;
    stayServiceId: z.ZodOptional<z.ZodString>;
    carServiceId: z.ZodOptional<z.ZodString>;
    airportRides: z.ZodOptional<z.ZodObject<{
        in: z.ZodOptional<z.ZodEnum<{
            driver: "driver";
            rental: "rental";
            own: "own";
        }>>;
        out: z.ZodOptional<z.ZodEnum<{
            driver: "driver";
            rental: "rental";
            own: "own";
        }>>;
    }, z.core.$strip>>;
}, z.core.$strip>;
/** The same choices with the comfort and the budget: the whole plan, shown before he says who he is. */
export declare const previewPlanSchema: z.ZodObject<{
    cities: z.ZodDefault<z.ZodArray<z.ZodString>>;
    cityNights: z.ZodOptional<z.ZodArray<z.ZodNumber>>;
    nights: z.ZodNumber;
    city: z.ZodString;
    chef: z.ZodOptional<z.ZodObject<{
        evenings: z.ZodEnum<{
            one: "one";
            all: "all";
        }>;
        serviceId: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
    level: z.ZodDefault<z.ZodEnum<{
        essential: "essential";
        comfort: "comfort";
        vip: "vip";
    }>>;
    departureClock: z.ZodOptional<z.ZodString>;
    cityBooked: z.ZodOptional<z.ZodArray<z.ZodNullable<z.ZodString>>>;
    startDate: z.ZodString;
    people: z.ZodNumber;
    activities: z.ZodDefault<z.ZodArray<z.ZodString>>;
    budgetCents: z.ZodOptional<z.ZodNumber>;
    arrivalAirport: z.ZodOptional<z.ZodString>;
    departureAirport: z.ZodOptional<z.ZodString>;
    arrivalClock: z.ZodOptional<z.ZodString>;
    budgetMode: z.ZodDefault<z.ZodEnum<{
        set: "set";
        auto: "auto";
    }>>;
    interests: z.ZodDefault<z.ZodArray<z.ZodString>>;
    stayMode: z.ZodDefault<z.ZodEnum<{
        recommend: "recommend";
        booked: "booked";
    }>>;
    transportMode: z.ZodDefault<z.ZodEnum<{
        driver: "driver";
        rental: "rental";
        none: "none";
    }>>;
    carDays: z.ZodOptional<z.ZodObject<{
        from: z.ZodNumber;
        to: z.ZodNumber;
    }, z.core.$strip>>;
    journeys: z.ZodOptional<z.ZodArray<z.ZodObject<{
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
        day: z.ZodOptional<z.ZodNumber>;
        ticket: z.ZodOptional<z.ZodObject<{
            date: z.ZodString;
            departs: z.ZodString;
            arrives: z.ZodString;
            minutes: z.ZodNumber;
            priceMad: z.ZodNumber;
            changes: z.ZodNumber;
            by: z.ZodEnum<{
                train: "train";
                coach: "coach";
                both: "both";
            }>;
            fast: z.ZodOptional<z.ZodBoolean>;
        }, z.core.$strip>>;
    }, z.core.$strip>>>;
    stayKind: z.ZodOptional<z.ZodEnum<{
        riad: "riad";
        hotel: "hotel";
        villa: "villa";
    }>>;
    cityStays: z.ZodOptional<z.ZodArray<z.ZodNullable<z.ZodString>>>;
    dayPicks: z.ZodOptional<z.ZodArray<z.ZodObject<{
        day: z.ZodNumber;
        serviceId: z.ZodString;
    }, z.core.$strip>>>;
    pace: z.ZodDefault<z.ZodEnum<{
        relaxed: "relaxed";
        balanced: "balanced";
        full: "full";
    }>>;
    arrivalTime: z.ZodDefault<z.ZodEnum<{
        morning: "morning";
        afternoon: "afternoon";
        evening: "evening";
    }>>;
    stayServiceId: z.ZodOptional<z.ZodString>;
    carServiceId: z.ZodOptional<z.ZodString>;
    airportRides: z.ZodOptional<z.ZodObject<{
        in: z.ZodOptional<z.ZodEnum<{
            driver: "driver";
            rental: "rental";
            own: "own";
        }>>;
        out: z.ZodOptional<z.ZodEnum<{
            driver: "driver";
            rental: "rental";
            own: "own";
        }>>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export declare const updatePlanSchema: z.ZodObject<{
    items: z.ZodOptional<z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        serviceId: z.ZodString;
        dayIndex: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strip>>>;
    addItems: z.ZodOptional<z.ZodArray<z.ZodObject<{
        serviceId: z.ZodString;
        dayIndex: z.ZodNumber;
    }, z.core.$strip>>>;
    startDate: z.ZodOptional<z.ZodString>;
    nights: z.ZodOptional<z.ZodNumber>;
    people: z.ZodOptional<z.ZodNumber>;
    children: z.ZodOptional<z.ZodNumber>;
    budgetCents: z.ZodOptional<z.ZodNumber>;
}, z.core.$strip>;
export type EstimatePlanInput = z.infer<typeof estimatePlanSchema>;
export type PreviewPlanInput = z.infer<typeof previewPlanSchema>;
export type CreatePlanInput = z.infer<typeof createPlanSchema>;
export type UpdatePlanInput = z.infer<typeof updatePlanSchema>;
