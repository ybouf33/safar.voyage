import { z } from 'zod';
export declare const partnerProfileSchema: z.ZodObject<{
    name: z.ZodString;
    type: z.ZodEnum<{
        stay: "stay";
        activity: "activity";
        transport: "transport";
    }>;
    city: z.ZodString;
    phone: z.ZodString;
    whatsapp: z.ZodString;
    notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    responseTargetHours: z.ZodOptional<z.ZodNumber>;
}, z.core.$strip>;
export declare const partnerItemsQuerySchema: z.ZodObject<{
    status: z.ZodOptional<z.ZodEnum<{
        sent: "sent";
        expired: "expired";
        proposed: "proposed";
        accepted: "accepted";
        declined: "declined";
    }>>;
}, z.core.$strip>;
export declare const serviceInputSchema: z.ZodObject<{
    type: z.ZodEnum<{
        stay: "stay";
        activity: "activity";
        transport: "transport";
    }>;
    title: z.ZodString;
    city: z.ZodString;
    description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    priceCents: z.ZodNumber;
    currency: z.ZodDefault<z.ZodString>;
    unit: z.ZodEnum<{
        night: "night";
        person: "person";
        group: "group";
        day: "day";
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
    interests: z.ZodOptional<z.ZodArray<z.ZodEnum<{
        culture: "culture";
        food: "food";
        nature: "nature";
        adventure: "adventure";
        shopping: "shopping";
        wellness: "wellness";
        desert: "desert";
        family: "family";
    }>>>;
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
}, z.core.$strip>;
export declare const acceptItemSchema: z.ZodObject<{
    confirmedPriceCents: z.ZodNumber;
    message: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export declare const declineItemSchema: z.ZodObject<{
    reason: z.ZodString;
}, z.core.$strip>;
export declare const partnerApplicationSchema: z.ZodObject<{
    name: z.ZodString;
    type: z.ZodEnum<{
        stay: "stay";
        activity: "activity";
        transport: "transport";
    }>;
    city: z.ZodString;
    phone: z.ZodString;
    whatsapp: z.ZodOptional<z.ZodString>;
    email: z.ZodOptional<z.ZodEmail>;
    notes: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type PartnerProfileInput = z.infer<typeof partnerProfileSchema>;
export type PartnerApplicationInput = z.infer<typeof partnerApplicationSchema>;
export type ServiceInput = z.infer<typeof serviceInputSchema>;
export type PartnerItemsQuery = z.infer<typeof partnerItemsQuerySchema>;
