import type { Role } from '@safar/shared'

/** Where each role belongs after signing in. Used for redirects away from routes a role cannot use. */
export const HOME_BY_ROLE: Record<Role, string> = {
  traveller: '/me',
  partner: '/partner',
  admin: '/admin',
}

export function homeFor(role: Role): string {
  return HOME_BY_ROLE[role] ?? '/'
}

/** Each role has its own dedicated login page. */
export const LOGIN_BY_ROLE: Record<Role, string> = {
  traveller: '/login/traveller',
  partner: '/login/partner',
  admin: '/login/admin',
}

export function loginFor(role: Role): string {
  return LOGIN_BY_ROLE[role] ?? LOGIN_BY_ROLE.traveller
}

/** The role in `?for=partner`; anything else is a traveller. */
export const asRole = (value: unknown): Role => (value === 'partner' || value === 'admin' ? value : 'traveller')

/** Returns the `next` path only when it is safe (same-origin path) and allowed for the role. */
export function safeNextFor(next: string | null | undefined, role: Role): string {
  const home = homeFor(role)
  if (!next || !next.startsWith('/') || next.startsWith('//')) return home
  if (role === 'admin') return next.startsWith('/admin') ? next : home
  if (role === 'partner') return next.startsWith('/partner') ? next : home
  return next.startsWith('/me') || next.startsWith('/plan') || next.startsWith('/status') ? next : home
}
