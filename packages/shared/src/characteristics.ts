import { z } from 'zod'
import type { PartnerKind, PartnerModule } from './modules.js'

/**
 * What makes one business different from another of the same kind: its specialities, its rooms, its
 * priced services, its photos and its papers. Asked for shortly in the application on the landing
 * page and in full the first time an approved partner signs in.
 */

const cents = z.number().int().min(0).max(10_000_000)
const few = (max: number) => z.number().int().min(0).max(max)
const line = (max: number) => z.string().trim().max(max)
/** A date, or nothing yet. */
const date = z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')])
const some = <const T extends readonly [string, ...string[]]>(all: T) => z.array(z.enum(all)).max(all.length)

/* ---------- Specialities ---------- */

/** Every sort of outing. */
export const OUTINGS = ['city_walk', 'day_trip', 'quad', 'camel', 'balloon', 'hammam', 'cooking', 'water', 'trek', 'bike', 'desert', 'workshop', 'private_chef'] as const
export type OutingKind = (typeof OUTINGS)[number]
/** What a private chef cooks. */
export const CUISINES = ['moroccan', 'mediterranean', 'french_cuisine', 'seafood', 'barbecue_grill', 'plant_based', 'pastry'] as const
export type Cuisine = (typeof CUISINES)[number]
/** The classes of a rental fleet. */
export const CAR_GROUPS = ['city_car', 'suv', 'luxury', 'van', 'motorbike', 'camper'] as const
export type CarGroup = (typeof CAR_GROUPS)[number]

/** What a business is exactly, within its kind. */
export const SPECIALTIES = {
  riad: ['traditional_riad', 'guest_house', 'kasbah'],
  hotel: ['classic_hotel', 'residence', 'hostel', 'desert_camp'],
  villa: ['whole_villa', 'apartment', 'country_house'],
  driver: ['tourist_car', 'grand_taxi', 'off_road', 'minibus', 'coach'],
  rental: CAR_GROUPS,
  guide: ['city_guide', 'nature_guide'],
  company: OUTINGS,
  chef: CUISINES,
} as const satisfies Record<PartnerKind, readonly string[]>
export type Specialty = (typeof SPECIALTIES)[PartnerKind][number]
export const ALL_SPECIALTIES = Object.values(SPECIALTIES).flat() as [Specialty, ...Specialty[]]
/** A fleet has several classes, a company several activities and a chef several cuisines; anything else is one thing. */
export const manySpecialties = (kind: PartnerKind) => kind === 'rental' || kind === 'company' || kind === 'chef'
/** The seats a vehicle of this class usually has, to start with. */
export const USUAL_SEATS: Partial<Record<Specialty, number>> = { tourist_car: 4, grand_taxi: 6, off_road: 5, minibus: 17, coach: 48 }

/* ---------- Photos ---------- */

/** Where the API keeps what a partner uploads: a folder of his own, one name per photo. */
export const PARTNER_PHOTO = /^\/media\/partners\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp|avif)$/
export const partnerPhotoSchema = z.string().max(200).regex(PARTNER_PHOTO, 'Upload the photo first')
export const MAX_PHOTOS = 40
export const MAX_OFFER_PHOTOS = 12
/** Photos a business needs before travellers see it. */
export const MIN_PHOTOS: Record<PartnerModule, number> = { stay: 5, driver: 2, rental: 1, activity: 3 }

/* ---------- Places to sleep ---------- */

export const BEDS = ['double', 'single', 'sofa', 'bunk'] as const
export type BedKind = (typeof BEDS)[number]
export const sleepsSchema = z.object({ double: few(20), single: few(20), sofa: few(20), bunk: few(20) }).partial()
export type Sleeps = z.infer<typeof sleepsSchema>
const PLACES: Record<BedKind, number> = { double: 2, single: 1, sofa: 1, bunk: 2 }
export const bedsIn = (sleeps: Sleeps | undefined) => BEDS.reduce((sum, bed) => sum + (sleeps?.[bed] ?? 0), 0)
export const sleepersIn = (sleeps: Sleeps | undefined) => BEDS.reduce((sum, bed) => sum + (sleeps?.[bed] ?? 0) * PLACES[bed], 0)

export const STAFF = ['housekeeper', 'cook', 'concierge', 'guard', 'reception_24h'] as const
export const homeSchema = z
  .object({
    bedrooms: few(500),
    salons: few(100),
    bathrooms: few(500),
    floors: few(60),
    areaM2: few(100_000),
    guests: few(5000),
    /** Official stars; 0 when it is not classified. */
    stars: few(5),
    /** The beds of every bedroom, in order. Only for a place let as a whole. */
    sleeps: z.array(sleepsSchema).max(40),
    /** The beds of the salons together. */
    salonSleeps: sleepsSchema,
    staff: some(STAFF),
    /** Once per stay, paid at the place. */
    cleaningCents: cents,
    /** Given back at the end. */
    depositCents: cents,
  })
  .partial()
export type Home = z.infer<typeof homeSchema>

export const ROOM_FEATURES = ['private_bathroom', 'air_conditioning', 'heating', 'balcony', 'patio_view', 'tv', 'safe', 'minibar', 'kettle', 'desk'] as const

/* ---------- Vehicles ---------- */

export const ONBOARD = ['wifi', 'water', 'charger', 'child_seat', 'screen', 'microphone', 'fridge', 'wheelchair'] as const
/** The roads a driver takes. */
export const ROADS = ['airport', 'city', 'between_cities', 'mountains', 'desert'] as const
export const CAR_FEATURES = ['gps', 'bluetooth', 'camera', 'cruise', 'four_wheel', 'sunroof', 'roof_rack', 'helmets'] as const

/* ---------- Outings ---------- */

export const EFFORTS = ['easy', 'moderate', 'hard'] as const
export const GEAR = ['helmet', 'goggles', 'gloves', 'life_jacket', 'wetsuit', 'board', 'poles', 'tent', 'apron', 'towel', 'materials'] as const
export const MEALS = ['tea', 'breakfast', 'lunch', 'dinner'] as const
export const NOT_FOR = ['pregnancy', 'back', 'heart', 'small_children', 'reduced_mobility'] as const
export const outingSchema = z
  .object({
    kind: z.enum(OUTINGS),
    effort: z.enum(EFFORTS),
    distanceKm: few(2000),
    ascentM: few(9000),
    /** Youngest age to drive, when it is not the one to take part. */
    driverAge: few(99),
    maxKg: few(300),
    minHeightCm: few(250),
    gear: some(GEAR),
    meals: some(MEALS),
    notFor: some(NOT_FOR),
    cuisines: some(CUISINES),
    licence: z.boolean(),
    swim: z.boolean(),
    /** Women and men apart. */
    separate: z.boolean(),
    market: z.boolean(),
    vegetarian: z.boolean(),
    keep: z.boolean(),
    tickets: z.boolean(),
    overnight: z.boolean(),
    beginners: z.boolean(),
    /** Of a chef: he shops, and leaves the kitchen clean. */
    groceries: z.boolean(),
    cleanup: z.boolean(),
  })
  .partial()
export type Outing = z.infer<typeof outingSchema>

type Ask = { numbers?: ('distanceKm' | 'ascentM' | 'driverAge' | 'maxKg' | 'minHeightCm')[]; yes?: ('licence' | 'swim' | 'separate' | 'market' | 'vegetarian' | 'keep' | 'tickets' | 'overnight' | 'beginners' | 'groceries' | 'cleanup')[]; gear?: (typeof GEAR)[number][]; effort?: boolean; meals?: boolean; notFor?: boolean; cuisines?: boolean }
/** What each sort of outing is asked. A camel ride has a weight limit, a cooking class a market. */
export const OUTING_ASKS: Record<OutingKind, Ask> = {
  city_walk: { effort: true, numbers: ['distanceKm'], yes: ['tickets'] },
  day_trip: { numbers: ['distanceKm'], meals: true, yes: ['tickets'] },
  quad: { numbers: ['driverAge', 'distanceKm'], gear: ['helmet', 'goggles', 'gloves'], yes: ['licence', 'beginners'], notFor: true },
  camel: { numbers: ['maxKg'], meals: true, yes: ['beginners'], notFor: true },
  balloon: { numbers: ['maxKg', 'minHeightCm'], meals: true, notFor: true },
  hammam: { gear: ['towel', 'materials'], yes: ['separate'], notFor: true },
  cooking: { gear: ['apron', 'materials'], yes: ['market', 'vegetarian'] },
  water: { gear: ['board', 'wetsuit', 'life_jacket', 'helmet'], yes: ['swim', 'beginners'], notFor: true },
  trek: { effort: true, numbers: ['distanceKm', 'ascentM'], gear: ['poles', 'tent'], meals: true, yes: ['overnight'], notFor: true },
  bike: { effort: true, numbers: ['distanceKm', 'ascentM'], gear: ['helmet', 'gloves'], yes: ['beginners'], notFor: true },
  desert: { meals: true, gear: ['tent'], yes: ['overnight'], notFor: true },
  workshop: { gear: ['apron', 'materials'], yes: ['keep', 'beginners'] },
  private_chef: { cuisines: true, yes: ['groceries', 'cleanup', 'vegetarian', 'market'] },
}

/* ---------- Services with a price ---------- */

export const EXTRA_UNITS = ['person', 'night', 'day', 'once'] as const
export type ExtraUnit = (typeof EXTRA_UNITS)[number]
/** What this sort of business usually offers on top, with the way it is usually counted. */
export const EXTRAS = {
  stay: [
    ['breakfast', 'person'],
    ['lunch', 'person'],
    ['dinner', 'person'],
    ['private_cook', 'day'],
    ['airport_transfer', 'once'],
    ['hammam', 'person'],
    ['massage', 'person'],
    ['laundry', 'once'],
    ['extra_bed', 'night'],
    ['baby_cot', 'night'],
    ['parking', 'night'],
    ['pool_heating', 'day'],
    ['late_check_out', 'once'],
  ],
  driver: [
    ['child_seat', 'once'],
    ['name_sign', 'once'],
    ['extra_stop', 'once'],
    ['extra_luggage', 'once'],
    ['driver_night', 'night'],
  ],
  rental: [
    ['second_driver', 'day'],
    ['full_insurance', 'day'],
    ['gps', 'day'],
    ['child_seat', 'day'],
    ['wifi_router', 'day'],
    ['roof_rack', 'day'],
    ['one_way', 'once'],
    ['night_pickup', 'once'],
  ],
  activity: [
    ['hotel_pickup', 'person'],
    ['private_group', 'once'],
    ['photos', 'once'],
    ['lunch', 'person'],
    ['equipment', 'person'],
    ['travel_insurance', 'person'],
  ],
} as const satisfies Record<PartnerModule, readonly (readonly [string, ExtraUnit])[]>
export type ExtraId = (typeof EXTRAS)[PartnerModule][number][0]
export const extraSchema = z.object({
  /** One of EXTRAS, or "own-1" with a name of his. */
  id: line(40).min(1),
  name: line(80).optional(),
  /** 0 is included in the price. */
  cents,
  per: z.enum(EXTRA_UNITS),
})
export type Extra = z.infer<typeof extraSchema>

/* ---------- Papers: only the partner and the Safar team see them ---------- */

export const papersSchema = z
  .object({
    /** Until when the licence, approval or guide card is good. */
    licenceUntil: date,
    register: line(80),
    taxId: line(80),
    /** The permit of the vehicle itself, beside the one of the business. */
    vehiclePermit: line(80),
    inspectedUntil: date,
    insurer: line(120),
    policy: line(80),
    insuredUntil: date,
  })
  .partial()
export type Papers = z.infer<typeof papersSchema>
const COMPANY = ['register', 'taxId', 'insurer', 'policy', 'insuredUntil'] as const satisfies readonly (keyof Papers)[]
export const PAPERS: Record<PartnerKind, readonly (keyof Papers)[]> = {
  riad: COMPANY,
  hotel: COMPANY,
  villa: COMPANY,
  driver: ['licenceUntil', 'vehiclePermit', 'inspectedUntil', 'insurer', 'policy', 'insuredUntil'],
  rental: ['licenceUntil', ...COMPANY],
  guide: ['licenceUntil', 'insurer', 'policy', 'insuredUntil'],
  company: ['licenceUntil', ...COMPANY],
  chef: ['register', 'taxId', 'insurer', 'policy', 'insuredUntil'],
}

/* ---------- The first sign-in ---------- */

export const SETUP_STEPS = {
  riad: ['photos', 'home', 'place', 'offers', 'extras', 'rules', 'papers'],
  hotel: ['photos', 'home', 'place', 'offers', 'extras', 'rules', 'papers'],
  villa: ['photos', 'home', 'place', 'price', 'extras', 'rules', 'papers'],
  driver: ['photos', 'vehicle', 'tariff', 'extras', 'rules', 'papers'],
  rental: ['photos', 'place', 'offers', 'extras', 'rules', 'papers'],
  guide: ['photos', 'team', 'place', 'offers', 'extras', 'rules', 'papers'],
  company: ['photos', 'team', 'place', 'offers', 'extras', 'rules', 'papers'],
  // He comes to the traveller, and his menus say what there is: no meeting point, no extras.
  chef: ['photos', 'team', 'offers', 'rules', 'papers'],
} as const satisfies Record<PartnerKind, readonly string[]>
export type SetupStep = (typeof SETUP_STEPS)[PartnerKind][number]
export const setupSchema = z.object({ step: few(20), done: z.boolean() })
export type Setup = z.infer<typeof setupSchema>
export const NEW_SETUP: Setup = { step: 0, done: false }
