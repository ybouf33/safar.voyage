import { ChefHat, Building2, CalendarDays, CalendarSync, Car, FileCheck2, Home, Images, Inbox, KeyRound, Layers, MoonStar, Route, Settings, Star, Ticket, UsersRound, type LucideIcon } from 'lucide-react'
import { moduleOf, type PartnerModule, type PartnerProfileDto } from '@safar/shared'
import type { DashKey } from '../dict'

/** `key` is a text of the dashboard, `label` one of the module. */
export type NavItem = { href: string; Icon: LucideIcon } & ({ key: DashKey; label?: undefined } | { label: string; key?: undefined })

/** The pages only this kind of business has, and what its offers are called. */
const OWN: Record<PartnerModule, NavItem[]> = {
  stay: [
    { href: '/partner/services', label: 'My rooms', Icon: Layers },
    { href: '/partner/nights', label: 'Night prices', Icon: MoonStar },
    { href: '/partner/channels', label: 'Airbnb and Booking', Icon: CalendarSync },
    { href: '/partner/conditions', label: 'House rules', Icon: FileCheck2 },
  ],
  driver: [
    { href: '/partner/tariff', label: 'My tariff', Icon: Route },
    { href: '/partner/services', label: 'My rides', Icon: Car },
    { href: '/partner/conditions', label: 'Conditions', Icon: FileCheck2 },
  ],
  rental: [
    { href: '/partner/rentals', label: 'Rentals', Icon: KeyRound },
    { href: '/partner/services', label: 'My cars', Icon: Car },
    { href: '/partner/conditions', label: 'Rental terms', Icon: FileCheck2 },
  ],
  activity: [
    { href: '/partner/services', label: 'My activities', Icon: Ticket },
    { href: '/partner/sessions', label: 'Outings', Icon: UsersRound },
    { href: '/partner/conditions', label: 'Conditions', Icon: FileCheck2 },
  ],
}

export const navFor = (profile: PartnerProfileDto | null): NavItem[] => [
  { href: '/partner', key: 'nav.overview', Icon: Home },
  { href: '/partner/inbox', key: 'nav.inbox', Icon: Inbox },
  { href: '/partner/calendar', key: 'nav.calendar', Icon: CalendarDays },
  ...(profile ? OWN[moduleOf(profile)].map((one) => (profile.kind === 'villa' && one.href === '/partner/services' ? { href: one.href, label: 'My villa', Icon: Home } : profile.kind === 'chef' && one.href !== '/partner/conditions' ? (one.href === '/partner/services' ? { href: one.href, label: 'My menus', Icon: ChefHat } : { href: one.href, label: 'My dinners', Icon: UsersRound }) : one)) : []),
  ...(profile?.kind ? [{ href: '/partner/showcase', label: 'Photos and services', Icon: Images }] : []),
  { href: '/partner/reviews', key: 'nav.reviews', Icon: Star },
  { href: '/partner/profile', key: 'nav.profile', Icon: Building2 },
  { href: '/partner/account', key: 'nav.account', Icon: Settings },
]
/** The menu entry of a page. The start page only answers to its own address. */
export const activeIn = (nav: NavItem[], path: string) => nav.find((one) => one.href !== '/partner' && path.startsWith(one.href))?.href ?? (path === '/partner' ? '/partner' : null)
