import { z } from 'zod';
/** The sites a partner may also sell a room on, read through their calendar links. */
export const OUTSIDE_CHANNELS = ['airbnb', 'booking'];
const AIRBNB_HOST = /^(www\.)?airbnb\.([a-z]{2,3}|com?\.[a-z]{2})$/;
/** The site a calendar link belongs to, or null when it is not one Safar may read. */
export function channelOfUrl(value) {
    let url;
    try {
        url = new URL(value.trim());
    }
    catch {
        return null;
    }
    if (url.protocol !== 'https:' || url.port || url.username || url.password)
        return null;
    const host = url.hostname.toLowerCase();
    if (AIRBNB_HOST.test(host))
        return url.pathname.includes('/ical/') ? 'airbnb' : null;
    if (host.endsWith('.booking.com'))
        return /ical/i.test(host + url.pathname) ? 'booking' : null;
    return null;
}
export const channelLinkSchema = z.object({
    serviceId: z.string().uuid(),
    url: z.string().trim().max(700).refine((value) => channelOfUrl(value) !== null, { message: 'Paste the calendar link of Airbnb or Booking.com.' }),
});
const optionalText = (max) => z.string().trim().max(max).nullish().transform((value) => value || null);
export const outsideReservationSchema = z.object({
    status: z.enum(['new', 'confirmed', 'ignored']),
    guestName: optionalText(120),
    guestPhone: optionalText(60),
    people: z.number().int().min(1).max(50).nullish().transform((value) => value ?? null),
    note: optionalText(300),
});
/** Testing and live are two separate Channex servers, each with its own account and keys. */
export const CHANNEX_SERVERS = ['staging', 'live'];
export const channexKeySchema = z.object({
    server: z.enum(CHANNEX_SERVERS),
    key: z.string().trim().min(12).max(200).regex(/^[\x21-\x7e]+$/, { message: 'That does not look like a Channex API key.' }),
});
/** Which room of Safar each room of the other site is. */
export const directRoomsSchema = z.object({
    hotelId: z.string().trim().regex(/^\d{3,15}$/, { message: 'The hotel number only has digits.' }).optional(),
    pairs: z.array(z.object({ roomId: z.string().min(1).max(80), serviceId: z.string().uuid() })).min(1, { message: 'Choose at least one room.' }).max(60),
});
export const directHotelSchema = z.object({ hotelId: z.string().trim().regex(/^\d{3,15}$/, { message: 'The hotel number only has digits.' }) });
export const DECLINE_REASONS = ['dates_not_available', 'not_a_good_fit', 'waiting_for_better_reservation', 'not_comfortable'];
export const outsideAnswerSchema = z.object({ accept: z.boolean(), reason: z.enum(DECLINE_REASONS).optional() });
