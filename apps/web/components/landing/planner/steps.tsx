'use client'

import { useState, type CSSProperties, type ReactNode } from 'react'
import {
  Baby,
  BedDouble,
  Building2,
  CalendarDays,
  Car,
  CarFront,
  Check,
  Crown,
  Footprints,
  Fuel,
  Gem,
  Home,
  Info,
  Leaf,
  MapPin,
  Moon,
  PencilLine,
  Plane,
  PlaneLanding,
  Search,
  Settings2,
  Sparkles,
  Store,
  UserRound,
  UsersRound,
  Warehouse,
  type LucideIcon,
} from 'lucide-react'
import { AIRPORTS, INTERESTS, LEVELS, PACES, addDaysIso, airportsForCity, arrivalTimeOf, cleanServiceTitle, distanceKm, type Level, type Pace, type ServiceDto, type StayKind, type TransportMode } from '@safar/shared'
import { FUEL, GEARBOX } from '@/components/modules/labels'
import { Terms } from '@/components/modules/terms'
import { moduleSay } from '@/lib/module-words'
import { cn } from '@/lib/utils'
import type { Destination } from '../destinations-data'
import { placeName, placeTagline } from '../home/names'
import { INTEREST_INFO } from '../interests'
import { useLanguage } from '../language'
import { useSt } from '../start-i18n'
import { BUDGET_RANGE, MAX_NIGHTS, MAX_PEOPLE, type StepId } from './model'
import { PlanDays } from './plan-days'
import { CardRow, Deck, Opt, Problem, Segmented, Stepper, Tick } from './parts'
import { PhoneInput } from './phone'
import type { PlaceSubject } from './place-page'
import { focusSearch, PlaceSearch } from './search'
import { useStage } from './stage'
import { usePlan } from './use-planner'
import { shortAddress } from './address'
import { HINTS, LandingTime, useDay, useDrive, useNights, useParty } from './when'

/* ---------- 1. Arrival: the airport, the day and the hour, in one go ---------- */

function ArrivalStep() {
  const plan = usePlan()
  const st = useSt()
  const day = useDay()
  const { locale } = useLanguage()
  const { mode } = useStage()
  const { draft } = plan
  const airportProblem = plan.problemFor('airport')
  const dateProblem = plan.problemFor('date')
  const list = (
    <CardRow chosen={draft.airport} label={st('Arrival airport')} className="pl-cards--airports">
      {AIRPORTS.map((one, i) => (
        <Opt key={one.code} data-field={i === 0 && mode === 'sheet' ? 'airport' : undefined} on={one.code === draft.airport} className="pl-airport" onPick={() => plan.pickAirport(one.code)}>
          <i className="pl-airport-mark">
            <Plane size={16} aria-hidden="true" />
          </i>
          <span className="pl-airport-text">
            <strong>{placeName(one.city, locale)}</strong>
            <small dir="ltr">{one.code}</small>
          </span>
        </Opt>
      ))}
    </CardRow>
  )
  return (
    <>
      {mode === 'side' ? <PlaceSearch step="arrival">{list}</PlaceSearch> : list}
      <Problem>{airportProblem && st(airportProblem)}</Problem>
      <div className="pl-when">
        <button type="button" className="pl-date" data-field="date" aria-haspopup="dialog" aria-expanded={plan.layer === 'calendar'} data-bad={dateProblem ? true : undefined} data-empty={!draft.startDate || undefined} onClick={() => plan.openLayer('calendar')}>
          <CalendarDays size={20} aria-hidden="true" />
          <span>
            <small>{st('Arrival day')}</small>
            <b>{draft.startDate ? day(draft.startDate) : st('Choose a date')}</b>
          </span>
        </button>
        <LandingTime value={draft.clock} city={plan.airport} date={draft.startDate} onChange={(clock) => plan.set({ clock })} />
      </div>
      <Problem>{dateProblem && st(dateProblem)}</Problem>
      <p className="pl-hint">{st(HINTS[arrivalTimeOf(draft.clock)])}</p>
    </>
  )
}

/* ---------- 2. City ---------- */

/** Landing far from the city is allowed; what it means is said before it can surprise anyone. */
function FarNote({ action }: { action?: boolean }) {
  const plan = usePlan()
  const st = useSt()
  const { locale } = useLanguage()
  if (!plan.far || !plan.airport || !plan.city) return null
  const near = airportsForCity(plan.city.name, plan.city.lat, plan.city.lon).airports[0]!
  return (
    <div className="pl-note" role="status">
      <PlaneLanding size={18} aria-hidden="true" />
      <p>
        {st('You land in {from}, about {km} km from {city}. The journey between the two is not in this plan.', {
          from: placeName(plan.airport.city, locale),
          km: plan.farKm,
          city: plan.cityName,
        })}
        {action && (
          <button type="button" onClick={() => plan.pickAirport(near.code)}>
            {st('Land in {city} instead', { city: placeName(near.city, locale) })}
          </button>
        )}
      </p>
    </div>
  )
}

function CityStep() {
  const plan = usePlan()
  const st = useSt()
  const { length } = useDrive()
  const { locale } = useLanguage()
  const { mode, deck, showPlace } = useStage()
  const cities = [...plan.destinations].sort((a, b) => Number(Boolean(a.comingSoon)) - Number(Boolean(b.comingSoon)))
  const { airport } = plan
  const list = (
    <CardRow chosen={plan.draft.city} label={st('Destinations')} className="pl-cards--cities" onSettle={plan.setPeek}>
      {cities.map((one, i) => {
        const on = one.key === plan.city?.key
        const name = placeName(one.name, locale)
        const km = airport ? distanceKm(airport.lat, airport.lon, one.lat, one.lon) : null
        return (
          <div key={one.key} data-card-id={one.key} className="pl-city" data-on={on || undefined} data-soon={one.comingSoon || undefined}>
            <button
              type="button"
              className="pl-city-pick"
              data-field={i === 0 ? 'city' : undefined}
              aria-pressed={on}
              aria-label={one.comingSoon ? `${name}, ${st('Coming soon')}` : name}
              onClick={() => plan.pickCity(one.key)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={one.image} alt="" style={{ objectPosition: one.focus }} draggable={false} />
              <span className="pl-city-text">
                <b>{name}</b>
                <small>{placeTagline(one.tagline, locale)}</small>
                {km !== null && (
                  <em>
                    <b>{length(km)}</b> {st('from {place}', { place: airport!.code })}
                  </em>
                )}
              </span>
              <span className="pl-city-go">
                {one.comingSoon ? st('Coming soon') : on ? <><Check size={15} strokeWidth={2.8} aria-hidden="true" /> {st('Selected')}</> : st('Choose')}
              </span>
            </button>
            <button type="button" className="pl-round pl-city-about" aria-label={st('About {city}', { city: name })} onClick={(event) => showPlace(citySubject(one, locale, st), event.currentTarget.closest<HTMLElement>('.pl-city'))}>
              <Info size={17} aria-hidden="true" />
            </button>
          </div>
        )
      })}
    </CardRow>
  )
  return (
    <>
      {mode === 'side' ? <PlaceSearch step="city">{deck ? null : list}</PlaceSearch> : null}
      {(deck || mode === 'sheet') && <Deck>{list}</Deck>}
      <Problem>{plan.problemFor('city') && st(plan.problemFor('city')!)}</Problem>
      <FarNote action />
    </>
  )
}

/* ---------- 3. Nights and guests ---------- */

function GuestsStep() {
  const plan = usePlan()
  const st = useSt()
  const day = useDay()
  const nights = useNights()
  const { draft } = plan
  return (
    <>
      {draft.startDate && (
        <div className="pl-span">
          <span>
            <small>{st('Arrival')}</small>
            <b>{day(draft.startDate)}</b>
          </span>
          <em>{nights(draft.nights)}</em>
          <span>
            <small>{st('Departure')}</small>
            <b>{day(addDaysIso(draft.startDate, draft.nights))}</b>
          </span>
        </div>
      )}
      <div className="pl-counts">
        <Stepper Icon={Moon} label={st('Nights')} value={draft.nights} min={1} max={MAX_NIGHTS} onChange={(value) => plan.set({ nights: value })} />
        <Stepper Icon={UserRound} label={st('Adults')} hint={st('13 and over')} value={draft.adults} min={1} max={MAX_PEOPLE - draft.children} onChange={(value) => plan.set({ adults: value })} />
        <Stepper Icon={Baby} label={st('Children')} hint={st('12 and under')} value={draft.children} min={0} max={MAX_PEOPLE - draft.adults} onChange={(value) => plan.set({ children: value })} />
      </div>
      {draft.children > 0 && <p className="pl-hint">{st('Children count as travellers in the price. We tell each partner how many there are.')}</p>}
    </>
  )
}

/* ---------- 4. Stay ---------- */

const KINDS: { value: StayKind | null; label: string; Icon: LucideIcon }[] = [
  { value: null, label: 'Best match', Icon: Sparkles },
  { value: 'riad', label: 'Riad', Icon: Home },
  { value: 'hotel', label: 'Hotel', Icon: Building2 },
  { value: 'villa', label: 'Villa', Icon: BedDouble },
]
const KIND_ICON: Record<StayKind, LucideIcon> = { riad: Home, hotel: Building2, villa: BedDouble }
export const LEVEL_LABEL: Record<Level, string> = { essential: 'Essential', comfort: 'Comfort', vip: 'VIP' }

/** The drive from the airport, as the map draws it. Without a road it only gives the distance. */
function DriveLine() {
  const plan = usePlan()
  const st = useSt()
  const { time, length } = useDrive()
  const { road, bedKm, airport } = plan
  if (!airport || bedKm === null) return null
  return (
    <p className="pl-way" data-wait={road === undefined || undefined}>
      <Car size={17} aria-hidden="true" />
      <span>
        {road ? (
          <>
            <b>{time(road.seconds)}</b> · {length(road.meters / 1000)}{' '}
          </>
        ) : road === null ? (
          <b>{st('About {km} km', { km: Math.max(1, Math.round(bedKm)) })} </b>
        ) : null}
        <small>{st('from the airport')}</small>
      </span>
    </p>
  )
}

function StayStep() {
  const plan = usePlan()
  const st = useSt()
  const { mode } = useStage()
  const { draft } = plan
  const problem = plan.problemFor('stay')
  const openSearch = () => {
    // Inside the tap, so the phone brings its keyboard up without a second touch.
    plan.openLayer('search')
    window.setTimeout(focusSearch, 30)
  }
  return (
    <>
      <Segmented
        label={st('Your stay')}
        value={draft.stayMode}
        options={[
          { value: 'recommend', label: st('Find one for me') },
          { value: 'booked', label: st('I already booked') },
        ]}
        onChange={(stayMode) => {
          // Whatever the search is doing, a tap on either side switches: drop its focus first.
          ;(document.activeElement as HTMLElement | null)?.blur?.()
          plan.closeLayer()
          plan.setFocus(null)
          plan.set({ stayMode })
          if (stayMode === 'booked' && !draft.stayName && mode === 'sheet') openSearch()
        }}
      />
      {draft.stayMode === 'recommend' ? (
        <>
          <div className="pl-kinds" role="group" aria-label={st('What do you prefer?')}>
            {KINDS.map(({ value, label, Icon }) => {
              const none = value !== null && plan.services !== null && !plan.allStays.some((one) => one.stayKind === value)
              return (
                <Opt key={label} on={draft.stayKind === value} disabled={none} className="pl-kind" onPick={() => plan.pickKind(value)}>
                  <Icon size={16} aria-hidden="true" />
                  <span>{st(label)}</span>
                </Opt>
              )
            })}
          </div>
          <Deck>
          {plan.services === null ? (
            <div className="pl-cards pl-cards--stays" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <span key={i} className="pl-bone" />
              ))}
            </div>
          ) : (
            plan.stays.length > 0 && (
              <CardRow chosen={plan.focus ?? draft.stayId} label={st('Stays')} className="pl-cards--stays" onSettle={plan.setPeek}>
                {plan.stays.map((one) => {
                  const on = one.id === draft.stayId
                  const price = priceOf(plan.nightly(one))
                  const Icon = one.stayKind ? KIND_ICON[one.stayKind] : BedDouble
                  const kind = KINDS.find((row) => row.value === one.stayKind)?.label ?? 'Stay'
                  return (
                    <button key={one.id} type="button" data-card-id={one.id} className="pl-stay" data-on={on || undefined} data-look={(!on && plan.focus === one.id) || undefined} aria-pressed={on} onClick={() => plan.pickStay(one.id)}>
                      <span className="pl-stay-top">
                        <i>
                          <Icon size={19} aria-hidden="true" />
                        </i>
                        <span>
                          <b>{price !== null ? plan.money(price) : st('Price on request')}</b>
                          {price !== null && <small>{st('per night')}</small>}
                        </span>
                      </span>
                      <strong dir="auto">{cleanServiceTitle(one.title)}</strong>
                      <small>{[st(kind), one.level && st(LEVEL_LABEL[one.level])].filter(Boolean).join(' · ')}</small>
                      <span className="pl-city-go">{on ? <><Check size={15} strokeWidth={2.8} aria-hidden="true" /> {st('Selected')}</> : st('Choose')}</span>
                    </button>
                  )
                })}
              </CardRow>
            )
          )}
          </Deck>
          {plan.stay ? (
            <>
              <DriveLine />
              <Conditions of={plan.stay} />
            </>
          ) : (
            <p className="pl-hint">
              {plan.services !== null && plan.allStays.length === 0
                ? st('No stays are mapped in {city} yet. We confirm a riad or hotel with our local partner before you pay.', { city: plan.cityName })
                : st('No preference? Continue, and we choose the one that fits your group and budget.')}
            </p>
          )}
        </>
      ) : (
        <>
          {mode === 'side' && <PlaceSearch step="stay" />}
          {draft.stayName ? (
            <div className="pl-booked">
              <i>
                <BedDouble size={20} aria-hidden="true" />
              </i>
              <span>
                <b dir="auto">{draft.stayName}</b>
                <small dir="auto">{draft.stayPlace ? shortAddress(draft.stayPlace.address, draft.stayName) || plan.cityName : st('We confirm the address with you on WhatsApp.')}</small>
              </span>
              <button type="button" className="pl-round" aria-label={st('Change stay')} onClick={() => (mode === 'sheet' ? openSearch() : focusSearch())}>
                <PencilLine size={17} aria-hidden="true" />
              </button>
            </div>
          ) : (
            mode === 'sheet' && (
              <button type="button" className="pl-date" data-field="stay" data-empty data-bad={problem ? true : undefined} onClick={openSearch}>
                <Search size={20} aria-hidden="true" />
                <span>
                  <small>{st('Your riad or hotel')}</small>
                  <b>{st('Search a name or an address')}</b>
                </span>
              </button>
            )
          )}
          <Problem>{problem && st(problem)}</Problem>
          {draft.stayPlace && <DriveLine />}
          <p className="pl-hint">{plan.far ? st('We plan every day around it.') : st('We plan around it and take you there from the airport.')}</p>
        </>
      )}
    </>
  )
}

/** What the partner asks for, before anything is booked: hours, documents, rules. */
function Conditions({ of }: { of: ServiceDto }) {
  const plan = usePlan()
  const { locale } = useLanguage()
  const say = moduleSay(locale)
  return (
    <div className="pl-terms">
      <Terms terms={of.terms} offer={of.details} type={of.type} say={say} money={plan.exact} title={say('Before you book')} />
    </div>
  )
}

/* ---------- 5. Transport ---------- */

const RIDES: Record<TransportMode, { label: string; hint: string; Icon: LucideIcon }> = {
  driver: { label: 'Private driver', hint: 'Airport and outings, with a driver', Icon: Car },
  rental: { label: 'Rent a car', hint: 'You drive, from day one to the last', Icon: CarFront },
  none: { label: 'No transport', hint: 'You get around on your own', Icon: Footprints },
}

function TransportStep() {
  const plan = usePlan()
  const st = useSt()
  const { draft, cars } = plan
  const [level, setLevel] = useState<Level | null>(null)
  const agencies = [...new Set((cars ?? []).map((one) => one.partnerId))].map((id) => {
    const fleet = cars!.filter((one) => one.partnerId === id)
    return { id, fleet, terms: fleet[0]!.terms, from: Math.min(...fleet.map((one) => plan.carPrice(one).day)) }
  })
  // With a single agency there is nothing to choose first: its cars are shown at once.
  const agency = agencies.find((one) => one.id === (plan.car?.partnerId ?? draft.agencyId)) ?? (agencies.length === 1 ? agencies[0] : undefined)
  const shown = (agency?.fleet ?? [])
    .filter((one) => level === null || one.level === level)
    .sort((a, b) => Number(b.level === draft.level) - Number(a.level === draft.level) || a.priceCents - b.priceCents)
  return (
    <>
      <div className="pl-levels" role="group" aria-label={st('How will you get around?')}>
        {(Object.keys(RIDES) as TransportMode[]).map((mode) => {
          const { label, hint, Icon } = RIDES[mode]
          return (
            <Opt key={mode} on={draft.transportMode === mode} className="pl-level" onPick={() => plan.set({ transportMode: mode })}>
              <Icon size={24} aria-hidden="true" />
              <span>
                <strong>{st(label)}</strong>
                <small>{st(hint)}</small>
              </span>
            </Opt>
          )
        })}
      </div>
      {draft.transportMode === 'driver' && <p className="pl-hint">{st('We book a local driver for the airport and for the outings out of town. The price follows the kilometres.')}</p>}
      {draft.transportMode === 'none' && <p className="pl-hint">{st('We then plan only what you can reach on foot or by taxi.')}</p>}
      {draft.transportMode === 'rental' &&
        (cars === null ? (
          <Deck>
            <div className="pl-cards pl-cards--stays" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <span key={i} className="pl-bone" />
              ))}
            </div>
          </Deck>
        ) : agencies.length === 0 ? (
          <p className="pl-hint">{st('No rental car is free in {city} for your dates and group. Continue with a driver, or change your dates.', { city: plan.cityName })}</p>
        ) : !agency ? (
          <>
            <p className="pl-hint">{st('Choose an agency to see its cars.')}</p>
            <Deck key="agencies">
              <CardRow chosen={null} label={st('Rental agencies')} className="pl-cards--stays">
                {agencies.map((one) => (
                  <button key={one.id} type="button" className="pl-stay pl-agency" onClick={() => plan.set({ agencyId: one.id })}>
                    <span className="pl-stay-top">
                      <i>
                        <Warehouse size={19} aria-hidden="true" />
                      </i>
                      <span>
                        <b>{plan.money(one.from)}</b>
                        <small>{st('a day, from')}</small>
                      </span>
                    </span>
                    <strong dir="auto">{one.terms?.name}</strong>
                    <small>{[st('Free cars: {n}', { n: one.fleet.length }), one.terms?.address].filter(Boolean).join(' · ')}</small>
                    <span className="pl-city-go">{st('See the cars')}</span>
                  </button>
                ))}
              </CardRow>
            </Deck>
          </>
        ) : (
          <>
            {agencies.length > 1 && (
              <div className="pl-booked">
                <i>
                  <Store size={20} aria-hidden="true" />
                </i>
                <span>
                  <b dir="auto">{agency.terms?.name}</b>
                  <small dir="auto">{agency.terms?.address || plan.cityName}</small>
                </span>
                <button type="button" className="pl-round" aria-label={st('Change agency')} onClick={() => plan.set({ agencyId: null, carId: null })}>
                  <PencilLine size={17} aria-hidden="true" />
                </button>
              </div>
            )}
            <div className="pl-kinds" role="group" aria-label={st('Level of service')}>
              {([null, ...LEVELS] as const).map((one) => (
                <Opt key={one ?? 'all'} on={level === one} disabled={one !== null && !agency.fleet.some((row) => row.level === one)} className="pl-kind" onPick={() => setLevel(one)}>
                  <span>{one === null ? st('All cars') : st(LEVEL_LABEL[one])}</span>
                </Opt>
              ))}
            </div>
            <Deck key={agency.id}>
              <CardRow chosen={draft.carId} label={st('Cars')} className="pl-cards--stays">
                {shown.map((one) => (
                  <CarCard key={one.id} one={one} />
                ))}
              </CardRow>
            </Deck>
            {plan.car ? <Conditions of={plan.car} /> : <p className="pl-hint">{st('No preference? Continue, and we choose the car that fits your group and budget.')}</p>}
          </>
        ))}
    </>
  )
}

function CarCard({ one }: { one: ServiceDto }) {
  const plan = usePlan()
  const st = useSt()
  const { locale } = useLanguage()
  const say = moduleSay(locale)
  const [broken, setBroken] = useState(false)
  const on = one.id === plan.draft.carId
  const car = one.details!.car!
  const price = plan.carPrice(one)
  return (
    <button type="button" data-card-id={one.id} className="pl-stay pl-car" data-on={on || undefined} aria-pressed={on} onClick={() => plan.set({ carId: on ? null : one.id, agencyId: one.partnerId })}>
      <span className="pl-car-photo">
        {one.imageUrl && !broken ? (
          // eslint-disable-next-line @next/next/no-img-element -- the agency's own photo, on its own site
          <img src={one.imageUrl} alt="" loading="lazy" onError={() => setBroken(true)} />
        ) : (
          <CarFront size={40} strokeWidth={1.4} aria-hidden="true" />
        )}
        {one.level && <em>{st(LEVEL_LABEL[one.level])}</em>}
      </span>
      <strong dir="auto">{cleanServiceTitle(one.title)}</strong>
      <span className="pl-car-facts">
        <span>
          <UsersRound size={13} aria-hidden="true" />
          {one.capacity}
        </span>
        <span>
          <Settings2 size={13} aria-hidden="true" />
          {say(GEARBOX[car.gearbox])}
        </span>
        <span>
          <Fuel size={13} aria-hidden="true" />
          {say(FUEL[car.fuel])}
        </span>
      </span>
      <span className="pl-car-price">
        <b>{plan.money(price.day)}</b> <small>{st('a day')}</small>
        <small>{st('{price} in all', { price: plan.money(price.total) })}</small>
      </span>
      <small>{[car.kmPerDay > 0 ? st('{n} km a day', { n: car.kmPerDay }) : st('Unlimited kilometres'), car.depositCents > 0 && st('Deposit {price}', { price: plan.money(car.depositCents) })].filter(Boolean).join(' · ')}</small>
      <span className="pl-city-go">{on ? <><Check size={15} strokeWidth={2.8} aria-hidden="true" /> {st('Selected')}</> : st('Choose')}</span>
    </button>
  )
}

/* ---------- 6. Interests and pace ---------- */

const PACE_INFO: Record<Pace, { label: string; hint: string }> = {
  relaxed: { label: 'Relaxed', hint: '1 activity a day' },
  balanced: { label: 'Balanced', hint: 'Up to 2 a day' },
  full: { label: 'Full', hint: 'Up to 3 a day' },
}

function InterestsStep() {
  const plan = usePlan()
  const st = useSt()
  const { draft } = plan
  const problem = plan.problemFor('interests')
  const toggle = (interest: (typeof INTERESTS)[number]) =>
    plan.set({ interests: draft.interests.includes(interest) ? draft.interests.filter((one) => one !== interest) : [...draft.interests, interest] })
  return (
    <>
      <div className="pl-loves" role="group" aria-label={st('Interests')}>
        {INTERESTS.map((interest, i) => {
          const { label, hint, Icon } = INTEREST_INFO[interest]
          const soon = plan.services !== null && !plan.covered.has(interest)
          const count = plan.activities.filter((one) => one.interests.includes(interest)).length
          return (
            <Opt
              key={interest}
              data-field={i === 0 ? 'interests' : undefined}
              on={draft.interests.includes(interest)}
              soon={soon}
              disabled={soon && !draft.interests.includes(interest)}
              className="pl-love"
              onPick={() => toggle(interest)}
            >
              <Icon size={21} aria-hidden="true" />
              <span>
                <strong>{st(label)}</strong>
                <small>{soon ? st('Coming soon') : st(hint)}</small>
              </span>
              {count > 0 && <em aria-hidden="true">{count}</em>}
              <Tick />
            </Opt>
          )
        })}
      </div>
      <Problem>{problem && st(problem)}</Problem>
      {plan.interestsOptional && <p className="pl-hint">{st('Nothing we can plan in {city} is live yet, so this step is optional: nothing chosen here could be planned today. Continue and we will build the rest of your trip without it.', { city: plan.cityName })}</p>}
      <div className="pl-pace">
        <div className="pl-pace-head">
          <span className="pl-label">{st('Pace')}</span>
          <span className="pl-hint">{st(PACE_INFO[draft.pace].hint)}</span>
        </div>
        <Segmented label={st('Pace')} value={draft.pace} options={PACES.map((pace) => ({ value: pace, label: st(PACE_INFO[pace].label) }))} onChange={(pace) => plan.set({ pace })} />
      </div>
    </>
  )
}

/* ---------- 7. Comfort and budget ---------- */

const LEVEL_INFO: Record<Level, { hint: string; Icon: LucideIcon }> = {
  essential: { hint: 'Simple and clean, best prices', Icon: Leaf },
  comfort: { hint: 'Good hotels and riads, easy transfers', Icon: Gem },
  vip: { hint: 'Luxury stays, private guides and driver', Icon: Crown },
}

function LevelStep() {
  const plan = usePlan()
  const st = useSt()
  const { draft } = plan
  const problem = plan.problemFor('budget')
  const amount = Number(draft.budget) || 0
  const share = Math.min(1, Math.max(0, (amount - BUDGET_RANGE.min) / (BUDGET_RANGE.max - BUDGET_RANGE.min)))
  const over = draft.budgetMode === 'set' && plan.estimate > plan.budgetCents && plan.budgetCents > 0
  return (
    <>
      <div className="pl-levels" role="group" aria-label={st('Level of service')}>
        {LEVELS.map((level) => {
          const { hint, Icon } = LEVEL_INFO[level]
          const price = plan.estimates?.[level] ?? 0
          return (
            <Opt key={level} on={draft.level === level} className="pl-level" onPick={() => plan.set({ level })}>
              <Icon size={24} aria-hidden="true" />
              <span>
                <strong>{st(LEVEL_LABEL[level])}</strong>
                <small>{st(hint)}</small>
              </span>
              <em data-wait={plan.pricing || undefined}>{price > 0 ? plan.money(price) : plan.pricing ? '···' : ''}</em>
            </Opt>
          )
        })}
      </div>
      <Segmented
        label={st('Budget')}
        value={draft.budgetMode}
        options={[
          { value: 'auto', label: st('Calculate it for me') },
          { value: 'set', label: st('I have a budget') },
        ]}
        onChange={(budgetMode) => plan.set({ budgetMode })}
      />
      {draft.budgetMode === 'set' && (
        <div className="pl-budget">
          <label className="pl-budget-sum" dir="ltr">
            <span aria-hidden="true">€</span>
            <input
              data-field="budget"
              inputMode="numeric"
              autoComplete="off"
              maxLength={6}
              value={draft.budget}
              aria-label={st('Total budget (EUR)')}
              aria-invalid={problem ? true : undefined}
              style={{ width: `${Math.max(2, draft.budget.length)}ch` }}
              onFocus={(event) => event.target.select()}
              onChange={(event) => plan.set({ budget: event.target.value.replace(/\D/g, '') })}
            />
          </label>
          <input
            type="range"
            className="pl-range"
            min={BUDGET_RANGE.min}
            max={BUDGET_RANGE.max}
            step={BUDGET_RANGE.step}
            value={Math.min(BUDGET_RANGE.max, Math.max(BUDGET_RANGE.min, amount))}
            aria-label={st('Total budget (EUR)')}
            aria-valuetext={plan.money(plan.budgetCents)}
            style={{ '--t': share } as CSSProperties}
            onChange={(event) => plan.set({ budget: event.target.value })}
          />
          <Problem>{problem && st(problem)}</Problem>
        </div>
      )}
      <p className="pl-hint">
        {plan.services !== null && plan.activities.length === 0 && plan.allStays.length === 0
          ? st('We cannot price a level in {city} yet: there are no stays or activities here to price against. The estimate appears once there are.', { city: plan.cityName })
          : over
            ? st('A {level} trip usually costs {price}. We adapt the plan so it stays within your budget.', { level: st(LEVEL_LABEL[draft.level]), price: plan.money(plan.estimate) })
            : st('Our 15% service fee is included in what you see, and charged only if you approve the plan.')}
      </p>
    </>
  )
}

/* ---------- 8. Details ---------- */

function DetailsStep() {
  const plan = usePlan()
  const st = useSt()
  const { draft } = plan
  const field = (name: 'name' | 'email', label: string, props: React.InputHTMLAttributes<HTMLInputElement>) => {
    const problem = plan.problemFor(name)
    return (
      <div className="pl-field">
        <label className="pl-label" htmlFor={`pl-${name}`}>
          {st(label)}
        </label>
        <input
          id={`pl-${name}`}
          data-field={name}
          className="pl-input"
          value={draft[name]}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `pl-${name}-problem` : undefined}
          onChange={(event) => plan.set({ [name]: event.target.value })}
          {...props}
        />
        <Problem id={`pl-${name}-problem`}>{problem && st(problem)}</Problem>
      </div>
    )
  }
  const phoneProblem = plan.problemFor('whatsapp')
  return (
    <div className="pl-contact">
      {field('name', 'Full name', { type: 'text', autoComplete: 'name', maxLength: 120 })}
      <div className="pl-field">
        <label className="pl-label" htmlFor="pl-whatsapp">
          {st('WhatsApp number')}
        </label>
        <PhoneInput
          value={draft.whatsapp}
          onChange={(whatsapp) => plan.set({ whatsapp })}
          open={plan.layer === 'countries'}
          onOpen={() => plan.openLayer('countries')}
          onClose={plan.closeLayer}
          invalid={Boolean(phoneProblem)}
          describedBy={phoneProblem ? 'pl-whatsapp-problem' : 'pl-whatsapp-why'}
        />
        <Problem id="pl-whatsapp-problem">{phoneProblem && st(phoneProblem)}</Problem>
      </div>
      {field('email', 'Email (optional)', { type: 'email', inputMode: 'email', autoComplete: 'email', dir: 'ltr', maxLength: 160 })}
      <p id="pl-whatsapp-why" className="pl-hint">
        {st('We send your trip link on WhatsApp. After that we only message you about this trip, and you can reply STOP any time.')}
      </p>
    </div>
  )
}

/* ---------- 9. Review ---------- */

function ReviewStep() {
  const plan = usePlan()
  const st = useSt()
  const day = useDay()
  const nights = useNights()
  const party = useParty()
  const { time } = useDrive()
  const { locale } = useLanguage()
  const { draft, airport } = plan
  const leave = draft.startDate ? addDaysIso(draft.startDate, draft.nights) : ''
  const row = (step: StepId, Icon: LucideIcon, label: string, change: string, main: ReactNode, sub?: ReactNode) => (
    <li>
      <Icon size={17} aria-hidden="true" />
      <span>
        <small>{st(label)}</small>
        <b dir="auto">{main}</b>
        {sub && <i dir="auto">{sub}</i>}
      </span>
      <button type="button" className="pl-round" aria-label={st(change)} onClick={() => plan.edit(step)}>
        <PencilLine size={17} aria-hidden="true" />
      </button>
    </li>
  )
  const kind = KINDS.find((one) => one.value === draft.stayKind)!
  const drive = plan.road ? st('{time} from the airport', { time: time(plan.road.seconds) }) : ''
  const contact = [draft.whatsapp && `\u2066${draft.whatsapp}\u2069`, draft.email].filter(Boolean).join(' · ')
  return (
    <>
      <div className="pl-slip">
        <div className="pl-slip-top">
          <span>
            <small>{st('Arrival')}</small>
            <b className="pl-code">{airport?.code}</b>
            <i>
              {draft.startDate && day(draft.startDate, { day: 'numeric', month: 'short' })} · <bdi dir="ltr">{draft.clock}</bdi>
            </i>
          </span>
          <PlaneLanding size={26} className="pl-flip" aria-hidden="true" />
          <span>
            <small>{st('Destination')}</small>
            <b>{plan.cityName}</b>
            <i>{airport && placeName(airport.city, locale) !== plan.cityName ? placeName(airport.city, locale) : airport?.name}</i>
          </span>
          <button type="button" className="pl-round" aria-label={st('Change arrival')} onClick={() => plan.edit('arrival')}>
            <PencilLine size={17} aria-hidden="true" />
          </button>
        </div>
      </div>
      <PlanDays />
      <p className="pl-hint">{st('Service fee 15%, charged only if you approve the plan.')}</p>
      <h3 className="pl-slip-head">{st('Change your choices')}</h3>
      <div className="pl-slip">
        <ul className="pl-slip-rows">
          {plan.destinations.filter((one) => !one.comingSoon).length > 1 && row('city', MapPin, 'City', 'Change city', plan.cityName)}
          {row('guests', UsersRound, 'Nights & guests', 'Change nights and guests', party(draft.adults, draft.children), draft.startDate && `${nights(draft.nights)} · ${st('Departure')}: ${day(leave)}`)}
          {draft.stayMode === 'booked'
            ? row('stay', BedDouble, 'Your stay', 'Change stay', draft.stayName, [st('Already booked by you'), drive].filter(Boolean).join(' · '))
            : plan.stay
              ? row('stay', BedDouble, 'Your stay', 'Change stay', cleanServiceTitle(plan.stay.title), [priceOf(plan.stay.priceCents) !== null ? `${plan.money(plan.nightly(plan.stay))} ${st('per night')}` : st('Price on request'), drive].filter(Boolean).join(' · '))
              : row('stay', kind.Icon, 'Your stay', 'Change stay', draft.stayKind ? st(kind.label) : st('We choose it for you'), st('We confirm your riad or hotel with our local partner before you pay.'))}
          {row(
            'transport',
            RIDES[draft.transportMode].Icon,
            'Transport',
            'Change transport',
            plan.car ? cleanServiceTitle(plan.car.title) : st(RIDES[draft.transportMode].label),
            plan.car ? [plan.car.terms?.name, plan.money(plan.carPrice(plan.car).total)].filter(Boolean).join(' · ') : draft.transportMode === 'rental' ? st('We choose the car for you') : st(RIDES[draft.transportMode].hint),
          )}
          {row(
            'interests',
            Sparkles,
            'Interests',
            'Change interests',
            draft.interests.length ? draft.interests.map((one) => st(INTEREST_INFO[one].label)).join(', ') : st('We choose activities for you'),
            `${st(PACE_INFO[draft.pace].label)} · ${st(PACE_INFO[draft.pace].hint)}`,
          )}
          {row('level', LEVEL_INFO[draft.level].Icon, 'Comfort & budget', 'Change budget', st(LEVEL_LABEL[draft.level]), draft.budgetMode === 'set' ? st('Budget of {amount}', { amount: plan.money(plan.budgetCents) }) : st('Calculated from your level'))}
          {plan.account && row('details', UserRound, 'We send it to', 'Change contact', draft.name, contact)}
        </ul>
      </div>
      <FarNote />
      <p className="pl-hint pl-hint--check">
        <Check size={16} aria-hidden="true" />
        {st('Nothing to pay now. Each partner confirms their part on WhatsApp.')}
      </p>
    </>
  )
}

const VIEWS: Record<StepId, () => ReactNode> = {
  arrival: ArrivalStep,
  city: CityStep,
  guests: GuestsStep,
  stay: StayStep,
  transport: TransportStep,
  interests: InterestsStep,
  level: LevelStep,
  details: DetailsStep,
  review: ReviewStep,
}

export function StepView({ step }: { step: StepId }) {
  const View = VIEWS[step]
  return <View />
}

/** The city in a few lines, over the step it was opened from. */
/** A city on the page that tells about it: its own photo, and what open sources say. */
export function citySubject(city: Destination, locale: ReturnType<typeof useLanguage>['locale'], st: ReturnType<typeof useSt>): PlaceSubject {
  return { kind: 'city', title: placeName(city.name, locale), query: city.name, lat: city.lat, lon: city.lon, type: placeTagline(city.tagline, locale), text: city.description, imageUrl: city.image, facts: city.comingSoon ? [st('Coming soon')] : undefined }
}

const priceOf = (v: unknown): number | null => (typeof v === 'number' && v > 0 ? v : null)
