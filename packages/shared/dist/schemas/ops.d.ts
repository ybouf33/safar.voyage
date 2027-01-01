import { z } from 'zod';
import type { Role } from '../types.js';
/** Browser settings that follow the account; the names are the localStorage keys the web app uses. */
export declare const PREF_KEYS: readonly ["safar-locale", "safar-currency", "safar-admin-theme", "safar-admin-notif-seen", "safar-admin-notif-dismissed", "safar-wa-read", "safar-me-notif-seen", "safar-me-msg-seen"];
export type PrefKey = (typeof PREF_KEYS)[number];
export type Prefs = Partial<Record<PrefKey, string>>;
export declare const prefsSchema: z.ZodRecord<z.ZodEnum<{
    "safar-locale": "safar-locale";
    "safar-currency": "safar-currency";
    "safar-admin-theme": "safar-admin-theme";
    "safar-admin-notif-seen": "safar-admin-notif-seen";
    "safar-admin-notif-dismissed": "safar-admin-notif-dismissed";
    "safar-wa-read": "safar-wa-read";
    "safar-me-notif-seen": "safar-me-notif-seen";
    "safar-me-msg-seen": "safar-me-msg-seen";
}> & z.core.$partial, z.ZodString>;
export declare const messageInputSchema: z.ZodObject<{
    body: z.ZodString;
}, z.core.$strip>;
export declare const reviewInputSchema: z.ZodObject<{
    rating: z.ZodNumber;
    comment: z.ZodDefault<z.ZodString>;
}, z.core.$strip>;
export declare const reviewReplySchema: z.ZodObject<{
    reply: z.ZodString;
}, z.core.$strip>;
export declare const partnerBlockSchema: z.ZodObject<{
    serviceId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    startDate: z.ZodString;
    endDate: z.ZodString;
    note: z.ZodDefault<z.ZodString>;
}, z.core.$strip>;
export declare const adminPlanUpdateSchema: z.ZodObject<{
    adminNotes: z.ZodOptional<z.ZodString>;
    cancel: z.ZodOptional<z.ZodLiteral<true>>;
    travellerName: z.ZodOptional<z.ZodString>;
    travellerContact: z.ZodOptional<z.ZodString>;
    whatsapp: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
/** Roles are not here on purpose: partner and admin accounts are created by invite only. */
export declare const adminUserUpdateSchema: z.ZodObject<{
    active: z.ZodOptional<z.ZodBoolean>;
    name: z.ZodOptional<z.ZodString>;
    email: z.ZodOptional<z.ZodString>;
    phone: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export type TripMessageDto = {
    id: string;
    planId: string;
    author: 'traveller' | 'admin';
    authorName: string;
    body: string;
    createdAt: string;
};
export type AdminTripMessageDto = TripMessageDto & {
    city: string;
};
/** Something that happened to a traveller's trip: a partner answer, a message from Safar, or a step of the trip itself. */
export type TravellerNoteDto = {
    id: string;
    planId: string;
    city: string;
    kind: 'accepted' | 'declined' | 'expired' | 'price' | 'change' | 'message' | 'replacement' | 'created' | 'updated' | 'sent' | 'cancelled';
    /** The booking it is about, or null when it is about the whole trip. */
    itemId: string | null;
    title: string;
    detail: string;
    at: string;
};
export type ReviewDto = {
    id: string;
    planItemId: string;
    serviceTitle: string;
    partnerName: string;
    travellerName: string;
    city: string;
    rating: number;
    comment: string;
    reply: string | null;
    createdAt: string;
};
export type PartnerBlockDto = {
    id: string;
    serviceId: string | null;
    serviceTitle: string | null;
    startDate: string;
    endDate: string;
    note: string;
};
export type AdminUserDto = {
    id: string;
    email: string;
    name: string;
    phone: string | null;
    role: Role;
    active: boolean;
    tripsCount: number;
    createdAt: string;
    lastLoginAt: string | null;
};
