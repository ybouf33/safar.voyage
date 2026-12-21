import { z } from 'zod';
export declare const categorySlugSchema: z.ZodString;
export declare const categoryInputSchema: z.ZodObject<{
    slug: z.ZodOptional<z.ZodString>;
    name: z.ZodString;
    icon: z.ZodDefault<z.ZodEnum<{
        compass: "compass";
        building: "building";
        mountain: "mountain";
        "mountain-snow": "mountain-snow";
        waves: "waves";
        sun: "sun";
        landmark: "landmark";
        umbrella: "umbrella";
    }>>;
    sortOrder: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    active: z.ZodDefault<z.ZodBoolean>;
}, z.core.$strip>;
export declare const categoryUpdateSchema: z.ZodObject<{
    slug: z.ZodOptional<z.ZodString>;
    name: z.ZodOptional<z.ZodString>;
    icon: z.ZodOptional<z.ZodEnum<{
        compass: "compass";
        building: "building";
        mountain: "mountain";
        "mountain-snow": "mountain-snow";
        waves: "waves";
        sun: "sun";
        landmark: "landmark";
        umbrella: "umbrella";
    }>>;
    sortOrder: z.ZodOptional<z.ZodCoercedNumber<unknown>>;
    active: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strip>;
export type CategoryInput = z.infer<typeof categoryInputSchema>;
export type CategoryUpdateInput = z.infer<typeof categoryUpdateSchema>;
