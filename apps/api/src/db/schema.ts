import type { CarDays, JourneyChoice, ChannelError, ChannexServer, Interest, OutsideChannel, OutsideKind, PartnerDetails, PartnerKind, Prefs, RentalStatus, ServiceDetails, TransportMode } from '@safar/shared'
import { randomUUID } from 'node:crypto'
import {
  boolean,
  date,
  double,
  index,
  decimal,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  unique,
  varchar,
} from 'drizzle-orm/mysql-core'

const id = () =>
  varchar('id', { length: 36 })
    .primaryKey()
    .$defaultFn(() => randomUUID())

export const users = mysqlTable('users', {
  id: id(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  name: varchar('name', { length: 120 }).notNull(),
  phone: varchar('phone', { length: 40 }),
  role: mysqlEnum('role', ['traveller', 'partner', 'admin']).default('traveller').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  lastLoginAt: timestamp('last_login_at'),
  // A blocked account keeps its data but cannot sign in.
  active: boolean('active').default(true).notNull(),
  // Panel settings (language, theme, read notifications) that follow the account.
  prefs: json('prefs').$type<Prefs>(),
})

export const partners = mysqlTable('partners', {
  id: id(),
  // Null while the row is a public partner application: no account exists until an admin approves it.
  userId: varchar('user_id', { length: 36 }).references(() => users.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 200 }).notNull(),
  type: mysqlEnum('type', ['stay', 'activity', 'transport']).notNull(),
  // The module of his dashboard. Chosen once; null on rows from before the modules.
  kind: varchar('kind', { length: 20 }).$type<PartnerKind>(),
  details: json('details').$type<PartnerDetails>(),
  city: varchar('city', { length: 120 }).notNull(),
  phone: varchar('phone', { length: 60 }).notNull(),
  whatsapp: varchar('whatsapp', { length: 60 }).notNull(),
  notes: text('notes'),
  active: boolean('active').default(true).notNull(),
  responseTargetHours: int('response_target_hours').default(24).notNull(),
  // What a new service of this partner starts tagged with; a service's own value wins once set.
  defaultInterests: json('default_interests').$type<string[]>(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

export const services = mysqlTable('services', {
  id: id(),
  partnerId: varchar('partner_id', { length: 36 })
    .references(() => partners.id, { onDelete: 'cascade' })
    .notNull(),
  type: mysqlEnum('type', ['stay', 'activity', 'transport']).notNull(),
  title: varchar('title', { length: 200 }).notNull(),
  city: varchar('city', { length: 120 }).notNull(),
  description: text('description'),
  priceCents: int('price_cents'),
  currency: varchar('currency', { length: 3 }).default('EUR').notNull(),
  unit: mysqlEnum('unit', ['night', 'person', 'group', 'day', 'trip']).notNull(),
  capacity: int('capacity'),
  minNights: int('min_nights').default(1).notNull(),
  season: mysqlEnum('season', ['low', 'high', 'all']).default('all').notNull(),
  active: boolean('active').default(true).notNull(),
  location: varchar('location', { length: 200 }),
  lat: double('lat'),
  lon: double('lon'),
  // Interest keys from the interests table: the list is editable in the admin, so not a fixed union.
  interests: json('interests').$type<string[]>(),
  stayKind: mysqlEnum('stay_kind', ['riad', 'hotel', 'villa']),
  level: mysqlEnum('level', ['essential', 'comfort', 'vip']),
  sourceUrl: varchar('source_url', { length: 500 }),
  imageUrl: varchar('image_url', { length: 500 }),
  imageSourceUrl: varchar('image_source_url', { length: 500 }),
  phone: varchar('phone', { length: 48 }),
  website: varchar('website', { length: 255 }),
  details: json('details').$type<ServiceDetails>(),
})

export const plans = mysqlTable('plans', {
  id: id(),
  // Set when a signed-in traveller creates the plan; null for the no-account flow.
  userId: varchar('user_id', { length: 36 }).references(() => users.id, { onDelete: 'set null' }),
  publicToken: varchar('public_token', { length: 64 }).notNull().unique(),
  travellerName: varchar('traveller_name', { length: 120 }).notNull(),
  travellerContact: varchar('traveller_contact', { length: 255 }).notNull(),
  whatsapp: varchar('whatsapp', { length: 40 }),
  city: varchar('city', { length: 120 }).notNull(),
  // Ordered list of the cities the trip covers; the first one is the arrival city.
  // Null on plans created before the list existed: readers fall back to `city`.
  cities: json('cities').$type<string[]>(),
  // Nights in each of `cities`; null when the whole trip is in one city.
  cityNights: json('city_nights').$type<number[]>(),
  // The place he booked himself in each of `cities`; null where Safar finds the stay.
  cityBooked: json('city_booked').$type<(string | null)[]>(),
  startDate: date('start_date', { mode: 'string' }).notNull(),
  nights: int('nights').notNull(),
  people: int('people').notNull(),
  // Part of `people`, told to the partners.
  children: int('children').default(0).notNull(),
  activities: json('activities').$type<string[]>().notNull().$defaultFn(() => []),
  budgetCents: int('budget_cents').notNull(),
  arrivalAirport: varchar('arrival_airport', { length: 3 }),
  // Null when he flies home from where he landed.
  departureAirport: varchar('departure_airport', { length: 3 }),
  arrivalClock: varchar('arrival_clock', { length: 5 }),
  flightNumber: varchar('flight_number', { length: 12 }),
  returnFlightNumber: varchar('return_flight_number', { length: 12 }),
  departureClock: varchar('departure_clock', { length: 5 }),
  childAges: json('child_ages').$type<number[]>(),
  driverAge: int('driver_age'),
  // The traveller's own words to the partners: never on the shared page.
  notes: varchar('traveller_notes', { length: 500 }),
  // Interest keys from the interests table: the list is editable in the admin, so not a fixed union.
  interests: json('interests').$type<string[]>(),
  stayMode: mysqlEnum('stay_mode', ['recommend', 'booked']).default('recommend').notNull(),
  stayName: varchar('stay_name', { length: 200 }),
  transportMode: varchar('transport_mode', { length: 10 }).$type<TransportMode>().default('driver').notNull(),
  // Every journey between two cities with how he makes it, and the days of the rental car.
  journeys: json('journeys').$type<JourneyChoice[]>(),
  carDays: json('car_days').$type<CarDays>(),
  level: mysqlEnum('level', ['essential', 'comfort', 'vip']).default('comfort').notNull(),
  budgetMode: mysqlEnum('budget_mode', ['set', 'auto']).default('set').notNull(),
  locale: varchar('locale', { length: 5 }).default('en').notNull(),
  status: mysqlEnum('status', [
    'draft',
    'planned',
    'sent',
    'partially_confirmed',
    'confirmed',
    'expired',
    'cancelled',
  ])
    .default('draft')
    .notNull(),
  // Private notes, only returned by the admin routes.
  adminNotes: text('admin_notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

export const planItems = mysqlTable('plan_items', {
  id: id(),
  planId: varchar('plan_id', { length: 36 })
    .references(() => plans.id, { onDelete: 'cascade' })
    .notNull(),
  serviceId: varchar('service_id', { length: 36 })
    .references(() => services.id)
    .notNull(),
  partnerId: varchar('partner_id', { length: 36 })
    .references(() => partners.id)
    .notNull(),
  dayIndex: int('day_index').notNull(),
  quantity: int('quantity').notNull(),
  unitPriceCents: int('unit_price_cents'),
  proposedTotalCents: int('proposed_total_cents'),
  confirmedPriceCents: int('confirmed_price_cents'),
  // What the partner proposes instead, waiting for the traveller. The price is always there while he
  // does; the day and the service only when they change too.
  offeredPriceCents: int('offered_price_cents'),
  offeredDayIndex: int('offered_day_index'),
  offeredServiceId: varchar('offered_service_id', { length: 36 }),
  offerNote: text('offer_note'),
  offeredAt: timestamp('offered_at'),
  status: mysqlEnum('status', ['proposed', 'sent', 'accepted', 'declined', 'expired'])
    .default('proposed')
    .notNull(),
  declineReason: text('decline_reason'),
  sentAt: timestamp('sent_at'),
  answeredAt: timestamp('answered_at'),
})

export const events = mysqlTable('events', {
  id: id(),
  planId: varchar('plan_id', { length: 36 })
    .references(() => plans.id, { onDelete: 'cascade' })
    .notNull(),
  type: varchar('type', { length: 80 }).notNull(),
  payload: json('payload').$type<Record<string, unknown>>().notNull().$defaultFn(() => ({})),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

// The browsers that follow a trip. `lastDay` is the last morning each was told what the day holds.
export const pushSubscriptions = mysqlTable(
  'push_subscriptions',
  {
    id: id(),
    planId: varchar('plan_id', { length: 36 })
      .references(() => plans.id, { onDelete: 'cascade' })
      .notNull(),
    endpointHash: varchar('endpoint_hash', { length: 64 }).notNull(),
    endpoint: varchar('endpoint', { length: 1000 }).notNull(),
    p256dh: varchar('p256dh', { length: 120 }).notNull(),
    auth: varchar('auth', { length: 40 }).notNull(),
    lastDay: varchar('last_day', { length: 10 }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [unique('push_subscriptions_plan_browser').on(table.planId, table.endpointHash)],
)

// Conversation about a trip between the traveller and the Safar team.
export const planMessages = mysqlTable('plan_messages', {
  id: id(),
  planId: varchar('plan_id', { length: 36 })
    .references(() => plans.id, { onDelete: 'cascade' })
    .notNull(),
  author: mysqlEnum('author', ['traveller', 'admin']).notNull(),
  authorName: varchar('author_name', { length: 120 }).notNull(),
  body: text('body').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

// One review per confirmed plan item, written by the traveller after the trip has started.
export const reviews = mysqlTable('reviews', {
  id: id(),
  planItemId: varchar('plan_item_id', { length: 36 })
    .references(() => planItems.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  partnerId: varchar('partner_id', { length: 36 })
    .references(() => partners.id, { onDelete: 'cascade' })
    .notNull(),
  userId: varchar('user_id', { length: 36 })
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  rating: int('rating').notNull(),
  comment: text('comment').notNull(),
  reply: text('reply'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

// Days a partner is closed, for one service or (service_id null) for all of them.
export const partnerBlocks = mysqlTable('partner_blocks', {
  id: id(),
  partnerId: varchar('partner_id', { length: 36 })
    .references(() => partners.id, { onDelete: 'cascade' })
    .notNull(),
  serviceId: varchar('service_id', { length: 36 }).references(() => services.id, { onDelete: 'cascade' }),
  startDate: date('start_date', { mode: 'string' }).notNull(),
  endDate: date('end_date', { mode: 'string' }).notNull(),
  note: varchar('note', { length: 200 }).notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

/** A run of nights; `to` is the morning the room is free again. */
export type NightSpan = { from: string; to: string }

// The calendar link of a room's listing on Airbnb or Booking.com, and the one Safar gives back to it.
export const calendarLinks = mysqlTable('calendar_links', {
  id: id(),
  partnerId: varchar('partner_id', { length: 36 })
    .references(() => partners.id, { onDelete: 'cascade' })
    .notNull(),
  serviceId: varchar('service_id', { length: 36 })
    .references(() => services.id, { onDelete: 'cascade' })
    .notNull(),
  channel: varchar('channel', { length: 12 }).$type<OutsideChannel>().notNull(),
  url: varchar('url', { length: 700 }).notNull().unique(),
  feedToken: varchar('feed_token', { length: 64 }).notNull().unique(),
  // The closed nights that site read from Safar lately: it gives them back as its own closed dates.
  served: json('served').$type<(NightSpan & { at: number })[]>().notNull().$defaultFn(() => []),
  servedAt: timestamp('served_at'),
  triedAt: timestamp('tried_at'),
  syncedAt: timestamp('synced_at'),
  error: varchar('error', { length: 20 }).$type<ChannelError>(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

// What was read from those calendars. `echo` are Safar's own closed nights coming back.
export const outsideReservations = mysqlTable('outside_reservations', {
  id: id(),
  linkId: varchar('link_id', { length: 36 }).references(() => calendarLinks.id, { onDelete: 'set null' }),
  partnerId: varchar('partner_id', { length: 36 })
    .references(() => partners.id, { onDelete: 'cascade' })
    .notNull(),
  serviceId: varchar('service_id', { length: 36 })
    .references(() => services.id, { onDelete: 'cascade' })
    .notNull(),
  channel: varchar('channel', { length: 12 }).$type<OutsideChannel>().notNull(),
  uid: varchar('uid', { length: 255 }).notNull(),
  kind: varchar('kind', { length: 12 }).$type<OutsideKind>().notNull(),
  status: varchar('status', { length: 12 }).$type<'new' | 'confirmed' | 'ignored' | 'cancelled' | 'echo'>().default('new').notNull(),
  startDate: date('start_date', { mode: 'string' }).notNull(),
  endDate: date('end_date', { mode: 'string' }).notNull(),
  guestName: varchar('guest_name', { length: 120 }),
  guestPhone: varchar('guest_phone', { length: 60 }),
  people: int('people'),
  note: varchar('note', { length: 300 }),
  phoneEnd: varchar('phone_end', { length: 4 }),
  pageUrl: varchar('page_url', { length: 300 }),
  // Set when it came over the connection and not from a calendar: the booking at Channex, or the
  // request while the guest still waits for an answer.
  remoteId: varchar('remote_id', { length: 36 }),
  code: varchar('code', { length: 60 }),
  asked: timestamp('asked'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
}, (table) => [index('outside_reservations_service_dates').on(table.serviceId, table.startDate, table.endDate)])
export type OutsideReservationRow = typeof outsideReservations.$inferSelect

// A partner's place at Channex, the company that speaks with Airbnb and Booking.com for Safar.
// `sites` is what he connected there, `since` when its rooms were matched.
export type DirectSite = { id: string; active: boolean; rooms: string[]; since: number }
export const channelAccounts = mysqlTable('channel_accounts', {
  partnerId: varchar('partner_id', { length: 36 })
    .primaryKey()
    .references(() => partners.id, { onDelete: 'cascade' }),
  server: varchar('server', { length: 10 }).$type<ChannexServer>().notNull(),
  propertyId: varchar('property_id', { length: 36 }).notNull().unique(),
  groupId: varchar('group_id', { length: 36 }).notNull(),
  sites: json('sites').$type<Partial<Record<OutsideChannel, DirectSite>>>().notNull().$defaultFn(() => ({})),
  problem: varchar('problem', { length: 20 }).$type<'room' | 'sending'>(),
  syncedAt: timestamp('synced_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})
export type ChannelAccountRow = typeof channelAccounts.$inferSelect

// One room of Safar at Channex. `sent` is what was last sent, so that only changes leave.
export type SentSpan = [from: string, to: string, value: number]
export const channelRooms = mysqlTable('channel_rooms', {
  serviceId: varchar('service_id', { length: 36 })
    .primaryKey()
    .references(() => services.id, { onDelete: 'cascade' }),
  partnerId: varchar('partner_id', { length: 36 })
    .references(() => partners.id, { onDelete: 'cascade' })
    .notNull(),
  roomTypeId: varchar('room_type_id', { length: 36 }).notNull().unique(),
  ratePlanId: varchar('rate_plan_id', { length: 36 }).notNull().unique(),
  sent: json('sent').$type<{ free: SentSpan[]; rates: SentSpan[]; minNights: number }>().notNull().$defaultFn(() => ({ free: [], rates: [], minNights: 0 })),
})
export type ChannelRoomRow = typeof channelRooms.$inferSelect

// Every hand-over of a rental car, from a Safar trip or from the agency's own counter.
export const rentals = mysqlTable('rentals', {
  id: id(),
  partnerId: varchar('partner_id', { length: 36 })
    .references(() => partners.id, { onDelete: 'cascade' })
    .notNull(),
  serviceId: varchar('service_id', { length: 36 })
    .references(() => services.id, { onDelete: 'cascade' })
    .notNull(),
  planItemId: varchar('plan_item_id', { length: 36 })
    .references(() => planItems.id, { onDelete: 'set null' })
    .unique(),
  clientName: varchar('client_name', { length: 120 }).notNull(),
  clientPhone: varchar('client_phone', { length: 60 }),
  licenceNo: varchar('licence_no', { length: 60 }),
  // Wall-clock time in Morocco, "YYYY-MM-DDTHH:MM".
  startAt: varchar('start_at', { length: 16 }).notNull(),
  endAt: varchar('end_at', { length: 16 }).notNull(),
  status: varchar('status', { length: 12 }).$type<RentalStatus>().default('booked').notNull(),
  totalCents: int('total_cents').default(0).notNull(),
  depositCents: int('deposit_cents').default(0).notNull(),
  depositBack: boolean('deposit_back').default(false).notNull(),
  kmOut: int('km_out'),
  kmBack: int('km_back'),
  fuelOut: int('fuel_out'),
  fuelBack: int('fuel_back'),
  note: text('note'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

// Server-side sessions. Only the sha256 hash of the 32-byte cookie token is stored.
export const sessions = mysqlTable('sessions', {
  id: id(),
  userId: varchar('user_id', { length: 36 })
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  tokenHash: varchar('token_hash', { length: 64 }).notNull().unique(),
  // Sliding expiry: extended to now + 30 days while the session is used.
  expiresAt: timestamp('expires_at').notNull(),
  // Hard expiry is enforced as created_at + 90 days.
  createdAt: timestamp('created_at').defaultNow().notNull(),
  ip: varchar('ip', { length: 64 }),
  userAgent: text('user_agent'),
})

export const passwordResets = mysqlTable('password_resets', {
  id: id(),
  userId: varchar('user_id', { length: 36 })
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  tokenHash: varchar('token_hash', { length: 64 }).notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  usedAt: timestamp('used_at'),
})

// One-time codes sent by WhatsApp to prove a phone number at sign-up. Stored hashed, short-lived.
export const phoneVerifications = mysqlTable('phone_verifications', {
  id: id(),
  phone: varchar('phone', { length: 20 }).notNull(),
  codeHash: varchar('code_hash', { length: 64 }).notNull(),
  ip: varchar('ip', { length: 64 }),
  attempts: int('attempts').notNull().default(0),
  expiresAt: timestamp('expires_at').notNull(),
  usedAt: timestamp('used_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
})

// Partner and admin accounts are created by invite only. Single-use token, stored hashed.
export const invites = mysqlTable('invites', {
  id: id(),
  email: varchar('email', { length: 255 }).notNull(),
  role: mysqlEnum('role', ['traveller', 'partner', 'admin']).notNull(),
  partnerId: varchar('partner_id', { length: 36 }).references(() => partners.id, { onDelete: 'set null' }),
  tokenHash: varchar('token_hash', { length: 64 }).notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  acceptedAt: timestamp('accepted_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

// Destination categories managed from the admin panel (used by cities and the /start explorer).
export const categories = mysqlTable('categories', {
  id: id(),
  slug: varchar('slug', { length: 120 }).notNull().unique(),
  name: varchar('name', { length: 120 }).notNull().unique(),
  // Icon key mapped to a lucide icon on the landing pages.
  icon: varchar('icon', { length: 40 }).notNull().default('compass'),
  sortOrder: int('sort_order').notNull().default(0),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
})

// What a traveller enjoys, managed from the admin panel. `key` is what services and plans store,
// so it never changes once saved; the labels and hints are what people read, one column per language.
export const interests = mysqlTable('interests', {
  id: id(),
  key: varchar('key', { length: 40 }).notNull().unique(),
  labelEn: varchar('label_en', { length: 120 }).notNull(),
  labelFr: varchar('label_fr', { length: 120 }).notNull().default(''),
  labelEs: varchar('label_es', { length: 120 }).notNull().default(''),
  labelAr: varchar('label_ar', { length: 120 }).notNull().default(''),
  hintEn: varchar('hint_en', { length: 160 }).notNull().default(''),
  hintFr: varchar('hint_fr', { length: 160 }).notNull().default(''),
  hintEs: varchar('hint_es', { length: 160 }).notNull().default(''),
  hintAr: varchar('hint_ar', { length: 160 }).notNull().default(''),
  icon: varchar('icon', { length: 40 }).notNull().default('compass'),
  sortOrder: int('sort_order').notNull().default(0),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
})

// Where a traveller can land. Active ones are the choices of the planner and the pins of its map;
// trips store the code, so it never changes once saved.
export const airports = mysqlTable('airports', {
  code: varchar('code', { length: 3 }).primaryKey(),
  name: varchar('name', { length: 120 }).notNull(),
  city: varchar('city', { length: 120 }).notNull(),
  lat: double('lat').notNull(),
  lon: double('lon').notNull(),
  sortOrder: int('sort_order').notNull().default(0),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
})

// Destinations managed from the admin panel. `name` is the value stored on partners,
// services and plans (kept as plain text so existing rows keep working); renaming a
// city cascades those columns. `slug` is a stable key used by the landing pages.
export const cities = mysqlTable('cities', {
  id: id(),
  slug: varchar('slug', { length: 120 }).notNull().unique(),
  name: varchar('name', { length: 120 }).notNull().unique(),
  tagline: varchar('tagline', { length: 160 }).notNull().default(''),
  // Category key (categories.slug), e.g. "cities", "deserts", "mountains", "coast".
  category: varchar('category', { length: 120 }).notNull().default('cities'),
  image: varchar('image', { length: 500 }).notNull().default(''),
  // CSS object-position focal point for the city photo, e.g. "50% 38%".
  focus: varchar('focus', { length: 40 }).notNull().default('50% 50%'),
  rating: decimal('rating', { precision: 2, scale: 1, mode: 'number' }).notNull().default(0),
  reviews: varchar('reviews', { length: 40 }).notNull().default(''),
  lat: decimal('lat', { precision: 9, scale: 6, mode: 'number' }).notNull().default(0),
  lon: decimal('lon', { precision: 9, scale: 6, mode: 'number' }).notNull().default(0),
  description: text('description'),
  active: boolean('active').notNull().default(true),
  // Coming soon cities are shown with a "coming soon" badge on the landing page and cannot be booked yet.
  comingSoon: boolean('coming_soon').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
})

// Landing hero slides, managed from the admin panel. The hero is empty by default:
// no rows are seeded, and the hero shows its plain fallback until an admin adds one.
export const heroSlides = mysqlTable('hero_slides', {
  id: id(),
  title: varchar('title', { length: 120 }).notNull(),
  description: varchar('description', { length: 240 }).notNull().default(''),
  // Full-bleed photo behind the hero copy.
  backdropUrl: varchar('backdrop_url', { length: 500 }).notNull(),
  // Portrait photo shown on the slide's card in the hero rail.
  cardUrl: varchar('card_url', { length: 500 }).notNull(),
  // Optional arrow target: /start, #destinations or an absolute URL. Empty = the arrow opens the slide.
  linkUrl: varchar('link_url', { length: 500 }).notNull().default(''),
  // Center of the square card crop, as percentages of the image width/height (0-100).
  // Together with cardCropSize the card zooms to the square around this point.
  cardFocusX: int('card_focus_x').notNull().default(50),
  cardFocusY: int('card_focus_y').notNull().default(50),
  // Side of the square card crop as a percentage of the image height (15-100).
  cardCropSize: int('card_crop_size').notNull().default(60),
  // Created city the slide is linked to (null for a custom slide).
  cityId: varchar('city_id', { length: 36 }).references(() => cities.id, { onDelete: 'set null' }),
  sortOrder: int('sort_order').notNull().default(0),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
})

// Global landing hero copy (headline + subtitle), one row per locale. Seeded
// with the current wording so the hero text is stored in the database too.
export const heroCopy = mysqlTable('hero_copy', {
  id: id(),
  locale: varchar('locale', { length: 8 }).notNull().unique(),
  title: varchar('title', { length: 240 }).notNull(),
  subtitle: varchar('subtitle', { length: 600 }).notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
})

// Linked OpenWA WhatsApp session state, persisted in MySQL so the admin panel
// reflects the connection status, phone number, and latest QR code.
export const whatsappSessions = mysqlTable('whatsapp_sessions', {
  id: id(),
  sessionKey: varchar('session_key', { length: 64 }).notNull().unique(),
  status: mysqlEnum('status', ['disconnected', 'connecting', 'qr_ready', 'connected', 'error'])
    .default('disconnected')
    .notNull(),
  phoneNumber: varchar('phone_number', { length: 40 }),
  pushName: varchar('push_name', { length: 120 }),
  qrDataUrl: text('qr_data_url'),
  lastError: text('last_error'),
  connectedAt: timestamp('connected_at'),
  updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
})

// Audit log of WhatsApp messages sent and received via OpenWA.
export const whatsappMessages = mysqlTable('whatsapp_messages', {
  id: id(),
  sessionKey: varchar('session_key', { length: 64 }).notNull(),
  direction: mysqlEnum('direction', ['outbound', 'inbound']).default('outbound').notNull(),
  toNumber: varchar('to_number', { length: 40 }).notNull(),
  senderName: varchar('sender_name', { length: 120 }),
  message: text('message').notNull(),
  kind: mysqlEnum('kind', ['test', 'partner', 'client']).default('test').notNull(),
  status: mysqlEnum('status', ['sent', 'failed']).notNull(),
  externalId: varchar('external_id', { length: 160 }),
    // Delivery receipts from the socket: server, delivered, read, played, or error.
    ack: varchar('ack', { length: 16 }),
    ackAt: timestamp('ack_at'),
  error: text('error'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

// Outgoing WhatsApp messages waiting their turn. One worker sends them oldest first,
// one at a time with a pause between each, so many trips at once never burst.
export const whatsappOutbox = mysqlTable(
  'whatsapp_outbox',
  {
    id: id(),
    toNumber: varchar('to_number', { length: 40 }).notNull(),
    message: text('message').notNull(),
    // The photo of the service it is about: the text goes out as its caption.
    imageUrl: varchar('image_url', { length: 500 }),
    kind: mysqlEnum('kind', ['test', 'partner', 'client']).default('partner').notNull(),
    // 'confirm' is a booking request, which carries its own links to confirm or decline.
    mode: mysqlEnum('mode', ['text', 'confirm']).default('text').notNull(),
    planId: varchar('plan_id', { length: 36 }),
    partnerId: varchar('partner_id', { length: 36 }),
    status: mysqlEnum('status', ['pending', 'sending', 'sent', 'failed']).default('pending').notNull(),
    attempts: int('attempts').default(0).notNull(),
    notBefore: timestamp('not_before').defaultNow().notNull(),
    externalId: varchar('external_id', { length: 160 }),
    // Delivery receipts from the socket: server, delivered, read, played, or error.
    ack: varchar('ack', { length: 16 }),
    ackAt: timestamp('ack_at'),
    error: text('error'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    sentAt: timestamp('sent_at'),
  },
  (table) => [index('whatsapp_outbox_queue_idx').on(table.status, table.notBefore, table.createdAt)],
)

// Confirm / decline prompts sent over WhatsApp. The recipient answers in the chat
// (1 / yes to confirm, 2 / no to decline) and the inbound listener records it.
export const whatsappConfirmations = mysqlTable('whatsapp_confirmations', {
  id: id(),
  sessionKey: varchar('session_key', { length: 64 }).notNull(),
  toNumber: varchar('to_number', { length: 40 }).notNull(),
  // Alternate chat id (WhatsApp "LID") for the recipient, when known, so a reply
  // that arrives without a phone number can still be matched.
  toLid: varchar('to_lid', { length: 80 }),
  question: text('question').notNull(),
  // Set for a partner's booking request: the answer accepts or declines their lines of this trip.
  planId: varchar('plan_id', { length: 36 }),
  partnerId: varchar('partner_id', { length: 36 }),
  status: mysqlEnum('status', ['pending', 'confirmed', 'declined', 'expired']).default('pending').notNull(),
  externalId: varchar('external_id', { length: 160 }),
  replyText: text('reply_text'),
  replyName: varchar('reply_name', { length: 120 }),
  answeredAt: timestamp('answered_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

// Site-wide settings edited in admin, one JSON value per key.
export const appSettings = mysqlTable('app_settings', {
  key: varchar('setting_key', { length: 64 }).primaryKey(),
  value: json('value').$type<unknown>().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().onUpdateNow().notNull(),
})

// What every admin changed, and when. No foreign key: the line stays when its subject is deleted.
export const adminLog = mysqlTable(
  'admin_log',
  {
    id: id(),
    userId: varchar('user_id', { length: 36 }),
    userName: varchar('user_name', { length: 120 }).notNull(),
    // Method and route, as "PATCH /partners/:id". Never what was typed.
    action: varchar('action', { length: 120 }).notNull(),
    target: varchar('target', { length: 64 }),
    about: varchar('about', { length: 200 }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('admin_log_created_idx').on(table.createdAt)],
)

export type UserRow = typeof users.$inferSelect
export type SessionRow = typeof sessions.$inferSelect
export type InviteRow = typeof invites.$inferSelect
export type PasswordResetRow = typeof passwordResets.$inferSelect
export type PartnerRow = typeof partners.$inferSelect
export type ServiceRow = typeof services.$inferSelect
export type PlanRow = typeof plans.$inferSelect
export type PlanItemRow = typeof planItems.$inferSelect
export type PlanMessageRow = typeof planMessages.$inferSelect
export type EventRow = typeof events.$inferSelect
export type HeroSlideRow = typeof heroSlides.$inferSelect
export type HeroCopyRow = typeof heroCopy.$inferSelect
export type CityRow = typeof cities.$inferSelect
export type CategoryRow = typeof categories.$inferSelect
export type WhatsappSessionRow = typeof whatsappSessions.$inferSelect
export type WhatsappMessageRow = typeof whatsappMessages.$inferSelect
export type WhatsappConfirmationRow = typeof whatsappConfirmations.$inferSelect
