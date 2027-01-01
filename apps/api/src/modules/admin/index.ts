import { randomUUID } from 'node:crypto'
import { and, asc, count, desc, eq, gte, max, or, sql, type SQL } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import {
  NEW_SETUP,
  adminPlansQuerySchema,
  adminServicesQuerySchema,
  categoryInputSchema,
  categoryUpdateSchema,
  airportInputSchema,
  airportUpdateSchema,
  interestInputSchema,
  interestUpdateSchema,
  cityInputSchema,
  cityUpdateSchema,
  createPartnerCompanySchema,
  createPartnerSchema,
  dispatchSchema,
  heroSlideInputSchema,
  heroSlideOrderSchema,
  heroSlideUpdateSchema,
  inviteCreateSchema,
  mapSettingsSchema,
  updatePartnerSchema,
  type CreatePartnerInput,
  channexKeySchema,
} from '@safar/shared'
import { db } from '../../db/index.js'
import { airports, categories, cities, heroSlides, interests, invites, partners, planItems, plans, services, users, type InviteRow } from '../../db/schema.js'
import { airportRows, openAirports, toAirportDto } from '../../lib/airports.js'
import { assertKnownCategory } from '../../lib/category.js'
import { assertKnownCity } from '../../lib/city.js'
import { channexState, clearChannexKey, saveChannexKey, tryChannex } from '../../lib/channex.js'
import { clearGeocoderKey, getGeocoderKeyState, saveGeocoderKey } from '../../lib/geocoder-settings.js'
import { getMapSettings, saveMapSettings } from '../../lib/map-settings.js'
import { httpError } from '../../lib/http-error.js'
import { placeLike } from '../../lib/places.js'
import { hashPassword } from '../../lib/password.js'
import { tellApproval } from '../partner/invite.js'
import { tellPartnerState } from '../partner/notify.js'
import { assertKind, syncDriver, syncPlace } from '../partner/own.js'
import { notifyPlanConfirmed } from '../plans/notify.js'
import { guard } from '../../plugins/auth-guard.js'
import { createInvite } from '../auth/index.js'
import {
  expireStaleItems,
  getEvents,
  getItemsWithServices,
  sendPlan,
  totalsFromJoined,
} from '../plans/planner.js'
import { deleteHeroMediaIfUnused } from '../media/index.js'
import {
  connectWhatsapp,
  disconnectWhatsapp,
  getWhatsappState,
  sendWhatsappConfirmation,
  sendWhatsappMessage,
  subscribeWhatsappEvents,
} from '../whatsapp/openwa.js'
import { env } from '../../env.js'
import { z } from 'zod'
import { serializeCategory, serializeCity, serializeEvent, serializeHeroSlide, serializeItem, serializePlan, serializeService } from '../serialize.js'

/** Lowercase dashed key for a city name, e.g. "Aït Benhaddou" -> "ait-benhaddou". */
/** Where the planner puts the pin and counts the road from: as written, or else the place of that name. */
function cityPosition(name: string, { lat, lon }: { lat: number; lon: number }): { lat: number; lon: number } {
  if (lat !== 0 || lon !== 0) return { lat, lon }
  const place = placeLike(name)
  if (!place) throw httpError(400, 'BadRequest', 'We do not know where this city is. Write its latitude and longitude.')
  return { lat: place.lat, lon: place.lon }
}

function slugifyCity(value: string): string {
  const slug = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120)
  return slug || 'city'
}

async function cityUsage(name: string) {
  const [partnerRows, serviceRows] = await Promise.all([
    db.select({ value: count() }).from(partners).where(eq(partners.city, name)),
    db.select({ value: count() }).from(services).where(eq(services.city, name)),
  ])
  return {
    partnersCount: Number(partnerRows[0]?.value ?? 0),
    servicesCount: Number(serviceRows[0]?.value ?? 0),
  }
}

function serializePartner(row: typeof partners.$inferSelect) {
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
    defaultInterests: row.defaultInterests ?? [],
    notes: row.notes,
    active: row.active,
    responseTargetHours: row.responseTargetHours,
    createdAt: row.createdAt.toISOString(),
  }
}

function serializeInvite(row: InviteRow) {
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    partnerId: row.partnerId,
    expiresAt: row.expiresAt.toISOString(),
    acceptedAt: row.acceptedAt ? row.acceptedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  }
}

async function fullPlan(planId: string) {
  const found = await db.select().from(plans).where(eq(plans.id, planId)).limit(1)
  const plan = found[0]
  if (!plan) return null
  const rows = await getItemsWithServices(planId)
  const eventRows = await getEvents(planId)
  return {
    plan: serializePlan(plan),
    items: rows.map((row) => serializeItem(row.item, row.service)),
    totals: totalsFromJoined(rows, plan),
    events: eventRows.map(serializeEvent),
    adminNotes: plan.adminNotes,
    hasAccount: plan.userId !== null,
  }
}

export async function adminModule(app: FastifyInstance): Promise<void> {
  app.get('/admin/summary', { preHandler: guard('GET /v1/admin/summary') }, async () => {
    await expireStaleItems()

    const startOfToday = new Date()
    startOfToday.setHours(0, 0, 0, 0)

    const [plansTodayRows, confirmedRows, partnersActiveRows, waitingRows] = await Promise.all([
      db.select({ value: count() }).from(plans).where(gte(plans.createdAt, startOfToday)),
      db.select({ value: count() }).from(plans).where(eq(plans.status, 'confirmed')),
      db.select({ value: count() }).from(partners).where(eq(partners.active, true)),
      // Plans with at least one item still waiting on a partner, oldest wait first.
      db
        .select({
          planId: plans.id,
          city: plans.city,
          travellerName: plans.travellerName,
          status: plans.status,
          waitingSince: sql<Date | string | null>`min(${planItems.sentAt})`,
          itemsWaiting: count(planItems.id),
        })
        .from(planItems)
        .innerJoin(plans, eq(planItems.planId, plans.id))
        .where(eq(planItems.status, 'sent'))
        .groupBy(plans.id, plans.city, plans.travellerName, plans.status)
        .orderBy(asc(sql`min(${planItems.sentAt})`))
        .limit(10),
    ])

    const now = Date.now()
    const longestWaiting = waitingRows.map((row) => {
      const raw = row.waitingSince
      const since = raw
        ? raw instanceof Date
          ? raw
          : new Date(
              String(raw).includes('T')
                ? String(raw).endsWith('Z')
                  ? String(raw)
                  : `${String(raw)}Z`
                : `${String(raw).replace(' ', 'T')}Z`,
            )
        : null
      return {
        planId: row.planId,
        city: row.city,
        travellerName: row.travellerName,
        status: row.status,
        waitingSince: since ? since.toISOString() : null,
        waitingHours: since ? Math.round(((now - since.getTime()) / 3_600_000) * 10) / 10 : 0,
        itemsWaiting: Number(row.itemsWaiting),
      }
    })

    return {
      plansToday: Number(plansTodayRows[0]?.value ?? 0),
      awaitingPartners: longestWaiting.length,
      confirmed: Number(confirmedRows[0]?.value ?? 0),
      partnersActive: Number(partnersActiveRows[0]?.value ?? 0),
      longestWaiting,
    }
  })

  app.get('/admin/plans', { preHandler: guard('GET /v1/admin/plans') }, async (request) => {
    await expireStaleItems()
    const query = adminPlansQuerySchema.parse(request.query)

    const conditions = []
    if (query.status) conditions.push(eq(plans.status, query.status))
    if (query.city) conditions.push(eq(plans.city, query.city))
    if (query.from) conditions.push(gte(plans.createdAt, new Date(`${query.from}T00:00:00.000Z`)))

    const all = await db
      .select()
      .from(plans)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(plans.createdAt))

    const result = []
    for (const plan of all) {
      const rows = await getItemsWithServices(plan.id)
      result.push({
        plan: serializePlan(plan),
        items: rows.map((row) => serializeItem(row.item, row.service)),
        totals: totalsFromJoined(rows, plan),
      })
    }
    return result
  })

  app.get('/admin/plans/:id', { preHandler: guard('GET /v1/admin/plans/:id') }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const response = await fullPlan(id)
    if (!response) return reply.status(404).send({ error: 'NotFound', message: 'Plan not found.' })
    return response
  })

  app.post('/admin/plans/:id/dispatch', { preHandler: guard('POST /v1/admin/plans/:id/dispatch') }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const input = dispatchSchema.parse(request.body)
    const found = await db.select().from(plans).where(eq(plans.id, id)).limit(1)
    if (!found[0]) return reply.status(404).send({ error: 'NotFound', message: 'Plan not found.' })
    const asked = await sendPlan(id, input.partnerIds)
    if (asked > 0) void notifyPlanConfirmed(id, request.ip, asked)
    return fullPlan(id)
  })

  app.post('/admin/partners', { preHandler: guard('POST /v1/admin/partners') }, async (request, reply) => {
    const body = request.body as Record<string, unknown>
    // With credentials the partner gets an account right away; without them the
    // company is created on its own and an invite can be linked to it later.
    const wantsAccount = typeof body.email === 'string' && body.email.trim() !== ''
    const input = wantsAccount
      ? createPartnerSchema.parse(body)
      : createPartnerCompanySchema.parse(body)
    await assertKnownCity(input.city)

    const created = await db.transaction(async (tx) => {
      let userId: string | null = null
      if (wantsAccount) {
        const passwordHash = await hashPassword((input as CreatePartnerInput).password)
        userId = randomUUID()
        await tx.insert(users).values({
          id: userId,
          email: (input as CreatePartnerInput).email,
          name: input.name,
          passwordHash,
          role: 'partner',
        })
      }
      const partnerId = randomUUID()
      await tx.insert(partners).values({
        id: partnerId,
        userId,
        name: input.name,
        type: input.type,
        kind: input.kind ?? null,
        // He fills in his photos, rooms, cars or outings the first time he signs in.
        details: { setup: NEW_SETUP },
        city: input.city,
        phone: input.phone,
        whatsapp: input.whatsapp,
        notes: input.notes ?? null,
        active: true,
        responseTargetHours: input.responseTargetHours ?? 24,
        defaultInterests: input.defaultInterests ?? [],
      })
      return (await tx.select().from(partners).where(eq(partners.id, partnerId)).limit(1))[0]!
    })
    // With an account he can sign in at once; without one he hears when he is invited.
    if (created.userId) void tellPartnerState(created, 'approved')
    return reply.status(201).send(serializePartner(created))
  })

  app.get('/admin/partners', { preHandler: guard('GET /v1/admin/partners') }, async () => {
    const rows = await db.select().from(partners).orderBy(desc(partners.createdAt))
    return rows.map((row) => ({ ...serializePartner(row), createdAt: row.createdAt.toISOString() }))
  })

  app.patch('/admin/partners/:id', { preHandler: guard('PATCH /v1/admin/partners/:id') }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const input = updatePartnerSchema.parse(request.body)
    if (input.city !== undefined) await assertKnownCity(input.city)
    const [before] = await db.select().from(partners).where(eq(partners.id, id)).limit(1)
    if (before) assertKind(input.type ?? before.type, input.kind)
    // Corrected to another type, a business chooses its kind again.
    if (before && input.type && input.type !== before.type && !input.kind) input.kind = null
    await db
      .update(partners)
      .set({ ...input, notes: input.notes === undefined ? undefined : input.notes ?? null })
      .where(eq(partners.id, id))
    const updated = await db.select().from(partners).where(eq(partners.id, id)).limit(1)
    if (!updated[0]) return reply.status(404).send({ error: 'NotFound', message: 'Partner not found.' })
    // An approved driver can be booked with the tariff he sent in his application.
    await syncDriver(updated[0])
    if (before && before.city !== updated[0].city) await syncPlace(updated[0])
    if (before && before.active !== updated[0].active) await tellApproval(updated[0])
    return serializePartner(updated[0])
  })

  app.get('/admin/invites', { preHandler: guard('GET /v1/admin/invites') }, async () => {
    const rows = await db.select().from(invites).orderBy(desc(invites.createdAt)).limit(100)
    return rows.map(serializeInvite)
  })

  app.post('/admin/invites', { preHandler: guard('POST /v1/admin/invites') }, async (request, reply) => {
    const input = inviteCreateSchema.parse(request.body)
    const created = await createInvite(input)
    return reply.status(201).send(created)
  })

  /* ---------------------------------------------------------------------- */
  /*  Landing hero slides                                                    */
  /* ---------------------------------------------------------------------- */

  const heroOrder = [asc(heroSlides.sortOrder), asc(heroSlides.createdAt)]

  /** Hero slides joined with their linked city so each row carries the city name and key. */
  async function heroSlidesWithCity(where?: SQL) {
    const rows = await db
      .select({ slide: heroSlides, city: cities })
      .from(heroSlides)
      .leftJoin(cities, eq(heroSlides.cityId, cities.id))
      .where(where)
      .orderBy(...heroOrder)
    return rows.map(({ slide, city }) => serializeHeroSlide(slide, city))
  }

  async function assertSlideCity(cityId: string | null | undefined): Promise<void> {
    if (!cityId) return
    const [found] = await db.select({ id: cities.id }).from(cities).where(eq(cities.id, cityId)).limit(1)
    if (!found) throw httpError(400, 'BadRequest', 'Choose a city from the list.')
  }

  app.get('/admin/hero-slides', { preHandler: guard('GET /v1/admin/hero-slides') }, async () => {
    return heroSlidesWithCity()
  })

  app.post('/admin/hero-slides', { preHandler: guard('POST /v1/admin/hero-slides') }, async (request, reply) => {
    const input = heroSlideInputSchema.parse(request.body)
    await assertSlideCity(input.cityId)
    const [last] = await db.select({ value: max(heroSlides.sortOrder) }).from(heroSlides)
    if (input.id) {
      const [clash] = await db.select({ id: heroSlides.id }).from(heroSlides).where(eq(heroSlides.id, input.id)).limit(1)
      if (clash) return reply.status(409).send({ error: 'Conflict', message: 'A slide with this id already exists.' })
    }
    const id = input.id ?? randomUUID()
    await db.insert(heroSlides).values({
      id,
      title: input.title,
      description: input.description,
      backdropUrl: input.backdropUrl,
      cardUrl: input.cardUrl,
      linkUrl: input.linkUrl,
      cardFocusX: input.cardFocusX,
      cardFocusY: input.cardFocusY,
      cardCropSize: input.cardCropSize,
      cityId: input.cityId,
      active: input.active,
      sortOrder: Number(last?.value ?? -1) + 1,
    })
    const [created] = await heroSlidesWithCity(eq(heroSlides.id, id))
    return reply.status(201).send(created)
  })

  app.post('/admin/hero-slides/order', { preHandler: guard('POST /v1/admin/hero-slides/order') }, async (request) => {
    const { ids } = heroSlideOrderSchema.parse(request.body)
    await db.transaction(async (tx) => {
      for (const [index, id] of ids.entries()) {
        await tx.update(heroSlides).set({ sortOrder: index }).where(eq(heroSlides.id, id))
      }
    })
    return heroSlidesWithCity()
  })

  app.patch('/admin/hero-slides/:id', { preHandler: guard('PATCH /v1/admin/hero-slides/:id') }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const input = heroSlideUpdateSchema.parse(request.body)
    const [existing] = await db.select().from(heroSlides).where(eq(heroSlides.id, id)).limit(1)
    if (!existing) return reply.status(404).send({ error: 'NotFound', message: 'Slide not found.' })
    if (input.cityId !== undefined) await assertSlideCity(input.cityId)

    // Coming soon is derived from the linked city's row in `cities`, not stored on the slide.
    await db
      .update(heroSlides)
      .set({
        title: input.title,
        description: input.description,
        backdropUrl: input.backdropUrl,
        cardUrl: input.cardUrl,
        linkUrl: input.linkUrl,
        cardFocusX: input.cardFocusX,
        cardFocusY: input.cardFocusY,
        cardCropSize: input.cardCropSize,
        cityId: input.cityId,
        active: input.active,
      })
      .where(eq(heroSlides.id, id))

    const [updated] = await heroSlidesWithCity(eq(heroSlides.id, id))
    // Free the replaced uploads once no slide points at them any more.
    const replaced = [existing.backdropUrl, existing.cardUrl].filter(
      (url) => url !== updated!.backdropUrl && url !== updated!.cardUrl,
    )
    if (replaced.length > 0) await deleteHeroMediaIfUnused(replaced)
    return updated
  })

  app.delete('/admin/hero-slides/:id', { preHandler: guard('DELETE /v1/admin/hero-slides/:id') }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const [existing] = await db.select().from(heroSlides).where(eq(heroSlides.id, id)).limit(1)
    if (!existing) return reply.status(404).send({ error: 'NotFound', message: 'Slide not found.' })
    await db.delete(heroSlides).where(eq(heroSlides.id, id))
    await deleteHeroMediaIfUnused([existing.backdropUrl, existing.cardUrl])
    return { ok: true }
  })

  /* ---------------------------------------------------------------------- */
  /*  Categories (destination groups)                                        */
  /* ---------------------------------------------------------------------- */

  async function categoryUsage(slug: string) {
    const [row] = await db.select({ value: count() }).from(cities).where(eq(cities.category, slug))
    return Number(row?.value ?? 0)
  }

  /* ---------- Airports: where a traveller can land ---------- */

  /** True when hiding or deleting this one would leave travellers with nowhere to land. */
  const lastOpen = async (code: string) => {
    const open = await openAirports()
    return open.length === 1 && open[0]!.code === code
  }
  const LAST_AIRPORT = { error: 'Conflict', message: 'Travellers need at least one airport. Show another one first.' }

  app.get('/admin/airports', { preHandler: guard('GET /v1/admin/airports') }, async () => (await airportRows()).map(toAirportDto))

  app.post('/admin/airports', { preHandler: guard('POST /v1/admin/airports') }, async (request, reply) => {
    const input = airportInputSchema.parse(request.body)
    const [clash] = await db.select({ code: airports.code }).from(airports).where(eq(airports.code, input.code)).limit(1)
    if (clash) return reply.status(409).send({ error: 'Conflict', message: 'An airport with this code already exists.' })
    await db.insert(airports).values(input)
    const [created] = await db.select().from(airports).where(eq(airports.code, input.code)).limit(1)
    return reply.status(201).send(toAirportDto(created!))
  })

  app.patch('/admin/airports/:code', { preHandler: guard('PATCH /v1/admin/airports/:code') }, async (request, reply) => {
    const { code } = request.params as { code: string }
    // Without the defaults of a new airport: only what was sent changes.
    const sent = airportUpdateSchema.parse(request.body)
    const input = Object.fromEntries(Object.entries(sent).filter(([key]) => key in (request.body as object))) as typeof sent
    const [existing] = await db.select().from(airports).where(eq(airports.code, code)).limit(1)
    if (!existing) return reply.status(404).send({ error: 'NotFound', message: 'Airport not found.' })
    if (input.active === false && (await lastOpen(code))) return reply.status(409).send(LAST_AIRPORT)
    if (Object.keys(input).length > 0) await db.update(airports).set(input).where(eq(airports.code, code))
    const [saved] = await db.select().from(airports).where(eq(airports.code, code)).limit(1)
    return toAirportDto(saved!)
  })

  app.delete('/admin/airports/:code', { preHandler: guard('DELETE /v1/admin/airports/:code') }, async (request, reply) => {
    const { code } = request.params as { code: string }
    const [existing] = await db.select().from(airports).where(eq(airports.code, code)).limit(1)
    if (!existing) return reply.status(404).send({ error: 'NotFound', message: 'Airport not found.' })
    const [used] = await db.select({ id: plans.id }).from(plans).where(or(eq(plans.arrivalAirport, code), eq(plans.departureAirport, code))).limit(1)
    if (used) return reply.status(409).send({ error: 'Conflict', message: 'Trips land at this airport. Hide it instead.' })
    if (await lastOpen(code)) return reply.status(409).send(LAST_AIRPORT)
    await db.delete(airports).where(eq(airports.code, code))
    return { deleted: true }
  })

  /* ---------- Interests: what a traveller can ask for ---------- */

  const interestRow = (row: typeof interests.$inferSelect) => ({
    key: row.key,
    labelEn: row.labelEn,
    labelFr: row.labelFr,
    labelEs: row.labelEs,
    labelAr: row.labelAr,
    hintEn: row.hintEn,
    hintFr: row.hintFr,
    hintEs: row.hintEs,
    hintAr: row.hintAr,
    icon: row.icon,
    sortOrder: row.sortOrder,
    active: row.active,
    id: row.id,
  })

  app.get('/admin/interests', { preHandler: guard('GET /v1/admin/interests') }, async () => {
    const rows = await db.select().from(interests).orderBy(asc(interests.sortOrder), asc(interests.key))
    return rows.map(interestRow)
  })

  app.post('/admin/interests', { preHandler: guard('POST /v1/admin/interests') }, async (request, reply) => {
    const input = interestInputSchema.parse(request.body)
    const [clash] = await db.select({ id: interests.id }).from(interests).where(eq(interests.key, input.key)).limit(1)
    if (clash) return reply.status(409).send({ error: 'Conflict', message: 'An interest with this key already exists.' })
    const interestId = randomUUID()
    await db.insert(interests).values({ id: interestId, ...input })
    const [created] = await db.select().from(interests).where(eq(interests.id, interestId)).limit(1)
    return reply.status(201).send(interestRow(created!))
  })

  app.patch('/admin/interests/:id', { preHandler: guard('PATCH /v1/admin/interests/:id') }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const input = interestUpdateSchema.parse(request.body)
    const [existing] = await db.select().from(interests).where(eq(interests.id, id)).limit(1)
    if (!existing) return reply.status(404).send({ error: 'NotFound', message: 'Interest not found.' })
    if (input.key !== undefined && input.key !== existing.key) {
      const [clash] = await db.select({ id: interests.id }).from(interests).where(eq(interests.key, input.key)).limit(1)
      if (clash && clash.id !== id) return reply.status(409).send({ error: 'Conflict', message: 'An interest with this key already exists.' })
    }
    await db.update(interests).set(input).where(eq(interests.id, id))
    const [saved] = await db.select().from(interests).where(eq(interests.id, id)).limit(1)
    return interestRow(saved!)
  })

  app.delete('/admin/interests/:id', { preHandler: guard('DELETE /v1/admin/interests/:id') }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const [existing] = await db.select().from(interests).where(eq(interests.id, id)).limit(1)
    if (!existing) return reply.status(404).send({ error: 'NotFound', message: 'Interest not found.' })
    await db.delete(interests).where(eq(interests.id, id))
    return { deleted: true }
  })

  app.get('/admin/categories', { preHandler: guard('GET /v1/admin/categories') }, async () => {
    const [rows, cityRows] = await Promise.all([
      db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.name)),
      db.select({ category: cities.category, value: count() }).from(cities).groupBy(cities.category),
    ])
    const counts = new Map(cityRows.map((row) => [row.category, Number(row.value)]))
    return rows.map((row) => ({ ...serializeCategory(row), citiesCount: counts.get(row.slug) ?? 0 }))
  })

  app.post('/admin/categories', { preHandler: guard('POST /v1/admin/categories') }, async (request, reply) => {
    const input = categoryInputSchema.parse(request.body)
    const slug = input.slug ?? slugifyCity(input.name)

    const [nameClash] = await db.select({ id: categories.id }).from(categories).where(eq(categories.name, input.name)).limit(1)
    if (nameClash) return reply.status(409).send({ error: 'Conflict', message: 'A category with this name already exists.' })
    const [slugClash] = await db.select({ id: categories.id }).from(categories).where(eq(categories.slug, slug)).limit(1)
    if (slugClash) return reply.status(409).send({ error: 'Conflict', message: 'A category with this key already exists.' })

    const categoryId = randomUUID()
    await db.insert(categories).values({
      id: categoryId,
      slug,
      name: input.name,
      icon: input.icon,
      sortOrder: input.sortOrder,
      active: input.active,
    })
    const [created] = await db.select().from(categories).where(eq(categories.id, categoryId)).limit(1)
    return reply.status(201).send({ ...serializeCategory(created!), citiesCount: 0 })
  })

  app.patch('/admin/categories/:id', { preHandler: guard('PATCH /v1/admin/categories/:id') }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const input = categoryUpdateSchema.parse(request.body)
    const [existing] = await db.select().from(categories).where(eq(categories.id, id)).limit(1)
    if (!existing) return reply.status(404).send({ error: 'NotFound', message: 'Category not found.' })

    if (input.name !== undefined && input.name !== existing.name) {
      const [clash] = await db.select({ id: categories.id }).from(categories).where(eq(categories.name, input.name)).limit(1)
      if (clash && clash.id !== id) {
        return reply.status(409).send({ error: 'Conflict', message: 'A category with this name already exists.' })
      }
    }
    if (input.slug !== undefined && input.slug !== existing.slug) {
      const [clash] = await db.select({ id: categories.id }).from(categories).where(eq(categories.slug, input.slug)).limit(1)
      if (clash && clash.id !== id) {
        return reply.status(409).send({ error: 'Conflict', message: 'A category with this key already exists.' })
      }
    }

    await db.transaction(async (tx) => {
      await tx
        .update(categories)
        .set({
          slug: input.slug,
          name: input.name,
          icon: input.icon,
          sortOrder: input.sortOrder,
          active: input.active,
        })
        .where(eq(categories.id, id))

      // Cities store the category key: keep them pointing at the renamed category.
      if (input.slug !== undefined && input.slug !== existing.slug) {
        await tx.update(cities).set({ category: input.slug }).where(eq(cities.category, existing.slug))
      }
    })

    const [updated] = await db.select().from(categories).where(eq(categories.id, id)).limit(1)
    return { ...serializeCategory(updated!), citiesCount: await categoryUsage(updated!.slug) }
  })

  app.delete('/admin/categories/:id', { preHandler: guard('DELETE /v1/admin/categories/:id') }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const [existing] = await db.select().from(categories).where(eq(categories.id, id)).limit(1)
    if (!existing) return reply.status(404).send({ error: 'NotFound', message: 'Category not found.' })

    const used = await categoryUsage(existing.slug)
    if (used > 0) {
      return reply.status(409).send({
        error: 'Conflict',
        message: 'This category is used by cities. Move those cities or deactivate the category instead.',
      })
    }

    await db.delete(categories).where(eq(categories.id, id))
    return { ok: true }
  })

  /* ---------------------------------------------------------------------- */
  /*  Cities (destinations)                                                  */
  /* ---------------------------------------------------------------------- */

  app.get('/admin/cities', { preHandler: guard('GET /v1/admin/cities') }, async () => {
    const [cityRows, partnerRows, serviceRows] = await Promise.all([
      db.select().from(cities).orderBy(asc(cities.name)),
      db.select({ city: partners.city, value: count() }).from(partners).groupBy(partners.city),
      db.select({ city: services.city, value: count() }).from(services).groupBy(services.city),
    ])
    const partnerCounts = new Map(partnerRows.map((row) => [row.city, Number(row.value)]))
    const serviceCounts = new Map(serviceRows.map((row) => [row.city, Number(row.value)]))
    return cityRows.map((row) => ({
      ...serializeCity(row),
      partnersCount: partnerCounts.get(row.name) ?? 0,
      servicesCount: serviceCounts.get(row.name) ?? 0,
    }))
  })

  app.post('/admin/cities', { preHandler: guard('POST /v1/admin/cities') }, async (request, reply) => {
    const input = cityInputSchema.parse(request.body)
    const slug = input.slug ?? slugifyCity(input.name)
    const point = cityPosition(input.name, input)
    await assertKnownCategory(input.category)

    const [nameClash] = await db.select({ id: cities.id }).from(cities).where(eq(cities.name, input.name)).limit(1)
    if (nameClash) return reply.status(409).send({ error: 'Conflict', message: 'A city with this name already exists.' })
    const [slugClash] = await db.select({ id: cities.id }).from(cities).where(eq(cities.slug, slug)).limit(1)
    if (slugClash) return reply.status(409).send({ error: 'Conflict', message: 'A city with this key already exists.' })

    const cityId = randomUUID()
    await db.insert(cities).values({
      id: cityId,
      slug,
      name: input.name,
      tagline: input.tagline,
      category: input.category,
      image: input.image,
      focus: input.focus || '50% 50%',
      rating: input.rating,
      reviews: input.reviews,
      ...point,
      description: input.description || null,
      active: input.active,
      comingSoon: input.comingSoon,
    })
    const [created] = await db.select().from(cities).where(eq(cities.id, cityId)).limit(1)
    return reply.status(201).send({ ...serializeCity(created!), partnersCount: 0, servicesCount: 0 })
  })

  app.patch('/admin/cities/:id', { preHandler: guard('PATCH /v1/admin/cities/:id') }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const input = cityUpdateSchema.parse(request.body)
    const [existing] = await db.select().from(cities).where(eq(cities.id, id)).limit(1)
    if (!existing) return reply.status(404).send({ error: 'NotFound', message: 'City not found.' })
    if (input.category !== undefined) await assertKnownCategory(input.category, existing.category)

    if (input.name !== undefined && input.name !== existing.name) {
      const [clash] = await db.select({ id: cities.id }).from(cities).where(eq(cities.name, input.name)).limit(1)
      if (clash && clash.id !== id) {
        return reply.status(409).send({ error: 'Conflict', message: 'A city with this name already exists.' })
      }
    }
    if (input.slug !== undefined && input.slug !== existing.slug) {
      const [clash] = await db.select({ id: cities.id }).from(cities).where(eq(cities.slug, input.slug)).limit(1)
      if (clash && clash.id !== id) {
        return reply.status(409).send({ error: 'Conflict', message: 'A city with this key already exists.' })
      }
    }

    await db.transaction(async (tx) => {
      await tx
        .update(cities)
        .set({
          slug: input.slug,
          name: input.name,
          tagline: input.tagline,
          category: input.category,
          image: input.image,
          focus: input.focus === undefined ? undefined : input.focus || '50% 50%',
          rating: input.rating,
          reviews: input.reviews,
          ...(input.lat === undefined || input.lon === undefined ? { lat: input.lat, lon: input.lon } : cityPosition(input.name ?? existing.name, { lat: input.lat, lon: input.lon })),
          description: input.description === undefined ? undefined : input.description || null,
          active: input.active,
          comingSoon: input.comingSoon,
        })
        .where(eq(cities.id, id))

      // Partners, services and plans store the city name as text: keep them in sync on rename.
      if (input.name !== undefined && input.name !== existing.name) {
        await tx.update(partners).set({ city: input.name }).where(eq(partners.city, existing.name))
        await tx.update(services).set({ city: input.name }).where(eq(services.city, existing.name))
        await tx.update(plans).set({ city: input.name }).where(eq(plans.city, existing.name))
      }
    })

    const [updated] = await db.select().from(cities).where(eq(cities.id, id)).limit(1)
    return { ...serializeCity(updated!), ...(await cityUsage(updated!.name)) }
  })

  app.delete('/admin/cities/:id', { preHandler: guard('DELETE /v1/admin/cities/:id') }, async (request, reply) => {
    const { id } = request.params as { id: string }
    const [existing] = await db.select().from(cities).where(eq(cities.id, id)).limit(1)
    if (!existing) return reply.status(404).send({ error: 'NotFound', message: 'City not found.' })

    const usage = await cityUsage(existing.name)
    const [planRows] = await Promise.all([db.select({ value: count() }).from(plans).where(eq(plans.city, existing.name))])
    const used = usage.partnersCount + usage.servicesCount + Number(planRows[0]?.value ?? 0)
    if (used > 0) {
      return reply.status(409).send({
        error: 'Conflict',
        message: 'This city is used by partners, services or plans. Switch it off for travellers instead of deleting it.',
      })
    }

    await db.delete(cities).where(eq(cities.id, id))
    return { ok: true }
  })

  app.get('/admin/services', { preHandler: guard('GET /v1/admin/services') }, async (request) => {
    const query = adminServicesQuerySchema.parse(request.query)
    const conditions = []
    if (query.city) conditions.push(eq(services.city, query.city))
    if (query.type) conditions.push(eq(services.type, query.type))
    if (query.active) conditions.push(eq(services.active, query.active === 'true'))

    const rows = await db
      .select({ service: services, partnerName: partners.name, partnerActive: partners.active })
      .from(services)
      .innerJoin(partners, eq(services.partnerId, partners.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(asc(services.city), asc(services.type), asc(services.priceCents))

    return rows.map((row) => ({
      ...serializeService(row.service),
      partnerName: row.partnerName,
      partnerActive: row.partnerActive,
    }))
  })

  app.get('/admin/settings/geocoder', { preHandler: guard('GET /v1/admin/settings/geocoder') }, async () => getGeocoderKeyState())

  // The key goes in and comes back masked; there is no route that returns it.
  app.post('/admin/settings/geocoder', { preHandler: guard('POST /v1/admin/settings/geocoder') }, async (request, reply) => {
    const body = (request.body ?? {}) as { locationIqKey?: unknown }
    const value = typeof body.locationIqKey === 'string' ? body.locationIqKey.trim() : ''
    if (value.length < 12 || value.length > 120 || !/^[A-Za-z0-9._-]+$/.test(value)) {
      return reply.status(400).send({ error: 'Bad Request', message: 'That does not look like a LocationIQ token.' })
    }
    return saveGeocoderKey(value)
  })

  app.delete('/admin/settings/geocoder', { preHandler: guard('DELETE /v1/admin/settings/geocoder') }, async () => clearGeocoderKey())

  app.get('/admin/settings/channex', { preHandler: guard('GET /v1/admin/settings/channex') }, async () => channexState())

  // Tried at Channex first: a key that does not work is never saved.
  app.post('/admin/settings/channex', { preHandler: guard('POST /v1/admin/settings/channex') }, async (request) => {
    const { key, server } = channexKeySchema.parse(request.body)
    const answer = await tryChannex({ key, server })
    if (answer === 'refused') throw httpError(400, 'BadRequest', 'Channex refuses this key. Check that it belongs to the server you chose.')
    if (answer === 'unreachable') throw httpError(503, 'Unavailable', 'Channex does not answer now. Try again in a few minutes.')
    await saveChannexKey({ key, server })
    return channexState()
  })

  app.delete('/admin/settings/channex', { preHandler: guard('DELETE /v1/admin/settings/channex') }, async () => {
    await clearChannexKey()
    return channexState()
  })

  app.get('/admin/settings/map', { preHandler: guard('GET /v1/admin/settings/map') }, async () => getMapSettings())

  app.post('/admin/settings/map', { preHandler: guard('POST /v1/admin/settings/map') }, async (request) => {
    return saveMapSettings(mapSettingsSchema.parse(request.body))
  })

  app.get('/admin/whatsapp', { preHandler: guard('GET /v1/admin/whatsapp') }, async () => {
    return getWhatsappState()
  })

  // Real-time SSE stream pushing incoming & outgoing WhatsApp messages instantly.
  app.get('/admin/whatsapp/stream', { preHandler: guard('GET /v1/admin/whatsapp/stream') }, async (request, reply) => {
    reply.hijack()
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      // The stream is hijacked past the CORS plugin, so mirror its policy: only the web app's origin.
      'Access-Control-Allow-Origin': env.WEB_ORIGIN,
      'Access-Control-Allow-Credentials': 'true',
      Vary: 'Origin',
    })
    reply.raw.write('retry: 3000\n: connected\n\n')

    const unsubscribe = subscribeWhatsappEvents((event) => {
      try {
        reply.raw.write(`data: ${JSON.stringify(event)}\n\n`)
      } catch {
        unsubscribe()
      }
    })

    const heartbeat = setInterval(() => {
      try {
        reply.raw.write(': ping\n\n')
      } catch {
        clearInterval(heartbeat)
        unsubscribe()
      }
    }, 25_000)

    request.raw.on('close', () => {
      clearInterval(heartbeat)
      unsubscribe()
    })
  })

  app.post('/admin/whatsapp/connect', { preHandler: guard('POST /v1/admin/whatsapp/connect') }, async () => {
    // Kick off the browser launch without awaiting it: the request must return
    // as soon as the session is marked "connecting", so a slow Chromium boot
    // can never leave this endpoint (and the UI) hanging.
    void connectWhatsapp()
    return getWhatsappState()
  })

  app.post('/admin/whatsapp/disconnect', { preHandler: guard('POST /v1/admin/whatsapp/disconnect') }, async () => {
    await disconnectWhatsapp()
    return getWhatsappState()
  })

  const whatsappSendBodySchema = z.object({
    toNumber: z.string().trim().min(7).max(40),
    message: z.string().trim().min(1).max(2000),
    kind: z.enum(['test', 'partner', 'client']).optional(),
  })

  app.post('/admin/whatsapp/test', { preHandler: guard('POST /v1/admin/whatsapp/test') }, async (request) => {
    const body = whatsappSendBodySchema.parse(request.body)
    const record = await sendWhatsappMessage({
      toNumber: body.toNumber,
      message: body.message,
      kind: 'test',
    })
    return { ok: true, message: record }
  })

  const whatsappConfirmBodySchema = z.object({
    toNumber: z.string().trim().min(7).max(40),
    question: z.string().trim().min(1).max(1500),
  })

  // Sends a yes/no question; the recipient's "1 / 2" reply in the chat is recorded on the confirmation.
  app.post('/admin/whatsapp/confirm', { preHandler: guard('POST /v1/admin/whatsapp/confirm') }, async (request) => {
    const body = whatsappConfirmBodySchema.parse(request.body)
    const result = await sendWhatsappConfirmation({ toNumber: body.toNumber, question: body.question })
    return { ok: true, ...result }
  })

  app.post('/admin/whatsapp/send', { preHandler: guard('POST /v1/admin/whatsapp/send') }, async (request) => {
    const body = whatsappSendBodySchema.parse(request.body)
    const record = await sendWhatsappMessage({
      toNumber: body.toNumber,
      message: body.message,
      kind: body.kind ?? 'client',
    })
    return { ok: true, message: record }
  })
}
