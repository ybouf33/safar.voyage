import { z } from 'zod'

// Accepts Twilio-style (From/Body) and plain (from/body) webhook payloads.
export const whatsappWebhookSchema = z
  .object({
    From: z.string().trim().optional(),
    from: z.string().trim().optional(),
    Body: z.string().trim().optional(),
    body: z.string().trim().optional(),
  })
  .refine((value) => Boolean(value.From || value.from), { message: 'From is required' })
  .refine((value) => Boolean(value.Body || value.body), { message: 'Body is required' })
  .transform((value) => ({
    from: (value.From ?? value.from) as string,
    body: (value.Body ?? value.body) as string,
  }))

export type WhatsAppWebhook = z.infer<typeof whatsappWebhookSchema>
