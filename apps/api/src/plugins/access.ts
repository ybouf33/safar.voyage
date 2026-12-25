import type { Role } from '@safar/shared'

const ALL: readonly Role[] = ['traveller', 'partner', 'admin']
const TRAVELLER: readonly Role[] = ['traveller']
const PARTNER: readonly Role[] = ['partner']
const ADMIN: readonly Role[] = ['admin']

/**
 * Single source of truth for which role may call each protected API route.
 * Routes reference their key with guard('GET /v1/...'); a key that is missing here
 * throws at startup, and a role that is not listed gets 403 from the API.
 */
export const ROUTE_ROLES = {
  // Signed-in account (any role)
  'GET /v1/auth/me': ALL,
  'POST /v1/auth/logout-all': ALL,
  'POST /v1/auth/password/change': ALL,
  'GET /v1/me/profile': ALL,
  'PATCH /v1/me/profile': ALL,
  'GET /v1/me/preferences': ALL,
  'PATCH /v1/me/preferences': ALL,

  // Traveller dashboard
  'GET /v1/me/plans': TRAVELLER,
  'GET /v1/me/plans/:id': TRAVELLER,
  'POST /v1/me/plans/:id/share': TRAVELLER,
  'POST /v1/me/plans/:id/claim': TRAVELLER,
  'GET /v1/me/plans/:id/messages': TRAVELLER,
  'POST /v1/me/plans/:id/messages': TRAVELLER,
  'GET /v1/me/messages': TRAVELLER,
  'GET /v1/me/reviews': TRAVELLER,
  'GET /v1/me/notifications': TRAVELLER,
  'POST /v1/me/items/:id/review': TRAVELLER,

  // Partner dashboard
  'GET /v1/partner/summary': PARTNER,
  'GET /v1/partner/items': PARTNER,
  'GET /v1/partner/items/:id/options': PARTNER,
  'POST /v1/partner/items/:id/accept': PARTNER,
  'POST /v1/partner/items/:id/change': PARTNER,
  'POST /v1/partner/items/:id/decline': PARTNER,
  'GET /v1/partner/services': PARTNER,
  'POST /v1/partner/services': PARTNER,
  'PATCH /v1/partner/services/:id': PARTNER,
  'DELETE /v1/partner/services/:id': PARTNER,
  'PATCH /v1/partner/details': PARTNER,
  'POST /v1/partner/media': PARTNER,
  'GET /v1/partner/rentals': PARTNER,
  'POST /v1/partner/rentals': PARTNER,
  'PATCH /v1/partner/rentals/:id': PARTNER,
  'GET /v1/partner/reviews': PARTNER,
  'POST /v1/partner/reviews/:id/reply': PARTNER,
  'GET /v1/partner/blocks': PARTNER,
  'POST /v1/partner/blocks': PARTNER,
  'DELETE /v1/partner/blocks/:id': PARTNER,

  // Legacy partner routes kept for compatibility (partner or admin)
  'GET /v1/partners/me': ['partner', 'admin'],
  'PATCH /v1/partners/me': ['partner', 'admin'],
  'GET /v1/partners/me/services': ['partner', 'admin'],
  'POST /v1/partners/me/services': ['partner', 'admin'],
  'PATCH /v1/partners/me/services/:id': ['partner', 'admin'],
  'GET /v1/partners/me/inbox': ['partner', 'admin'],
  'POST /v1/partners/me/items/:id/accept': ['partner', 'admin'],
  'POST /v1/partners/me/items/:id/decline': ['partner', 'admin'],

  // Admin dashboard
  'GET /v1/admin/summary': ADMIN,
  'GET /v1/admin/plans': ADMIN,
  'GET /v1/admin/plans/:id': ADMIN,
  'POST /v1/admin/plans/:id/dispatch': ADMIN,
  'GET /v1/admin/partners': ADMIN,
  'POST /v1/admin/partners': ADMIN,
  'PATCH /v1/admin/partners/:id': ADMIN,
  'GET /v1/admin/invites': ADMIN,
  'POST /v1/admin/invites': ADMIN,
  'GET /v1/admin/services': ADMIN,
  'GET /v1/admin/cities': ADMIN,
  'POST /v1/admin/cities': ADMIN,
  'PATCH /v1/admin/cities/:id': ADMIN,
  'DELETE /v1/admin/cities/:id': ADMIN,
  'GET /v1/admin/categories': ADMIN,
  'POST /v1/admin/categories': ADMIN,
  'PATCH /v1/admin/categories/:id': ADMIN,
  'DELETE /v1/admin/categories/:id': ADMIN,
  'GET /v1/admin/interests': ADMIN,
  'POST /v1/admin/interests': ADMIN,
  'PATCH /v1/admin/interests/:id': ADMIN,
  'DELETE /v1/admin/interests/:id': ADMIN,
  'GET /v1/admin/hero-slides': ADMIN,
  'POST /v1/admin/hero-slides': ADMIN,
  'POST /v1/admin/hero-slides/order': ADMIN,
  'PATCH /v1/admin/hero-slides/:id': ADMIN,
  'DELETE /v1/admin/hero-slides/:id': ADMIN,
  'POST /v1/admin/media': ADMIN,
  'GET /v1/admin/whatsapp': ADMIN,
  'GET /v1/admin/whatsapp/stream': ADMIN,
  'POST /v1/admin/whatsapp/connect': ADMIN,
  'POST /v1/admin/whatsapp/disconnect': ADMIN,
  'POST /v1/admin/whatsapp/test': ADMIN,
  'POST /v1/admin/whatsapp/send': ADMIN,
  'POST /v1/admin/whatsapp/confirm': ADMIN,
  'GET /v1/admin/settings/map': ADMIN,
  'POST /v1/admin/settings/map': ADMIN,
  'GET /v1/admin/settings/geocoder': ADMIN,
  'POST /v1/admin/settings/geocoder': ADMIN,
  'DELETE /v1/admin/settings/geocoder': ADMIN,
  'GET /v1/admin/users': ADMIN,
  'PATCH /v1/admin/users/:id': ADMIN,
  'POST /v1/admin/users/:id/reset-link': ADMIN,
  'PATCH /v1/admin/plans/:id': ADMIN,
  'GET /v1/admin/messages': ADMIN,
  'GET /v1/admin/plans/:id/messages': ADMIN,
  'POST /v1/admin/plans/:id/messages': ADMIN,
  'PATCH /v1/admin/services/:id': ADMIN,
  'GET /v1/admin/reviews': ADMIN,
  'DELETE /v1/admin/reviews/:id': ADMIN,
  'DELETE /v1/admin/invites/:id': ADMIN,
  'GET /v1/admin/desk': ADMIN,
  'GET /v1/admin/bookings': ADMIN,
  'POST /v1/admin/bookings/:id': ADMIN,
  'GET /v1/admin/threads': ADMIN,
  'GET /v1/admin/partners/:id': ADMIN,
  'DELETE /v1/admin/partners/:id': ADMIN,
  'POST /v1/admin/services': ADMIN,
  'DELETE /v1/admin/services/:id': ADMIN,
  'DELETE /v1/admin/plans/:id': ADMIN,
  'POST /v1/admin/users/:id/sign-out': ADMIN,
  'DELETE /v1/admin/users/:id': ADMIN,
  'GET /v1/admin/rentals': ADMIN,
  'GET /v1/admin/finance': ADMIN,
  'GET /v1/admin/queue': ADMIN,
  'POST /v1/admin/queue/:id/retry': ADMIN,
  'DELETE /v1/admin/queue/:id': ADMIN,
  'GET /v1/admin/activity': ADMIN,
  'GET /v1/admin/system': ADMIN,
} as const satisfies Record<string, readonly Role[]>

export type ProtectedRoute = keyof typeof ROUTE_ROLES

export function rolesFor(route: ProtectedRoute): readonly Role[] {
  return ROUTE_ROLES[route]
}
