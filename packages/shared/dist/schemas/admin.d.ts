import { z } from 'zod';
export declare const createPartnerSchema: z.ZodObject<{
    name: z.ZodString;
    type: z.ZodEnum<{
        stay: "stay";
        activity: "activity";
        transport: "transport";
    }>;
    kind: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        riad: "riad";
        hotel: "hotel";
        villa: "villa";
        driver: "driver";
        rental: "rental";
        guide: "guide";
        company: "company";
        chef: "chef";
    }>>>;
    city: z.ZodString;
    phone: z.ZodString;
    whatsapp: z.ZodString;
    notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    responseTargetHours: z.ZodOptional<z.ZodNumber>;
    defaultInterests: z.ZodOptional<z.ZodArray<z.ZodString>>;
    email: z.ZodString;
    password: z.ZodString;
}, z.core.$strip>;
/**
 * A partner company without an account. The account is created later by
 * accepting an invite that links to this company.
 */
export declare const createPartnerCompanySchema: z.ZodObject<{
    name: z.ZodString;
    type: z.ZodEnum<{
        stay: "stay";
        activity: "activity";
        transport: "transport";
    }>;
    kind: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        riad: "riad";
        hotel: "hotel";
        villa: "villa";
        driver: "driver";
        rental: "rental";
        guide: "guide";
        company: "company";
        chef: "chef";
    }>>>;
    city: z.ZodString;
    phone: z.ZodString;
    whatsapp: z.ZodString;
    notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    responseTargetHours: z.ZodOptional<z.ZodNumber>;
    defaultInterests: z.ZodOptional<z.ZodArray<z.ZodString>>;
}, z.core.$strip>;
export declare const updatePartnerSchema: z.ZodObject<{
    name: z.ZodOptional<z.ZodString>;
    type: z.ZodOptional<z.ZodEnum<{
        stay: "stay";
        activity: "activity";
        transport: "transport";
    }>>;
    kind: z.ZodOptional<z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        riad: "riad";
        hotel: "hotel";
        villa: "villa";
        driver: "driver";
        rental: "rental";
        guide: "guide";
        company: "company";
        chef: "chef";
    }>>>>;
    city: z.ZodOptional<z.ZodString>;
    phone: z.ZodOptional<z.ZodString>;
    whatsapp: z.ZodOptional<z.ZodString>;
    notes: z.ZodOptional<z.ZodOptional<z.ZodNullable<z.ZodString>>>;
    responseTargetHours: z.ZodOptional<z.ZodOptional<z.ZodNumber>>;
    defaultInterests: z.ZodOptional<z.ZodOptional<z.ZodArray<z.ZodString>>>;
    active: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strip>;
export declare const dispatchSchema: z.ZodObject<{
    partnerIds: z.ZodArray<z.ZodString>;
}, z.core.$strip>;
export declare const adminPlansQuerySchema: z.ZodObject<{
    status: z.ZodOptional<z.ZodEnum<{
        draft: "draft";
        planned: "planned";
        sent: "sent";
        partially_confirmed: "partially_confirmed";
        confirmed: "confirmed";
        expired: "expired";
        cancelled: "cancelled";
    }>>;
    city: z.ZodOptional<z.ZodString>;
    from: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const adminServicesQuerySchema: z.ZodObject<{
    city: z.ZodOptional<z.ZodString>;
    type: z.ZodOptional<z.ZodEnum<{
        stay: "stay";
        activity: "activity";
        transport: "transport";
    }>>;
    active: z.ZodOptional<z.ZodEnum<{
        true: "true";
        false: "false";
    }>>;
}, z.core.$strip>;
export type CreatePartnerInput = z.infer<typeof createPartnerSchema>;
export type CreatePartnerCompanyInput = z.infer<typeof createPartnerCompanySchema>;
export type UpdatePartnerInput = z.infer<typeof updatePartnerSchema>;
export type AdminPlansQuery = z.infer<typeof adminPlansQuerySchema>;
export type AdminServicesQuery = z.infer<typeof adminServicesQuerySchema>;
