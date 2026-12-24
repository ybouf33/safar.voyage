import { z } from 'zod';
export declare const serviceTypeSchema: z.ZodEnum<{
    stay: "stay";
    activity: "activity";
    transport: "transport";
}>;
export declare const servicesQuerySchema: z.ZodObject<{
    city: z.ZodOptional<z.ZodString>;
    type: z.ZodOptional<z.ZodEnum<{
        stay: "stay";
        activity: "activity";
        transport: "transport";
    }>>;
    people: z.ZodOptional<z.ZodCoercedNumber<unknown>>;
    nights: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    date: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type ServicesQuery = z.infer<typeof servicesQuerySchema>;
