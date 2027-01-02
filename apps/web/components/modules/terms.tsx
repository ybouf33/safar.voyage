import { Award, Ban, BedDouble, CalendarClock, Car, ChefHat, Clock3, Fuel, Gauge, HandCoins, HeartPulse, Home, Languages, MapPin, MoonStar, Package, Receipt, Route, ShieldCheck, Sparkles, UserRoundCheck, UsersRound, Utensils, type LucideIcon } from 'lucide-react'
import { BEDS, isChef, moduleOf, type OutingKind, type PartnerTerms, type ServiceDetails, type ServiceType, type Sleeps } from '@safar/shared'
import { ABOARD, AMENITY, BED, CAR_FEATURE, DOCUMENT, EFFORT, extraName, EXTRA, FUEL_POLICY, GEAR_NAME, LANGUAGE, MEAL, NOT_FOR_NAME, OUTING_NUMBER, OUTING_YES, PER, PICKUP, ROAD, ROOM_FEATURE, RULE, SPECIALTY, STAFFED } from './labels'
import './terms.css'

type Say = (text: string, vars?: Record<string, string | number>) => string
type Line = { key: string; Icon: LucideIcon; title: string; text: string }

/** What a traveller should know before he books, in the order he needs it. Only what the partner filled in. */
export function termLines(terms: PartnerTerms, type: ServiceType, say: Say, money: (cents: number) => string, offer?: ServiceDetails | null): Line[] {
  const module = moduleOf({ type, kind: terms.kind })
  const lines: Line[] = []
  const add = (key: string, Icon: LucideIcon, title: string, text: string | false | null | undefined) => {
    if (text) lines.push({ key, Icon, title: say(title), text })
  }
  const list = <T extends string>(all: T[] | undefined, name: (one: T) => string) => (all ?? []).map((one) => say(name(one))).join(' · ')
  const counted = (label: string, n: number | undefined | null, unit = '') => (n ? `${say(label)}: ${n}${unit && ` ${unit}`}` : '')
  const facts = (...all: (string | false | undefined)[]) => all.filter(Boolean).join(' · ')
  const beds = (sleeps: Sleeps | undefined) => facts(...BEDS.map((bed) => counted(BED[bed], sleeps?.[bed])))
  const what = (terms.specialties ?? []).map((one) => say(SPECIALTY[one].label))
  if (module === 'stay') {
    const { home } = terms
    const whole = terms.kind === 'villa'
    add('place', Home, 'The place', facts(what[0], home?.stars ? '★'.repeat(home.stars) : '', whole && counted('Bedrooms', home?.bedrooms), counted('Salons', home?.salons), whole && counted('Bathrooms', home?.bathrooms), whole && counted('Surface', home?.areaM2, 'm²')))
    add('beds', BedDouble, 'Beds', offer?.sleeps ? beds(offer.sleeps) : whole && (home?.sleeps ?? []).map((one, index) => `${index + 1}. ${beds(one)}`).filter((one) => one.length > 3).join('\n'))
    add('room', Sparkles, 'In the room', facts(...(offer?.features ?? []).map((one) => say(ROOM_FEATURE[one])), !whole && counted('Surface', offer?.areaM2, 'm²')))
    add('staff', UsersRound, 'Who is there for you', list(home?.staff, (one) => STAFFED[one]))
  }
  if (module === 'driver') {
    const { vehicle } = terms
    add('vehicle', Car, 'The vehicle', facts(what[0], [vehicle?.make, vehicle?.model, vehicle?.year].filter(Boolean).join(' '), counted('Passenger seats', vehicle?.seats), counted('Suitcases', vehicle?.bags)))
    add('aboard', Sparkles, 'On board', facts(vehicle?.ac && say('Air conditioning'), ...(vehicle?.onboard ?? []).map((one) => say(ABOARD[one]))))
    add('roads', Route, 'Roads', list(terms.roads, (one) => ROAD[one]))
  }
  if (module === 'rental') add('car', Car, 'The car', facts(offer?.car?.group && say(SPECIALTY[offer.car.group].label), ...(offer?.car?.features ?? []).map((one) => say(CAR_FEATURE[one]))))
  if (module === 'activity' && offer?.outing) {
    const { outing } = offer
    const number = (key: keyof typeof OUTING_NUMBER) => counted(OUTING_NUMBER[key].label, outing[key], OUTING_NUMBER[key].unit)
    add('cuisine', ChefHat, 'Cuisine', list(outing.cuisines, (one) => SPECIALTY[one].label))
    add('menu', Utensils, 'The menu', offer.menu)
    if (!isChef({ type, details: offer })) add('sort', Gauge, 'The activity', facts(outing.kind && say(SPECIALTY[outing.kind as OutingKind].label), outing.effort && say(EFFORT[outing.effort]), number('distanceKm'), number('ascentM')))
    add('limits', UserRoundCheck, 'Who can take part', facts(counted('Minimum age', offer.minAge), number('driverAge'), number('maxKg'), number('minHeightCm')))
    add('not', HeartPulse, 'Not advised for', list(outing.notFor, (one) => NOT_FOR_NAME[one]))
    add('gear', Package, 'Equipment included', list(outing.gear, (one) => GEAR_NAME[one]))
    add('meals', Utensils, 'Meals included', list(outing.meals, (one) => MEAL[one]))
    add('know', Sparkles, 'Good to know', (Object.keys(OUTING_YES) as (keyof typeof OUTING_YES)[]).filter((key) => outing[key]).map((key) => say(OUTING_YES[key])).join(' · '))
  }
  if (module === 'activity') add('extra', HandCoins, 'Not included', offer?.excludes)
  if (module === 'driver' || module === 'activity') add('years', Award, 'Experience', facts(counted('Years of experience', terms.years), counted('People in the team', (terms.teamSize ?? 0) > 1 ? terms.teamSize : 0), terms.firstAid && say('First-aid training')))
  if (module === 'stay') {
    add('in', Clock3, 'Check-in', terms.checkIn && (terms.checkInUntil ? say('from {from} to {until}', { from: terms.checkIn, until: terms.checkInUntil }) : say('from {from}', { from: terms.checkIn })))
    add('out', CalendarClock, 'Check-out', terms.checkOut && say('until {until}', { until: terms.checkOut }))
  }
  if (module === 'rental') {
    add('open', Clock3, 'Opening hours', terms.openFrom && terms.openUntil && say('from {from} to {until}', { from: terms.openFrom, until: terms.openUntil }))
    add('age', UserRoundCheck, 'Driver', [terms.minAge ? say('{n} years old or more', { n: terms.minAge }) : '', terms.licenceYears ? say('licence held for {n} years or more', { n: terms.licenceYears }) : ''].filter(Boolean).join(' · '))
    add('where', MapPin, 'Where you get the car', list(terms.pickups, (one) => PICKUP[one]))
    add('delivery', Car, 'Delivery', terms.deliveryCents ? money(terms.deliveryCents) : null)
    add('fuel', Fuel, 'Fuel', terms.fuelPolicy && say(FUEL_POLICY[terms.fuelPolicy]))
  }
  if (module === 'driver' && terms.tariff) {
    add('km', Car, 'Price per kilometre', money(terms.tariff.perKmCents))
    add('wait', Clock3, 'Waiting', terms.tariff.freeWaitMinutes > 0 && say('{n} minutes free', { n: terms.tariff.freeWaitMinutes }))
    add('night', MoonStar, 'Night rate', terms.tariff.nightPercent > 0 && say('+{n}% from {from} to {until}', { n: terms.tariff.nightPercent, from: terms.tariff.nightFrom, until: terms.tariff.nightUntil }))
  }
  add('papers', Receipt, 'Documents to bring', list(terms.documents, (one) => DOCUMENT[one].label))
  if (module === 'stay') {
    add('rules', Ban, 'House rules', list(terms.rules, (one) => RULE[one].label))
    add('tax', HandCoins, 'Tourist tax, paid there', terms.touristTaxCents ? say('{price} per person and night', { price: money(terms.touristTaxCents) }) : null)
    add('clean', HandCoins, 'Cleaning, paid there', terms.home?.cleaningCents ? money(terms.home.cleaningCents) : null)
    add('deposit', ShieldCheck, 'Deposit, given back at the end', terms.home?.depositCents ? money(terms.home.depositCents) : null)
    add('has', Sparkles, 'On site', list(terms.amenities, (one) => AMENITY[one]))
  }
  if (module === 'activity') {
    add('ride', Car, 'Pickup', terms.pickupIncluded && say('We pick you up at your stay'))
    add('safe', ShieldCheck, 'Insurance', terms.insured && say('Included'))
  }
  add('talk', Languages, 'Languages', list(terms.languages, (one) => LANGUAGE[one]))
  add('cancel', CalendarClock, 'Cancellation', terms.cancelHours === undefined ? null : terms.cancelHours > 0 ? say('Free until {n} hours before', { n: terms.cancelHours }) : say('Not refundable'))
  return lines
}

/** Photos, facts, conditions and priced services of a partner. `offer` adds what only this room, car or outing has. */
export function Terms({ terms, type, say, money, title, offer, hidePhotos = false }: { terms: PartnerTerms | null | undefined; type: ServiceType; say: Say; money: (cents: number) => string; title?: string; offer?: ServiceDetails | null; hidePhotos?: boolean }) {
  if (!terms) return null
  const lines = termLines(terms, type, say, money, offer)
  const photos = hidePhotos ? [] : [...new Set([...(offer?.photos ?? []), ...(terms.photos ?? [])])]
  const extras = terms.extras ?? []
  if (lines.length === 0 && photos.length === 0 && extras.length === 0 && !terms.moreRules && !terms.intro) return null
  return (
    <section className="tm">
      {title && <h3>{title}</h3>}
      {photos.length > 0 && (
        <div className="tm-photos">
          {photos.map((url, index) => (
            <a key={url} href={url} target="_blank" rel="noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element -- sized when the partner uploaded it */}
              <img src={url} alt={say('Photo {n}', { n: index + 1 })} loading="lazy" />
            </a>
          ))}
        </div>
      )}
      {terms.intro && <p dir="auto">{terms.intro}</p>}
      <dl>
        {lines.map(({ key, Icon, title: name, text }) => (
          <div key={key}>
            <Icon size={17} aria-hidden="true" />
            <dt>{name}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
      {extras.length > 0 && (
        <>
          <h3>{say('Services on request')}</h3>
          <ul className="tm-extras">
            {extras.map((one) => (
              <li key={one.id}>
                <span dir="auto">{one.id in EXTRA ? say(extraName(one)) : extraName(one)}</span>
                <b>{one.cents === 0 ? say('Included') : <><bdi>{money(one.cents)}</bdi> {say(PER[one.per])}</>}</b>
              </li>
            ))}
          </ul>
          {extras.some((one) => one.cents > 0) && <small>{say('Asked for and paid with the partner, not part of the price of your trip.')}</small>}
        </>
      )}
      {terms.moreRules && <p dir="auto">{terms.moreRules}</p>}
    </section>
  )
}
