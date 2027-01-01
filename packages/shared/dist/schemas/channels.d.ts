import { z } from 'zod';
/** The sites a partner may also sell a room on, read through their calendar links. */
export declare const OUTSIDE_CHANNELS: readonly ["airbnb", "booking"];
export type OutsideChannel = (typeof OUTSIDE_CHANNELS)[number];
/** `unsure`: Booking.com writes the same words for a reservation and for dates the host closed. */
export type OutsideKind = 'reservation' | 'closed' | 'unsure';
export type ChannelError = 'unreachable' | 'refused' | 'not_calendar';
/** The site a calendar link belongs to, or null when it is not one Safar may read. */
export declare function channelOfUrl(value: string): OutsideChannel | null;
export declare const channelLinkSchema: z.ZodObject<{
    serviceId: z.ZodString;
    url: z.ZodString;
}, z.core.$strip>;
export declare const outsideReservationSchema: z.ZodObject<{
    status: z.ZodEnum<{
        confirmed: "confirmed";
        new: "new";
        ignored: "ignored";
    }>;
    guestName: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | null, string | null | undefined>>;
    guestPhone: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | null, string | null | undefined>>;
    people: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodNumber>>, z.ZodTransform<number | null, number | null | undefined>>;
    note: z.ZodPipe<z.ZodOptional<z.ZodNullable<z.ZodString>>, z.ZodTransform<string | null, string | null | undefined>>;
}, z.core.$strip>;
/** Testing and live are two separate Channex servers, each with its own account and keys. */
export declare const CHANNEX_SERVERS: readonly ["staging", "live"];
export type ChannexServer = (typeof CHANNEX_SERVERS)[number];
export declare const channexKeySchema: z.ZodObject<{
    server: z.ZodEnum<{
        staging: "staging";
        live: "live";
    }>;
    key: z.ZodString;
}, z.core.$strip>;
/** The key itself never leaves the server. */
export type ChannexStateDto = {
    configured: boolean;
    masked: string;
    source: 'database' | 'environment' | 'none';
    server: ChannexServer;
    /** What Channex answered just now. Null without a key. */
    check: 'ok' | 'refused' | 'unreachable' | null;
    /** Partners with Airbnb or Booking.com connected. */
    partners: number;
    /** The last call Channex refused, to find out what is wrong. */
    problem: {
        at: string;
        call: string;
        text: string;
    } | null;
};
/** Which room of Safar each room of the other site is. */
export declare const directRoomsSchema: z.ZodObject<{
    hotelId: z.ZodOptional<z.ZodString>;
    pairs: z.ZodArray<z.ZodObject<{
        roomId: z.ZodString;
        serviceId: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export declare const directHotelSchema: z.ZodObject<{
    hotelId: z.ZodString;
}, z.core.$strip>;
export declare const DECLINE_REASONS: readonly ["dates_not_available", "not_a_good_fit", "waiting_for_better_reservation", "not_comfortable"];
export declare const outsideAnswerSchema: z.ZodObject<{
    accept: z.ZodBoolean;
    reason: z.ZodOptional<z.ZodEnum<{
        dates_not_available: "dates_not_available";
        not_a_good_fit: "not_a_good_fit";
        waiting_for_better_reservation: "waiting_for_better_reservation";
        not_comfortable: "not_comfortable";
    }>>;
}, z.core.$strip>;
export type DirectRoomDto = {
    id: string;
    title: string;
};
export type DirectSiteDto = {
    channel: OutsideChannel;
    /** `rooms`: he logged in and still has to say which room is which. */
    state: 'off' | 'rooms' | 'on';
    /** The Safar rooms sold there. */
    rooms: string[];
};
export type DirectDto = {
    sites: DirectSiteDto[];
    syncedAt: string | null;
    /** `room`: a reservation came for a room that is not matched. `sending`: prices or dates did not leave. */
    problem: 'room' | 'sending' | null;
};
export type ChannelLinkDto = {
    id: string;
    serviceId: string;
    serviceTitle: string;
    channel: OutsideChannel;
    /** The link the partner pastes on that site, so that it closes what Safar sold. */
    feedUrl: string;
    /** When that site last read it. Null: never, so it does not know Safar's bookings yet. */
    feedReadAt: string | null;
    syncedAt: string | null;
    error: ChannelError | null;
};
export type OutsideReservationDto = {
    id: string;
    serviceId: string;
    serviceTitle: string;
    channel: OutsideChannel;
    kind: OutsideKind;
    status: 'new' | 'confirmed' | 'ignored' | 'cancelled';
    startDate: string;
    /** The morning he leaves. */
    endDate: string;
    guestName: string | null;
    guestPhone: string | null;
    people: number | null;
    note: string | null;
    phoneEnd: string | null;
    pageUrl: string | null;
    /** A guest of Airbnb who waits for a yes or a no, until this moment. */
    answerBy: string | null;
    /** More guests than rooms on one of these nights. */
    conflict: boolean;
};
export type PartnerChannelsDto = {
    /** The connection with a login. Null while the Safar team has not set it up. */
    direct: DirectDto | null;
    links: ChannelLinkDto[];
    reservations: OutsideReservationDto[];
    /** False while this Safar has no address on the internet that the other sites could read. */
    feedReady: boolean;
};
