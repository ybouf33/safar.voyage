import type { BudgetMode, Level, StayKind, StayMode } from './interests.js';
import type { CarDays, Journey } from './journeys.js';
import type { PartnerDetails, PartnerKind, PartnerTerms, ServiceDetails, TransportMode } from './modules.js';
export declare const ROLES: readonly ["traveller", "partner", "admin"];
export declare const SERVICE_TYPES: readonly ["stay", "activity", "transport"];
export declare const UNITS: readonly ["night", "person", "group", "day", "trip"];
export declare const SEASONS: readonly ["low", "high", "all"];
export declare const PLAN_STATUSES: readonly ["draft", "planned", "sent", "partially_confirmed", "confirmed", "expired", "cancelled"];
export declare const ITEM_STATUSES: readonly ["proposed", "sent", "accepted", "declined", "expired"];
export type Role = (typeof ROLES)[number];
export type ServiceType = (typeof SERVICE_TYPES)[number];
export type Unit = (typeof UNITS)[number];
export type Season = (typeof SEASONS)[number];
export type PlanStatus = (typeof PLAN_STATUSES)[number];
export type ItemStatus = (typeof ITEM_STATUSES)[number];
export type ApiError = {
    error: string;
    message: string;
    details?: unknown;
};
export type UserDto = {
    id: string;
    email: string;
    name: string;
    role: Role;
    phone: string | null;
    partnerId: string | null;
};
export type PartnerProfileDto = {
    id: string;
    userId: string | null;
    name: string;
    type: ServiceType;
    /** Null for a business from before the kinds: it chooses once. */
    kind: PartnerKind | null;
    details: PartnerDetails | null;
    city: string;
    phone: string;
    whatsapp: string;
    notes: string | null;
    active: boolean;
    responseTargetHours: number;
};
/** Counters for the partner dashboard. All zeros when the partner has no items. */
export type PartnerSummaryDto = {
    newItems: number;
    awaitingAnswer: number;
    accepted: number;
    declined: number;
    averageResponseMinutes: number;
};
export type PartnerItemRow = {
    item: PlanItemDto;
    /** Public plan shape: the partner sees the traveller's request but not their contact details. */
    plan: PartnerPlanDto;
    service: ServiceDto;
    /** The road of a transport order, in the order it is driven. Null when there is nothing to drive to. */
    road: OrderStopDto[] | null;
    /** How to reach the traveller, once the booking is accepted. */
    contact: {
        phone: string | null;
        stay: string | null;
    } | null;
};
/** One end of the road, or a visit on the way. */
export type OrderStopDto = {
    kind: 'airport' | 'stay' | 'activity' | 'city';
    name: string;
    lat: number;
    lon: number;
};
/** A city, town or village of Morocco. `name` is what is stored, `label` its name in the asked language. */
export type MoroccoPlaceDto = {
    name: string;
    label: string;
    lat: number;
    lon: number;
    kind: 'city' | 'town' | 'village';
};
export type WaitingPlanDto = {
    planId: string;
    city: string;
    travellerName: string;
    status: PlanStatus;
    waitingSince: string | null;
    waitingHours: number;
    itemsWaiting: number;
};
/** Counters for the admin dashboard. Every number is counted from the database. */
export type AdminSummaryDto = {
    plansToday: number;
    awaitingPartners: number;
    confirmed: number;
    partnersActive: number;
    longestWaiting: WaitingPlanDto[];
};
export type InviteDto = {
    id: string;
    email: string;
    role: Role;
    partnerId: string | null;
    expiresAt: string;
    acceptedAt: string | null;
    createdAt: string;
};
export type CreatedInviteDto = InviteDto & {
    token: string;
    link: string;
};
/** What an invite link opens, shown before the password is chosen. */
export type InviteLookDto = {
    email: string;
    role: Role;
    partner: {
        name: string;
        type: ServiceType;
        kind: PartnerKind | null;
        city: string;
        active: boolean;
    } | null;
};
/** The answer to an application: the ticket corrects it or sends the link once more. */
export type ApplicationDto = {
    ok: true;
    ticket: string;
    phone: string; /** The link to open his account, so the page can show it when WhatsApp did not take it. */
    link?: string; /** False when WhatsApp is not linked or the message could not be queued: nothing left the server. */
    sent?: boolean; /** Why it did not go out, for the admin and the logs. */
    reason?: string;
};
export type ServiceDto = {
    /** Address or area shown to travellers. */
    location: string | null;
    lat: number | null;
    lon: number | null;
    interests: string[];
    stayKind: StayKind | null;
    /** Null when the service suits every level. */
    level: Level | null;
    id: string;
    partnerId: string;
    type: ServiceType;
    title: string;
    city: string;
    description: string | null;
    priceCents: number;
    currency: string;
    unit: Unit;
    capacity: number;
    minNights: number;
    season: Season;
    active: boolean;
    sourceUrl: string | null;
    phone: string | null;
    website: string | null;
    imageUrl: string | null;
    imageSourceUrl: string | null;
    /** What only this kind of offer has: a car, a room, the hours of an activity. */
    details?: ServiceDetails | null;
    /** Conditions of the partner, in what travellers read. */
    terms?: PartnerTerms | null;
};
export type PlanDto = {
    id: string;
    publicToken: string;
    travellerName: string;
    travellerContact: string;
    whatsapp: string | null;
    city: string;
    /** The cities of the trip in order; the first one is the arrival city. Always at least one. */
    cities: string[];
    /** Nights in each of `cities`; null when the whole trip is planned in `city`. */
    cityNights: number[] | null;
    /** The place he booked himself in each of `cities`, null where Safar finds the stay. Empty text on shared pages. */
    cityBooked: (string | null)[] | null;
    startDate: string;
    nights: number;
    people: number;
    /** How many of `people` are children. */
    children: number;
    activities: string[];
    budgetCents: number;
    arrivalAirport: string | null;
    /** Only when he flies home from another airport; read it with `homeAirport`. */
    departureAirport: string | null;
    /** Landing time, "HH:MM". */
    arrivalClock: string | null;
    level: Level;
    budgetMode: BudgetMode;
    interests: string[];
    stayMode: StayMode;
    transportMode?: TransportMode;
    /** The days he has the rental car; null for the whole trip. */
    carDays: CarDays | null;
    /** How he travels from city to city, in order. */
    journeys: Journey[];
    /** Name or address of a place the traveller booked. Hidden on the shared page. */
    stayName: string | null;
    flightNumber: string | null;
    returnFlightNumber: string | null;
    /** Take-off of the flight home, "HH:MM". */
    departureClock: string | null;
    childAges: number[];
    /** Who drives the rental car. */
    driverAge: number | null;
    /** The traveller's own words to the partners. */
    notes: string | null;
    status: PlanStatus;
    createdAt: string;
};
/** What a partner needs to answer and to prepare. Never on the page a traveller shares. */
type ForPartners = 'flightNumber' | 'returnFlightNumber' | 'departureClock' | 'childAges' | 'driverAge' | 'notes';
export type PublicPlanDto = Omit<PlanDto, 'travellerContact' | 'whatsapp' | 'stayName' | ForPartners>;
/** Without the token: it is the traveller's key to change the trip and to answer prices. */
export type PartnerPlanDto = Omit<PublicPlanDto, 'publicToken'> & Pick<PlanDto, ForPartners>;
export type PlanItemDto = {
    id: string;
    planId: string;
    serviceId: string;
    partnerId: string;
    dayIndex: number;
    quantity: number;
    unitPriceCents: number | null;
    proposedTotalCents: number | null;
    confirmedPriceCents: number | null;
    /** What the partner proposes instead. While this price is set, the traveller is the one who answers. */
    offeredPriceCents: number | null;
    /** Another day of the trip, or another of his own offers, when that changes too. */
    offeredDayIndex: number | null;
    offeredService: ServiceDto | null;
    offerNote: string | null;
    offeredAt: string | null;
    status: ItemStatus;
    declineReason: string | null;
    sentAt: string | null;
    answeredAt: string | null;
    service?: ServiceDto | null;
};
/** One of his offers a partner can give a traveller instead, with the days it is possible and what it costs this group. */
export type ChangeOptionDto = {
    serviceId: string;
    title: string;
    imageUrl: string | null;
    /** Nights, days or people, as in its price. */
    quantity: number;
    totalCents: number | null;
    days: number[];
};
/** The page behind the link of a WhatsApp request: what one partner is asked about one trip. */
export type PartnerRequestDto = {
    partner: string;
    rows: (PartnerItemRow & {
        /** What he may propose instead, the offer he was asked for first. Empty once it is answered. */
        options: ChangeOptionDto[];
        /** When the request closes by itself. */
        closesAt: string | null;
        /** Until when he may take his confirmation back. Null when he cannot. */
        cancelUntil: string | null;
    })[];
};
/** A plan that is not saved yet: what the trip would hold, day by day, with its prices. */
export type PlanPreviewDto = {
    /** Longer than asked when the stay has a minimum. */
    nights: number;
    /** Signed by the server: carries this allocation into the create call. */
    previewToken: string;
    /** How he travels from city to city. Tickets he buys himself are not in `totals`. */
    journeys: Journey[];
    /** `roadKm`: the kilometres by road behind a fare, roughly; null when the price does not depend on them. */
    items: (Pick<PlanItemDto, 'id' | 'dayIndex' | 'quantity' | 'unitPriceCents' | 'proposedTotalCents' | 'service'> & {
        roadKm: number | null;
    })[];
    totals: TotalsDto;
};
export type EventDto = {
    id: string;
    planId: string;
    type: string;
    payload: unknown;
    createdAt: string;
};
export type TotalsDto = {
    stayCents: number;
    activitiesCents: number;
    transportCents: number;
    baseCents: number;
    totalCents: number;
    budgetCents: number;
    remainingCents: number;
    droppedActivities: string[];
    messages: string[];
};
export type PlanResponse = {
    plan: PlanDto;
    items: PlanItemDto[];
    totals: TotalsDto;
    events?: EventDto[];
};
export declare const ANSWER_TARGET_HOURS = 24;
export declare const ANSWER_TARGET_DISCLAIMER = "24 hours is an answer target we are building toward, not a guarantee.";
/** A landing hero slide managed from the admin panel. */
export type HeroSlideDto = {
    id: string;
    title: string;
    description: string;
    backdropUrl: string;
    cardUrl: string;
    linkUrl: string;
    /** Center of the square card crop as a percentage (0-100) of the image width/height. */
    cardFocusX: number;
    cardFocusY: number;
    /** Side of the square card crop as a percentage (1-100) of the image height. */
    cardCropSize: number;
    /** Created city this slide is linked to, or null for a custom slide. */
    cityId: string | null;
    /** Name and key of the linked city (null when the slide is not linked). */
    cityName: string | null;
    citySlug: string | null;
    /** True when the linked city is flagged as coming soon in the cities table. */
    comingSoon: boolean;
    sortOrder: number;
    active: boolean;
    createdAt: string;
    updatedAt: string;
};
/** Locale-specific landing hero headline and subtitle stored in the database. */
export type HeroCopyDto = {
    id: string;
    locale: string;
    title: string;
    subtitle: string;
};
/** Categories seeded with the first migration; admins can add more. */
export declare const CITY_CATEGORIES: readonly ["cities", "deserts", "mountains", "coast"];
/** Icon keys an admin can pick for a category (mapped to lucide icons on the landing pages). */
export declare const CATEGORY_ICONS: readonly ["compass", "building", "mountain", "mountain-snow", "waves", "sun", "landmark", "umbrella"];
export type CategoryIcon = (typeof CATEGORY_ICONS)[number];
/** Category key (slug) a city belongs to. Categories are managed in admin. */
export type CityCategory = string;
/** A city category managed from the admin panel. */
export type CategoryDto = {
    id: string;
    slug: string;
    name: string;
    icon: CategoryIcon;
    sortOrder: number;
    active: boolean;
    createdAt: string;
    updatedAt: string;
};
/** Admin category row with how many cities use it. */
export type AdminCategoryDto = CategoryDto & {
    citiesCount: number;
};
/** Public category row for the landing explorer pills. */
export type CatalogCategoryDto = {
    slug: string;
    name: string;
    icon: CategoryIcon;
    sortOrder: number;
    citiesCount: number;
};
/** A destination managed from the admin panel. `name` is what partners and services store as their city. */
export type CityDto = {
    id: string;
    slug: string;
    name: string;
    tagline: string;
    category: CityCategory;
    image: string;
    focus: string;
    rating: number;
    reviews: string;
    lat: number;
    lon: number;
    description: string;
    active: boolean;
    /** Coming soon cities are not bookable yet: they are shown with a "coming soon" badge instead. */
    comingSoon: boolean;
    createdAt: string;
    updatedAt: string;
};
/** Admin city row with how many partners and services currently reference it. */
export type AdminCityDto = CityDto & {
    partnersCount: number;
    servicesCount: number;
};
/**
 * Public city row for the landing pages and partner city pickers.
 * `city` is the city name (kept for the existing landing consumers) and
 * `serviceCount` is the number of active services in that city.
 */
/** One place from the free-text geocoder (OpenStreetMap Nominatim, proxied by the API). */
export type GeoPlaceDto = {
    id: string;
    name: string;
    address: string;
    lat: number;
    lon: number;
    /** Google's price level as a short label (€ to €€€€), never a room price. */
    priceLevel: string | null;
};
/** The road between two points, as [lon, lat] pairs. */
export type GeoRouteDto = {
    line: [number, number][];
    meters: number;
    seconds: number;
};
/** What open sources (Wikipedia, Wikimedia Commons, OpenStreetMap) know about a place on the map. */
export type GeoPlaceInfoDto = {
    address: string | null;
    hours: string | null;
    phone: string | null;
    website: string | null;
    wheelchair: 'yes' | 'limited' | 'no' | null;
    /** Only an article about this very place. `lang` is the language it is written in. */
    about: {
        title: string;
        text: string;
        url: string;
        lang: string;
    } | null;
    /** `exact` is false for a photo of a sight nearby, called `title`. */
    photo: {
        url: string;
        title: string;
        credit: string | null;
        licence: string | null;
        source: string;
        exact: boolean;
    } | null;
    near: {
        title: string;
        meters: number;
        lat: number;
        lon: number;
    }[];
};
export type CatalogCityDto = {
    city: string;
    serviceCount: number;
    slug: string;
    tagline: string;
    category: CityCategory;
    image: string;
    focus: string;
    rating: number;
    reviews: string;
    lat: number;
    lon: number;
    description: string;
    /** True when the city is flagged as coming soon (shown with a coming soon badge, not bookable). */
    comingSoon: boolean;
    /** In the trip planner, as the admin set it: can be chosen, is coming soon, or is not one of his cities. */
    planner: 'open' | 'soon' | 'none';
};
export {};
