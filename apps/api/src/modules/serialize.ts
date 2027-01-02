import type {
  CatalogCategoryDto,
  CatalogCityDto,
  CategoryDto,
  CategoryIcon,
  CityDto,
  EventDto,
  HeroCopyDto,
  HeroSlideDto,
  PlanDto,
  PlanItemDto,
  PublicPlanDto,
  PartnerPlanDto,
  ServiceDto,
  UserDto,
} from '@safar/shared'
import { withTickets, dayTrips, journeyDay, termsOf, tripLegs, type Journey, type ServiceDetails } from '@safar/shared'
import type {
  CategoryRow,
  CityRow,
  EventRow,
  HeroCopyRow,
  HeroSlideRow,
  PartnerRow,
  PlanItemRow,
  PlanRow,
  ServiceRow,
  UserRow,
} from '../db/schema.js'

export function serializeUser(row: UserRow, partnerId: string | null = null): UserDto {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    phone: row.phone,
    partnerId,
  }
}

export function serializeService(row: ServiceRow): ServiceDto {
  return {
    id: row.id,
    partnerId: row.partnerId,
    type: row.type,
    title: row.title,
    city: row.city,
    description: row.description,
    priceCents: (row.priceCents ?? null) as unknown as number,
    currency: row.currency,
    unit: row.unit,
    capacity: (row.capacity ?? null) as unknown as number,
    minNights: row.minNights,
    season: row.season,
    active: row.active,
    location: row.location,
    lat: row.lat,
    lon: row.lon,
    interests: row.interests ?? [],
    stayKind: row.stayKind,
    level: row.level,
    sourceUrl: row.sourceUrl ?? null,
    phone: row.phone ?? null,
    website: row.website ?? null,
    imageUrl: row.imageUrl ?? null,
    imageSourceUrl: row.imageSourceUrl ?? null,
    details: row.details ?? null,
  } as unknown as ServiceDto
}

/** A service as travellers see it: with the partner's conditions, without the number plate. */
export function serializeOffer(row: ServiceRow, partner?: PartnerRow | null): ServiceDto {
  const { car, ...rest } = (row.details ?? {}) as ServiceDetails
  return {
    ...serializeService(row),
    details: row.details ? { ...rest, ...(car ? { car: { ...car, plate: '' } } : {}) } : null,
    terms: partner ? termsOf({ name: partner.name, kind: partner.kind ?? null, details: partner.details ?? null }) : null,
  }
}

/** His journeys on their days, which move with the nights of each city. */
function journeysOf(row: PlanRow): Journey[] {
  const legs = tripLegs(row)
  const trips = dayTrips(row)
  const dated = (row.journeys ?? []).flatMap((one) => (one.day === undefined ? [{ ...one, day: journeyDay(legs, row.nights, one) }] : trips.some((trip) => trip.day === one.day) ? [{ ...one, day: one.day }] : []))
  return withTickets(dated, row.startDate)
}

export function serializePlan(row: PlanRow): PlanDto {
  return {
    id: row.id,
    publicToken: row.publicToken,
    travellerName: row.travellerName,
    travellerContact: row.travellerContact,
    whatsapp: row.whatsapp ?? null,
    city: row.city,
    cities: row.cities && row.cities.length > 0 ? row.cities : [row.city],
    cityNights: row.cityNights ?? null,
    cityBooked: row.cityBooked ?? null,
    startDate: row.startDate,
    nights: row.nights,
    people: row.people,
    children: row.children,
    activities: row.activities,
    budgetCents: row.budgetCents,
    arrivalAirport: row.arrivalAirport ?? null,
    departureAirport: row.departureAirport ?? null,
    arrivalClock: row.arrivalClock ?? null,
    interests: row.interests ?? [],
    stayMode: row.stayMode,
    transportMode: row.transportMode,
    carDays: row.carDays ?? null,
    journeys: journeysOf(row),
    stayName: row.stayName,
    flightNumber: row.flightNumber,
    returnFlightNumber: row.returnFlightNumber ?? null,
    departureClock: row.departureClock,
    childAges: row.childAges ?? [],
    driverAge: row.driverAge,
    notes: row.notes,
    level: row.level,
    budgetMode: row.budgetMode,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  }
}

export function toPublicPlan(plan: PlanDto): PublicPlanDto {
  const { travellerContact: _contact, whatsapp: _whatsapp, stayName: _stayName, flightNumber: _flight, returnFlightNumber: _returnFlight, departureClock: _home, childAges: _ages, driverAge: _driver, notes: _notes, cityBooked, ...rest } = plan
  // That he sleeps in his own place shows; where that is does not.
  return { ...rest, cityBooked: cityBooked?.map((one) => (one === null ? null : '')) ?? null }
}

/** The same, with what a partner needs to prepare the booking. */
export function toPartnerPlan(plan: PlanDto): PartnerPlanDto {
  const { flightNumber, returnFlightNumber, departureClock, childAges, driverAge, notes } = plan
  const { publicToken: _token, ...rest } = toPublicPlan(plan)
  return { ...rest, flightNumber, returnFlightNumber, departureClock, childAges, driverAge, notes }
}

/** `offered` holds the other offers partners propose, for who gets to read them. */
export function serializeItem(row: PlanItemRow, service?: ServiceRow | null, offered?: Map<string, ServiceRow>): PlanItemDto {
  const other = row.offeredServiceId ? offered?.get(row.offeredServiceId) : undefined
  return {
    id: row.id,
    planId: row.planId,
    serviceId: row.serviceId,
    partnerId: row.partnerId,
    dayIndex: row.dayIndex,
    quantity: row.quantity,
    unitPriceCents: row.unitPriceCents,
    proposedTotalCents: row.proposedTotalCents,
    confirmedPriceCents: row.confirmedPriceCents,
    offeredPriceCents: row.offeredPriceCents ?? null,
    offeredDayIndex: row.offeredDayIndex ?? null,
    offeredService: other ? serializeOffer(other) : null,
    offerNote: row.offerNote ?? null,
    offeredAt: row.offeredAt ? row.offeredAt.toISOString() : null,
    status: row.status,
    declineReason: row.declineReason,
    sentAt: row.sentAt ? row.sentAt.toISOString() : null,
    answeredAt: row.answeredAt ? row.answeredAt.toISOString() : null,
    service: service ? serializeService(service) : null,
  }
}

export function serializeEvent(row: EventRow): EventDto {
  return {
    id: row.id,
    planId: row.planId,
    type: row.type,
    payload: row.payload,
    createdAt: row.createdAt.toISOString(),
  }
}

export function serializeHeroCopy(row: HeroCopyRow): HeroCopyDto {
  return {
    id: row.id,
    locale: row.locale,
    title: row.title,
    subtitle: row.subtitle,
  }
}

export function serializeHeroSlide(row: HeroSlideRow, city?: CityRow | null, cityServiceCount?: number): HeroSlideDto {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    backdropUrl: row.backdropUrl,
    cardUrl: row.cardUrl,
    linkUrl: row.linkUrl,
    cardFocusX: row.cardFocusX,
    cardFocusY: row.cardFocusY,
    cardCropSize: row.cardCropSize,
    cityId: row.cityId ?? null,
    cityName: city?.name ?? null,
    citySlug: city?.slug ?? null,
    // A linked city with nothing bookable is coming soon, whatever the admin flag says.
    comingSoon: Boolean(city?.comingSoon) || (city != null && cityServiceCount !== undefined && cityServiceCount === 0),
    sortOrder: row.sortOrder,
    active: row.active,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

export function serializeCategory(row: CategoryRow): CategoryDto {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    icon: row.icon as CategoryIcon,
    sortOrder: row.sortOrder,
    active: row.active,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/** Public shape of a category for the landing explorer pills. */
export function toCatalogCategory(row: CategoryRow, citiesCount: number): CatalogCategoryDto {
  return {
    slug: row.slug,
    name: row.name,
    icon: row.icon as CategoryIcon,
    sortOrder: row.sortOrder,
    citiesCount,
  }
}

export function serializeCity(row: CityRow): CityDto {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    tagline: row.tagline,
    category: row.category,
    image: row.image,
    focus: row.focus,
    rating: Number(row.rating),
    reviews: row.reviews,
    lat: Number(row.lat),
    lon: Number(row.lon),
    description: row.description ?? '',
    active: row.active,
    comingSoon: row.comingSoon,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/**
 * Public shape of a city: `city` carries the name and `serviceCount` the active services in it.
 * A city with nothing bookable is never presented as live, whatever the admin flag says, and
 * the rating shown is computed from real traveller reviews only — the stored rating/reviews
 * columns are legacy marketing numbers with no source, so they are not served to tourists.
 */
export function toCatalogCity(
  row: CityRow,
  serviceCount: number,
  realRating?: { average: number; count: number },
): CatalogCityDto {
  const { id: _id, active: _active, createdAt: _createdAt, updatedAt: _updatedAt, name, ...rest } = serializeCity(row)
  return {
    city: name,
    serviceCount,
    ...rest,
    comingSoon: row.comingSoon || serviceCount === 0,
    planner: row.comingSoon ? 'soon' : 'open',
    rating: realRating && realRating.count > 0 ? Math.round(realRating.average * 10) / 10 : 0,
    reviews: realRating && realRating.count > 0 ? String(realRating.count) : '',
  }
}
