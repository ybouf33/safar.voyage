import { useState } from 'react'
import { AMENITIES, manySpecialties, moduleOf, NEW_TARIFF, ONBOARD, PARTNER_KINDS, PICKUPS, ROADS, SPECIALTIES, SPOKEN, USUAL_SEATS, type ApplicationDto, type Currency, type PartnerDetails, type PartnerKind, type ServiceType, type Specialty } from '@safar/shared'
import type { Spot } from '@/components/places/use-spots'
import { ApiError, apiFetch, apiPath } from '@/lib/api'
import { moduleSay, moduleWord } from '@/lib/module-words'

/**
 * A business as it is asked on the landing page and at the partner sign-up: the same questions,
 * kept as typed and read on sending. The answer is a link to his account on his WhatsApp; the rest is
 * asked once he is in.
 */
export type Texts = 'rooms' | 'bedrooms' | 'salons' | 'baths' | 'guests' | 'from' | 'car' | 'year' | 'seats' | 'start' | 'perKm' | 'cars' | 'address' | 'minAge' | 'licence' | 'years' | 'team'
export type Facts = Record<Texts, string> & {
  /** What he writes his prices in. */
  currency: Currency
  /** The pin on the map. */
  place: Spot | null
  specialties: Specialty[]
  stars: '0' | '1' | '2' | '3' | '4' | '5'
  amenities: (typeof AMENITIES)[number][]
  onboard: (typeof ONBOARD)[number][]
  roads: (typeof ROADS)[number][]
  pickups: (typeof PICKUPS)[number][]
  languages: (typeof SPOKEN)[number][]
}
const NO_FACTS: Facts = { currency: 'EUR', place: null, rooms: '', bedrooms: '', salons: '', baths: '', guests: '', from: '', car: '', year: '', seats: '4', start: '5', perKm: '0.60', cars: '', address: '', minAge: '21', licence: '', years: '', team: '', specialties: ['traditional_riad'], stars: '0', amenities: ['wifi'], onboard: ['water'], roads: ['airport', 'city', 'between_cities'], pickups: ['agency'], languages: ['ar', 'fr'] }

export type Draft = { type: ServiceType; kind: PartnerKind; facts: Facts; name: string; city: string; phone: string; email: string; notes: string }
const EMPTY: Draft = { type: 'stay', kind: 'riad', facts: NO_FACTS, name: '', city: '', phone: '', email: '', notes: '' }

const number = (text: string) => {
  const value = Number(text.replace(',', '.'))
  return text.trim() && Number.isFinite(value) && value >= 0 ? value : undefined
}
const whole = (text: string, min: number, max: number) => {
  const value = number(text)
  return value === undefined ? undefined : Math.min(max, Math.max(min, Math.round(value)))
}
const cents = (text: string) => {
  const value = number(text)
  return value === undefined ? undefined : Math.min(10_000_000, Math.round(value * 100))
}
/** In another currency than the euro, his own amounts go along: the API counts the euros. */
function detailsOf(draft: Draft): PartnerDetails {
  const details = factsOf(draft)
  const { currency } = draft.facts
  if (currency === 'EUR') return details
  const own = details.tariff ? { 'tariff.baseCents': cents(draft.facts.start), 'tariff.perKmCents': cents(draft.facts.perKm) } : { fromCents: details.fromCents }
  return { ...details, quote: { currency, cents: Object.fromEntries(Object.entries(own).filter((one): one is [string, number] => one[1] !== undefined)) } }
}
function factsOf({ type, kind, facts }: Draft): PartnerDetails {
  const module = moduleOf({ type, kind })
  const shared = { specialties: facts.specialties, licence: facts.licence.trim() || undefined }
  const address = facts.address.trim() || undefined
  const place = facts.place ?? undefined
  if (module === 'stay') {
    const house = { ...shared, address, place, fromCents: cents(facts.from), amenities: facts.amenities }
    if (kind === 'villa') return { ...house, home: { bedrooms: whole(facts.bedrooms, 1, 500), salons: whole(facts.salons, 0, 100), bathrooms: whole(facts.baths, 1, 500), guests: whole(facts.guests, 1, 5000) } }
    const rooms = whole(facts.rooms, 1, 500)
    return { ...house, roomCount: rooms, home: { bedrooms: rooms, guests: whole(facts.guests, 1, 5000), stars: Number(facts.stars) } }
  }
  if (module === 'activity') return { ...shared, languages: facts.languages, fromCents: cents(facts.from), years: whole(facts.years, 0, 80), teamSize: kind === 'company' ? whole(facts.team, 1, 1000) : undefined }
  if (module === 'rental') return { ...shared, address, place, fleetCount: whole(facts.cars, 1, 5000), fromCents: cents(facts.from), minAge: whole(facts.minAge, 18, 99), pickups: facts.pickups }
  const [make = '', ...model] = facts.car.trim().split(/\s+/)
  return {
    ...shared,
    languages: facts.languages,
    roads: facts.roads,
    vehicle: { ...(make ? { make } : {}), ...(model.length ? { model: model.join(' ') } : {}), year: whole(facts.year, 1980, 2100), seats: whole(facts.seats, 1, 60), onboard: facts.onboard },
    tariff: { ...NEW_TARIFF, baseCents: cents(facts.start) ?? NEW_TARIFF.baseCents, perKmCents: cents(facts.perKm) ?? NEW_TARIFF.perKmCents },
  }
}

/** What the API reads (partnerApplicationSchema). */
const businessInput = (draft: Draft) => ({
  name: draft.name.trim(),
  type: draft.type,
  kind: draft.kind,
  details: detailsOf(draft),
  city: draft.city.trim(),
  phone: draft.phone.trim(),
  email: draft.email.trim(),
  notes: draft.notes.trim() || undefined,
})

/** What went wrong in his language; empty when the API said something nobody has written for him. */
function explained(caught: unknown, locale: string): Error {
  const text = caught instanceof ApiError ? caught.message : ''
  return new Error(moduleWord(locale, text) ? moduleSay(locale)(text) : '')
}

/** Sends the application. With the ticket of an earlier try, that one is corrected. */
export async function apply(draft: Draft, locale: string, ticket?: string): Promise<ApplicationDto> {
  try {
    return await apiFetch<ApplicationDto>(apiPath('/partners/apply'), { method: 'POST', body: JSON.stringify({ ...businessInput(draft), locale, ticket }) })
  } catch (caught) {
    throw explained(caught, locale)
  }
}

/** The link once more, to the same number. */
export async function askLinkAgain(ticket: string, locale: string): Promise<ApplicationDto> {
  try {
    return await apiFetch<ApplicationDto>(apiPath('/partners/apply/link'), { method: 'POST', body: JSON.stringify({ ticket, locale }) })
  } catch (caught) {
    throw explained(caught, locale)
  }
}

export function useBusiness() {
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const set = (next: Partial<Omit<Draft, 'facts' | 'type' | 'kind'>>) => setDraft((now) => ({ ...now, ...next }))
  const setFacts = (next: Partial<Facts>) => setDraft((now) => ({ ...now, facts: { ...now.facts, ...next } }))
  /** Each kind starts with its own sort: a riad is a riad, a fleet or a team says what it has. */
  const pickKind = (kind: PartnerKind, type?: ServiceType) => {
    const [first] = SPECIALTIES[kind]
    setDraft((now) => ({ ...now, type: type ?? now.type, kind, facts: { ...now.facts, specialties: manySpecialties(kind) ? [] : [first], seats: String(USUAL_SEATS[first] ?? now.facts.seats) } }))
  }
  return { draft, set, setFacts, pickKind, pickType: (type: ServiceType) => pickKind(PARTNER_KINDS[type][0], type), reset: () => setDraft(EMPTY) }
}
export type Business = ReturnType<typeof useBusiness>
