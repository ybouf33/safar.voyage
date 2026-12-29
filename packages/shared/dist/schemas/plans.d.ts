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
    flightNumber: z.ZodOptional<z.ZodString>;
    departureClock: z.ZodOptional<z.ZodString>;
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
    city: z.ZodString;
    startDate: z.ZodString;
    nights: z.ZodNumber;
    people: z.ZodNumber;
    activities: z.ZodDefault<z.ZodArray<z.ZodString>>;
    arrivalAirport: z.ZodOptional<z.ZodString>;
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
    stayKind: z.ZodOptional<z.ZodEnum<{
        riad: "riad";
        hotel: "hotel";
        villa: "villa";
    }>>;
    stayServiceId: z.ZodOptional<z.ZodString>;
    carServiceId: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
/** The same choices with the comfort and the budget: the whole plan, shown before he says who he is. */
export declare const previewPlanSchema: z.ZodObject<{
    level: z.ZodDefault<z.ZodEnum<{
        essential: "essential";
        comfort: "comfort";
        vip: "vip";
    }>>;
    city: z.ZodString;
    startDate: z.ZodString;
    nights: z.ZodNumber;
    people: z.ZodNumber;
    activities: z.ZodDefault<z.ZodArray<z.ZodString>>;
    budgetCents: z.ZodOptional<z.ZodNumber>;
    arrivalAirport: z.ZodOptional<z.ZodString>;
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
    stayKind: z.ZodOptional<z.ZodEnum<{
        riad: "riad";
        hotel: "hotel";
        villa: "villa";
    }>>;
    stayServiceId: z.ZodOptional<z.ZodString>;
    carServiceId: z.ZodOptional<z.ZodString>;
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
