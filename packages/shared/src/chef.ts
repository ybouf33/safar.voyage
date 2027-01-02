import type { StayKind } from './interests.js'
import type { ServiceDetails } from './modules.js'
import type { ServiceType } from './types.js'

/**
 * A private chef is an evening booked like an activity. Two businesses sell it: a chef of his own, who
 * comes to where the traveller sleeps, and a riad, hotel or villa, whose chef cooks for its guests only.
 */
type Served = { type: ServiceType; partnerId: string; details?: ServiceDetails | null }
type Bed = { partnerId: string; stayKind?: StayKind | null }

export const isChef = (service: Pick<Served, 'type' | 'details'> | null | undefined): boolean => service?.type === 'activity' && service.details?.outing?.kind === 'private_chef'
/** The chef of a house, not one who travels. */
export const isHouseChef = (service: Pick<Served, 'type' | 'details'> | null | undefined): boolean => isChef(service) && service?.details?.house === true
/** Whether this chef can cook where he sleeps. `bed` is null when he booked the place himself. */
export const chefServes = (chef: Served, bed: Bed | null | undefined): boolean =>
  isHouseChef(chef) ? bed?.partnerId === chef.partnerId : bed?.stayKind !== 'hotel'

/** How often he wants one: a single dinner, or every evening he can have it. */
export const CHEF_EVENINGS = ['one', 'all'] as const
export type ChefEvenings = (typeof CHEF_EVENINGS)[number]
