import { quoteSchema } from './currency.js'
import { z } from 'zod'
import { ALL_SPECIALTIES, CAR_FEATURES, CAR_GROUPS, extraSchema, homeSchema, MAX_OFFER_PHOTOS, MAX_PHOTOS, ONBOARD, outingSchema, papersSchema, partnerPhotoSchema, ROADS, ROOM_FEATURES, setupSchema, sleepsSchema } from './characteristics.js'
import { LEVELS } from './interests.js'
import { addDaysIso } from './timeline.js'
import type { ServiceType } from './types.js'

/**
 * Every partner runs one kind of business. It is chosen once, in the form on the landing page, and
 * decides which module of the partner dashboard he works with: what he sells, how it is priced,
 * what he asks from a traveller and what his home page watches over.
 */
export const PARTNER_KINDS = {
  stay: ['riad', 'hotel', 'villa'],
  transport: ['driver', 'rental'],
  activity: ['guide', 'company', 'chef'],
} as const satisfies Record<ServiceType, readonly string[]>
export type PartnerKind = (typeof PARTNER_KINDS)[ServiceType][number]
export const ALL_PARTNER_KINDS = ['riad', 'hotel', 'villa', 'driver', 'rental', 'guide', 'company', 'chef'] as const satisfies readonly PartnerKind[]
export const kindFits = (type: ServiceType, kind: PartnerKind) => (PARTNER_KINDS[type] as readonly string[]).includes(kind)

export type PartnerModule = 'stay' | 'driver' | 'rental' | 'activity'
export const moduleOf = (partner: { type: ServiceType; kind?: PartnerKind | null }): PartnerModule =>
  partner.type === 'transport' ? (partner.kind === 'rental' ? 'rental' : 'driver') : partner.type

/* ---------- Choices ---------- */

/** What a traveller must bring. The partner decides; nothing here is presented as the law. */
export const DOCUMENTS = ['passport', 'id_card', 'marriage_certificate', 'driving_licence', 'international_licence', 'credit_card', 'medical_certificate', 'travel_insurance'] as const
export type DocumentKind = (typeof DOCUMENTS)[number]
export const HOUSE_RULES = ['no_smoking', 'no_parties', 'no_pets', 'quiet_hours', 'no_visitors', 'children_welcome'] as const
export const AMENITIES = ['wifi', 'breakfast', 'pool', 'air_conditioning', 'heating', 'parking', 'hammam', 'terrace', 'kitchen', 'restaurant', 'washing_machine', 'step_free', 'garden', 'barbecue', 'fireplace', 'tv', 'spa', 'gym', 'lift', 'sea_view'] as const
export const SPOKEN = ['ar', 'fr', 'en', 'es', 'de', 'it'] as const
export const GEARBOXES = ['manual', 'automatic'] as const
export const FUELS = ['diesel', 'petrol', 'hybrid', 'electric'] as const
export const FUEL_POLICIES = ['full_full', 'same_level'] as const
export const PICKUPS = ['agency', 'airport', 'stay'] as const
export const TRANSPORT_MODES = ['driver', 'rental', 'none'] as const
export type TransportMode = (typeof TRANSPORT_MODES)[number]

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM')
const cents = z.number().int().min(0).max(10_000_000)
const percent = z.number().int().min(0).max(300)
const few = (max: number) => z.number().int().min(0).max(max)
const line = (max: number) => z.string().trim().max(max)

/* ---------- What a business is like ---------- */

export const tariffSchema = z.object({
  baseCents: cents,
  perKmCents: cents,
  minimumCents: cents,
  freeWaitMinutes: few(600),
  waitHourCents: cents,
  nightPercent: percent,
  nightFrom: clock,
  nightUntil: clock,
  /** The way back, as a share of the way there. */
  returnPercent: percent,
  /** The driver and his car for a whole day; 0 when he does not offer it. */
  dayCents: cents,
  dayKm: few(2000),
})
export type Tariff = z.infer<typeof tariffSchema>
export const NEW_TARIFF: Tariff = { baseCents: 500, perKmCents: 60, minimumCents: 1500, freeWaitMinutes: 45, waitHourCents: 800, nightPercent: 25, nightFrom: '22:00', nightUntil: '06:00', returnPercent: 80, dayCents: 9000, dayKm: 200 }

export const vehicleSchema = z.object({
  make: line(60),
  model: line(60),
  year: z.number().int().min(1980).max(2100),
  plate: line(20),
  seats: z.number().int().min(1).max(60),
  bags: few(60),
  level: z.enum(LEVELS),
  ac: z.boolean(),
  onboard: z.array(z.enum(ONBOARD)).max(ONBOARD.length),
})
export type Vehicle = z.infer<typeof vehicleSchema>

export const partnerDetailsSchema = z
  .object({
    documents: z.array(z.enum(DOCUMENTS)).max(DOCUMENTS.length),
    languages: z.array(z.enum(SPOKEN)).max(SPOKEN.length),
    /** Free cancellation until this many hours before. */
    cancelHours: few(720),
    /** Number of his licence, badge or approval. Only the Safar team sees it. */
    licence: line(80),
    address: line(200),
    /** First idea of his price, given in the application. */
    fromCents: cents,
    // Stays
    checkIn: clock,
    checkInUntil: clock,
    checkOut: clock,
    rules: z.array(z.enum(HOUSE_RULES)).max(HOUSE_RULES.length),
    moreRules: line(1000),
    amenities: z.array(z.enum(AMENITIES)).max(AMENITIES.length),
    /** Per person and night, paid at the place. */
    touristTaxCents: cents,
    roomCount: few(500),
    // Drivers
    tariff: tariffSchema,
    vehicle: vehicleSchema.partial(),
    // Car rental agencies
    fleetCount: few(5000),
    minAge: few(99),
    licenceYears: few(50),
    openFrom: clock,
    openUntil: clock,
    pickups: z.array(z.enum(PICKUPS)).max(PICKUPS.length),
    deliveryCents: cents,
    fuelPolicy: z.enum(FUEL_POLICIES),
    // Activities
    pickupIncluded: z.boolean(),
    insured: z.boolean(),
    firstAid: z.boolean(),
    // Everyone: see characteristics.ts
    specialties: z.array(z.enum(ALL_SPECIALTIES)).max(ALL_SPECIALTIES.length),
    /** A few words about him, for travellers. */
    intro: line(1500),
    photos: z.array(partnerPhotoSchema).max(MAX_PHOTOS),
    place: z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) }).nullable(),
    home: homeSchema,
    extras: z.array(extraSchema).max(40),
    roads: z.array(z.enum(ROADS)).max(ROADS.length),
    years: few(80),
    teamSize: few(1000),
    papers: papersSchema,
    /** Where the invitation of an approved application goes. */
    email: z.union([z.literal(''), z.email().max(255)]),
    /** The language he applied in: Safar writes to him in it until he chooses one in his account. */
    locale: z.enum(['en', 'fr', 'ar', 'es']),
    /** How far he is with the first sign-in. Missing for a business from before it. */
    setup: setupSchema,
    /** His prices as he wrote them, when it was not in euros. */
    quote: quoteSchema.nullable(),
  })
  .partial()
export type PartnerDetails = z.infer<typeof partnerDetailsSchema>

/** The part of it a traveller reads before he books: never the papers, the plate or the private numbers. */
export type PartnerTerms = Omit<PartnerDetails, 'licence' | 'fromCents' | 'roomCount' | 'fleetCount' | 'vehicle' | 'papers' | 'email' | 'locale' | 'setup' | 'quote'> & { name: string; kind: PartnerKind | null; vehicle?: Omit<Partial<Vehicle>, 'plate'> }
export function termsOf(partner: { name: string; kind: PartnerKind | null; details: PartnerDetails | null }): PartnerTerms {
  const { licence: _licence, fromCents: _from, roomCount: _rooms, fleetCount: _fleet, papers: _papers, email: _email, locale: _locale, setup: _setup, quote: _quote, vehicle, ...open } = (partner.details ?? {}) as PartnerDetails
  const { plate: _plate, ...car } = vehicle ?? {}
  return { ...open, ...(vehicle ? { vehicle: car } : {}), name: partner.name, kind: partner.kind }
}
/** An approved partner fills in his business before he works with the dashboard. */
export const needsSetup = (partner: { kind: PartnerKind | null; active: boolean; details: PartnerDetails | null }) => partner.active && partner.kind !== null && partner.details?.setup?.done === false

/* ---------- What one offer is like ---------- */

export const carSchema = z.object({
  make: line(60),
  model: line(60),
  year: z.number().int().min(1980).max(2100),
  plate: line(20),
  gearbox: z.enum(GEARBOXES),
  fuel: z.enum(FUELS),
  doors: few(9),
  bags: few(20),
  ac: z.boolean(),
  /** 0 is unlimited. */
  kmPerDay: few(5000),
  extraKmCents: cents,
  depositCents: cents,
  /** Taken off from seven days on. */
  weekPercent: z.number().int().min(0).max(90),
  /** Its class in the fleet. */
  group: z.enum(CAR_GROUPS).optional(),
  features: z.array(z.enum(CAR_FEATURES)).max(CAR_FEATURES.length).optional(),
})
export type Car = z.infer<typeof carSchema>

const townSchema = z.object({ name: line(120).min(1), lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) })
export type Town = z.infer<typeof townSchema>

export const serviceDetailsSchema = z
  .object({
    /** The first one is the picture of the offer. */
    photos: z.array(partnerPhotoSchema).max(MAX_OFFER_PHOTOS),
    // A room, or the whole house
    rooms: z.number().int().min(1).max(500),
    beds: few(100),
    sleeps: sleepsSchema,
    areaM2: few(100_000),
    features: z.array(z.enum(ROOM_FEATURES)).max(ROOM_FEATURES.length),
    baths: few(50),
    weekendCents: cents,
    highCents: cents,
    /** Prices of single nights, which win over every other one. */
    nightPrices: z.record(z.string().regex(/^\d{4}-\d{2}-\d{2}$/), cents.min(1)),
    // A car to rent
    car: carSchema,
    // Kept in step with a driver's tariff, never written by hand
    ride: z.enum(['fare', 'day']),
    /** The two ends of a ride with a fixed price. */
    route: z.object({ from: townSchema, to: townSchema }),
    // An activity
    outing: outingSchema,
    /** What he pays on top. */
    excludes: line(600),
    minutes: few(20_160),
    slots: z.array(clock).max(12),
    /** 0 is Sunday. Empty means every day. */
    weekdays: z.array(z.number().int().min(0).max(6)).max(7),
    minPeople: few(100),
    minAge: few(99),
    languages: z.array(z.enum(SPOKEN)).max(SPOKEN.length),
    includes: line(600),
    bring: line(600),
    meeting: line(300),
    cutoffHours: few(720),
    guide: line(120),
    /** One group at a time. */
    private: z.boolean(),
    /** Of a private chef: what he cooks, course by course. */
    menu: line(1500),
    /** The chef of a stay, who cooks for its guests only. Set by the API, never by the form. */
    house: z.boolean(),
    /** His prices as he wrote them, `priceCents` included, when it was not in euros. */
    quote: quoteSchema.nullable(),
  })
  .partial()
export type ServiceDetails = z.infer<typeof serviceDetailsSchema>

/* ---------- Prices ---------- */

/** June to September, as everywhere in the catalogue. */
export function isHighSeason(date: string): boolean {
  const month = Number(date.slice(5, 7))
  return month >= 6 && month <= 9
}
export const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay()

type Offer = { priceCents: number | null; details?: ServiceDetails | null }

/** One night: its own price, or the highest of the usual, weekend (Friday, Saturday) and high season ones. */
export function nightCents({ priceCents, details }: Offer, day: string): number {
  const own = details?.nightPrices?.[day]
  if (own) return own
  const weekend = [5, 6].includes(weekdayOf(day)) ? (details?.weekendCents ?? 0) : 0
  const high = isHighSeason(day) ? (details?.highCents ?? 0) : 0
  return Math.max(weekend, high) || (priceCents ?? 0)
}
export function nightsCents(offer: Offer, startDate: string, nights: number): number {
  let sum = 0
  for (let night = 0; night < nights; night += 1) sum += nightCents(offer, addDaysIso(startDate, night))
  return sum
}

/** One day of a rental, with the reduction of a long one. */
export const carDayCents = ({ priceCents, details }: Offer, days: number) =>
  Math.round((priceCents ?? 0) * (days >= 7 ? 1 - (details?.car?.weekPercent ?? 0) / 100 : 1))

const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
export function isNightRide(tariff: Tariff, at: string | null | undefined): boolean {
  if (!at) return false
  const [time, from, until] = [minutesOf(at), minutesOf(tariff.nightFrom), minutesOf(tariff.nightUntil)]
  return from > until ? time >= from || time < until : time >= from && time < until
}
/** The price of a road: start and kilometres, the way back, the night, the waiting, never under the minimum. */
export function rideCents(tariff: Tariff, km: number, options: { at?: string | null; back?: boolean; waitMinutes?: number } = {}): number {
  let sum = tariff.baseCents + tariff.perKmCents * Math.max(0, km)
  if (options.back) sum *= 1 + tariff.returnPercent / 100
  if (isNightRide(tariff, options.at)) sum *= 1 + tariff.nightPercent / 100
  sum += (Math.max(0, (options.waitMinutes ?? 0) - tariff.freeWaitMinutes) / 60) * tariff.waitHourCents
  return Math.max(tariff.minimumCents, Math.round(sum / 10) * 10)
}

/* ---------- Rentals ---------- */

export const RENTAL_STATUSES = ['booked', 'out', 'back', 'cancelled'] as const
export type RentalStatus = (typeof RENTAL_STATUSES)[number]
/** Day and time on Morocco's clock. */
const moment = z.string().regex(/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/, 'Use YYYY-MM-DDTHH:MM')

export const rentalInputSchema = z.object({
  serviceId: z.string().uuid(),
  clientName: line(120).min(2),
  clientPhone: line(60).nullish(),
  licenceNo: line(60).nullish(),
  startAt: moment,
  endAt: moment,
  totalCents: cents,
  depositCents: cents.default(0),
  note: line(1000).nullish(),
})
export const rentalUpdateSchema = z
  .object({
    status: z.enum(RENTAL_STATUSES),
    clientName: line(120).min(2),
    clientPhone: line(60).nullable(),
    licenceNo: line(60).nullable(),
    startAt: moment,
    endAt: moment,
    totalCents: cents,
    depositCents: cents,
    depositBack: z.boolean(),
    kmOut: few(9_999_999),
    kmBack: few(9_999_999),
    /** Tank, in eighths. */
    fuelOut: few(8),
    fuelBack: few(8),
    note: line(1000).nullable(),
  })
  .partial()
export type RentalInput = z.infer<typeof rentalInputSchema>
export type RentalUpdate = z.infer<typeof rentalUpdateSchema>

export type RentalDto = {
  id: string
  serviceId: string
  /** Set when the rental comes from a Safar trip. */
  planItemId: string | null
  clientName: string
  clientPhone: string | null
  licenceNo: string | null
  startAt: string
  endAt: string
  status: RentalStatus
  totalCents: number
  depositCents: number
  depositBack: boolean
  kmOut: number | null
  kmBack: number | null
  fuelOut: number | null
  fuelBack: number | null
  note: string | null
}

const dayMs = 86_400_000
export const rentalDays = (startAt: string, endAt: string) => Math.max(1, Math.ceil((Date.parse(`${endAt}:00Z`) - Date.parse(`${startAt}:00Z`)) / dayMs))
/** What the kilometres over the allowance cost at the return. */
export function extraKmCents(car: Car | undefined, rental: Pick<RentalDto, 'startAt' | 'endAt' | 'kmOut' | 'kmBack'>): number {
  if (!car || !car.kmPerDay || rental.kmOut === null || rental.kmBack === null) return 0
  return Math.max(0, rental.kmBack - rental.kmOut - car.kmPerDay * rentalDays(rental.startAt, rental.endAt)) * car.extraKmCents
}
