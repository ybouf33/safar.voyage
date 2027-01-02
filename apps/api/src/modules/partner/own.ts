import { randomUUID } from 'node:crypto'
import { and, eq, inArray } from 'drizzle-orm'
import type { FastifyRequest } from 'fastify'
import { isChef, isHouseChef, kindFits, moduleOf, needsSetup, NEW_SETUP, type PartnerApplicationInput, type PartnerKind, type ServiceInput, type ServiceType } from '@safar/shared'
import { db } from '../../db/index.js'
import { partners, services, type PartnerRow, type ServiceRow } from '../../db/schema.js'
import { assertKnownCity } from '../../lib/city.js'
import { httpError } from '../../lib/http-error.js'

export async function partnerFor(request: FastifyRequest): Promise<PartnerRow> {
  const found = await db.select().from(partners).where(eq(partners.userId, request.user!.id)).limit(1)
  if (!found[0]) throw httpError(404, 'NotFound', 'No partner profile for this account.')
  return found[0]
}

export function serializePartner(row: PartnerRow) {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    type: row.type,
    kind: row.kind ?? null,
    details: row.details ?? null,
    city: row.city,
    phone: row.phone,
    whatsapp: row.whatsapp,
    notes: row.notes,
    active: row.active,
    responseTargetHours: row.responseTargetHours,
  }
}

export function assertKind(type: ServiceType, kind: PartnerKind | null | undefined) {
  if (kind && !kindFits(type, kind)) throw httpError(400, 'BadRequest', 'This kind of business does not exist for this type.')
}

/**
 * A business as it was written in the application, on the landing page or at the sign-up. It is not
 * listed anywhere until an admin approves it; the rest is asked the first time he signs in after that.
 */
/** An application, ready to be stored: inactive until an admin approves it, without an account yet. */
export async function newBusiness(input: Omit<PartnerApplicationInput, 'locale' | 'ticket'>) {
  assertKind(input.type, input.kind)
  await assertKnownCity(input.city)
  const notes = [input.notes?.trim(), `Email: ${input.email}`].filter(Boolean).join('\n')
  return {
    id: randomUUID(),
    name: input.name,
    type: input.type,
    kind: input.kind ?? null,
    details: { ...input.details, email: input.email, setup: NEW_SETUP },
    city: input.city,
    phone: input.phone,
    whatsapp: input.phone,
    notes,
    active: false,
  }
}

/** The type is chosen once. The kind too: only a business from before the kinds may still choose it. */
export function assertSameBusiness(partner: PartnerRow, type: ServiceType, kind: PartnerKind | null | undefined) {
  if (type !== partner.type || (partner.kind && kind && kind !== partner.kind)) {
    throw httpError(409, 'Conflict', 'The type of business is chosen once. Write to the Safar team if it is wrong.')
  }
  assertKind(type, kind)
}

/** Only photos from his own folder: the address of another partner's photo is left out. */
export const ownPhotos = (partner: Pick<PartnerRow, 'id'>, urls: string[]) => [...new Set(urls)].filter((url) => url.startsWith(`/media/partners/${partner.id}/`))

/** A room is in the hotel and a car stands at the agency: they have no address of their own. */
const housed = (partner: PartnerRow) => ['stay', 'rental'].includes(moduleOf(partner))
function placeOf(partner: PartnerRow) {
  const { place, address } = partner.details ?? {}
  return { city: partner.city, ...(address ? { location: address } : {}), ...(place ? { lat: place.lat, lon: place.lon } : {}) }
}
/** Moves everything he offers along with the business. */
export async function syncPlace(partner: PartnerRow): Promise<void> {
  if (!housed(partner)) return
  await db.update(services).set(placeOf(partner)).where(and(eq(services.partnerId, partner.id), eq(services.type, partner.type)))
  const own = await db.select().from(services).where(and(eq(services.partnerId, partner.id), eq(services.type, 'activity')))
  const cooks = own.filter(isHouseChef).map((one) => one.id)
  if (cooks.length > 0) await db.update(services).set(placeOf(partner)).where(inArray(services.id, cooks))
}

const STAYS: readonly string[] = ['riad', 'hotel', 'villa']

/** What the module of the partner decides about an offer, whatever was sent. */
export function shapeOffer(partner: PartnerRow, input: Partial<ServiceInput>, before?: ServiceRow): Partial<ServiceInput> {
  const { ride: _ride, house: _house, ...own } = input.details ?? {}
  const sent = input.details || (partner.kind === 'chef' && !before)
  const details = sent ? { ...own, ...(own.photos ? { photos: ownPhotos(partner, own.photos) } : {}) } : input.details
  if (input.imageUrl?.startsWith('/media/') && ownPhotos(partner, [input.imageUrl]).length === 0) input = { ...input, imageUrl: null }
  const waiting = needsSetup({ ...partner, kind: partner.kind ?? null, details: partner.details ?? null }) ? { active: false } : {}
  // A riad, a hotel or a villa can have a chef of its own, beside its rooms.
  if (partner.type === 'stay' && (before ? isHouseChef(before) : isChef({ type: input.type ?? partner.type, details }))) {
    return { ...input, details: details && { ...details, outing: { ...details.outing, kind: 'private_chef' }, house: true }, type: 'activity', stayKind: null, ...placeOf(partner), ...waiting }
  }
  // An offer from before the modules can be of another type: it stays what it is.
  if (before && before.type !== partner.type) return { ...input, type: before.type, details }
  const module = moduleOf(partner)
  if (module === 'rental' && !before && !input.details?.car) throw httpError(400, 'BadRequest', 'Fill in the car first.')
  return {
    ...input,
    // All a chef sells is his cooking.
    details: partner.kind === 'chef' && details ? { ...details, outing: { ...details.outing, kind: 'private_chef' as const } } : details,
    type: partner.type,
    // An offer from before the business had a place keeps its own until he saves one.
    ...(housed(partner) && (!before || partner.details?.place) ? placeOf(partner) : {}),
    // What he adds during his first sign-in waits until he has finished it.
    ...waiting,
    ...(module === 'stay' ? { unit: 'night' as const } : module === 'rental' ? { unit: 'day' as const } : {}),
    ...(module === 'stay' ? (partner.kind && STAYS.includes(partner.kind) ? { stayKind: partner.kind as ServiceInput['stayKind'] } : {}) : { stayKind: null }),
  }
}

/**
 * A driver sells kilometres, not a list of services: his tariff and his car become the two offers
 * the planner can book, the ride from place to place and the car with its driver for a day.
 */
export async function syncDriver(partner: PartnerRow): Promise<void> {
  const { tariff, vehicle } = partner.details ?? {}
  if (moduleOf(partner) !== 'driver' || !tariff || partner.details?.setup?.done === false) return
  const own = await db.select().from(services).where(and(eq(services.partnerId, partner.id), inArray(services.type, ['transport'])))
  const car = [vehicle?.make, vehicle?.model].filter(Boolean).join(' ')
  const keep = async (ride: 'fare' | 'day', offered: boolean, name: string, priceCents: number, unit: 'trip' | 'day', description: string) => {
    const row = own.find((one) => one.details?.ride === ride)
    if (!row && !offered) return
    const values = {
      title: car ? `${name} · ${car}` : name,
      city: partner.city,
      description,
      priceCents: Math.max(1, priceCents),
      unit,
      capacity: vehicle?.seats ?? 4,
      level: vehicle?.level ?? null,
      details: { ride },
      imageUrl: partner.details?.photos?.[0] ?? undefined,
    }
    if (row) await db.update(services).set({ ...values, ...(ride === 'day' ? { active: offered } : {}) }).where(eq(services.id, row.id))
    else await db.insert(services).values({ ...values, partnerId: partner.id, type: 'transport', interests: [], active: true })
  }
  await keep('fare', true, 'Private driver', tariff.minimumCents || tariff.baseCents, 'trip', 'Door to door, priced by the kilometre.')
  await keep('day', tariff.dayCents > 0, 'Driver for the day', tariff.dayCents, 'day', tariff.dayKm > 0 ? `A car with its driver for the day, ${tariff.dayKm} km included.` : 'A car with its driver for the day.')
}
