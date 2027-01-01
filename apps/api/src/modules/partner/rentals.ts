import { and, desc, eq, gt, inArray, lt, ne, sql } from 'drizzle-orm'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { addDaysIso, MIN_PHOTOS, moduleOf, partnerDetailsSchema, rentalInputSchema, rentalUpdateSchema, type RentalDto } from '@safar/shared'
import { db } from '../../db/index.js'
import { partners, planItems, plans, rentals, services, type PartnerRow } from '../../db/schema.js'
import { httpError } from '../../lib/http-error.js'
import { guard } from '../../plugins/auth-guard.js'
import { sweepPartnerMedia } from '../media/index.js'
import { ownPhotos, partnerFor, serializePartner, syncDriver, syncPlace } from './own.js'
import { detailsInEuros } from '../currency/quotes.js'

type RentalRow = typeof rentals.$inferSelect
const serializeRental = ({ createdAt: _created, partnerId: _partner, ...row }: RentalRow): RentalDto => row

async function agencyFor(request: FastifyRequest): Promise<PartnerRow> {
  const partner = await partnerFor(request)
  if (moduleOf(partner) !== 'rental') throw httpError(403, 'Forbidden', 'Only a car rental agency has rentals.')
  return partner
}

/** Every car a traveller booked and the agency accepted gets its line in the book of rentals. */
async function syncRentals(partner: PartnerRow): Promise<void> {
  const [booked, known] = await Promise.all([
    db
      .select({ item: planItems, plan: plans, service: services })
      .from(planItems)
      .innerJoin(plans, eq(planItems.planId, plans.id))
      .innerJoin(services, eq(planItems.serviceId, services.id))
      .where(and(eq(planItems.partnerId, partner.id), eq(planItems.status, 'accepted'))),
    db.select({ planItemId: rentals.planItemId, status: rentals.status }).from(rentals).where(eq(rentals.partnerId, partner.id)),
  ])
  const states = new Map(known.map((row) => [row.planItemId, row.status]))
  for (const { item, plan, service } of booked) {
    if (!service.details?.car) continue
    const gone = plan.status === 'cancelled'
    if (states.has(item.id)) {
      if (gone && states.get(item.id) === 'booked') await db.update(rentals).set({ status: 'cancelled' }).where(eq(rentals.planItemId, item.id))
      continue
    }
    if (gone) continue
    const time = (item.dayIndex === 0 ? plan.arrivalClock : null) ?? partner.details?.openFrom ?? '10:00'
    const first = addDaysIso(plan.startDate, item.dayIndex)
    await db
      .insert(rentals)
      .values({
        partnerId: partner.id,
        serviceId: service.id,
        planItemId: item.id,
        clientName: plan.travellerName,
        clientPhone: plan.whatsapp || plan.travellerContact,
        startAt: `${first}T${time}`,
        endAt: `${addDaysIso(first, item.quantity)}T${time}`,
        totalCents: item.confirmedPriceCents ?? item.proposedTotalCents ?? 0,
        depositCents: service.details.car.depositCents,
      })
      // Two pages may ask at the same moment: the line exists once.
      .onDuplicateKeyUpdate({ set: { planItemId: sql`plan_item_id` } })
  }
}

async function assertFree(serviceId: string, startAt: string, endAt: string, except?: string): Promise<void> {
  if (endAt <= startAt) throw httpError(400, 'BadRequest', 'The return must be after the departure.')
  const [clash] = await db
    .select({ id: rentals.id })
    .from(rentals)
    .where(
      and(
        eq(rentals.serviceId, serviceId),
        inArray(rentals.status, ['booked', 'out']),
        lt(rentals.startAt, endAt),
        gt(rentals.endAt, startAt),
        ...(except ? [ne(rentals.id, except)] : []),
      ),
    )
    .limit(1)
  if (clash) throw httpError(409, 'Conflict', 'This car is already rented on these dates.')
}

/** What only one kind of business has: its characteristics, and the rentals of a car agency. */
export async function partnerModulesModule(app: FastifyInstance): Promise<void> {
  app.patch('/partner/details', { preHandler: guard('PATCH /v1/partner/details') }, async (request) => {
    const input = partnerDetailsSchema.parse(request.body)
    const partner = await partnerFor(request)
    const before = partner.details ?? {}
    // The first sign-in is finished once, and only with something to show and to sell.
    const open = before.setup?.done === false
    const finishes = open && input.setup?.done === true
    const { setup: _setup, ...sent } = input
    const details = await detailsInEuros({
      ...before,
      ...sent,
      ...(sent.photos ? { photos: ownPhotos(partner, sent.photos) } : {}),
      ...(open && input.setup ? { setup: input.setup } : {}),
    })
    if (finishes) {
      const module = moduleOf(partner)
      if ((details.photos ?? []).length < MIN_PHOTOS[module]) throw httpError(400, 'BadRequest', 'Add your photos first.')
      const [offer] = await db.select({ id: services.id }).from(services).where(eq(services.partnerId, partner.id)).limit(1)
      if (module === 'driver' ? !details.tariff : !offer) throw httpError(400, 'BadRequest', 'Add what you offer first.')
    }
    await db.transaction(async (tx) => {
      await tx.update(partners).set({ details }).where(eq(partners.id, partner.id))
      if (finishes) await tx.update(services).set({ active: true }).where(eq(services.partnerId, partner.id))
    })
    const [saved] = await db.select().from(partners).where(eq(partners.id, partner.id)).limit(1)
    await syncDriver(saved!)
    if (sent.place !== undefined || sent.address !== undefined) await syncPlace(saved!)
    await sweepPartnerMedia(saved!)
    return serializePartner(saved!)
  })

  app.get('/partner/rentals', { preHandler: guard('GET /v1/partner/rentals') }, async (request) => {
    const partner = await agencyFor(request)
    await syncRentals(partner)
    const rows = await db.select().from(rentals).where(eq(rentals.partnerId, partner.id)).orderBy(desc(rentals.startAt)).limit(500)
    return rows.map(serializeRental)
  })

  // A client who came to the counter: the car leaves the catalogue for these days too.
  app.post('/partner/rentals', { preHandler: guard('POST /v1/partner/rentals') }, async (request, reply) => {
    const input = rentalInputSchema.parse(request.body)
    const partner = await agencyFor(request)
    const [car] = await db.select().from(services).where(and(eq(services.id, input.serviceId), eq(services.partnerId, partner.id))).limit(1)
    if (!car?.details?.car) throw httpError(404, 'NotFound', 'Car not found.')
    await syncRentals(partner)
    await assertFree(car.id, input.startAt, input.endAt)
    const [made] = await db
      .insert(rentals)
      .values({ ...input, partnerId: partner.id, clientPhone: input.clientPhone || null, licenceNo: input.licenceNo || null, note: input.note || null })
      .$returningId()
    const [row] = await db.select().from(rentals).where(eq(rentals.id, made!.id)).limit(1)
    return reply.status(201).send(serializeRental(row!))
  })

  app.patch('/partner/rentals/:id', { preHandler: guard('PATCH /v1/partner/rentals/:id') }, async (request) => {
    const { id } = request.params as { id: string }
    const input = rentalUpdateSchema.parse(request.body)
    const partner = await agencyFor(request)
    const mine = and(eq(rentals.id, id), eq(rentals.partnerId, partner.id))
    const [row] = await db.select().from(rentals).where(mine).limit(1)
    if (!row) throw httpError(404, 'NotFound', 'Rental not found.')
    if (input.startAt || input.endAt) await assertFree(row.serviceId, input.startAt ?? row.startAt, input.endAt ?? row.endAt, row.id)
    const kmOut = input.kmOut ?? row.kmOut
    if (input.kmBack !== undefined && kmOut !== null && input.kmBack < kmOut) throw httpError(400, 'BadRequest', 'The kilometres at the return are lower than at the departure.')
    if (Object.keys(input).length > 0) await db.update(rentals).set(input).where(mine)
    const [saved] = await db.select().from(rentals).where(mine).limit(1)
    return serializeRental(saved!)
  })
}
