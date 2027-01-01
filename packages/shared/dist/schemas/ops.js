import { z } from 'zod';
/** Browser settings that follow the account; the names are the localStorage keys the web app uses. */
export const PREF_KEYS = [
    'safar-locale',
    'safar-currency',
    'safar-admin-theme',
    'safar-admin-notif-seen',
    'safar-admin-notif-dismissed',
    'safar-wa-read',
    'safar-me-notif-seen',
    /** JSON map of trip id to the time its conversation was last read. */
    'safar-me-msg-seen',
];
export const prefsSchema = z.partialRecord(z.enum(PREF_KEYS), z.string().max(120_000));
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
export const messageInputSchema = z.object({ body: z.string().trim().min(1).max(2000) });
export const reviewInputSchema = z.object({
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().max(1000).default(''),
});
export const reviewReplySchema = z.object({ reply: z.string().trim().min(1).max(1000) });
export const partnerBlockSchema = z
    .object({
    /** Null closes every service of the partner. */
    serviceId: z.string().uuid().nullish(),
    startDate: isoDate,
    endDate: isoDate,
    note: z.string().trim().max(200).default(''),
})
    .refine((value) => value.endDate >= value.startDate, { message: 'The last day must be after the first day.' });
export const adminPlanUpdateSchema = z.object({
    adminNotes: z.string().trim().max(4000).optional(),
    cancel: z.literal(true).optional(),
    travellerName: z.string().trim().min(2).max(120).optional(),
    travellerContact: z.string().trim().min(3).max(255).optional(),
    whatsapp: z.string().trim().max(40).nullable().optional(),
});
/** Roles are not here on purpose: partner and admin accounts are created by invite only. */
export const adminUserUpdateSchema = z
    .object({
    active: z.boolean(),
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().toLowerCase().email().max(255),
    phone: z.string().trim().max(40).nullable(),
})
    .partial();
