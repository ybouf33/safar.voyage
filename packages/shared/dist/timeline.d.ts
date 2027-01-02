import type { PlanItemDto, ServiceDto } from './types.js';
export type TimelineSlot = 'arrival' | 'transfer' | 'checkin' | 'fullday' | 'morning' | 'afternoon' | 'evening' | 'checkout' | 'departure';
export type TimelineEntry<T> = {
    item: T;
    slot: TimelineSlot;
};
export type TimelineDay<T> = {
    dayIndex: number;
    date: string;
    kind: 'arrival' | 'day' | 'return';
    entries: TimelineEntry<T>[];
};
/** Activities that take the whole day (nothing else should be planned next to them). */
export declare function isFullDayTitle(title: string): boolean;
export declare const isEveningTitle: (title: string) => boolean;
/** A chef cooks dinner, whatever he calls his menu. */
export declare const isEvening: (service: Pick<ServiceDto, "type" | "title" | "details">) => boolean;
export declare const isMorningTitle: (title: string) => boolean;
export declare function addDaysIso(iso: string, days: number): string;
/** Drops the "DEMO " label from seeded titles for traveller-facing text. */
export declare function cleanServiceTitle(title: string | null | undefined): string;
/** Orders plan items into days and parts of the day. Shared by the plan page and the WhatsApp messages. */
export declare function buildTimeline<T extends Pick<PlanItemDto, 'dayIndex' | 'service'>>(items: T[], startDate: string, nights: number): TimelineDay<T>[];
