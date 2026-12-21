import { z } from 'zod';
export declare const whatsappWebhookSchema: z.ZodPipe<z.ZodObject<{
    From: z.ZodOptional<z.ZodString>;
    from: z.ZodOptional<z.ZodString>;
    Body: z.ZodOptional<z.ZodString>;
    body: z.ZodOptional<z.ZodString>;
}, z.core.$strip>, z.ZodTransform<{
    from: string;
    body: string;
}, {
    From?: string | undefined;
    from?: string | undefined;
    Body?: string | undefined;
    body?: string | undefined;
}>>;
export type WhatsAppWebhook = z.infer<typeof whatsappWebhookSchema>;
