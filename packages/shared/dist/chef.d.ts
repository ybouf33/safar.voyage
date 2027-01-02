import type { StayKind } from './interests.js';
import type { ServiceDetails } from './modules.js';
import type { ServiceType } from './types.js';
/**
 * A private chef is an evening booked like an activity. Two businesses sell it: a chef of his own, who
 * comes to where the traveller sleeps, and a riad, hotel or villa, whose chef cooks for its guests only.
 */
type Served = {
    type: ServiceType;
    partnerId: string;
    details?: ServiceDetails | null;
};
type Bed = {
    partnerId: string;
    stayKind?: StayKind | null;
};
export declare const isChef: (service: Pick<Served, "type" | "details"> | null | undefined) => boolean;
/** The chef of a house, not one who travels. */
export declare const isHouseChef: (service: Pick<Served, "type" | "details"> | null | undefined) => boolean;
/** Whether this chef can cook where he sleeps. `bed` is null when he booked the place himself. */
export declare const chefServes: (chef: Served, bed: Bed | null | undefined) => boolean;
/** How often he wants one: a single dinner, or every evening he can have it. */
export declare const CHEF_EVENINGS: readonly ["one", "all"];
export type ChefEvenings = (typeof CHEF_EVENINGS)[number];
export {};
