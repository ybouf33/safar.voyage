'use client'

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import {
  Baby,
  BedDouble,
  Building2,
  CalendarDays,
  Car,
  CarFront,
  Check,
  ChevronLeft,
  ChevronRight,
  Crown,
  Footprints,
  Fuel,
  Gem,
  Home,
  Images,
  Info,
  Leaf,
  MapPin,
  PencilLine,
  Plane,
  PlaneLanding,
  Search,
  Settings2,
  Sparkles,
  Store,
  Tag,
  TriangleAlert,
  Wallet,
  X,
  UserRound,
  UsersRound,
  type LucideIcon,
} from 'lucide-react'
import { AIRPORTS, INTERESTS, LEVELS, PACES, addDaysIso, airportsForCity, arrivalTimeOf, cleanServiceTitle, distanceKm, type Level, type Pace, type ServiceDto, type StayKind, type TransportMode } from '@safar/shared'
import { FUEL, GEARBOX } from '@/components/modules/labels'
import { Terms } from '@/components/modules/terms'
import { moduleSay } from '@/lib/module-words'
import { cn } from '@/lib/utils'
import type { Destination } from '../destinations-data'
import { placeName, placeTagline } from '../home/names'
import { ANY_ICON, INTEREST_ICON_BY_NAME, INTEREST_INFO } from '../interests'
import { useLanguage } from '../language'
import { useSt } from '../start-i18n'
import { cleanText } from '../trip/model'
import { BUDGET_RANGE, MAX_PEOPLE, resizeAges, type StepId } from './model'
import { PlanDays } from './plan-days'
import { CardRow, Deck, Opt, Problem, Segmented, Stepper, Tick } from './parts'
import { PhoneInput } from './phone'
import type { PlaceSubject } from './place-page'
import { focusSearch, PlaceSearch } from './search'
import { useStage } from './stage'
import { Pop } from './pop'
import { FlightNumberEntry } from './flight-lookup'
import { stayPhotos, type StayReason, type StaySuggestion } from './stay-suggestions'
import { usePlan } from './use-planner'
import { shortAddress } from './address'
import { DepartureTime, HINTS, LandingTime, useCarsAvailable, useDay, useDrive, useNights, useParty, usePeople, useSleeps, useStaysCount } from './when'

/** A line to type in, dressed as the date and time buttons it stands with. */
function Line({ Icon, label, problem, field, ...input }: { Icon: LucideIcon; label: string; problem?: string | null; field: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId()
  return (
    <>
      <label className="pl-date pl-line" htmlFor={id} data-bad={problem ? true : undefined}>
        <Icon size={20} aria-hidden="true" />
        <span>
          <small>{label}</small>
          <input id={id} data-field={field} autoComplete="off" aria-invalid={problem ? true : undefined} {...input} />
        </span>
      </label>
      <Problem>{problem ?? null}</Problem>
    </>
  )
}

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
  const dates = (
    <button type="button" className="pl-date" data-field="date" aria-haspopup="dialog" aria-expanded={plan.layer === 'calendar'} data-bad={dateProblem ? true : undefined} data-empty={!draft.startDate || undefined} onClick={() => plan.openLayer('calendar')}>
      <CalendarDays size={20} aria-hidden="true" />
      <span>
        <small>{st('Arrival & departure')}</small>
        <b>{draft.startDate ? `${day(draft.startDate)} → ${day(addDaysIso(draft.startDate, draft.nights))}` : st('Choose your dates')}</b>
      </span>
    </button>
  )
  return (
    <>
      <Segmented
        label={st('Flight details')}
        value={draft.flightEntry}
        options={[
          { value: 'manual', label: st('Enter manually') },
          { value: 'number', label: st('Use flight number') },
        ]}
        onChange={(flightEntry) => plan.set({ flightEntry })}
      />
      {draft.flightEntry === 'number' ? (
        /* No date asked here: it comes with the flight, from its number. */
        <FlightNumberEntry />
      ) : (
        <>
      {mode === 'side' ? <PlaceSearch step="arrival">{list}</PlaceSearch> : list}
      <Problem>{airportProblem && st(airportProblem)}</Problem>
      <div className="pl-when pl-when--one">{dates}</div>
      <Problem>{dateProblem && st(dateProblem)}</Problem>
      <button type="button" className="pl-add-time" onClick={() => plan.openLayer('clock')}>
        <PlaneLanding size={17} aria-hidden="true" />
        <span>{plan.clockChosen ? `${st('Arrival time')} · ${draft.clock}` : st('Add arrival time (optional)')}</span>
      </button>
      <LandingTime
        hideField
        label="Arrival time"
        value={draft.clock}
        city={plan.airport}
        date={draft.startDate}
        onChange={(clock) => {
          plan.set({ clock })
          plan.chooseClock()
        }}
        layerOpen={plan.layer === 'clock'}
        onLayerOpen={() => plan.openLayer('clock')}
        onLayerClose={() => {
          plan.chooseClock()
          plan.closeLayer()
        }}
      />
      <DepartureTime
        hideField
        value={draft.leaveClock}
        city={plan.airport}
        date={draft.startDate ? addDaysIso(draft.startDate, draft.nights) : null}
        onChange={(leaveClock) => plan.set({ leaveClock })}
        layerOpen={plan.layer === 'leave'}
        onLayerOpen={() => plan.openLayer('leave')}
        onLayerClose={plan.closeLayer}
      />
        </>
      )}
    </>
  )
}

/* ---------- 2. City ---------- */

/** Landing far from the city is allowed; what it means is said before it can surprise anyone. */
function FarNote({ action, info }: { action?: boolean; info?: boolean }) {
  const plan = usePlan()
  const st = useSt()
  const { locale } = useLanguage()
  if (!plan.far || !plan.airport || !plan.city) return null
  // on the programme the same note is read in the info popup, not in the step
  if (info) return null
  const near = airportsForCity(plan.city.name, plan.city.lat, plan.city.lon).airports[0]!
  return (
    <div className="pl-note" role="status">
      <PlaneLanding size={18} aria-hidden="true" />
      <p>
        {st('You land in {from}, about {km} km from {city}. The journey between the two is not included in this itinerary.', {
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

/** One card for every destination. */
function CityCards() {
  const plan = usePlan()
  const st = useSt()
  const { length } = useDrive()
  const { locale } = useLanguage()
  const { showPlace } = useStage()
  const cities = [...plan.destinations].sort((a, b) => Number(Boolean(a.comingSoon)) - Number(Boolean(b.comingSoon)))
  const { airport } = plan
  return (
  <CardRow chosen={plan.draft.city} label={st('Destinations')} className="pl-cards--cities">
    {cities.map((one, i) => {
      const on = plan.cities.some((dest) => dest.key === one.key)
      const name = placeName(one.name, locale)
      const km = airport ? distanceKm(airport.lat, airport.lon, one.lat, one.lon) : null
      return (
        <div key={one.key} data-card-id={one.key} className="pl-city" data-on={on || undefined} data-soon={one.comingSoon || undefined}>
          <div className="pl-city-pick">
            {/* The picture and the name show where the city is; the chip under them makes the choice. */}
            <button
              type="button"
              className="pl-city-look"
              data-field={i === 0 ? 'city' : undefined}
              aria-label={on ? `${name}, ${st('Selected')}` : one.comingSoon ? `${name}, ${st('Coming soon')}` : name}
              onClick={() => plan.lookCity(one.key)}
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
            </button>
            {one.comingSoon ? (
              <span className="pl-city-go">{st('Coming soon')}</span>
            ) : on ? (
              <button type="button" className="pl-city-go" aria-label={st('Remove {city}', { city: name })} onClick={() => plan.pickCity(one.key)}><Check size={15} strokeWidth={2.8} aria-hidden="true" /> {st('Selected')}</button>
            ) : (
              <button type="button" className="pl-city-go" onClick={() => plan.pickCity(one.key)}>{st('Choose')}</button>
            )}
          </div>
          <button type="button" className="pl-round pl-city-about" aria-label={st('About {city}', { city: name })} onClick={(event) => showPlace(citySubject(one, locale, st), event.currentTarget.closest<HTMLElement>('.pl-city'))}>
            <Info size={17} aria-hidden="true" />
          </button>
        </div>
      )
    })}
  </CardRow>
  )
}

function CityStep() {
  const plan = usePlan()
  const st = useSt()
  const { mode, deck } = useStage()
  return (
    <>
      {/* The city cards are always there: the map and the cards both choose, from the first look. */}
      {plan.destinations.length === 0 ? (
        <p className="pl-empty">{st('No city is open yet. We open each one as soon as we can deliver a trip there.')}</p>
      ) : (
        <>
          {mode === 'side' ? <PlaceSearch step="city">{deck ? null : <CityCards />}</PlaceSearch> : null}
          {(deck || mode === 'sheet') && <Deck><CityCards /></Deck>}
        </>
      )}
      <Problem>{plan.problemFor('city') && st(plan.problemFor('city')!)}</Problem>
      <FarNote action info />
    </>
  )
}

/* ---------- 3. Travellers ---------- */

function GuestsStep() {
  const plan = usePlan()
  const st = useSt()
  const day = useDay()
  const nights = useNights()
  const { draft } = plan
  const agesProblem = plan.problemFor('ages')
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
        {/* Nights come from the calendar range picked in step 1; only guests are chosen here. */}
        <Stepper Icon={UserRound} label={st('Adults')} hint={st('13 and over')} value={draft.adults} min={1} max={MAX_PEOPLE - draft.children} onChange={(value) => plan.set({ adults: value })} />
        <Stepper Icon={Baby} label={st('Children')} hint={st('12 and under')} value={draft.children} min={0} max={MAX_PEOPLE - draft.adults} onChange={(value) => plan.set({ children: value, ages: resizeAges(draft.ages, value) })} />
      </div>
      {draft.children > 0 && (
        <div className="pl-ages" role="group" aria-label={st('Ages of the children')}>
          {draft.ages.map((age, i) => (
            <label key={i} className="pl-age" data-bad={(agesProblem && age === null) || undefined}>
              <small>{st('Child {n}', { n: i + 1 })}</small>
              <select data-field={i === Math.max(0, draft.ages.indexOf(null)) ? 'ages' : undefined} value={age ?? ''} onChange={(event) => plan.set({ ages: draft.ages.map((one, at) => (at === i ? Number(event.target.value) : one)) })}>
                <option value="" disabled>
                  {st('Age')}
                </option>
                {Array.from({ length: 13 }, (_, year) => (
                  <option key={year} value={year}>
                    {year === 0 ? st('Under 1') : year}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      )}
      <Problem>{agesProblem && st(agesProblem)}</Problem>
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

const kindLabelOf = (service: ServiceDto) => KINDS.find((row) => row.value === service.stayKind)?.label ?? 'Stay'

/** Best match / Riad / Hotel / Villa. Used on preferences and again inside the suggestions sheet. */
function StayKindChips({ inSheet = false }: { inSheet?: boolean }) {
  const plan = usePlan()
  const st = useSt()
  const row = useRef<HTMLDivElement>(null)
  return (
    <div ref={row} className="pl-kinds" role="group" aria-label={st('What do you prefer?')}>
      {KINDS.map(({ value, label, Icon }) => {
        const none = value !== null && plan.services !== null && !plan.allStays.some((one) => one.stayKind === value)
        return (
          <Opt
            key={label}
            on={plan.draft.stayKind === value}
            disabled={none}
            className="pl-kind"
            onPick={() => {
              plan.pickKind(value)
              // Re-ranked in place: show the new best fits from the top of the sheet.
              if (inSheet) row.current?.closest('.pl-scroll')?.scrollTo({ top: 0, behavior: 'smooth' })
            }}
          >
            <Icon size={16} aria-hidden="true" />
            <span>{st(label)}</span>
          </Opt>
        )
      })}
    </div>
  )
}

function reasonText(reason: StayReason, plan: ReturnType<typeof usePlan>, st: ReturnType<typeof useSt>, length: (km: number) => string, sleeps: (n: number) => string): string {
  switch (reason.key) {
    case 'kind':
      return st('{kind} — your preference', { kind: st(KINDS.find((row) => row.value === reason.kind)?.label ?? 'Stay') })
    case 'level':
      return st('Matches your {level} level', { level: st(LEVEL_LABEL[reason.level]) })
    case 'budget-share':
      return st('Stay total is {percent}% of your budget', { percent: reason.percent })
    case 'budget-over':
      return st('Stay alone is {amount} over your budget', { amount: plan.money(reason.overCents) })
    case 'capacity':
      return sleeps(reason.capacity)
    case 'distance':
      return st('About {distance} from the airport', { distance: length(reason.km) })
    case 'lowest-price':
      return st('Lowest price for your dates')
    case 'interests':
      return st('Matches your interests')
  }
}

const LEVEL_ICON: Record<Level, LucideIcon> = { essential: Leaf, comfort: Gem, vip: Crown }

/** One compact icon chip per reason, all on a single line; the full wording stays as its label. */
function reasonChip(reason: StayReason, plan: ReturnType<typeof usePlan>, st: ReturnType<typeof useSt>, length: (km: number) => string, sleeps: (n: number) => string): { Icon: LucideIcon; short: string; full: string } {
  const full = reasonText(reason, plan, st, length, sleeps)
  switch (reason.key) {
    case 'kind':
      return { Icon: KIND_ICON[reason.kind], short: st(KINDS.find((row) => row.value === reason.kind)?.label ?? 'Stay'), full }
    case 'level':
      return { Icon: LEVEL_ICON[reason.level], short: st('{level} level', { level: st(LEVEL_LABEL[reason.level]) }), full }
    case 'budget-share':
      return { Icon: Wallet, short: `${reason.percent}%`, full }
    case 'budget-over':
      return { Icon: TriangleAlert, short: `+${plan.money(reason.overCents)}`, full }
    case 'capacity':
      return { Icon: UsersRound, short: String(reason.capacity), full }
    case 'distance':
      return { Icon: MapPin, short: length(reason.km), full }
    case 'lowest-price':
      return { Icon: Tag, short: st('Lowest price'), full }
    case 'interests':
      return { Icon: Sparkles, short: String(reason.count), full }
  }
}

/** The first real photo, or a branded placeholder when the partner has not added one yet. */
function StayPhoto({ service, className }: { service: ServiceDto; className?: string }) {
  const [broken, setBroken] = useState(false)
  const photo = stayPhotos(service)[0]
  const Icon = service.stayKind ? KIND_ICON[service.stayKind] : BedDouble
  return (
    <span className={cn('pl-stay-photo', className)} data-empty={!photo || broken || undefined}>
      {photo && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element -- partner photos keep their own size and host
        <img src={photo} alt="" loading="lazy" draggable={false} onError={() => setBroken(true)} />
      ) : (
        <span className="pl-stay-placeholder" aria-hidden="true">
          <Icon size={30} strokeWidth={1.5} />
          <small>safar</small>
        </span>
      )}
    </span>
  )
}

function StayPreferenceSummary() {
  const plan = usePlan()
  const st = useSt()
  const nights = useNights()
  const people = usePeople()
  const { draft } = plan
  const kind = KINDS.find((row) => row.value === draft.stayKind)?.label ?? 'Best match'
  const basis = draft.budgetMode === 'set' ? st('Total budget {amount}', { amount: plan.money(plan.budgetCents) }) : st('{level} level', { level: st(LEVEL_LABEL[draft.level]) })
  return (
    <div className="pl-stay-pref">
      <div className="pl-stay-pref-chips" aria-label={st('Your choices so far')}>
        {[plan.cityName, nights(draft.nights), people(plan.people), basis, st(kind)].filter(Boolean).map((one) => (
          <span key={one}>{one}</span>
        ))}
      </div>
      <p>
        {plan.services === null
          ? st('Loading stays…')
          : draft.budgetMode === 'set'
            ? st('Tap Continue to see stays ranked by city, dates, group, budget and distance from the airport.')
            : st('Tap Continue to see stays ranked by city, dates, group, comfort level and distance from the airport.')}
      </p>
    </div>
  )
}

function StayChosenSummary({ suggestion }: { suggestion: StaySuggestion }) {
  const plan = usePlan()
  const st = useSt()
  const nights = useNights()
  const { service } = suggestion
  return (
    <button type="button" className="pl-stay-chosen" onClick={() => plan.openStayDetail(service.id)} aria-label={st('View photos and details for {title}', { title: cleanServiceTitle(service.title) })}>
      <StayPhoto key={service.id} service={service} />
      <span className="pl-stay-chosen-text">
        <small>
          <Check size={13} strokeWidth={3} aria-hidden="true" /> {st('Selected')}
        </small>
        <b dir="auto">{cleanServiceTitle(service.title)}</b>
        <span>
          {suggestion.totalCents !== null
            ? st('{price} for {nights}', { price: plan.money(suggestion.totalCents), nights: nights(plan.draft.nights) })
            : st('Price on request')}
        </span>
      </span>
      <ChevronRight size={19} className="pl-flip" aria-hidden="true" />
    </button>
  )
}

function StaySuggestionCard({ suggestion, index }: { suggestion: StaySuggestion; index: number }) {
  const plan = usePlan()
  const st = useSt()
  const nights = useNights()
  const sleeps = useSleeps()
  const { length } = useDrive()
  const { service } = suggestion
  const on = service.id === plan.draft.stayId
  const title = cleanServiceTitle(service.title)
  const area = /[\p{L}]/u.test(service.location ?? '') ? service.location! : plan.cityName
  const meta = [st(kindLabelOf(service)), service.level && st(LEVEL_LABEL[service.level]), area].filter(Boolean).join(' · ')
  const preferredReasons = suggestion.reasons.filter((one) => one.key !== 'capacity' && one.key !== 'distance')
  const reasons = [...preferredReasons, ...suggestion.reasons.filter((one) => one.key === 'capacity' || one.key === 'distance')].slice(0, 2)
  const look = !on && (plan.peek === service.id || plan.focus === service.id)
  return (
    <article
      className="pl-suggest"
      data-on={on || undefined}
      data-look={look || undefined}
      onMouseEnter={() => plan.setPeek(service.id)}
      onMouseLeave={() => plan.peek === service.id && plan.setPeek(null)}
      onFocus={() => plan.setPeek(service.id)}
    >
      <button
        type="button"
        className="pl-suggest-main"
        aria-label={st('View photos and details for {title}', { title })}
        onClick={() => plan.openStayDetail(service.id)}
      >
        <span className="pl-suggest-photo-wrap">
          <StayPhoto key={service.id} service={service} />
          <span className="pl-suggest-badges">
            {index === 0 && (
              <span className="pl-suggest-badge" data-best>
                <Sparkles size={12} aria-hidden="true" /> {st('Best match')}
              </span>
            )}
            {on && (
              <span className="pl-suggest-badge" data-on>
                <Check size={12} strokeWidth={3} aria-hidden="true" /> {st('Selected')}
              </span>
            )}
          </span>
          {stayPhotos(service).length > 1 && (
            <span className="pl-suggest-photo-count" dir="ltr">
              <Images size={12} aria-hidden="true" /> {stayPhotos(service).length}
            </span>
          )}
        </span>
        <span className="pl-suggest-body">
          <strong dir="auto">{title}</strong>
          <small dir="auto">{meta}</small>
          <span className="pl-suggest-facts">
            {suggestion.capacity !== null && (
              <span>
<UsersRound size={13} aria-hidden="true" /> {suggestion.capacity}
              </span>
            )}
            {suggestion.distanceKm !== null && (
              <span>
<MapPin size={13} aria-hidden="true" /> {length(suggestion.distanceKm)}
              </span>
            )}
          </span>
          {reasons.length > 0 && (
            <span className="pl-suggest-reasons">
              {reasons.map((reason) => {
                const chip = reasonChip(reason, plan, st, length, sleeps)
                return (
                  <span key={reason.key} title={chip.full} aria-label={chip.full}>
                    <chip.Icon size={13} aria-hidden="true" /> {chip.short}
                  </span>
                )
              })}
            </span>
          )}
          {suggestion.needsMoreNights && (
            <span className="pl-suggest-warning">
              <TriangleAlert size={13} aria-hidden="true" /> {st('Minimum stay: {nights}', { nights: nights(service.minNights) })}
            </span>
          )}
          <span className="pl-suggest-price">
            {suggestion.nightlyCents !== null && suggestion.totalCents !== null ? (
              <>
                <b>{plan.money(suggestion.nightlyCents)}</b>
                <small>{st('per night')}</small>
                <span>{st('{price} for {nights}', { price: plan.money(suggestion.totalCents), nights: nights(plan.draft.nights) })}</span>
              </>
            ) : (
              <b>{st('Price on request')}</b>
            )}
          </span>
        </span>
      </button>
      <button
        type="button"
        className="pl-suggest-choose"
        data-on={on || undefined}
        aria-pressed={on}
        aria-label={on ? `${st('Selected')}: ${title}` : st('Choose {title}', { title })}
        onClick={() => !on && plan.chooseStay(service.id)}
      >
        {on ? (
          <>
            <Check size={16} strokeWidth={3} aria-hidden="true" /> {st('Selected')}
          </>
        ) : (
          st('Choose')
        )}
      </button>
    </article>
  )
}

function StayEscape() {
  const plan = usePlan()
  const st = useSt()
  return (
    <div className="pl-suggest-escape">
      <Sparkles size={20} aria-hidden="true" />
      <span>
        <b>{st('Let us choose the best fit for you')}</b>
        <small>{st('No preference? Tap Continue and we will choose the one that fits your group and budget.')}</small>
      </span>
      <button type="button" onClick={plan.letSafarChooseStay}>
        {st('Choose for me')}
      </button>
    </div>
  )
}

function StaySuggestions() {
  const plan = usePlan()
  const st = useSt()
  const nights = useNights()
  const people = usePeople()
  const staysCount = useStaysCount()
  const [shown, setShown] = useState(8)
  const suggestions = plan.staySuggestions
  const chosenIndex = suggestions.findIndex((one) => one.service.id === plan.draft.stayId)
  const visibleCount = Math.max(shown, chosenIndex + 1)
  const visible = suggestions.slice(0, visibleCount)
  const kind = KINDS.find((row) => row.value === plan.draft.stayKind)?.label
  const exactKind = plan.draft.stayKind === null || suggestions.some((one) => one.service.stayKind === plan.draft.stayKind)
  const firstOther = plan.draft.stayKind === null ? -1 : visible.findIndex((one) => one.service.stayKind !== plan.draft.stayKind)
  useEffect(() => {
    setShown(8)
  }, [plan.draft.stayKind, plan.draft.city, plan.draft.nights, plan.people, plan.draft.budgetMode, plan.draft.budget, plan.draft.level])
  const basis =
    plan.draft.budgetMode === 'set'
      ? st('Total budget {amount}', { amount: plan.money(plan.budgetCents) })
      : st('{level} level', { level: st(LEVEL_LABEL[plan.draft.level]) })

  return (
    <div className="pl-suggestions">
      <div className="pl-suggest-head">
        <p>{plan.services === null ? st('Loading stays…') : staysCount(suggestions.length)}</p>
        <div className="pl-stay-pref-chips" aria-label={st('Your choices so far')}>
          {[plan.cityName, nights(plan.draft.nights), people(plan.people), basis].filter(Boolean).map((one) => (
            <span key={one}>{one}</span>
          ))}
        </div>
      </div>
      <div className="pl-suggest-categories">
        <StayKindChips inSheet />
      </div>
      {plan.stayPrompt && (
        <div className="pl-stay-prompt" role="alert">
          <TriangleAlert size={17} aria-hidden="true" />
          <span>{st('Choose a stay, or let us pick the best fit for you.')}</span>
          <button type="button" onClick={plan.letSafarChooseStay}>
            {st('Choose for me')}
          </button>
        </div>
      )}
      {plan.services === null ? (
        <div className="pl-suggest-list" aria-hidden="true">
          {[0, 1, 2].map((one) => (
            <span key={one} className="pl-suggest-bone" />
          ))}
        </div>
      ) : suggestions.length === 0 ? (
        <p className="pl-empty">
          {plan.allStays.length === 0
            ? st('No stays in {city} yet: we open each city as our partners join.', { city: plan.cityName })
            : st('No stay fits your dates and group yet. Let us choose for you, or go back and change your trip.')}
        </p>
      ) : (
        <>
          {!exactKind && kind && <p className="pl-hint">{st('No {kind} fits yet, so these are the closest alternatives.', { kind: st(kind) })}</p>}
          <div className="pl-suggest-list" role="list" aria-label={st('Stay suggestions')}>
            {visible.map((suggestion, index) => (
              <div key={suggestion.service.id} role="listitem" className="pl-suggest-item">
                {index === firstOther && exactKind && <h3 className="pl-suggest-divider">{st('Other stays that fit')}</h3>}
                <StaySuggestionCard suggestion={suggestion} index={index} />
              </div>
            ))}
          </div>
          {visibleCount < suggestions.length && (
            <button type="button" className="pl-suggest-more" onClick={() => setShown((now) => now + 8)}>
              {st('Show more stays')}
            </button>
          )}
        </>
      )}
      <StayEscape />
    </div>
  )
}

function StayGallery({ service }: { service: ServiceDto }) {
  const st = useSt()
  const { dir } = useLanguage()
  const track = useRef<HTMLDivElement>(null)
  const [broken, setBroken] = useState<ReadonlySet<string>>(() => new Set())
  const [index, setIndex] = useState(0)
  const photos = useMemo(() => stayPhotos(service).filter((one) => !broken.has(one)), [service, broken])
  const Icon = service.stayKind ? KIND_ICON[service.stayKind] : BedDouble

  useEffect(() => {
    if (index >= photos.length) setIndex(Math.max(0, photos.length - 1))
  }, [index, photos.length])

  const go = (next: number) => {
    const node = track.current
    if (!node || photos.length === 0) return
    const at = Math.min(photos.length - 1, Math.max(0, next))
    setIndex(at)
    node.scrollTo({ left: (dir === 'rtl' ? -1 : 1) * at * node.clientWidth, behavior: 'smooth' })
  }

  if (photos.length === 0) {
    return (
      <div className="pl-gallery pl-gallery--empty">
        <span className="pl-stay-placeholder" aria-hidden="true">
          <Icon size={42} strokeWidth={1.4} />
          <small>safar</small>
        </span>
        <p>{st('No photos from this partner yet.')}</p>
      </div>
    )
  }

  return (
    <div className="pl-gallery">
      <div
        ref={track}
        className="pl-gallery-track"
        aria-label={st('Photos')}
        onScroll={(event) => {
          const node = event.currentTarget
          if (node.clientWidth > 0) setIndex(Math.min(photos.length - 1, Math.max(0, Math.round(Math.abs(node.scrollLeft) / node.clientWidth))))
        }}
      >
        {photos.map((photo, at) => (
          <figure key={photo} className="pl-gallery-slide">
            {/* eslint-disable-next-line @next/next/no-img-element -- partner photos keep their own size and host */}
            <img
              src={photo}
              alt={st('Photo {n} of {total}', { n: at + 1, total: photos.length })}
              loading={at === 0 ? 'eager' : 'lazy'}
              draggable={false}
              onError={() => setBroken((now) => new Set(now).add(photo))}
            />
          </figure>
        ))}
      </div>
      {photos.length > 1 && (
        <>
          <span className="pl-gallery-count" dir="ltr" aria-live="polite">
            {index + 1} / {photos.length}
          </span>
          <button type="button" className="pl-gallery-key" data-way="-1" aria-label={st('Previous photo')} disabled={index === 0} onClick={() => go(index - 1)}>
            <ChevronLeft size={20} className="pl-flip" aria-hidden="true" />
          </button>
          <button type="button" className="pl-gallery-key" data-way="1" aria-label={st('Next photo')} disabled={index === photos.length - 1} onClick={() => go(index + 1)}>
            <ChevronRight size={20} className="pl-flip" aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  )
}

function StayDetail() {
  const plan = usePlan()
  const st = useSt()
  const nights = useNights()
  const sleeps = useSleeps()
  const party = useParty()
  const { length } = useDrive()
  const suggestion = plan.stayDetail
  const service = suggestion?.service
  const on = Boolean(service && service.id === plan.draft.stayId)
  const title = service ? cleanServiceTitle(service.title) : st('Your stay')
  const description = cleanText(service?.description)
  const address = service?.terms?.address?.trim()
  const area = service && /[\p{L}]/u.test(service.location ?? '') ? service.location! : plan.cityName
  const facts = service
    ? ([
        [st('Type'), st(kindLabelOf(service))],
        service.level && [st('Level'), st(LEVEL_LABEL[service.level])],
        suggestion?.capacity !== null && suggestion?.capacity !== undefined && [sleeps(suggestion.capacity), party(plan.draft.adults, plan.draft.children)],
        service.details?.rooms && [st('Rooms'), String(service.details.rooms)],
        service.details?.baths && [st('Bathrooms'), String(service.details.baths)],
        service.details?.areaM2 && [st('Size'), `${service.details.areaM2} m²`],
        service.minNights > 1 && [st('Minimum nights'), nights(service.minNights)],
        suggestion?.distanceKm !== null && suggestion?.distanceKm !== undefined && [st('From the airport'), length(suggestion.distanceKm)],
      ].filter(Boolean) as [string, string][])
    : []
  const choose = () => {
    if (!service) return
    if (!on) plan.chooseStay(service.id)
    plan.closeLayer()
  }

  return (
    <Pop
      full
      tall
      open={plan.layer === 'stay' && Boolean(suggestion && service)}
      title={title}
      onClose={plan.closeLayer}
      foot={
        service && suggestion ? (
          <div className="pl-stay-detail-foot">
            <p className="pl-sum">
              <small>{suggestion.totalCents !== null ? st('{price} for {nights}', { price: plan.money(suggestion.totalCents), nights: nights(plan.draft.nights) }) : st('Price on request')}</small>
              {suggestion.nightlyCents !== null && <b>{plan.money(suggestion.nightlyCents)} <small>{st('per night')}</small></b>}
            </p>
            <button type="button" className="pl-cta" onClick={choose}>
              <span>{on ? st('Selected') : st('Choose this stay')}</span>
              <i aria-hidden="true">
                <Check size={18} />
              </i>
            </button>
          </div>
        ) : undefined
      }
    >
      {service && suggestion && (
        <div className="pl-stay-detail">
          <StayGallery key={service.id} service={service} />
          <div className="pl-stay-detail-head">
            <div className="pl-suggest-badges pl-suggest-badges--static">
              {plan.staySuggestions[0]?.service.id === service.id && (
                <span className="pl-suggest-badge" data-best>
                  <Sparkles size={12} aria-hidden="true" /> {st('Best match')}
                </span>
              )}
              {on && (
                <span className="pl-suggest-badge" data-on>
                  <Check size={12} strokeWidth={3} aria-hidden="true" /> {st('Selected')}
                </span>
              )}
            </div>
            <p dir="auto">
              {[st(kindLabelOf(service)), service.level && st(LEVEL_LABEL[service.level]), area].filter(Boolean).join(' · ')}
            </p>
            {address && address !== area && <small dir="auto">{address}</small>}
            {service.terms?.name && cleanServiceTitle(service.terms.name) !== title && <small dir="auto">{cleanServiceTitle(service.terms.name)}</small>}
          </div>

          {suggestion.reasons.length > 0 && (
            <section className="pl-stay-why">
              <h3>{st('Why this fits')}</h3>
              <ul>
                {suggestion.reasons.slice(0, 4).map((reason) => (
                  <li key={reason.key}>
                    <Check size={15} strokeWidth={3} aria-hidden="true" /> {reasonText(reason, plan, st, length, sleeps)}
                  </li>
                ))}
              </ul>
              {suggestion.needsMoreNights && (
                <p className="pl-suggest-warning">
                  <TriangleAlert size={14} aria-hidden="true" /> {st('Minimum stay: {nights}', { nights: nights(service.minNights) })}
                </p>
              )}
            </section>
          )}

          <section className="pl-stay-price">
            <h3>{st('Total price for your stay')}</h3>
            {suggestion.nightlyCents !== null && suggestion.totalCents !== null ? (
              <dl>
                <div>
                  <dt>{st('Average per night')}</dt>
                  <dd>{plan.money(suggestion.nightlyCents)}</dd>
                </div>
                <div>
                  <dt>{nights(plan.draft.nights)}</dt>
                  <dd>{plan.money(suggestion.totalCents)}</dd>
                </div>
                <div>
                  <dt>{st('Travellers')}</dt>
                  <dd>{party(plan.draft.adults, plan.draft.children)}</dd>
                </div>
                {plan.draft.budgetMode === 'set' && suggestion.budgetPercent !== null && (
                  <div>
                    <dt>{st('Your budget')}</dt>
                    <dd>
                      {suggestion.totalCents > plan.budgetCents
                        ? st('Stay alone is {amount} over your budget', { amount: plan.money(suggestion.totalCents - plan.budgetCents) })
                        : st('Stay total is {percent}% of your budget', { percent: suggestion.budgetPercent })}
                    </dd>
                  </div>
                )}
              </dl>
            ) : (
              <p>{st('Price on request')}</p>
            )}
            {(service.details?.weekendCents || service.details?.highCents || service.details?.nightPrices) && <small>{st('Weekend and season prices are included in the total.')}</small>}
          </section>

          {facts.length > 0 && (
            <dl className="pl-stay-facts">
              {facts.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd dir="auto">{value}</dd>
                </div>
              ))}
            </dl>
          )}

          {on ? (
            <DriveLine />
          ) : (
            suggestion.distanceKm !== null && (
              <p className="pl-way">
                <Car size={17} aria-hidden="true" />
                <span>
                  <b>{st('About {distance} from the airport', { distance: length(suggestion.distanceKm) })}</b>
                </span>
              </p>
            )
          )}

          {description && (
            <section className="pl-stay-about">
              <h3>{st('About this stay')}</h3>
              <p dir="auto">{description}</p>
            </section>
          )}

          <Conditions of={service} hidePhotos />
        </div>
      )}
    </Pop>
  )
}

/** Preferences first; Continue then shows stays ranked from everything chosen before. */
function StayStep() {
  const plan = usePlan()
  const st = useSt()
  const { mode } = useStage()
  const { draft } = plan
  const problem = plan.problemFor('stay')
  const chosenSuggestion = plan.staySuggestions.find((one) => one.service.id === draft.stayId)
  const openSearch = () => {
    // Inside the tap, so the phone brings its keyboard up without a second touch.
    plan.openLayer('search')
    window.setTimeout(focusSearch, 30)
  }
  return (
    <>
      {plan.stayView === 'preferences' && (
        <Segmented
          label={st('Your stay')}
          value={draft.stayMode}
          options={[
            { value: 'recommend', label: st('Recommend for me') },
            { value: 'booked', label: st('Already booked') },
          ]}
          onChange={(stayMode) => {
            // Whatever the search is doing, a tap on either side switches: drop its focus first.
            ;(document.activeElement as HTMLElement | null)?.blur?.()
            plan.closeLayer()
            plan.pickStayMode(stayMode)
            if (stayMode === 'booked' && !draft.stayName && mode === 'sheet') openSearch()
          }}
        />
      )}
      {draft.stayMode === 'recommend' ? (
        plan.stayView === 'suggestions' ? (
          <StaySuggestions />
        ) : (
          <>
            <StayKindChips />
            <StayPreferenceSummary />
            {chosenSuggestion && <StayChosenSummary suggestion={chosenSuggestion} />}
            {plan.stay && <DriveLine />}
          </>
        )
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
        </>
      )}
      <StayDetail />
    </>
  )
}

/** What the partner asks for, before anything is booked: hours, documents, rules. */
function Conditions({ of, hidePhotos = false }: { of: ServiceDto; hidePhotos?: boolean }) {
  const plan = usePlan()
  const { locale } = useLanguage()
  const say = moduleSay(locale)
  const terms = of.terms ?? (of.details ? { name: cleanServiceTitle(of.title), kind: of.stayKind } : null)
  return (
    <div className="pl-terms">
      <Terms terms={terms} offer={of.details} type={of.type} say={say} money={plan.exact} title={say('Before you confirm')} hidePhotos={hidePhotos} />
    </div>
  )
}

/* ---------- 5. Transport ---------- */

const RIDES: Record<TransportMode, { label: string; hint: string; Icon: LucideIcon }> = {
  driver: { label: 'Private driver', hint: 'Airport transfers and out-of-town days', Icon: Car },
  rental: { label: 'Rent a car', hint: 'You drive, from the first day to the last', Icon: CarFront },
  none: { label: 'No transport', hint: 'You get around on your own', Icon: Footprints },
}

/** The cars he can choose from: one agency or all of them, by level and gearbox. */
function useFleet() {
  const plan = usePlan()
  const { draft, agencies } = plan
  const [level, setLevel] = useState<Level | null>(null)
  const [automatic, setAutomatic] = useState(false)
  const agency = agencies.find((one) => one.id === draft.agencyId) ?? null
  const all = agency ? agency.fleet : agencies.flatMap((one) => one.fleet)
  // A filter that this agency cannot answer does not empty the list.
  const wanted = level !== null && all.some((one) => one.level === level) ? level : null
  const auto = automatic && all.some((one) => one.details!.car!.gearbox === 'automatic')
  const shown = all
    .filter((one) => (wanted === null || one.level === wanted) && (!auto || one.details!.car!.gearbox === 'automatic'))
    .sort((a, b) => Number(b.level === draft.level) - Number(a.level === draft.level) || a.priceCents - b.priceCents)
  return { agency, all, shown, level: wanted, setLevel, auto, setAutomatic }
}

function CarFilters({ fleet }: { fleet: ReturnType<typeof useFleet> }) {
  const plan = usePlan()
  const st = useSt()
  const { agencies } = plan
  return (
    <>
      {agencies.length > 1 && (
        <div className="pl-kinds" role="group" aria-label={st('Rental agencies')}>
          <Opt on={!fleet.agency} className="pl-kind" onPick={() => plan.set({ agencyId: null })}>
            <Store size={16} aria-hidden="true" />
            <span>{st('All agencies')}</span>
          </Opt>
          {agencies.map((one) => (
            <Opt key={one.id} on={fleet.agency?.id === one.id} className="pl-kind" onPick={() => plan.set({ agencyId: one.id })}>
              <span dir="auto">{cleanServiceTitle(one.terms?.name ?? '')}</span>
            </Opt>
          ))}
        </div>
      )}
      <div className="pl-kinds" role="group" aria-label={st('Level of service')}>
        {([null, ...LEVELS] as const).map((one) => (
          <Opt key={one ?? 'all'} on={fleet.level === one} disabled={one !== null && !fleet.all.some((row) => row.level === one)} className="pl-kind" onPick={() => fleet.setLevel(one)}>
            <span>{one === null ? st('All cars') : st(LEVEL_LABEL[one])}</span>
          </Opt>
        ))}
        <Opt on={fleet.auto} disabled={!fleet.all.some((row) => row.details!.car!.gearbox === 'automatic')} className="pl-kind" onPick={() => fleet.setAutomatic(!fleet.auto)}>
          <Settings2 size={16} aria-hidden="true" />
          <span>{st('Automatic gearbox')}</span>
        </Opt>
      </div>
    </>
  )
}

function TransportStep() {
  const plan = usePlan()
  const st = useSt()
  const carsAvailable = useCarsAvailable()
  const { mode: stage } = useStage()
  const fleet = useFleet()
  const { draft, cars, car, agencies } = plan
  const sheet = stage === 'sheet'
  const problem = plan.problemFor('driver')
  return (
    <>
      <div className="pl-levels" role="group" aria-label={st('How will you get around?')}>
        {(Object.keys(RIDES) as TransportMode[]).map((mode) => {
          const { label, hint, Icon } = RIDES[mode]
          return (
            <Opt
              key={mode}
              on={draft.transportMode === mode}
              className="pl-level"
              onPick={() => {
                plan.set({ transportMode: mode })
                // On a phone the catalogue opens at once: choosing a car is the next thing to do.
                if (mode === 'rental' && sheet && !car) plan.openLayer('cars')
              }}
            >
              <Icon size={24} aria-hidden="true" />
              <span>
                <strong>{st(label)}</strong>
                <small>{st(hint)}</small>
              </span>
            </Opt>
          )
        })}
      </div>
      {draft.transportMode === 'rental' && (
        <>
          {cars !== null && agencies.length === 0 ? (
            <p className="pl-hint">{st('No rental car is available in {city} for your dates and group. Continue with a private driver, or change your dates.', { city: plan.cityName })}</p>
          ) : (
            <>
              {car ? (
                <div className="pl-booked">
                  <i>
                    <CarFront size={20} aria-hidden="true" />
                  </i>
                  <span>
                    <b dir="auto">{cleanServiceTitle(car.title)}</b>
                    <small>{[car.terms && cleanServiceTitle(car.terms.name), st('{price} in total', { price: plan.money(plan.carPrice(car).total) })].filter(Boolean).join(' · ')}</small>
                  </span>
                  <button type="button" className="pl-round" aria-label={st(sheet ? 'Change car' : 'Remove')} onClick={() => (sheet ? plan.openLayer('cars') : plan.set({ carId: null }))}>
                    {sheet ? <PencilLine size={17} aria-hidden="true" /> : <X size={17} aria-hidden="true" />}
                  </button>
                </div>
              ) : (
                sheet && (
                  <button type="button" className="pl-date" data-empty aria-haspopup="dialog" onClick={() => plan.openLayer('cars')}>
                    <CarFront size={20} aria-hidden="true" />
                    <span>
                      <small>{cars === null ? st('Your car') : carsAvailable(cars.length)}</small>
                      <b>{st('Choose your car')}</b>
                    </span>
                  </button>
                )
              )}
              {!sheet && cars !== null && <CarFilters fleet={fleet} />}
              {cars !== null && <Line Icon={UserRound} label={st('Age of the main driver')} field="driver" inputMode="numeric" maxLength={2} placeholder="30" value={draft.driverAge} problem={problem && st(problem)} onChange={(event) => plan.set({ driverAge: event.target.value.replace(/\D/g, '') })} />}
              {!sheet && (
                <Deck key={cars === null ? 'wait' : 'cars'}>
                  {cars === null ? (
                    <CarBones />
                  ) : (
                    <CardRow chosen={draft.carId} label={st('Cars')} className="pl-cards--stays">
                      {fleet.shown.map((one) => (
                        <CarCard key={one.id} one={one} />
                      ))}
                    </CardRow>
                  )}
                </Deck>
              )}
              {car && <Conditions of={car} />}
            </>
          )}
        </>
      )}
      <Pop
        full
        open={sheet && plan.layer === 'cars'}
        title={st('Choose your car')}
        onClose={plan.closeLayer}
        foot={
          <>
            <p className="pl-sum">
              <small>{car ? cleanServiceTitle(car.title) : cars !== null && carsAvailable(fleet.shown.length)}</small>
              {car && <b>{plan.money(plan.carPrice(car).total)}</b>}
            </p>
            <button type="button" className="pl-cta pl-clock-done" onClick={plan.closeLayer}>
              <span>{st(car ? 'Done' : 'Choose for me')}</span>
              <i aria-hidden="true">
                <Check size={18} />
              </i>
            </button>
          </>
        }
      >
        {cars === null ? (
          <CarBones />
        ) : agencies.length === 0 ? (
          <p className="pl-empty">{st('No rental car is available in {city} for your dates and group. Continue with a private driver, or change your dates.', { city: plan.cityName })}</p>
        ) : (
          <>
            <CarFilters fleet={fleet} />
            <div className="pl-garage">
              {fleet.shown.map((one) => (
                <CarCard key={one.id} one={one} />
              ))}
            </div>
          </>
        )}
      </Pop>
    </>
  )
}

function CarBones() {
  return (
    <div className="pl-cards pl-cards--stays" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <span key={i} className="pl-bone" />
      ))}
    </div>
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
    <button type="button" data-card-id={one.id} className="pl-stay pl-car" data-on={on || undefined} aria-pressed={on} onClick={() => plan.set({ carId: on ? null : one.id })}>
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
        <b>{st('{price} a day', { price: plan.money(price.day) })}</b>
        <small>{st('{price} in total', { price: plan.money(price.total) })}</small>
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
  full: { label: 'Packed', hint: 'Up to 3 a day' },
}

function InterestsStep() {
  const plan = usePlan()
  const st = useSt()
  const { draft } = plan
  const problem = plan.problemFor('interests')
  // The admin's list when it has one; the code list stays as the fallback and the seed.
  const fromAdmin = plan.interestList.length > 0
  const list = fromAdmin
    ? plan.interestList.map((one) => ({ key: one.key, label: one.label, hint: one.hint, Icon: INTEREST_ICON_BY_NAME[one.icon] ?? ANY_ICON }))
    : INTERESTS.map((key) => ({ key: key as string, label: INTEREST_INFO[key].label, hint: INTEREST_INFO[key].hint, Icon: INTEREST_INFO[key].Icon }))
  const toggle = (interest: string) =>
    plan.set({ interests: draft.interests.includes(interest as (typeof INTERESTS)[number]) ? draft.interests.filter((one) => one !== interest) : [...draft.interests, interest as (typeof INTERESTS)[number]] })
  return (
    <>
      <div className="pl-loves" role="group" aria-label={st('Interests')}>
        {list.map(({ key: interest, label, hint, Icon }, i) => {
          const soon = plan.services !== null && !plan.covered.has(interest as (typeof INTERESTS)[number])
          const count = plan.activities.filter((one) => one.interests.includes(interest as (typeof INTERESTS)[number])).length
          return (
            <Opt
              key={interest}
              data-field={i === 0 ? 'interests' : undefined}
              on={draft.interests.includes(interest as (typeof INTERESTS)[number])}
              soon={soon}
              disabled={soon && !draft.interests.includes(interest as (typeof INTERESTS)[number])}
              className="pl-love"
              onPick={() => toggle(interest)}
            >
              <Icon size={21} aria-hidden="true" />
              <span>
                <strong>{fromAdmin ? label : st(label)}</strong>
                <small>{soon ? st('Coming soon') : fromAdmin ? hint : st(hint)}</small>
              </span>
              {count > 0 && <em aria-hidden="true">{count}</em>}
              <Tick />
            </Opt>
          )
        })}
      </div>
      <Problem>{problem && st(problem)}</Problem>
      {plan.outings.length > 0 ? (
        <div className="pl-kinds" role="group" aria-label={st('Added from the map')}>
          {plan.outings.map((one) => (
            <button key={one.id} type="button" className="pl-opt pl-kind" data-on aria-label={`${st('Remove')}: ${cleanServiceTitle(one.title)}`} onClick={() => plan.set({ outings: plan.outings.filter((other) => other.id !== one.id) })}>
              <span dir="auto">{cleanServiceTitle(one.title)}</span>
              <X size={14} aria-hidden="true" />
            </button>
          ))}
        </div>
      ) : (
        plan.activities.length > 0 && (
          <p className="pl-hint pl-hint--pick">
            <MapPin size={15} aria-hidden="true" />
            {st('Tap a pin on the map to add that outing to your trip.')}
          </p>
        )
      )}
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
  essential: { hint: 'Simple, clean stays at the best prices', Icon: Leaf },
  comfort: { hint: 'Quality riads and hotels, smooth transfers', Icon: Gem },
  vip: { hint: 'Luxury stays, private guide and driver', Icon: Crown },
}

function LevelStep() {
  const plan = usePlan()
  const st = useSt()
  const { draft } = plan
  const problem = plan.problemFor('budget')
  const amount = Number(draft.budget) || 0
  const share = Math.min(1, Math.max(0, (amount - BUDGET_RANGE.min) / (BUDGET_RANGE.max - BUDGET_RANGE.min)))
  // One stay in the catalogue prices every level the same: three identical prices are not
  // a choice, so say why instead of dressing the same number up three times.
  const levelPrices = LEVELS.map((level) => plan.estimates?.[level] ?? 0)
  const sameEveryLevel = levelPrices[0]! > 0 && levelPrices.every((price) => price === levelPrices[0])
  const setMode = draft.budgetMode === 'set'
  // Budget path context: what the total means for this group and stay, and how it
  // sits against what similar trips cost — without turning levels back into a choice.
  const people = Math.max(1, draft.adults + draft.children)
  const nights = Math.max(1, draft.nights)
  const typicalLow = levelPrices[0] ?? 0
  const typicalHigh = levelPrices[1] ?? 0
  const fit =
    plan.budgetCents <= 0
      ? null
      : typicalLow > 0 && plan.budgetCents < typicalLow
        ? st('That is tight for this trip — similar trips usually start around {amount}. We will adapt the itinerary to fit, with fewer paid activities.', { amount: plan.money(typicalLow) })
        : typicalHigh > 0 && plan.budgetCents >= typicalHigh
          ? st('That is a comfortable budget for this trip. We will build your itinerary within it.')
          : st('That works for this trip. We will build your itinerary within your budget.')
  return (
    <>
      <Segmented
        label={st('Budget')}
        value={draft.budgetMode}
        options={[
          { value: 'auto', label: st('Estimate for me') },
          { value: 'set', label: st('I have a budget') },
        ]}
        // One decision at a time: a budget replaces the level choice, so entering
        // that path resets the level to comfort — nothing hidden skews the plan.
        onChange={(budgetMode) => plan.set(budgetMode === 'set' ? { budgetMode, level: 'comfort' } : { budgetMode })}
      />
      <p className="pl-hint pl-budget-hint">
        {setMode
          ? st('Tell us your total budget for the whole trip. We build your itinerary within it.')
          : st('Choose how you like to travel. Prices are estimates from local partners.')}
      </p>
      {!setMode && (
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
                  <em data-wait={plan.pricing || undefined}>{sameEveryLevel ? '' : price > 0 ? plan.money(price) : plan.pricing ? '···' : ''}</em>
                </Opt>
              )
            })}
          </div>
          {sameEveryLevel && (
            <p className="pl-note">
              {st('For these dates the same partners are available at every level, so the estimate is {amount} whichever you pick. Your level still tells partners what to propose.', { amount: plan.money(levelPrices[0]!) })}
            </p>
          )}
        </>
      )}
      {setMode && (
        <div className="pl-budget">
          <label className="pl-budget-sum" dir="ltr">
            <span aria-hidden="true">€</span>
            <input
              data-field="budget"
              inputMode="numeric"
              autoComplete="off"
              maxLength={6}
              placeholder={st('e.g. 3000')}
              value={draft.budget}
              aria-label={st('Total budget (EUR)')}
              aria-invalid={problem ? true : undefined}
              style={{ width: `${Math.max(2, draft.budget.length || 4)}ch` }}
              onFocus={(event) => event.target.select()}
              onChange={(event) => plan.set({ budget: event.target.value.replace(/\D/g, '') })}
            />
          </label>
          <div className="pl-budget-chips" role="group" aria-label={st('Total budget (EUR)')}>
            {[500, 1000, 1500, 2500, 4000].map((quick) => (
              <button
                key={quick}
                type="button"
                className="pl-opt pl-budget-chip"
                data-on={amount === quick || undefined}
                aria-pressed={amount === quick}
                onClick={() => plan.set({ budget: String(quick) })}
              >
                {plan.money(quick * 100)}
              </button>
            ))}
          </div>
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
          {plan.budgetCents > 0 && (
            <p className="pl-budget-context">
              {st('About {perPerson} per person · {perNight} per night', {
                perPerson: plan.money(Math.round(plan.budgetCents / people)),
                perNight: plan.money(Math.round(plan.budgetCents / nights)),
              })}
            </p>
          )}
          {fit && <p className="pl-note pl-budget-fit">{fit}</p>}
          <Problem>{problem && st(problem)}</Problem>
        </div>
      )}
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
      {field('name', 'Full name', { type: 'text', autoComplete: 'name', maxLength: 120, placeholder: st('e.g. Sara El Amrani') })}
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
          describedBy={phoneProblem ? 'pl-whatsapp-problem' : undefined}
        />
        <Problem id="pl-whatsapp-problem">{phoneProblem && st(phoneProblem)}</Problem>
      </div>
      {field('email', 'Email (optional)', { type: 'email', inputMode: 'email', autoComplete: 'email', dir: 'ltr', maxLength: 160, placeholder: 'you@example.com' })}
      {/* The last thing before he leaves his number: what actually happens after he sends. */}
      <div className="pl-next">
        <b>{st('What happens next')}</b>
        <ul>
          <li>{st('We send your request to local partners for your dates and city.')}</li>
          <li>{st('Each partner replies with their price, and your itinerary shows who has confirmed.')}</li>
          <li>{st('You receive a WhatsApp message with your itinerary link. Most partners reply within 24 hours.')}</li>
          <li>{st('If a partner cannot do it, we suggest a replacement instead of leaving a gap.')}</li>
        </ul>
      </div>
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
            <b>{plan.citiesName || plan.cityName}</b>
            <i>{airport && placeName(airport.city, locale) !== plan.cityName ? placeName(airport.city, locale) : airport?.name}</i>
          </span>
          <button type="button" className="pl-round" aria-label={st('Change arrival')} onClick={() => plan.edit('arrival')}>
            <PencilLine size={17} aria-hidden="true" />
          </button>
        </div>
      </div>
      <PlanDays />
      <h3 className="pl-slip-head">{st('Check your choices')}</h3>
      <div className="pl-slip">
        <ul className="pl-slip-rows">
          {plan.destinations.filter((one) => !one.comingSoon).length > 1 && row('city', MapPin, 'City', 'Change city', plan.citiesName || plan.cityName)}
          {row('guests', UsersRound, 'Travellers', 'Change travellers', party(draft.adults, draft.children), draft.startDate && `${nights(draft.nights)} · ${st('Departure')}: ${day(leave)}${draft.leaveClock ? ` · \u2066${draft.leaveClock}\u2069` : ''}`)}
          {row('level', LEVEL_INFO[draft.level].Icon, 'Comfort & budget', 'Change budget', draft.budgetMode === 'set' ? st('I have a budget') : st(LEVEL_LABEL[draft.level]), draft.budgetMode === 'set' ? st('Total budget {amount}', { amount: plan.money(plan.budgetCents) }) : st('Estimated from your comfort level'))}
          {draft.stayMode === 'booked'
            ? row('stay', BedDouble, 'Your stay', 'Change stay', draft.stayName, [st('Already booked by you'), drive].filter(Boolean).join(' · '))
            : plan.stay
              ? row('stay', BedDouble, 'Your stay', 'Change stay', cleanServiceTitle(plan.stay.title), [priceOf(plan.stay.priceCents) !== null ? st('{price} per night', { price: plan.money(plan.nightly(plan.stay)) }) : st('Price on request'), drive].filter(Boolean).join(' · '))
              : row('stay', kind.Icon, 'Your stay', 'Change stay', draft.stayKind ? st(kind.label) : st('We will choose for you'), st('Our local partner confirms your riad or hotel before you pay anything.'))}
          {row(
            'transport',
            RIDES[draft.transportMode].Icon,
            'Transport',
            'Change transport',
            plan.car ? cleanServiceTitle(plan.car.title) : st(RIDES[draft.transportMode].label),
            plan.car ? [plan.car.terms?.name, plan.money(plan.carPrice(plan.car).total)].filter(Boolean).join(' · ') : draft.transportMode === 'rental' ? st('We will choose the car for you') : st(RIDES[draft.transportMode].hint),
          )}
          {row(
            'interests',
            Sparkles,
            'Interests',
            'Change interests',
            draft.interests.length + plan.outings.length > 0 ? [...draft.interests.map((one) => plan.interestList.find((row) => row.key === one)?.label ?? st(INTEREST_INFO[one]?.label ?? one)), ...plan.outings.map((one) => cleanServiceTitle(one.title))].join(', ') : st('We will choose activities for you'),
            `${st(PACE_INFO[draft.pace].label)} · ${st(PACE_INFO[draft.pace].hint)}`,
          )}
          {plan.account && row('details', UserRound, 'Send updates to', 'Change contact', draft.name, contact)}
        </ul>
      </div>
      <div className="pl-field pl-notes">
        <label className="pl-label" htmlFor="pl-notes">
          {st('Message for your local partners (optional)')}
        </label>
        <textarea id="pl-notes" className="pl-input" rows={3} maxLength={500} placeholder={st('Allergies, a baby seat, reduced mobility, a celebration…')} value={draft.notes} onChange={(event) => plan.set({ notes: event.target.value })} />
      </div>
      <FarNote info />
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

/* ---------- What a step keeps behind its info button ----------
   The step body holds the controls; the explaining is done in a popup, opened from the small
   mark in the sheet's top corner. A step with nothing to explain shows no mark. */

function stepNotes(plan: ReturnType<typeof usePlan>, st: (text: string, vars?: Record<string, string | number>) => string, locale: Parameters<typeof placeName>[1]): ReactNode[] {
  const { draft } = plan
  const notes: ReactNode[] = []
  const far = () => {
    if (!plan.far || !plan.airport || !plan.city) return null
    const near = airportsForCity(plan.city.name, plan.city.lat, plan.city.lon).airports[0]!
    return (
      <span>
        {st('You land in {from}, about {km} km from {city}. The journey between the two is not included in this itinerary.', {
          from: placeName(plan.airport.city, locale),
          km: plan.farKm,
          city: plan.cityName,
        })}
        <button type="button" className="pl-link" onClick={() => plan.pickAirport(near.code)}>
          {st('Land in {city} instead', { city: placeName(near.city, locale) })}
        </button>
      </span>
    )
  }
  if (plan.step === 'arrival') notes.push(st(HINTS[arrivalTimeOf(draft.clock)]))
  if (plan.step === 'city') {
    const one = far()
    if (one) notes.push(one)
  }
  if (plan.step === 'guests') {
    if (plan.cities.length > 1)
      notes.push(st('You chose {cities}. Your stay, car and itinerary are planned in {city}, where you land.', { cities: plan.citiesName, city: plan.cityName }))
    if (draft.children > 0) notes.push(st('Children count as travellers in the price. We tell each partner how many there are.'))
  }
  if (plan.step === 'stay') {
    if (draft.stayMode === 'booked') {
      notes.push(plan.far ? st('We plan every day around it.') : st('We plan around it and take you there from the airport.'))
    } else if (plan.stay) {
      notes.push(plan.far ? st('We plan every day around it.') : st('We plan around it and take you there from the airport.'))
    } else if (plan.services !== null && plan.allStays.length === 0) {
      notes.push(st('No stays are on the map in {city} yet. A local partner confirms your riad or hotel before you pay anything.', { city: plan.cityName }))
    } else if (plan.stayView === 'suggestions') {
      notes.push(st('Choose a stay, or let us pick the best fit for you.'))
    } else {
      notes.push(st('Tell us what you prefer, then tap Continue to see stays that fit your trip.'))
    }
  }
  if (plan.step === 'transport') {
    if (draft.transportMode === 'driver')
      notes.push(st('A local private driver for the airport and out-of-town days. The price depends on the distance.'))
    if (draft.transportMode === 'none') notes.push(st('We will plan only places you can reach on foot or by taxi.'))
    if (draft.transportMode === 'rental' && !plan.car)
      notes.push(st('No preference? Tap Continue and we will choose a car that fits your group and budget.'))
  }
  if (plan.step === 'interests' && plan.interestsOptional)
    notes.push(
      st('Nothing we can plan in {city} is live yet, so this step is optional: nothing chosen here could be planned today. Continue and we will build the rest of your trip without it.', {
        city: plan.cityName,
      }),
    )
  if (plan.step === 'level') {
    if (plan.services !== null && plan.activities.length === 0 && plan.allStays.length === 0)
      notes.push(st('We cannot price a level in {city} yet: there are no stays or activities here to price against. The estimate appears once there are.', { city: plan.cityName }))
    else if (draft.budgetMode === 'set' && plan.budgetCents > 0 && plan.estimate > plan.budgetCents)
      notes.push(
        st('Trips like yours usually cost around {price}. We adapt the itinerary so it stays within your budget.', {
          price: plan.money(plan.estimate),
        }),
      )
    else notes.push(st('No Safar fee or markup is added, and you pay each partner directly after they confirm.'))
  }
  if (plan.step === 'review') {
    const one = far()
    if (one) notes.push(one)
    notes.push(st('You pay each partner directly, only after they confirm.'))
    notes.push(st('Nothing to pay now. Each partner confirms their part on WhatsApp.'))
  }
  if (plan.step === 'details')
    notes.push(st('We send your trip link on WhatsApp. After that we only message you about this trip, and you can reply STOP any time.'))
  return notes
}

/** The small mark in the sheet's top corner: only on a step that has something to explain. */
export function StepInfoButton({ onOpen }: { onOpen: () => void }) {
  const plan = usePlan()
  const st = useSt()
  const { locale } = useLanguage()
  if (stepNotes(plan, st, locale).length === 0) return null
  return (
    <button type="button" className="pl-info" aria-label={st('Good to know')} onClick={onOpen}>
      <Info size={15} aria-hidden="true" />
    </button>
  )
}

/** What the popup says for this step. */
export function StepInfoBody() {
  const plan = usePlan()
  const st = useSt()
  const { locale } = useLanguage()
  const notes = stepNotes(plan, st, locale)
  return (
    <>
      {notes.map((one, i) => (
        <p key={i}>{one}</p>
      ))}
    </>
  )
}
