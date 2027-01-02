import { z } from 'zod'
import { CHEF_EVENINGS } from '../chef.js'
import { airportRidesSchema, carDaysSchema, journeyChoiceSchema } from '../journeys.js'
import { TRANSPORT_MODES } from '../modules.js'
import { ARRIVAL_TIMES, BUDGET_MODES, LEVELS, PACES, STAY_KINDS, STAY_MODES } from '../interests.js'

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')

/** Today in Morocco, the timezone every trip date is read in. */
const moroccoToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(new Date())

/** A real calendar day, today or later: a trip cannot start in the past. */
const futureDateString = dateString
  .refine((value) => {
    const [year, month, day] = value.split('-').map(Number) as [number, number, number]
    const date = new Date(Date.UTC(year, month - 1, day))
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  }, 'Use a real date')
  .refine((value) => value >= moroccoToday(), 'Choose a start date in the future.')

const whatsappNumber = z
  .string()
  .trim()
  .max(40)
  .refine((value) => value === '' || /^\+?[0-9][0-9\s().-]{5,}$/.test(value), {
    message: 'Enter a valid WhatsApp number, e.g. +212 6 12 34 56 78',
  })

/** Languages of the WhatsApp messages sent to travellers. */
export const tripLocaleSchema = z.enum(['en', 'fr', 'ar', 'es'])
export const planLocaleSchema = z.object({ locale: tripLocaleSchema })

/** Airline code and number: "AT 1234", "FR8842". */
export const FLIGHT_NUMBER = /^[A-Z0-9]{2,3} ?\d{1,4}[A-Z]?$/i

const planFields = z.object({
  travellerName: z.string().trim().min(2).max(120),
  travellerContact: z.string().trim().min(3).max(255),
  // Optional WhatsApp number, used by partners to reach the traveller about their plan.
  whatsapp: whatsappNumber.optional(),
  city: z.string().trim().min(1).max(120),
  // `city` is the city to visit: every service of the plan comes from it. Where the traveller
  // lands is `arrivalAirport`. This is the ordered list of cities of the trip.
  cities: z.array(z.string().trim().min(1).max(120)).max(12).default([]),
  // Nights in each of `cities`; 0 makes it a day trip from the city before it. Left out, the whole trip is planned in `city`.
  cityNights: z.array(z.number().int().min(0).max(60)).max(12).optional(),
  // The stay picked in each of `cities`; null leaves that one to us.
  cityStays: z.array(z.string().uuid().nullable()).max(12).optional(),
  // The place he booked himself in each of `cities`; null asks us for a stay there.
  cityBooked: z.array(z.string().trim().max(200).nullable()).max(12).optional(),
  startDate: futureDateString,
  nights: z.number().int().min(1).max(60),
  people: z.number().int().min(1).max(20),
  // How many of `people` are children (12 and under). They count as travellers in every price.
  children: z.number().int().min(0).max(19).default(0),
  activities: z.array(z.string().trim().min(1).max(120)).max(20).default([]),
  // Keys of the interests table: the admin edits that list, so it is not a fixed one here.
  interests: z.array(z.string().trim().regex(/^[a-z0-9][a-z0-9_-]{0,39}$/i)).max(40).default([]),
  // The days as the traveller arranged them himself. When it is there, these are the activities of the
  // plan, on these days, and nothing is added to them.
  dayPicks: z.array(z.object({ day: z.number().int().min(0).max(60), serviceId: z.string().uuid() })).max(100).optional(),
  pace: z.enum(PACES).default('balanced'),
  arrivalTime: z.enum(ARRIVAL_TIMES).default('afternoon'),
  // Landing time on a 24-hour clock.
  arrivalClock: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  stayMode: z.enum(STAY_MODES).default('recommend'),
  // Preferred kind of stay; left out means no preference.
  stayKind: z.enum(STAY_KINDS).optional(),
  // The exact stay the traveller picked from the catalogue; used when it is free and fits.
  stayServiceId: z.string().uuid().optional(),
  stayName: z.string().trim().max(200).optional(),
  // "driver": transfers and a car with driver; "rental": a car he drives himself; "none": he manages.
  transportMode: z.enum(TRANSPORT_MODES).default('driver'),
  carServiceId: z.string().uuid().optional(),
  // The days of the trip he has the rental car. Left out, all of them.
  carDays: carDaysSchema.optional(),
  // How he makes each journey between two cities. What is left out follows `transportMode`.
  journeys: z.array(journeyChoiceSchema).max(14).optional(),
  // How he leaves the airport of his first city, and gets back to the one of his last.
  airportRides: airportRidesSchema.optional(),
  // A private chef where he sleeps: how often, and which one. Left out, none is added.
  chef: z.object({ evenings: z.enum(CHEF_EVENINGS), serviceId: z.string().uuid().optional() }).optional(),
  level: z.enum(LEVELS).default('comfort'),
  budgetMode: z.enum(BUDGET_MODES).default('set'),
  // Needed unless the planner works the budget out.
  budgetCents: z.number().int().min(1000).optional(),
  arrivalAirport: z.string().regex(/^[A-Z]{3}$/).optional(),
  // Where he flies home from; left out, it is where he landed.
  departureAirport: z.string().regex(/^[A-Z]{3}$/).optional(),
  // Take-off of the flight home, on the last day.
  departureClock: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  // What only the partners need: nothing here changes the plan or its price.
  flightNumber: z.string().trim().regex(FLIGHT_NUMBER).optional(),
  // The flight home, when he gave its number too.
  returnFlightNumber: z.string().trim().regex(FLIGHT_NUMBER).optional(),
  childAges: z.array(z.number().int().min(0).max(12)).max(19).default([]),
  // Who drives the rental car.
  driverAge: z.number().int().min(18).max(99).optional(),
  notes: z.string().trim().max(500).optional(),
  // Language of the WhatsApp updates.
  locale: tripLocaleSchema.default('en'),
  // The plan the traveller approved on step 8, signed by the preview call. Sent back with the
  // create call so the plan he receives is the plan he read; ignored when it no longer matches.
  previewToken: z.string().trim().max(8000).optional(),
})

type Budget = { budgetMode: string; budgetCents?: number }
const hasBudget = (value: Budget) => value.budgetMode === 'auto' || value.budgetCents !== undefined
const NO_BUDGET = { message: 'Enter a budget or let us calculate it.', path: ['budgetCents'] }

type Route = { city: string; cities: string[]; cityNights?: number[]; nights: number }
/** Every city once, the first one being `city`, and nights that add up to the trip. */
const routeAddsUp = ({ city, cities, cityNights, nights }: Route) =>
  !cityNights || (cities.length === cityNights.length && cities[0] === city && new Set(cities).size === cities.length && cityNights.reduce((sum, one) => sum + one, 0) === nights &&
    // A city without a night is a day trip from the one before it, so the first one has to have some.
    cityNights[0]! >= 1)
const BAD_ROUTE = { message: 'The nights in each city must add up to your trip.', path: ['cityNights'] }

export const createPlanSchema = planFields
  .refine(routeAddsUp, BAD_ROUTE)
  .refine(hasBudget, NO_BUDGET)
  .refine((value) => value.children < value.people, { message: 'At least one traveller must be an adult.', path: ['children'] })

const TRIP_CHOICES = {
  city: true,
  cities: true,
  cityNights: true,
  cityStays: true,
  cityBooked: true,
  startDate: true,
  nights: true,
  people: true,
  activities: true,
  dayPicks: true,
  interests: true,
  pace: true,
  arrivalTime: true,
  arrivalClock: true,
  transportMode: true,
  carServiceId: true,
  carDays: true,
  journeys: true,
  airportRides: true,
  chef: true,
  stayMode: true,
  stayKind: true,
  stayServiceId: true,
  arrivalAirport: true,
  departureAirport: true,
  departureClock: true,
} as const

/** Trip choices only, used to show a price per level before any contact details are given. */
export const estimatePlanSchema = planFields.pick(TRIP_CHOICES).refine(routeAddsUp, BAD_ROUTE)

/** The same choices with the comfort and the budget: the whole plan, shown before he says who he is. */
export const previewPlanSchema = planFields.pick({ ...TRIP_CHOICES, level: true, budgetMode: true, budgetCents: true }).refine(hasBudget, NO_BUDGET).refine(routeAddsUp, BAD_ROUTE)

export const updatePlanSchema = z
  .object({
    // When supplied, this is the full ordered list of items to keep; omitted items are removed.
    items: z
      .array(
        z.object({
          id: z.string().uuid(),
          serviceId: z.string().uuid(),
          /** Moves the item to another day. Left out, it stays where it is. */
          dayIndex: z.number().int().min(0).max(60).optional(),
        }),
      )
      .max(50)
      .optional(),
    // New items appended to the plan (for example the chosen return transport on the last day).
    addItems: z
      .array(
        z.object({
          serviceId: z.string().uuid(),
          dayIndex: z.number().int().min(0).max(60),
        }),
      )
      .max(10)
      .optional(),
    startDate: futureDateString.optional(),
    nights: z.number().int().min(1).max(60).optional(),
    people: z.number().int().min(1).max(20).optional(),
    children: z.number().int().min(0).max(19).optional(),
    budgetCents: z.number().int().min(1000).optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'At least one field must be provided',
  })

export type EstimatePlanInput = z.infer<typeof estimatePlanSchema>
export type PreviewPlanInput = z.infer<typeof previewPlanSchema>
export type CreatePlanInput = z.infer<typeof createPlanSchema>
export type UpdatePlanInput = z.infer<typeof updatePlanSchema>
