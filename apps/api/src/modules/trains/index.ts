import type { FastifyInstance } from 'fastify'
import { searchTrains } from './oncf.js'

/** What one visitor can ask in an hour: enough to plan a trip, too little to copy a timetable. */
const ALLOWANCE = 80
const WINDOW_MS = 60 * 60_000
const spent = new Map<string, { at: number; count: number }>()

function withinAllowance(address: string): boolean {
  const now = Date.now()
  const held = spent.get(address)
  if (!held || now - held.at > WINDOW_MS) {
    if (spent.size >= 5000) spent.clear()
    spent.set(address, { at: now, count: 1 })
    return true
  }
  held.count += 1
  return held.count <= ALLOWANCE
}

const isCity = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0 && value.length <= 120

/** GET /v1/trains?from=Marrakech&to=Essaouira&date=2027-01-15. Public: the planner asks before there is an account. */
export async function trainsModule(app: FastifyInstance): Promise<void> {
  app.get('/trains', async (request, reply) => {
    const { from, to, date } = request.query as Record<string, unknown>
    const day = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(`${date}T00:00:00Z`) : NaN
    const ahead = (day - Date.now()) / 86_400_000
    if (!isCity(from) || !isCity(to) || !(ahead > -2 && ahead < 400)) return reply.status(400).send({ status: 'unavailable', departures: [], bookUrl: null })
    if (!withinAllowance(request.ip)) return { status: 'unavailable', departures: [], bookUrl: null }
    return searchTrains(from, to, date as string)
  })
}
