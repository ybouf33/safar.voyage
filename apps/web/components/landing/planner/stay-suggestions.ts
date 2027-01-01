import { distanceKm, isHighSeason, nightsCents, type BudgetMode, type Level, type ServiceDto, type StayKind } from '@safar/shared'

/**
 * Ranking for the stay suggestions. This is deliberately pure: the planner gives it the
 * catalogue rows and everything chosen before the stay step, and it returns the same order
 * every time. No rating, review or amenity is invented here — only fields the DTO carries.
 */

export type StayReason =
  | { key: 'kind'; kind: StayKind }
  | { key: 'level'; level: Level }
  | { key: 'budget-share'; percent: number }
  | { key: 'budget-over'; overCents: number }
  | { key: 'capacity'; capacity: number }
  | { key: 'distance'; km: number }
  | { key: 'lowest-price' }
  | { key: 'interests'; count: number }

export type StaySuggestion = {
  service: ServiceDto
  score: number
  /** Average over the chosen nights, so weekend/season/single-night prices are included. */
  nightlyCents: number | null
  totalCents: number | null
  capacity: number | null
  distanceKm: number | null
  budgetPercent: number | null
  reasons: StayReason[]
  /** True when this is the traveller's existing choice but it no longer fits the trip length. */
  needsMoreNights: boolean
}

export type StayPreferences = {
  city: string | null
  kind: StayKind | null
  level: Level
  budgetMode: BudgetMode
  budgetCents: number
  people: number
  nights: number
  startDate: string
  airport: { lat: number; lon: number } | null
  interests?: string[]
  /** Keep an existing choice visible even if the trip length/season changed after choosing it. */
  keepId?: string | null
}

const LEVELS: Level[] = ['essential', 'comfort', 'vip']
const positive = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null)
const isDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value)

/** Every real photo the catalogue DTO carries for a stay, in the partner's own order. */
export function stayPhotos(service: ServiceDto): string[] {
  return [...new Set([service.imageUrl, ...(service.details?.photos ?? []), ...(service.terms?.photos ?? [])].filter((one): one is string => Boolean(one?.trim())))]
}

function capacityOf(service: ServiceDto): number | null {
  return positive(service.capacity)
}

function distanceOf(service: ServiceDto, airport: StayPreferences['airport']): number | null {
  if (!airport || service.lat === null || service.lon === null) return null
  return distanceKm(airport.lat, airport.lon, service.lat, service.lon)
}

function totalOf(service: ServiceDto, prefs: StayPreferences): number | null {
  if (positive(service.priceCents) === null) return null
  const nights = Math.max(1, prefs.nights)
  return isDay(prefs.startDate) ? nightsCents(service, prefs.startDate, nights) : service.priceCents * nights
}

function seasonFits(service: ServiceDto, prefs: StayPreferences): boolean {
  if (!isDay(prefs.startDate) || service.season === 'all') return true
  const high = isHighSeason(prefs.startDate)
  // The catalogue API already treats a high-season-only row as unavailable outside high season.
  return service.season === 'high' ? high : !high
}

function budgetScore(totalCents: number | null, budgetCents: number): number {
  if (budgetCents <= 0) return 0
  if (totalCents === null) return -18
  const share = totalCents / budgetCents
  // The stay should leave room for transport, food and activities. Around a third to a
  // little over half of the whole budget is the sweet spot; over the budget falls away fast.
  if (share <= 0.35) return 52
  if (share <= 0.55) return 46
  if (share <= 0.75) return 26
  if (share <= 1) return 4
  return Math.max(-70, -18 - (share - 1) * 90)
}

function capacityScore(capacity: number | null, people: number): number {
  if (capacity === null) return 4
  const spare = capacity - people
  if (spare < 0) return -100
  if (spare === 0) return 16
  if (spare === 1) return 14
  if (spare === 2) return 11
  if (spare <= 4) return 7
  return 2
}

function distanceScore(km: number | null): number {
  if (km === null) return 0
  if (km <= 5) return 18
  if (km <= 10) return 14
  if (km <= 20) return 8
  if (km <= 40) return 0
  return Math.max(-16, 8 - km / 4)
}

function levelScore(service: ServiceDto, prefs: StayPreferences): number {
  // In budget mode the level was reset internally and was not chosen by the traveller,
  // so it must not quietly rank the suggestions. The budget itself does that work.
  if (prefs.budgetMode === 'set') return 0
  if (service.level === null) return 18
  const distance = Math.abs(LEVELS.indexOf(service.level) - LEVELS.indexOf(prefs.level))
  return distance === 0 ? 42 : distance === 1 ? 8 : -12
}

function kindScore(service: ServiceDto, prefs: StayPreferences): number {
  if (prefs.kind === null) return 0
  if (service.stayKind === prefs.kind) return 46
  if (service.stayKind === null) return 5
  return -22
}

export function rankStaySuggestions(services: ServiceDto[], prefs: StayPreferences): StaySuggestion[] {
  const people = Math.max(1, prefs.people)
  const nights = Math.max(1, prefs.nights)
  const interests = new Set(prefs.interests ?? [])

  const ranked = services
    .filter((service) => service.type === 'stay')
    .filter((service) => !prefs.city || service.city === prefs.city)
    .filter((service) => {
      const capacity = capacityOf(service)
      return capacity === null || capacity >= people
    })
    .filter((service) => service.id === prefs.keepId || (service.minNights <= nights && seasonFits(service, prefs)))
    .map((service): StaySuggestion => {
      const capacity = capacityOf(service)
      const distance = distanceOf(service, prefs.airport)
      const totalCents = totalOf(service, prefs)
      const nightlyCents = totalCents === null ? null : Math.round(totalCents / nights)
      const budgetPercent = prefs.budgetMode === 'set' && prefs.budgetCents > 0 && totalCents !== null ? Math.round((totalCents / prefs.budgetCents) * 100) : null
      const interestMatches = service.interests.filter((one) => interests.has(one)).length

      let score = 0
      score += kindScore(service, prefs)
      score += levelScore(service, prefs)
      if (prefs.budgetMode === 'set') score += budgetScore(totalCents, prefs.budgetCents)
      else if (totalCents === null) score -= 10
      score += capacityScore(capacity, people)
      score += distanceScore(distance)
      score += Math.min(12, interestMatches * 6)
      if (service.minNights > nights) score -= 35
      if (!seasonFits(service, prefs)) score -= 35

      const reasons: StayReason[] = []
      if (prefs.budgetMode === 'set' && totalCents !== null && prefs.budgetCents > 0) {
        reasons.push(
          totalCents > prefs.budgetCents
            ? { key: 'budget-over', overCents: totalCents - prefs.budgetCents }
            : { key: 'budget-share', percent: budgetPercent ?? 0 },
        )
      }
      if (prefs.budgetMode === 'auto' && service.level === prefs.level) reasons.push({ key: 'level', level: prefs.level })
      if (prefs.kind !== null && service.stayKind === prefs.kind) reasons.push({ key: 'kind', kind: prefs.kind })
      if (interestMatches > 0) reasons.push({ key: 'interests', count: interestMatches })
      if (capacity !== null) reasons.push({ key: 'capacity', capacity })
      if (distance !== null && distance <= 20) reasons.push({ key: 'distance', km: distance })

      return {
        service,
        score,
        nightlyCents,
        totalCents,
        capacity,
        distanceKm: distance,
        budgetPercent,
        reasons,
        needsMoreNights: service.minNights > nights,
      }
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score
      const aTotal = a.totalCents ?? Number.MAX_SAFE_INTEGER
      const bTotal = b.totalCents ?? Number.MAX_SAFE_INTEGER
      if (aTotal !== bTotal) return aTotal - bTotal
      const aDistance = a.distanceKm ?? Number.MAX_SAFE_INTEGER
      const bDistance = b.distanceKm ?? Number.MAX_SAFE_INTEGER
      if (aDistance !== bDistance) return aDistance - bDistance
      return a.service.title.localeCompare(b.service.title) || a.service.id.localeCompare(b.service.id)
    })

  const priced = ranked.filter((one) => one.totalCents !== null)
  const lowest = priced.length > 1 ? Math.min(...priced.map((one) => one.totalCents!)) : null
  if (lowest !== null) {
    for (const one of ranked) {
      if (one.totalCents === lowest) one.reasons.push({ key: 'lowest-price' })
    }
  }
  return ranked
}
