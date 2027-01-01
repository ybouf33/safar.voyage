import type { Airport, AirportDto } from '@safar/shared'
import { asc, eq } from 'drizzle-orm'
import { db } from '../db/index.js'
import { airports } from '../db/schema.js'

export const toAirport = ({ code, name, city, lat, lon }: typeof airports.$inferSelect): Airport => ({ code, name, city, lat, lon })
export const toAirportDto = (row: typeof airports.$inferSelect): AirportDto => ({ ...toAirport(row), sortOrder: row.sortOrder, active: row.active })

export const airportRows = () => db.select().from(airports).orderBy(asc(airports.sortOrder), asc(airports.code))

/** The ones a traveller can choose today. */
export async function openAirports(): Promise<Airport[]> {
  return (await airportRows()).filter((row) => row.active).map(toAirport)
}

/** Any airport a trip may have been saved with, hidden ones included. */
export async function airportNamed(code: string | null | undefined): Promise<Airport | null> {
  if (!code) return null
  const [row] = await db.select().from(airports).where(eq(airports.code, code)).limit(1)
  return row ? toAirport(row) : null
}
