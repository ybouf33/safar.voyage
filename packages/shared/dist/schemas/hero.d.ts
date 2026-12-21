import { z } from 'zod';
export declare const heroSlideInputSchema: z.ZodObject<{
    id: z.ZodOptional<z.ZodString>;
    title: z.ZodString;
    description: z.ZodDefault<z.ZodString>;
    backdropUrl: z.ZodString;
    cardUrl: z.ZodString;
    linkUrl: z.ZodDefault<z.ZodString>;
    cardFocusX: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    cardFocusY: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    cardCropSize: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    cityId: z.ZodDefault<z.ZodNullable<z.ZodString>>;
    active: z.ZodDefault<z.ZodBoolean>;
}, z.core.$strip>;
export declare const heroSlideUpdateSchema: z.ZodObject<{
    title: z.ZodOptional<z.ZodString>;
    description: z.ZodOptional<z.ZodString>;
    backdropUrl: z.ZodOptional<z.ZodString>;
    cardUrl: z.ZodOptional<z.ZodString>;
    linkUrl: z.ZodOptional<z.ZodString>;
    cardFocusX: z.ZodOptional<z.ZodCoercedNumber<unknown>>;
    cardFocusY: z.ZodOptional<z.ZodCoercedNumber<unknown>>;
    cardCropSize: z.ZodOptional<z.ZodCoercedNumber<unknown>>;
    cityId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    active: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strip>;
export declare const heroSlideOrderSchema: z.ZodObject<{
    ids: z.ZodArray<z.ZodString>;
}, z.core.$strip>;
/**
 * Admin image upload: the browser compresses the file and sends it as a data URL.
 *
 * `slideId` and `slideSlug` place the file in its own folder
 * (`storage/media/hero/<slug>-<id>/`) so each slide keeps its card image and
 * its slider image side by side. `kind` names the file inside that folder.
 */
export declare const mediaUploadSchema: z.ZodObject<{
    dataUrl: z.ZodString;
    slideId: z.ZodOptional<z.ZodString>;
    slideSlug: z.ZodOptional<z.ZodString>;
    kind: z.ZodDefault<z.ZodEnum<{
        card: "card";
        slider: "slider";
    }>>;
}, z.core.$strip>;
export type HeroSlideInput = z.infer<typeof heroSlideInputSchema>;
export type HeroSlideUpdateInput = z.infer<typeof heroSlideUpdateSchema>;
export type HeroSlideOrderInput = z.infer<typeof heroSlideOrderSchema>;
export type MediaUploadInput = z.infer<typeof mediaUploadSchema>;
