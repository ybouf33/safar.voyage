import {
  Activity,
  Building2,
  Car,
  Compass,
  FileText,
  GalleryHorizontalEnd,
  Gauge,
  KeyRound,
  Layers,
  LayoutDashboard,
  Link2,
  ListChecks,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  MessagesSquare,
  Plane,
  Send,
  Settings2,
  Star,
  Tags,
  UsersRound,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import type { Tone } from '@/components/dash/me/parts'

/** What a red number in the menu counts. */
export type NavCount = 'trips' | 'messages' | 'partners' | 'inbox' | 'queue'
export type NavPage = { href: string; label: string; note: string; Icon: LucideIcon; tone: Tone; count?: NavCount }
/** A group with one page is a plain link, the others open a menu. */
export type NavGroup = { label: string; pages: NavPage[] }

export const NAV: NavGroup[] = [
  { label: 'Dashboard', pages: [{ href: '/admin', label: 'Dashboard', note: 'What waits for you today', Icon: LayoutDashboard, tone: 'sun' }] },
  {
    label: 'Trips',
    pages: [
      { href: '/admin/plans', label: 'Trips', note: 'Every request, from draft to confirmed', Icon: FileText, tone: 'sun', count: 'trips' },
      { href: '/admin/bookings', label: 'Bookings', note: 'What each partner was asked and answered', Icon: ListChecks, tone: 'mint' },
      { href: '/admin/messages', label: 'Messages', note: 'Conversations with travellers', Icon: MessagesSquare, tone: 'sky', count: 'messages' },
      { href: '/admin/reviews', label: 'Reviews', note: 'What travellers say after the trip', Icon: Star, tone: 'peach' },
    ],
  },
  {
    label: 'Partners',
    pages: [
      { href: '/admin/partners', label: 'Partners', note: 'Registrations, companies and invites', Icon: Building2, tone: 'sun', count: 'partners' },
      { href: '/admin/catalogue', label: 'Services', note: 'Rooms, activities, rides and cars', Icon: Layers, tone: 'mint' },
      { href: '/admin/rentals', label: 'Car rentals', note: 'Cars out now and cars due back', Icon: Car, tone: 'sky' },
    ],
  },
  { label: 'Accounts', pages: [{ href: '/admin/users', label: 'Accounts', note: 'Travellers, partners and administrators', Icon: UsersRound, tone: 'sky' }] },
  { label: 'Finance', pages: [{ href: '/admin/finance', label: 'Finance', note: 'Confirmed bookings, by month of arrival', Icon: Wallet, tone: 'mint' }] },
  {
    label: 'WhatsApp',
    pages: [
      { href: '/admin/whatsapp/inbox', label: 'Received messages', note: 'What partners and travellers write', Icon: MessageCircle, tone: 'mint', count: 'inbox' },
      { href: '/admin/whatsapp/queue', label: 'Sending queue', note: 'Messages that wait, left or failed', Icon: Send, tone: 'sky', count: 'queue' },
      { href: '/admin/whatsapp', label: 'Settings and test', note: 'Connection, history and a test message', Icon: Settings2, tone: 'grey' },
      { href: '/admin/whatsapp/link', label: 'Link a phone', note: 'Scan the QR code', Icon: Link2, tone: 'grey' },
    ],
  },
  {
    label: 'Website',
    pages: [
      { href: '/admin/hero', label: 'Home page slides', note: 'Pictures and titles of the home page', Icon: GalleryHorizontalEnd, tone: 'sun' },
      { href: '/admin/cities', label: 'Cities', note: 'Cities, photos and descriptions', Icon: MapPin, tone: 'stay' },
      { href: '/admin/airports', label: 'Airports', note: 'Where travellers can land', Icon: Plane, tone: 'sky' },
      { href: '/admin/categories', label: 'Categories', note: 'Groups of cities', Icon: Tags, tone: 'peach' },
      { href: '/admin/interests', label: 'Interests', note: 'What travellers can ask for', Icon: Compass, tone: 'mint' },
      { href: '/admin/map', label: 'Map', note: 'How the trip map looks', Icon: MapIcon, tone: 'mint' },
      { href: '/admin/keys', label: 'API keys', note: 'Airbnb, Booking.com and address search', Icon: KeyRound, tone: 'grey' },
      { href: '/admin/activity', label: 'Activity log', note: 'Who did what, and when', Icon: Activity, tone: 'sky' },
      { href: '/admin/system', label: 'System status', note: 'Database, WhatsApp and website', Icon: Gauge, tone: 'mint' },
    ],
  },
]

export const PAGES = NAV.flatMap((group) => group.pages)

/** The page of the menu this address belongs to: the longest one that fits. */
export function pageOf(path: string): NavPage | null {
  const fits = PAGES.filter((page) => path === page.href || (page.href !== '/admin' && path.startsWith(`${page.href}/`)))
  return fits.sort((a, b) => b.href.length - a.href.length)[0] ?? null
}
