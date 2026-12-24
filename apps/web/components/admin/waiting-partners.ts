import type { AdminPartner } from './types'

/** Signed up himself and not approved yet. */
export const isWaiting = (partner: Pick<AdminPartner, 'active' | 'details'>) => !partner.active && partner.details?.setup?.done === false
