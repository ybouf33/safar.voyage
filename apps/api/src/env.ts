import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import { z } from 'zod'

const here = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(here, '../../../.env') })
dotenv.config({ path: path.resolve(here, '../.env') })

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1),
  API_PORT: z.coerce.number().int().positive().default(4000),
  API_HOST: z.string().default('0.0.0.0'),
  WEB_ORIGIN: z.string().url().default('http://localhost:3000'),
  // Optional: AeroDataBox (RapidAPI) key for flight-number lookup in the
  // planner. Server-side only; without it the lookup answers "unavailable"
  // and travellers type their flight times by hand.
  AERODATABOX_RAPIDAPI_KEY: z.string().trim().optional(),
  // The address of this API on the internet, for the calendar links Airbnb and Booking.com read.
  PUBLIC_API_ORIGIN: z.string().trim().optional().default(''),
  SESSION_SECRET: z.string().min(16),
  WHATSAPP_WEBHOOK_SECRET: z.string().optional().default(''),
})

const parsed = schema.safeParse(process.env)
if (!parsed.success) {
  throw new Error(
    `Invalid API environment: ${parsed.error.issues.map((issue) => issue.path.join('.')).join(', ')}`,
  )
}

export const env = parsed.data
