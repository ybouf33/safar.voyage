import { z } from 'zod';
import { serviceInputSchema } from './partners.js';
/* The admin's own tools: bookings, conversations, money, the WhatsApp queue, the log. */
/** What an admin can do to one booking. Accept and decline are said for the partner, after a phone call for instance. */
export const bookingActionSchema = z.discriminatedUnion('action', [
    z.object({ action: z.literal('send') }),
    z.object({ action: z.literal('remind') }),
    z.object({ action: z.literal('replace') }),
    /** Another price than the one the traveller read is only an offer, as when the partner asks for it. */
    z.object({ action: z.literal('accept'), priceCents: z.number().int().positive().max(100_000_000) }),
    z.object({ action: z.literal('decline'), reason: z.string().trim().min(2).max(500) }),
]);
export const adminServiceSchema = serviceInputSchema.extend({ partnerId: z.string().uuid() });
