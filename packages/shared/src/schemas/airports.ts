import { z } from 'zod'
import type { Airport } from '../airports.js'

export const airportInputSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, 'Use the three letters of the airport, like RAK'),
  name: z.string().trim().min(1).max(120),
  /** The city it serves, as written in Cities. */
  city: z.string().trim().min(1).max(120),
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
  active: z.boolean().default(true),
})

/** The code never changes: trips store it. */
export const airportUpdateSchema = airportInputSchema.omit({ code: true }).partial()

export type AirportInput = z.infer<typeof airportInputSchema>

/** One airport as the admin sees it. */
export type AirportDto = Airport & { sortOrder: number; active: boolean }
