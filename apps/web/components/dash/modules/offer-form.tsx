'use client'

import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { bedsIn, CAR_FEATURES, CAR_GROUPS, CUISINES, EFFORTS, FUELS, GEARBOXES, INTERESTS, isChef, LEVELS, MAX_OFFER_PHOTOS, MEALS, moduleOf, NOT_FOR, OUTING_ASKS, OUTINGS, quoteIn, ROOM_FEATURES, SEASONS, SPOKEN, STAY_KINDS, type Car, type CarGroup, type Outing, type OutingKind, type PartnerKind, type PartnerProfileDto, type Interest, type Level, type PartnerModule, type Season, type ServiceDetails, type ServiceDto, type StayKind, type Town, type Unit } from '@safar/shared'
import { useKnownAirports } from '@/lib/airports'
import { CAR_FEATURE, EFFORT, FUEL, GEAR_NAME, GEARBOX, LANGUAGE, LEVEL, MEAL, NOT_FOR_NAME, OUTING_NUMBER, OUTING_YES, ROOM_FEATURE, SPECIALTY } from '@/components/modules/labels'
import { airportStops, CityField } from '@/components/places/city-field'
import { PlacePicker } from '@/components/places/place-picker'
import type { Spot } from '@/components/places/use-spots'
import { apiFetch, apiPath } from '@/lib/api'
import { useCurrency } from '@/lib/currency'
import type { DashKey } from '../dict'
import { useDash } from '../i18n'
import { TYPE_ICON, TYPE_TONE, useDates } from '../me/parts'
import { useW } from '../me/words'
import { IconTile, P_INPUT, PButton, PError, refreshPartnerChrome } from '../partner-kit'
import { Sheet } from '../pro/parts'
import { usePro } from '../pro/store'
import { BedCounts } from './business'
import { Chips, Choice, CurrencyPick, Field, Num, PricesIn, Yes } from './fields'
import { Photos } from './photos'

const MODULE_TYPE = { stay: 'stay', driver: 'transport', rental: 'transport', activity: 'activity' } as const
/** The words of the form for each business. */
const WORDS: Record<PartnerModule, { add: string; edit: string; name: string; example: string }> = {
  stay: { add: 'Add a room', edit: 'Change the room', name: 'Name of the room', example: 'Suite Atlas' },
  driver: { add: 'Add a ride with a fixed price', edit: 'Change the ride', name: 'Name of the ride', example: 'Marrakech → Essaouira' },
  rental: { add: 'Add a car', edit: 'Change the car', name: 'Name in the catalogue', example: 'Dacia Duster 2023' },
  activity: { add: 'Add an activity', edit: 'Change the activity', name: 'Name of the activity', example: 'Quad in the palm grove' },
}
/** A villa is let as one house: it has no rooms to add. */
const HOUSE = { add: 'Add the house', edit: 'Change the house', name: 'Name of the house', example: 'Villa Bahia' }
/** A menu of a private chef, whether he works for himself or for a house. */
const MENU = { add: 'Add a menu', edit: 'Change the menu', name: 'Name of the menu', example: 'Moroccan dinner for the family' }
const wordsOf = (module: PartnerModule, kind: PartnerKind | null | undefined) => (kind === 'chef' ? MENU : module === 'stay' && kind === 'villa' ? HOUSE : WORDS[module])
export const offerWords = (profile: PartnerProfileDto | null) => (profile ? wordsOf(moduleOf(profile), profile.kind) : WORDS.stay)
/** What the description could say. */
const STORY: Record<PartnerModule, string> = {
  stay: 'The view, the bed, what makes it pleasant.',
  driver: 'The road, the stops on the way, what is included.',
  rental: 'Its condition, what it is good for.',
  activity: 'What you do together, from the start to the end.',
}

const PRICE_LIKE: Record<PartnerModule, string> = { stay: '60', driver: '80', rental: '30', activity: '35' }
const NEW_CAR: Car = { make: '', model: '', year: new Date().getFullYear(), plate: '', gearbox: 'manual', fuel: 'diesel', doors: 5, bags: 2, ac: true, kmPerDay: 0, extraKmCents: 0, depositCents: 0, weekPercent: 0 }

/** The classes of his own fleet, and the outings he said he does. Without them, all there are. */
const fleetOf = (business: PartnerProfileDto | null): readonly CarGroup[] => {
  const own = CAR_GROUPS.filter((one) => business?.details?.specialties?.includes(one))
  return own.length ? own : CAR_GROUPS
}
const outingsOf = (business: PartnerProfileDto | null): readonly OutingKind[] => {
  const own = OUTINGS.filter((one) => business?.details?.specialties?.includes(one))
  return own.length ? own : OUTINGS
}
/** What he already chose stays in the list. */
const withOwn = <T extends string>(all: readonly T[], own: T | undefined): readonly T[] => (own && !all.includes(own) ? [own, ...all] : all)

type Draft = {
  title: string
  city: string
  description: string
  priceCents: number | undefined
  unit: Unit
  capacity: number | undefined
  minNights: number | undefined
  season: Season
  active: boolean
  /** Of an activity: where its travellers meet. A room and a car are where the business is. */
  location: string
  place: Spot | null
  /** Both ends of a ride with a fixed price. */
  from: Town | null
  to: Town | null
  interests: string[]
  stayKind: StayKind | null
  level: Level | null
  /** A photo on his own site, from before he could upload. */
  imageUrl: string
  details: ServiceDetails
}

/** A dinner at the stay: he shops, cooks, serves and cleans. */
const CHEF_START = (business: PartnerProfileDto | null): ServiceDetails => {
  const own = CUISINES.filter((one) => business?.details?.specialties?.includes(one))
  return { outing: { kind: 'private_chef', cuisines: own.length ? own : ['moroccan'], groceries: true, cleanup: true }, minutes: 180, slots: ['19:30'], weekdays: [], minPeople: 2, languages: business?.details?.languages ?? ['fr', 'en'], cutoffHours: 48, private: true }
}

function draftFrom(module: PartnerModule, service: ServiceDto | null, city: string, business: PartnerProfileDto | null, chef: boolean): Draft {
  if (service) {
    return {
      title: service.title,
      city: service.city,
      description: service.description ?? '',
      priceCents: service.priceCents || undefined,
      unit: service.unit,
      capacity: service.capacity,
      minNights: service.minNights,
      season: service.season,
      active: service.active,
      location: service.location ?? '',
      place: service.lat !== null && service.lon !== null ? { lat: service.lat, lon: service.lon } : null,
      from: service.details?.route?.from ?? null,
      to: service.details?.route?.to ?? null,
      interests: service.interests,
      stayKind: service.stayKind,
      level: service.level,
      imageUrl: service.imageUrl?.startsWith('https://') ? service.imageUrl : '',
      details: module === 'rental' ? { ...(service.details ?? {}), car: { ...NEW_CAR, ...(service.details?.car ?? {}) } } : (service.details ?? {}),
    }
  }
  const details: Record<PartnerModule, ServiceDetails> = {
    stay: { rooms: 1, beds: 1, sleeps: { double: 1 }, baths: 1, features: ['private_bathroom'] },
    driver: {},
    rental: { car: { ...NEW_CAR, group: fleetOf(business)[0] } },
    activity: chef ? CHEF_START(business) : { outing: { kind: outingsOf(business)[0] }, minutes: 180, slots: ['09:00'], weekdays: [], minPeople: 1, minAge: 0, languages: ['fr', 'en'], cutoffHours: 24, private: false },
  }
  return {
    title: '',
    city,
    description: '',
    priceCents: undefined,
    unit: module === 'stay' ? 'night' : module === 'rental' ? 'day' : module === 'activity' ? 'person' : 'trip',
    capacity: module === 'stay' ? 2 : module === 'activity' ? (chef ? 10 : 8) : module === 'rental' ? 5 : 4,
    minNights: 1,
    season: 'all',
    active: true,
    // The usual meeting point of an activity, until it gets its own.
    location: module === 'activity' && !chef ? (business?.details?.address ?? '') : '',
    place: module === 'activity' && !chef ? (business?.details?.place ?? null) : null,
    from: null,
    to: null,
    interests: chef ? ['food'] : [],
    stayKind: null,
    level: module === 'activity' ? null : 'comfort',
    imageUrl: '',
    details: details[module],
  }
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  const w = useW()
  return <fieldset className="pm-fieldset"><legend>{w(title)}</legend>{children}</fieldset>
}

/** Monday first; 0 is Sunday, as in the calendar of the browser. */
const WEEK = [1, 2, 3, 4, 5, 6, 0]
/** 5 January 2025 was a Sunday. */
const dayOfWeek = (index: number) => `2025-01-${String(5 + index).padStart(2, '0')}`

/** The form of one offer, with the fields of its business only. */
export function OfferForm({ service, business, chef = false, onClose }: { service: ServiceDto | null; /** A new menu of the chef of a stay, instead of a room. */ chef?: boolean; /** During the first sign-in: his business as he has just filled it in. */ business?: PartnerProfileDto; onClose: () => void }) {
  const w = useW()
  const { t, locale } = useDash()
  const { show } = useDates()
  const known = useKnownAirports()
  const airports = useMemo(() => airportStops(locale, known), [locale, known])
  const { profile: saved, services, say } = usePro()
  const profile = business ?? saved
  const own = profile ? moduleOf(profile) : 'stay'
  // An offer from before the modules can be of another type: it keeps its own fields.
  const module: PartnerModule = chef ? 'activity' : !service || service.type === profile?.type ? own : service.type === 'transport' ? 'driver' : service.type
  const type = MODULE_TYPE[module]
  const { exchange } = useCurrency()
  const [form, setForm] = useState(() => {
    const start = draftFrom(module, service, profile?.city || services?.[0]?.city || '', profile, chef || profile?.kind === 'chef')
    // A new offer is priced like the others, or in the currency he reads prices in.
    const currency = profile?.details?.quote?.currency ?? services?.find((one) => one.details?.quote)?.details?.quote?.currency ?? exchange.currency
    return service || !exchange.rates ? start : { ...start, details: { ...start.details, quote: quoteIn({ priceCents: start.priceCents, ...start.details }, currency, exchange.rates) } }
  })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (next: Partial<Draft>) => setForm((now) => ({ ...now, ...next }))
  const more = (next: Partial<ServiceDetails>) => setForm((now) => ({ ...now, details: { ...now.details, ...next } }))
  const car = form.details.car ?? NEW_CAR
  const setCar = (next: Partial<Car>) => more({ car: { ...car, ...next } })
  const outing = form.details.outing ?? {}
  const setOuting = (next: Partial<Outing>) => more({ outing: { ...outing, ...next } })
  const photos = form.details.photos ?? []
  const house = module === 'stay' && profile?.kind === 'villa'
  const cooks = module === 'activity' && isChef({ type: 'activity', details: form.details })
  /** He sells nothing but dinners: there is no other sort to choose. */
  const onlyCooks = cooks && (profile?.kind === 'chef' || profile?.type === 'stay')
  const words = wordsOf(module, cooks ? 'chef' : module === own ? profile?.kind : null)
  /** A ride from one place to another, unlike the car for a day. */
  const ride = module === 'driver' && form.unit !== 'day'
  const usual = module === 'rental' ? [car.make, car.model, car.year].filter(Boolean).join(' ') : ride && form.from && form.to ? `${form.from.name} → ${form.to.name}` : ''
  const title = form.title.trim() || usual

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    if (!form.city) return setError(t('services.cityRequired'))
    if (module === 'rental' && (!car.make.trim() || !car.model.trim())) return setError(w('Write the make and the model of the car.'))
    if (title.length < 2 || !form.priceCents || !form.capacity) return setError(t('services.invalid'))
    if (ride && (!form.from || !form.to || form.from.name === form.to.name)) return setError(w('Choose where the ride starts and where it ends.'))
    if (form.imageUrl.trim() && !form.imageUrl.trim().startsWith('https://')) return setError(w('The photo link must start with https://'))
    setBusy(true)
    try {
      const body = {
        type,
        title,
        city: form.city,
        description: form.description.trim() || null,
        priceCents: form.priceCents,
        currency: 'EUR',
        unit: form.unit,
        capacity: form.capacity,
        minNights: form.minNights || 1,
        season: form.season,
        active: form.active,
        ...(cooks ? { location: null, lat: null, lon: null } : module === 'activity' ? { location: form.location.trim() || null, lat: form.place?.lat ?? null, lon: form.place?.lon ?? null } : {}),
        interests: module === 'activity' ? form.interests : [],
        stayKind: module === 'stay' ? form.stayKind : null,
        level: form.level,
        imageUrl: photos[0] ?? (form.imageUrl.trim() || null),
        details: { ...form.details, route: ride && form.from && form.to ? { from: form.from, to: form.to } : undefined },
      }
      await apiFetch(apiPath(service ? `/partner/services/${service.id}` : '/partner/services'), { method: service ? 'PATCH' : 'POST', body: JSON.stringify(body) })
      say(service ? t('services.saved') : t('services.created'))
      refreshPartnerChrome()
      onClose()
    } catch (caught) {
      setError(caught instanceof Error && !(caught instanceof TypeError) ? w(caught.message) : t('common.connectionError'))
      setBusy(false)
    }
  }

  const price = (label: string, hint?: string) => <Field label={label} hint={hint} id="o-price"><Num id="o-price" money placeholder={PRICE_LIKE[module]} path="priceCents" value={form.priceCents} onChange={(priceCents) => set({ priceCents })} /></Field>
  const level = <Choice label="Service level" options={LEVELS} value={form.level} name={(one) => LEVEL[one]} onChange={(next) => set({ level: next })} />

  return (
    <Sheet label={w(service ? words.edit : words.add)} locked={busy} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <header>
          <IconTile Icon={TYPE_ICON[type]} tone={TYPE_TONE[type]} />
          <h2>{w(service ? words.edit : words.add)}</h2>
          <button type="button" className="sd-icon" onClick={onClose} disabled={busy} aria-label={t('common.close')}><X size={20} aria-hidden="true" /></button>
        </header>
        <PricesIn target={{ priceCents: form.priceCents, ...form.details }} quote={form.details.quote} onQuote={(change) => setForm((now) => ({ ...now, details: { ...now.details, quote: change(now.details.quote) } }))}>
        <div className="pro-form">
          {error && <PError message={error} />}
          <Part title="Photos"><Photos value={photos} max={MAX_OFFER_PHOTOS} onChange={(next) => more({ photos: next })} /></Part>

          {module === 'rental' && (
            <Part title="The car">
              <Choice label="Class" options={withOwn(fleetOf(profile), car.group)} value={car.group} name={(one) => SPECIALTY[one].label} onChange={(group) => setCar({ group })} />
              <div className="pm-grid">
                <Field label="Make" id="o-make"><input id="o-make" className={P_INPUT} maxLength={60} placeholder="Dacia" value={car.make} onChange={(event) => setCar({ make: event.target.value })} /></Field>
                <Field label="Model" id="o-model"><input id="o-model" className={P_INPUT} maxLength={60} placeholder="Duster" value={car.model} onChange={(event) => setCar({ model: event.target.value })} /></Field>
                <Field label="Year" id="o-year"><Num id="o-year" placeholder="2023" max={2100} value={car.year} onChange={(year) => setCar({ year: Math.max(1980, year ?? NEW_CAR.year) })} /></Field>
                <Field label="Number plate" hint="Only you and Safar see it." id="o-plate"><input id="o-plate" className={P_INPUT} maxLength={20} placeholder="12345-A-26" value={car.plate} onChange={(event) => setCar({ plate: event.target.value })} /></Field>
                <Field label="Seats" id="o-seats"><Num id="o-seats" placeholder="5" min={1} max={60} value={form.capacity} onChange={(capacity) => set({ capacity })} /></Field>
                <Field label="Doors" id="o-doors"><Num id="o-doors" placeholder="5" max={9} value={car.doors} onChange={(doors) => setCar({ doors: doors ?? 0 })} /></Field>
                <Field label="Suitcases" id="o-bags"><Num id="o-bags" placeholder="2" max={20} value={car.bags} onChange={(bags) => setCar({ bags: bags ?? 0 })} /></Field>
              </div>
              {level}
              <Choice label="Gearbox" options={GEARBOXES} value={car.gearbox} name={(one) => GEARBOX[one]} onChange={(gearbox) => setCar({ gearbox })} />
              <Choice label="Fuel" options={FUELS} value={car.fuel} name={(one) => FUEL[one]} onChange={(fuel) => setCar({ fuel })} />
              <Yes label="Air conditioning" on={car.ac} onChange={(ac) => setCar({ ac })} />
              <Chips label="Also in the car" options={CAR_FEATURES} value={car.features} name={(one) => CAR_FEATURE[one]} onChange={(features) => setCar({ features })} />
            </Part>
          )}

          <Part title={module === 'rental' ? 'In the catalogue' : 'What you offer'}>
            {module === 'activity' && !onlyCooks && <Choice label="Sort of activity" options={withOwn(outingsOf(profile), outing.kind)} value={outing.kind} name={(one) => SPECIALTY[one].label} onChange={(kind) => setOuting({ kind })} />}
            <Field label={words.name} id="o-title"><input id="o-title" className={P_INPUT} maxLength={200} placeholder={usual || words.example} value={form.title} onChange={(event) => set({ title: event.target.value })} /></Field>
            <Field label="Description" id="o-text"><textarea id="o-text" rows={3} maxLength={2000} className={P_INPUT} placeholder={w(cooks ? 'Your style, the produce you use, how the evening goes.' : STORY[module])} value={form.description} onChange={(event) => set({ description: event.target.value })} /></Field>
            {photos.length === 0 && service?.imageUrl?.startsWith('https://') && <Field label="Link to a photo" hint="Upload photos above to replace it." id="o-photo"><input id="o-photo" type="url" dir="ltr" className={P_INPUT} maxLength={500} placeholder="https://" value={form.imageUrl} onChange={(event) => set({ imageUrl: event.target.value })} /></Field>}
            {module === 'activity' && !cooks && <Chips label="Good for" options={INTERESTS} value={form.interests} name={(one) => t(`interest.${one}` as DashKey)} onChange={(interests) => set({ interests })} />}
            {module === 'stay' && !profile?.kind && <Choice label="Kind of place" options={STAY_KINDS} value={form.stayKind} name={(one) => t(`stayKind.${one}` as DashKey)} onChange={(stayKind) => set({ stayKind })} />}
            {module !== 'rental' && level}
          </Part>

          {module === 'stay' && (
            <>
              <Part title={house ? 'The house' : 'The room'}>
                <div className="pm-grid">
                  <Field label="Guests" hint={house ? 'Bedrooms, beds and services are in “Photos and services”.' : undefined} id="o-guests"><Num id="o-guests" placeholder="2" min={1} max={100} value={form.capacity} onChange={(capacity) => set({ capacity })} /></Field>
                  {!house && (
                    <>
                  <Field label="Rooms of this kind" hint="How many you can sell for one night." id="o-rooms"><Num id="o-rooms" placeholder="1" min={1} max={500} value={form.details.rooms} onChange={(rooms) => more({ rooms })} /></Field>
                  <Field label="Bathrooms" id="o-baths"><Num id="o-baths" placeholder="1" max={50} value={form.details.baths} onChange={(baths) => more({ baths })} /></Field>
                  <Field label="Surface" id="o-area"><Num id="o-area" end="m²" placeholder="22" value={form.details.areaM2} onChange={(areaM2) => more({ areaM2 })} /></Field>
                    </>
                  )}
                </div>
                {!house && (
                  <>
                    <BedCounts id="o-beds" value={form.details.sleeps} onChange={(sleeps) => more({ sleeps, beds: Math.min(100, bedsIn(sleeps)) })} />
                    <Chips label="In the room" options={ROOM_FEATURES} value={form.details.features} name={(one) => ROOM_FEATURE[one]} onChange={(features) => more({ features })} />
                  </>
                )}
              </Part>
              <Part title="Price of the night">
                <CurrencyPick />
                <div className="pm-grid">
                  {price('Every night')}
                  <Field label="Friday and Saturday" hint="Empty: the same price." id="o-weekend"><Num id="o-weekend" money placeholder={form.priceCents ? String(form.priceCents / 100) : '70'} path="weekendCents" value={form.details.weekendCents || undefined} onChange={(weekendCents) => more({ weekendCents: weekendCents ?? 0 })} /></Field>
                  <Field label="June to September" hint="Empty: the same price." id="o-high"><Num id="o-high" money placeholder={form.priceCents ? String(form.priceCents / 100) : '80'} path="highCents" value={form.details.highCents || undefined} onChange={(highCents) => more({ highCents: highCents ?? 0 })} /></Field>
                  <Field label="Minimum stay" id="o-min"><Num id="o-min" placeholder="1" min={1} max={60} value={form.minNights} onChange={(minNights) => set({ minNights })} /></Field>
                </div>
              </Part>
            </>
          )}

          {module === 'driver' && (
            <Part title="The ride">
              <Choice label="Sold by" options={['trip', 'day'] as const} value={form.unit === 'day' ? 'day' : 'trip'} name={(one) => t(`unit.${one}.one` as DashKey)} onChange={(unit) => set({ unit })} />
              {ride ? (
                <div className="pm-grid">
                  <Field label="From" id="o-from"><CityField id="o-from" value={form.from?.name ?? ''} airports={airports} locale={locale} inputClass={P_INPUT} placeholder={w('City or airport')} onChange={(name, { lat, lon, city }) => set({ from: { name, lat, lon }, city: city ?? name })} /></Field>
                  <Field label="To" id="o-to"><CityField id="o-to" value={form.to?.name ?? ''} airports={airports} locale={locale} inputClass={P_INPUT} placeholder={w('City or airport')} onChange={(name, { lat, lon }) => set({ to: { name, lat, lon } })} /></Field>
                </div>
              ) : (
                <Field label="City you start from" id="o-city"><CityField id="o-city" value={form.city} locale={locale} inputClass={P_INPUT} onChange={(city) => set({ city })} /></Field>
              )}
              <CurrencyPick />
              <div className="pm-grid">
                {price('Price')}
                <Field label="Passenger seats" id="o-seats"><Num id="o-seats" placeholder="5" min={1} max={60} value={form.capacity} onChange={(capacity) => set({ capacity })} /></Field>
              </div>
            </Part>
          )}

          {module === 'rental' && (
            <Part title="Price of the rental">
              <CurrencyPick />
              <div className="pm-grid">
                {price('Price per day')}
                <Field label="Less from 7 days on" id="o-week"><Num id="o-week" placeholder="10" end="%" max={90} value={car.weekPercent} onChange={(weekPercent) => setCar({ weekPercent: weekPercent ?? 0 })} /></Field>
                <Field label="Minimum days" id="o-min"><Num id="o-min" placeholder="1" min={1} max={60} value={form.minNights} onChange={(minNights) => set({ minNights })} /></Field>
                <Field label="Deposit" id="o-deposit"><Num id="o-deposit" placeholder="300" money path="car.depositCents" value={car.depositCents} onChange={(depositCents) => setCar({ depositCents: depositCents ?? 0 })} /></Field>
                <Field label="Kilometres per day" hint="0 is unlimited." id="o-km"><Num id="o-km" placeholder="200" end="km" max={5000} value={car.kmPerDay} onChange={(kmPerDay) => setCar({ kmPerDay: kmPerDay ?? 0 })} /></Field>
                {car.kmPerDay > 0 && <Field label="Each kilometre more" id="o-extra"><Num id="o-extra" placeholder="0.20" money path="car.extraKmCents" value={car.extraKmCents} onChange={(extraKmCents) => setCar({ extraKmCents: extraKmCents ?? 0 })} /></Field>}
              </div>
            </Part>
          )}

          {module === 'activity' && (
            <>
              {outing.kind && <OutingFields outing={outing} kind={outing.kind} set={setOuting} />}
              {cooks && (
                <Part title="The menu">
                  <Field label="Dishes, course by course" id="o-menu"><textarea id="o-menu" rows={4} maxLength={1500} className={P_INPUT} placeholder={w('Moroccan salads, lamb tagine with prunes, orange with cinnamon…')} value={form.details.menu ?? ''} onChange={(event) => more({ menu: event.target.value })} /></Field>
                </Part>
              )}
              <Part title="Days and hours">
                <div className="pm-grid">
                  <Field label="Length in hours" id="o-length"><Num id="o-length" placeholder="3" decimal max={336} value={form.details.minutes === undefined ? undefined : form.details.minutes / 60} onChange={(hours) => more({ minutes: hours === undefined ? undefined : Math.round(hours * 60) })} /></Field>
                  <Field label="Booking closes, hours before" id="o-cutoff"><Num id="o-cutoff" placeholder="24" max={720} value={form.details.cutoffHours} onChange={(cutoffHours) => more({ cutoffHours })} /></Field>
                </div>
                <Slots slots={form.details.slots ?? []} onChange={(slots) => more({ slots })} />
                <Chips label="Days (none chosen: every day)" options={WEEK.map(String)} value={(form.details.weekdays ?? []).map(String)} name={(one) => show(dayOfWeek(Number(one)), { weekday: 'long' })} onChange={(days) => more({ weekdays: days.map(Number) })} />
              </Part>
              <Part title="The group">
                <div className="pm-grid">
                  <Field label="At most" id="o-max"><Num id="o-max" placeholder="8" min={1} max={500} value={form.capacity} onChange={(capacity) => set({ capacity })} /></Field>
                  <Field label="Goes ahead from" id="o-least"><Num id="o-least" placeholder="1" min={1} max={100} value={form.details.minPeople} onChange={(minPeople) => more({ minPeople })} /></Field>
                  {!cooks && <Field label="Minimum age" id="o-age"><Num id="o-age" placeholder="0" max={99} value={form.details.minAge} onChange={(minAge) => more({ minAge })} /></Field>}
                  <Field label={cooks ? 'Chef' : 'Guide'} id="o-guide"><input id="o-guide" className={P_INPUT} placeholder={w(cooks ? 'Name of the chef' : 'Name of the guide')} maxLength={120} value={form.details.guide ?? ''} onChange={(event) => more({ guide: event.target.value })} /></Field>
                </div>
                {!cooks && <Yes label="Private: one group at a time" on={form.details.private === true} onChange={(on) => more({ private: on })} />}
                <Chips label={cooks ? 'Languages' : 'Languages of the outing'} options={SPOKEN} value={form.details.languages} name={(one) => LANGUAGE[one]} onChange={(languages) => more({ languages })} />
              </Part>
              <Part title="Price">
                <CurrencyPick />
                <Choice label="Sold by" options={['person', 'group'] as const} value={form.unit === 'group' ? 'group' : 'person'} name={(one) => t(`unit.${one}.one` as DashKey)} onChange={(unit) => set({ unit })} />
                {price('Price')}
              </Part>
              <Part title="Good to know">
                <Field label="Included" id="o-in"><textarea id="o-in" rows={2} placeholder={w(cooks ? 'Shopping, service at the table, mint tea…' : 'Tea, helmet, insurance…')} maxLength={600} className={P_INPUT} value={form.details.includes ?? ''} onChange={(event) => more({ includes: event.target.value })} /></Field>
                <Field label="Not included" id="o-out"><textarea id="o-out" rows={2} placeholder={w(cooks ? 'Drinks, tips…' : 'Lunch, drinks, tips…')} maxLength={600} className={P_INPUT} value={form.details.excludes ?? ''} onChange={(event) => more({ excludes: event.target.value })} /></Field>
                {!cooks && <Field label="To bring" id="o-bring"><textarea id="o-bring" rows={2} placeholder={w('Closed shoes, sun cream, water…')} maxLength={600} className={P_INPUT} value={form.details.bring ?? ''} onChange={(event) => more({ bring: event.target.value })} /></Field>}
              </Part>
            </>
          )}

          {cooks && profile?.type !== 'stay' && (
            <Part title="Where you cook">
              <Field label="City" hint="You cook at the traveller’s riad, villa or rented home in this city." id="o-city"><CityField id="o-city" value={form.city} locale={locale} inputClass={P_INPUT} onChange={(city) => set({ city })} /></Field>
            </Part>
          )}
          {module === 'activity' && !cooks && (
            <Part title="Where you meet">
              <Field label="City" hint="Travellers who stay here see it." id="o-city"><CityField id="o-city" value={form.city} locale={locale} inputClass={P_INPUT} onChange={(city) => set({ city })} /></Field>
              <Field label="Meeting point" id="o-place">
                <PlacePicker
                  id="o-place"
                  address={form.location}
                  place={form.place}
                  city={form.city}
                  locale={locale}
                  inputClass={P_INPUT}
                  onChange={({ address, place, city }) => set({ ...(address !== undefined ? { location: address } : {}), ...(place !== undefined ? { place } : {}), ...(city && !form.city ? { city } : {}) })}
                />
              </Field>
              <Field label="How to find you there" id="o-meet"><input id="o-meet" className={P_INPUT} maxLength={300} placeholder={w('In front of the blue door, ask for Hassan')} value={form.details.meeting ?? ''} onChange={(event) => more({ meeting: event.target.value })} /></Field>
            </Part>
          )}
          <Part title="When it can be booked">
            {(module === 'stay' || module === 'activity') && <Choice label="Season" options={SEASONS} value={form.season} name={(one) => t(`seasons.${one}` as DashKey)} onChange={(season) => set({ season })} />}
            <Yes label="Can be booked" on={form.active} onChange={(active) => set({ active })} />
          </Part>
        </div>
        </PricesIn>
        <footer>
          <PButton variant="ghost" onClick={onClose} disabled={busy}>{t('services.cancel')}</PButton>
          <PButton type="submit" disabled={busy}>{busy ? t('services.saving') : service ? t('services.save') : w('Add')}</PButton>
        </footer>
      </form>
    </Sheet>
  )
}

const NUMBER_LIKE: Record<keyof typeof OUTING_NUMBER, string> = { distanceKm: '12', ascentM: '400', driverAge: '18', maxKg: '100', minHeightCm: '120' }

/** What this sort of outing needs said: a weight limit on a camel, a helmet on a quad, a market before the kitchen. */
function OutingFields({ kind, outing, set }: { kind: OutingKind; outing: Outing; set: (next: Partial<Outing>) => void }) {
  const asks = OUTING_ASKS[kind]
  return (
    <Part title={SPECIALTY[kind].label}>
      {asks.cuisines && <Chips label="Cuisine" options={CUISINES} value={outing.cuisines} name={(one) => SPECIALTY[one].label} onChange={(cuisines) => set({ cuisines })} />}
      {asks.effort && <Choice label="Effort" options={EFFORTS} value={outing.effort} name={(one) => EFFORT[one]} onChange={(effort) => set({ effort })} />}
      {asks.numbers && (
        <div className="pm-grid">
          {asks.numbers.map((key) => {
            const { label, unit, max } = OUTING_NUMBER[key]
            return <Field key={key} label={label} id={`o-${key}`}><Num id={`o-${key}`} end={unit} placeholder={NUMBER_LIKE[key]} max={max} value={outing[key]} onChange={(value) => set({ [key]: value })} /></Field>
          })}
        </div>
      )}
      {asks.gear && <Chips label="Equipment you provide" options={asks.gear} value={outing.gear} name={(one) => GEAR_NAME[one]} onChange={(gear) => set({ gear })} />}
      {asks.meals && <Chips label="Meals included" options={MEALS} value={outing.meals} name={(one) => MEAL[one]} onChange={(meals) => set({ meals })} />}
      {asks.notFor && <Chips label="Not advised for" options={NOT_FOR} value={outing.notFor} name={(one) => NOT_FOR_NAME[one]} onChange={(notFor) => set({ notFor })} />}
      {asks.yes?.map((key) => <Yes key={key} label={OUTING_YES[key]} on={outing[key] === true} onChange={(on) => set({ [key]: on })} />)}
    </Part>
  )
}

/** The hours an activity starts at. */
function Slots({ slots, onChange }: { slots: string[]; onChange: (slots: string[]) => void }) {
  const w = useW()
  const [time, setTime] = useState('')
  return (
    <div className="pro-field">
      <p>{w('Starts at')}</p>
      <div className="pro-reasons pm-slots">
        {slots.map((slot) => <button key={slot} type="button" aria-label={w('Remove {time}', { time: slot })} onClick={() => onChange(slots.filter((one) => one !== slot))}>{slot}<X size={14} aria-hidden="true" /></button>)}
        {slots.length < 12 && (
          <span>
            <input type="time" step={900} className={P_INPUT} aria-label={w('Another hour')} value={time} onChange={(event) => setTime(event.target.value)} />
            <button type="button" disabled={!time || slots.includes(time)} onClick={() => { onChange([...slots, time].sort()); setTime('') }}>{w('Add')}</button>
          </span>
        )}
      </div>
    </div>
  )
}
