'use client'

import { Fragment, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import {
  Baby,
  BedDouble,
  Building2,
  CalendarDays,
  Car,
  CarFront,
  Check,
  ChefHat,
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
  Minus,
  PencilLine,
  Plane,
  PlaneLanding,
  PlaneTakeoff,
  Plus,
  RotateCw,
  Route,
  Search,
  Settings2,
  Sparkles,
  Store,
  Tag,
  TrainFront,
  TriangleAlert,
  Wallet,
  X,
  UserRound,
  UsersRound,
  type LucideIcon,
} from 'lucide-react'
import { INTERESTS, LEVELS, PACES, addDaysIso, airportsForCity, arrivalTimeOf, cleanServiceTitle, distanceKm, isHouseChef, type Level, type Pace, type ServiceDto, type StayKind, type TransportMode } from '@safar/shared'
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
import { clockMinutes, BUDGET_RANGE, MAX_PEOPLE, resizeAges, type StepId } from './model'
import { ChefChoice } from './chef'
import { CarDaysPicker, JourneySheet, JOURNEY_INFO, Journeys, useJourney } from './journeys'
import { PlanDays } from './plan-days'
import { CardRow, Deck, Opt, Problem, Segmented, Stepper, Tick } from './parts'
import { PhoneInput } from './phone'
import type { PlaceSubject } from './place-page'
import { focusSearch, PlaceSearch } from './search'
import { useStage } from './stage'
import { Pop } from './pop'
import { FlyHome } from './fly-home'
import { FlightNumberEntry } from './flight-lookup'
import { stayPhotos, type StayReason, type StaySuggestion } from './stay-suggestions'
import { usePlan } from './use-planner'
import { shortAddress } from './address'
import { FlightTimes, HINTS, useCarsAvailable, useDay, useDrive, useNights, useParty, usePeople, useSleeps, useStaysCount } from './when'
import { INTL_TAG } from '../format'
import { CURRENCY_SIGN, useCurrency, writePrice } from '@/lib/currency'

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
  const [findTried, setFindTried] = useState(false)
  const leg = plan.legOpen
  const setLeg = plan.openLeg
  /** Two answers under each flight: what he filled in, or nothing for now. */
  const legFoot = (which: 'arrival' | 'return') => (
    <>
      <button type="button" className="pl-clock-clear" onClick={() => plan.settleLeg(which, true)}>
        {st('Skip')}
      </button>
      <button type="button" className="pl-leg-done" disabled={!plan.legFilled(which)} onClick={() => plan.settleLeg(which, false)}>
        {st('Done')}
      </button>
    </>
  )
  const airportProblem = plan.problemFor('airport')
  const dateProblem = plan.problemFor('date')
  const list = (
    <CardRow chosen={draft.airport} label={st('Arrival airport')} className="pl-cards--airports">
      {plan.airports.map((one, i) => (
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
  const timeButton = (layer: 'clock' | 'leave', Icon: LucideIcon, label: string, time: string, empty: string) => (
    <div className="pl-add-times">
      <button type="button" className="pl-add-time" data-on={time ? true : undefined} aria-haspopup="dialog" onClick={() => plan.openLayer(layer)}>
        <Icon size={18} aria-hidden="true" />
        <span>
          <small>{st(label)}</small>
          {time ? <b dir="ltr">{time}</b> : <b>{st(empty)}</b>}
        </span>
      </button>
    </div>
  )
  const arrivalAirport = plan.airports.find((one) => one.code === draft.airport)
  // The return card names a city only once he chose one there; until then it asks, like arrival.
  const returnAirport = plan.airports.find((one) => one.code === (draft.home ?? (plan.legPicked.return ? draft.airport : null)))
  const legChoice = (which: 'arrival' | 'return', Icon: LucideIcon, label: string, airport: typeof arrivalAirport, time: string) => (
    <button type="button" className="pl-leg-choice" data-empty={!airport || undefined} aria-haspopup="dialog" aria-expanded={leg === which} onClick={() => setLeg(which)}>
      <i className="pl-airport-mark"><Icon size={16} aria-hidden="true" /></i>
      <span className="pl-leg-choice-text">
        <small>{st(label)}</small>
        <b>
          <span dir="auto">{airport ? placeName(airport.city, locale) : st('Choose a city')}</span>
          <ChevronRight size={16} aria-hidden="true" />
        </b>
        <small>{time ? <span dir="ltr">{time}</span> : st(label === 'Arrival' ? 'Add a time' : 'Optional')}</small>
      </span>
    </button>
  )
  const manual = (
    <>
      {/* Dates first, then two choices: Arrival and Return. Each opens its own
          sheet with the city cards and its hour; the choice shows what was picked. */}
      <div className="pl-when pl-when--one">{dates}</div>
      <Problem>{dateProblem && st(dateProblem)}</Problem>
      <div className="pl-leg-choices">
        {legChoice('arrival', PlaneLanding, 'Arrival', arrivalAirport, plan.clockChosen ? draft.clock : '')}
        {legChoice('return', PlaneTakeoff, 'Return', returnAirport, draft.leaveClock)}
      </div>
      <Problem>{airportProblem && st(airportProblem)}</Problem>
      <Pop mapThrough open={leg === 'arrival'} title={st('Arrival')} onClose={() => setLeg(null)} foot={legFoot('arrival')}>
        {mode === 'side' ? <PlaceSearch step="arrival">{list}</PlaceSearch> : list}
        <Problem>{airportProblem && st(airportProblem)}</Problem>
        {timeButton('clock', PlaneLanding, 'Arrival time', plan.clockChosen ? draft.clock : '', 'Add a time')}
      </Pop>
      <Pop mapThrough open={leg === 'return'} title={st('Return')} onClose={() => setLeg(null)} foot={legFoot('return')}>
        <FlyHome airports={plan.airports} code={draft.airport} home={draft.home} picked={plan.legPicked.return} onPick={plan.pickHome} />
        {timeButton('leave', PlaneTakeoff, 'Departure time', draft.leaveClock, 'Optional')}
      </Pop>
      <FlightTimes
        tab={plan.layer === 'leave' || plan.layer === 'clock' ? plan.layer : null}
        onClose={plan.closeLayer}
        leave={draft.leaveClock}
        onLeave={(leaveClock) => plan.set({ leaveClock })}
        clock={draft.clock}
        clockOn={plan.clockChosen}
        onClock={plan.chooseClock}
        city={plan.airport}
        home={plan.leavesFrom}
        from={draft.startDate || null}
        to={draft.startDate ? addDaysIso(draft.startDate, draft.nights) : null}
      />
    </>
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
      {draft.flightEntry === 'number' && plan.flightLookup ? (
        /* No date asked here: it comes with the flight, from its number. */
        <FlightNumberEntry />
      ) : draft.flightEntry === 'number' ? (
        <>
          {/* The layout he asked for, with the lookup not on yet: the numbers travel with the
              request for the partner, nothing is confirmed from them, and the dates are still
              chosen here while the airports stay one tap away in manual entry. */}
          <div className="pl-when pl-when--one">{dates}</div>
          <Problem>{dateProblem && st(dateProblem)}</Problem>
          <p className="pl-flight-hint">{st('Flight lookup is not available yet. Add your flight numbers and we will pass them to the local partner with your request. Please also choose your dates here, and your airports in manual entry.')}</p>
          <div className="pl-when">
            <Line Icon={PlaneLanding} label={st('Arrival flight number')} field="flight" placeholder="AT 1234" dir="ltr" value={draft.flight} onChange={(event) => plan.set({ flight: event.target.value })} />
            <Line Icon={PlaneTakeoff} label={`${st('Return flight number')} (${st('Optional').toLowerCase()})`} field="return-flight" placeholder="AT 1234" dir="ltr" value={draft.returnFlight} onChange={(event) => plan.set({ returnFlight: event.target.value })} />
          </div>
          <Problem>{plan.problemFor('flight') ? st(plan.problemFor('flight')!) : null}</Problem>
          <button type="button" className="pl-flight-find" disabled={!draft.flight.trim()} onClick={() => setFindTried(true)}>
            <Search size={17} aria-hidden="true" />
            <span>{st('Find flight details')}</span>
          </button>
          {findTried && <p className="pl-flight-found">{st('Flight lookup is unavailable right now. Enter the details manually.')}</p>}
          <p className="pl-flight-hint">
            <Plane size={14} aria-hidden="true" /> {st('You can still change everything by switching to manual entry.')}
          </p>
        </>
      ) : (
        manual
      )}
    </>
  )
}

/* ---------- 2. City ---------- */

/** How long a road takes before anyone has looked it up: the distance by road at the pace of Moroccan roads, to the quarter of an hour. */
const roughSeconds = (km: number) => Math.max(1, Math.round(((km * 1.3) / 75) * 4)) * 900
const LONG_KM = 60

/** The long roads of the trip: what they take and who pays for them is said before it can surprise anyone. */
function RoadNote({ action }: { action?: boolean }) {
  const plan = usePlan()
  const st = useSt()
  const { time } = useDrive()
  const { locale } = useLanguage()
  const { airport, leavesFrom: home, legs, draft } = plan
  const first = legs[0]
  const last = legs[legs.length - 1]
  if (!airport || !home || !first || !last) return null
  const field = (one: typeof airport) => ({ name: one.city, lat: one.lat, lon: one.lon })
  const stops = [field(airport), ...legs.map((leg) => leg.dest), field(home)]
  const clashes: { key: string; text: string; city: string | null }[] = []
  const roads = stops.slice(1).flatMap((to, i) => {
    const from = stops[i]!
    const km = distanceKm(from.lat, from.lon, to.lat, to.lon)
    if (km < LONG_KM) return []
    // With one city and one airport the way back is the same road.
    const known = i === 0 || (legs.length === 1 && home === airport) ? plan.road : null
    const seconds = known ? known.seconds : roughSeconds(km)
    const words = { time: time(seconds), from: placeName(from.name, locale), to: placeName(to.name, locale) }
    const minutes = seconds / 60
    // Landing takes an hour to get out of; a flight home wants him there two hours before.
    if (i === 0 && plan.clockChosen && clockMinutes(draft.clock) + 60 + minutes > 23 * 60)
      clashes.push({ key: 'late', text: st('You land at {clock} and {to} is about {time} away by road, so you would arrive late at night. Spend your first night in {from} instead.', { ...words, clock: `\u2066${draft.clock}\u2069` }), city: plan.arrivalKey })
    if (i === legs.length && draft.leaveClock && clockMinutes(draft.leaveClock) - 120 - minutes < 6 * 60)
      clashes.push({ key: 'early', text: st('Your flight home leaves at {clock} and the airport is about {time} from {from}, so you would have to leave during the night. Spend your last night in {to} instead.', { ...words, clock: `\u2066${draft.leaveClock}\u2069` }), city: plan.homeKey })
    if (i < legs.length && legs[i]!.nights === 1 && legs.length > 1 && minutes >= 240)
      clashes.push({ key: `short-${legs[i]!.key}`, text: st('You reach {to} after about {time} on the road and sleep there only one night. With two nights, you would have a full day there.', words), city: null })
    return [st('{from} → {to}: about {time} by road', { from: placeName(from.name, locale), to: placeName(to.name, locale), time: words.time })]
  })
  if (roads.length === 0) return null
  const near = airportsForCity(first.dest.name, first.dest.lat, first.dest.lon, plan.airports).airports[0]
  return (
    <>
    {clashes.map(({ key, text, city }) => (
      <div key={key} className="pl-note" role="status">
        <TriangleAlert size={18} aria-hidden="true" />
        <div>
          <p>{text}</p>
          {action && city && !draft.cities.includes(city) && draft.cities.length < draft.nights && (
            <button type="button" onClick={() => plan.pickCity(city)}>
              {st('Add {city} to your trip', { city: placeName(plan.destinations.find((one) => one.key === city)?.name ?? '', locale) })}
            </button>
          )}
        </div>
      </div>
    ))}
    <div className="pl-note" role="status">
      <Car size={18} aria-hidden="true" />
      <div>
        {roads.map((one) => (
          <p key={one}>{one}</p>
        ))}
        <p>
          {st(
            action
              ? 'In the transport step, you choose a driver, public transport or a rental car for each journey.'
              : 'Your itinerary shows how you make each journey and what it costs.',
          )}
        </p>
        {action && plan.far && near && near.code !== airport.code && (
          <button type="button" onClick={() => plan.pickAirport(near.code)}>
            {st('Land in {city} instead', { city: placeName(near.city, locale) })}
          </button>
        )}
      </div>
    </div>
    </>
  )
}

/** A city can be open before a partner has a room there: said where he chooses it. */
function NoStaysNote() {
  const plan = usePlan()
  const st = useSt()
  const { locale } = useLanguage()
  if (plan.services === null) return null
  const empty = plan.legs.filter((leg) => !plan.services!.some((one) => one.type === 'stay' && one.city === leg.city))
  return (
    <>
      {empty.map((leg) => (
        <p key={leg.key} className="pl-hint" role="status">
          {st('No partner stay in {city} yet. You can still visit it, but you will need to book your own accommodation there.', { city: placeName(leg.city, locale) })}
        </p>
      ))}
    </>
  )
}

/** One card for every destination. */
function CityCards({ inSheet = false }: { inSheet?: boolean } = {}) {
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
      const endpoint = one.key === plan.arrivalKey || one.key === plan.homeKey
      const name = placeName(one.name, locale)
      const km = airport ? distanceKm(airport.lat, airport.lon, one.lat, one.lon) : null
      return (
        <div key={one.key} data-card-id={one.key} className="pl-city" data-on={on || (endpoint && one.comingSoon) || undefined} data-soon={one.comingSoon || undefined}>
          <div className="pl-city-pick">
            {/* The picture and the name show where the city is; the chip under them makes the choice. */}
            <button
              type="button"
              className="pl-city-look"
              data-field={i === 0 ? 'city' : undefined}
              aria-label={on ? `${name}, ${st('Selected')}` : one.comingSoon ? `${name}, ${st('Coming soon')}` : name}
              onClick={() => (inSheet && !one.comingSoon && !(on && endpoint) ? plan.pickCity(one.key) : plan.lookCity(one.key))}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={one.image} alt="" style={{ objectPosition: one.focus }} draggable={false} />
              <span className="pl-city-text">
                <b>{name}</b>
                <small>{placeTagline(one.tagline, locale)}</small>
                {endpoint ? (
                  <em>
                    <b>{st(one.key === plan.arrivalKey ? 'Arrival city' : 'Departure city')}</b>
                  </em>
                ) : km !== null && (
                  <em>
                    <b>{length(km)}</b> {st('from {place}, straight line', { place: airport!.code })}
                  </em>
                )}
              </span>
            </button>
            {one.comingSoon ? (
              <span className="pl-city-go">{endpoint ? <><Check size={15} strokeWidth={2.8} aria-hidden="true" /> {st('Selected')} · {st('Coming soon')}</> : st('Coming soon')}</span>
            ) : on && endpoint ? (
              <span className="pl-city-go"><Check size={15} strokeWidth={2.8} aria-hidden="true" /> {st('Selected')}</span>
            ) : on ? (
              <button type="button" className="pl-city-go" aria-label={st('Remove {city}', { city: name })} onClick={() => plan.pickCity(one.key)}><Check size={15} strokeWidth={2.8} aria-hidden="true" /> {st('Selected')}</button>
            ) : (
              <button type="button" className="pl-city-go" onClick={() => plan.pickCity(one.key)}>{st('Choose')}</button>
            )}
          </div>
          {inSheet && (on || (endpoint && one.comingSoon)) && (
            <span className="pl-city-check" aria-hidden="true"><Check size={15} strokeWidth={3} /></span>
          )}
          <button type="button" className="pl-round pl-city-about" aria-label={st('About {city}', { city: name })} onClick={(event) => showPlace(citySubject(one, locale, st), event.currentTarget.closest<HTMLElement>('.pl-city'))}>
            <Info size={17} aria-hidden="true" />
          </button>
        </div>
      )
    })}
  </CardRow>
  )
}

/** Adding a city: one row per city — its own photo, its name and tagline, an
    (i) that tells about the city, and the + Add pill that chooses it. */
function AddCityRows() {
  const plan = usePlan()
  const cities = [...plan.destinations].sort((a, b) => Number(Boolean(a.comingSoon)) - Number(Boolean(b.comingSoon)))
  return (
    <div className="pl-add-list">
      {cities.map((one) => (
        <AddCityRow key={one.key} one={one} />
      ))}
    </div>
  )
}

function AddCityRow({ one }: { one: Destination }) {
  const plan = usePlan()
  const st = useSt()
  const { locale } = useLanguage()
  const { showPlace } = useStage()
  const [broken, setBroken] = useState(false)
  const on = plan.cities.some((dest) => dest.key === one.key)
  const endpoint = one.key === plan.arrivalKey || one.key === plan.homeKey
  const name = placeName(one.name, locale)
  const tagline = placeTagline(one.tagline, locale)
  const role = endpoint ? st(one.key === plan.arrivalKey ? 'Arrival city' : 'Departure city') : ''
  return (
    <div className="pl-add-row" data-on={on || (endpoint && one.comingSoon) || undefined} data-soon={one.comingSoon || undefined}>
      <span className="pl-add-photo">
        {one.image && !broken ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={one.image} alt="" style={{ objectPosition: one.focus }} draggable={false} loading="lazy" onError={() => setBroken(true)} />
        ) : (
          <em aria-hidden="true">{name.charAt(0)}</em>
        )}
        {on && (
          <span className="pl-add-check" aria-hidden="true">
            <Check size={13} strokeWidth={3} />
          </span>
        )}
      </span>
      <span className="pl-add-text">
        <b>{name}</b>
        <small>{[tagline, role].filter(Boolean).join(' · ')}</small>
      </span>
      <button
        type="button"
        className="pl-add-info"
        aria-label={st('About {city}', { city: name })}
        onClick={(event) => showPlace(citySubject(one, locale, st), event.currentTarget.closest<HTMLElement>('.pl-add-row'))}
      >
        <Info size={16} aria-hidden="true" />
      </button>
      {one.comingSoon ? (
        <span className="pl-add-pill" data-soon>
          {endpoint ? (
            <>
              <Check size={14} strokeWidth={2.8} aria-hidden="true" /> {st('Selected')} · {st('Coming soon')}
            </>
          ) : (
            st('Coming soon')
          )}
        </span>
      ) : on && endpoint ? (
        <span className="pl-add-pill" data-on>
          <Check size={14} strokeWidth={2.8} aria-hidden="true" /> {st('Selected')}
        </span>
      ) : on ? (
        <button type="button" className="pl-add-pill" data-on aria-label={st('Remove {city}', { city: name })} onClick={() => plan.pickCity(one.key)}>
          <Check size={14} strokeWidth={2.8} aria-hidden="true" /> {st('Selected')}
        </button>
      ) : (
        <button type="button" className="pl-add-pill" aria-label={`${st('Add')} ${name}`} onClick={() => plan.pickCity(one.key)}>
          <Plus size={15} strokeWidth={2.8} aria-hidden="true" /> {st('Add')}
        </button>
      )}
    </div>
  )
}

function CityStep() {
  const plan = usePlan()
  const st = useSt()
  const { mode } = useStage()
  return (
    <>
      {/* No city cards float over the sheet in this step: the map pins and the search
          choose the cities. Beside the map the cards sit in the panel itself, so they stay. */}
      {plan.destinations.length === 0 ? (
        <p className="pl-empty">{st('No city is open yet. We open each one as soon as we can deliver a trip there.')}</p>
      ) : mode === 'side' ? (
        <PlaceSearch step="city"><CityCards /></PlaceSearch>
      ) : null}
      <Problem>{plan.problemFor('city') && st(plan.problemFor('city')!)}</Problem>
      <CityNights />
      <NoStaysNote />
    </>
  )
}

/**
 * How long he stays in each city, as the timeline of the trip: the cities in
 * his order, a road icon between two of them, and a handle to drag a city to
 * another place in the order. They always add up to the trip, so one night
 * more here is one less there.
 */
function CityNights() {
  const plan = usePlan()
  const st = useSt()
  const nightsText = useNights()
  const day = useDay()
  const { time } = useDrive()
  const { locale } = useLanguage()
  const { chosenCities, draft } = plan
  const [openLeg, setOpenLeg] = useState<string | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [drag, setDrag] = useState<{ key: string; from: number; target: number; dy: number; shift: number; centers: number[]; min: number; max: number } | null>(null)
  const rows = useRef(new Map<string, HTMLDivElement>())
  const startY = useRef(0)
  const press = useRef<{ timer: number; y: number } | null>(null)
  const cancelPress = () => {
    if (press.current) window.clearTimeout(press.current.timer)
    press.current = null
  }
  const single = chosenCities.length === 1
  /** The day he reaches the city, for the date column of the timeline. */
  const when = (key: string) => {
    const leg = plan.legs.find((one) => one.key === key)
    const trip = plan.trips.find((one) => one.key === key)
    const date = leg?.startDate || (trip && draft.startDate ? addDaysIso(draft.startDate, trip.day) : '')
    return date ? day(date, { day: 'numeric', month: 'short' }) : ''
  }
  /** The flight cities hold their ends: a city can be dragged between them, never past one. */
  const bounds = (at: number) => {
    let min = 0
    let max = chosenCities.length - 1
    chosenCities.forEach((one, i) => {
      if (!draft.autoCities.includes(one.key)) return
      if (i < at) min = Math.max(min, i + 1)
      if (i > at) max = Math.min(max, i - 1)
    })
    return { min, max }
  }
  const draggable = (key: string, at: number) => !single && !draft.autoCities.includes(key) && bounds(at).min < bounds(at).max

  /* The road between two stops, and what is worth warning about on it. The
     explanation itself waits behind the icon between the two cities. */
  type Stop = { name: string; lat: number; lon: number; key?: string }
  const legInfo = (id: string, from: Stop, to: Stop, known: { seconds: number } | null) => {
    const km = distanceKm(from.lat, from.lon, to.lat, to.lon)
    const seconds = known ? known.seconds : roughSeconds(km)
    const minutes = seconds / 60
    const words = { time: time(seconds), from: placeName(from.name, locale), to: placeName(to.name, locale) }
    let clash: string | undefined
    let addCity: string | null = null
    // Landing takes an hour to get out of; a flight home wants him there two hours before.
    if (id === 'in' && plan.clockChosen && clockMinutes(draft.clock) + 60 + minutes > 23 * 60) {
      clash = st('You land at {clock} and {to} is about {time} away by road, so you would arrive late at night. Spend your first night in {from} instead.', { ...words, clock: `\u2066${draft.clock}\u2069` })
      addCity = plan.arrivalKey
    }
    if (id === 'out' && draft.leaveClock && clockMinutes(draft.leaveClock) - 120 - minutes < 6 * 60) {
      clash = st('Your flight home leaves at {clock} and the airport is about {time} from {from}, so you would have to leave during the night. Spend your last night in {to} instead.', { ...words, clock: `\u2066${draft.leaveClock}\u2069` })
      addCity = plan.homeKey
    }
    if (to.key && plan.legs.length > 1 && plan.nightsIn(to.key) === 1 && minutes >= 240)
      clash = st('You reach {to} after about {time} on the road and sleep there only one night. With two nights, you would have a full day there.', words)
    return { id, km, seconds, clash, addCity, from: words.from, to: words.to, road: st('{from} \u2192 {to}: about {time} by road', words) }
  }
  const { airport, leavesFrom: home } = plan
  const first = chosenCities[0]
  const last = chosenCities[chosenCities.length - 1]
  const near = first ? airportsForCity(first.name, first.lat, first.lon, plan.airports).airports[0] : undefined
  const inLeg = airport && first ? legInfo('in', { name: airport.city, lat: airport.lat, lon: airport.lon }, first, plan.legs[0]?.key === first.key ? (plan.road ?? null) : null) : null
  const outLeg = home && last ? legInfo('out', last, { name: home.city, lat: home.lat, lon: home.lon }, plan.legs.length === 1 && home === airport ? (plan.road ?? null) : null) : null

  /** The drive row between two stops; tapping it floats the explanation over the sheet. */
  const connector = (info: ReturnType<typeof legInfo> | null, always = false) => {
    if (!info || (!always && info.km < LONG_KM && !info.clash)) return <div className="pl-tl-link" aria-hidden="true"><span className="pl-tl-link-line" /></div>
    const open = openLeg === info.id
    return (
      <div className="pl-tl-link" data-open={open || undefined}>
        <button
          type="button"
          className="pl-tl-drive"
          data-warn={info.clash ? true : undefined}
          aria-expanded={open}
          aria-label={info.road}
          onClick={() => setOpenLeg(open ? null : info.id)}
          onKeyDown={(event) => event.key === 'Escape' && setOpenLeg(null)}
        >
          <span className="pl-tl-drive-time">{time(info.seconds)}</span>
          <span className="pl-tl-drive-car">{info.clash ? <TriangleAlert size={13} aria-hidden="true" /> : <Car size={14} aria-hidden="true" />}</span>
          <span className="pl-tl-drive-text">{st('Drive')} {'\u00b7'} {info.from} {'\u2192'} {info.to}</span>
        </button>
        {open && (
          <div className="pl-tl-pop" role="dialog" aria-label={info.road}>
            <button type="button" className="pl-tl-pop-x" aria-label={st('Close')} onClick={() => setOpenLeg(null)}>
              <X size={13} strokeWidth={3} aria-hidden="true" />
            </button>
            <p>
              <Car size={15} aria-hidden="true" /> {info.road}
            </p>
            {info.clash && (
              <p className="pl-tl-pop-warn">
                <TriangleAlert size={15} aria-hidden="true" /> {info.clash}
              </p>
            )}
            <p>{st('In the transport step, you choose a driver, public transport or a rental car for each journey.')}</p>
            {info.addCity && !draft.cities.includes(info.addCity) && draft.cities.length < draft.nights && (
              <button type="button" className="pl-tl-pop-act" onClick={() => plan.pickCity(info.addCity!)}>
                {st('Add {city} to your trip', { city: placeName(plan.destinations.find((one) => one.key === info.addCity)?.name ?? '', locale) })}
              </button>
            )}
            {info.id === 'in' && plan.far && near && airport && near.code !== airport.code && (
              <button type="button" className="pl-tl-pop-act" onClick={() => plan.pickAirport(near.code)}>
                {st('Land in {city} instead', { city: placeName(near.city, locale) })}
              </button>
            )}
          </div>
        )}
      </div>
    )
  }

  /* Press and drag the handle: the card lifts and follows the finger, the
     others make room, and letting go writes the new order. */
  const startDrag = (event: { clientY: number; pointerId: number; currentTarget: HTMLElement }, key: string, at: number) => {
    if (!draggable(key, at)) return
    const tops = chosenCities.map((one) => rows.current.get(one.key)?.offsetTop ?? 0)
    const heights = chosenCities.map((one) => rows.current.get(one.key)?.offsetHeight ?? 0)
    const centers = tops.map((top, i) => top + heights[i]! / 2)
    const shift = at < chosenCities.length - 1 ? tops[at + 1]! - tops[at]! : tops[at]! - tops[at - 1]!
    startY.current = event.clientY
    event.currentTarget.setPointerCapture(event.pointerId)
    setOpenLeg(null)
    setDrag({ key, from: at, target: at, dy: 0, shift, centers, ...bounds(at) })
  }
  const moveDrag = (event: ReactPointerEvent<HTMLElement>) => {
    if (!drag) return
    const dy = event.clientY - startY.current
    const center = drag.centers[drag.from]! + dy
    let target = drag.from
    while (target < drag.max && center > drag.centers[target + 1]!) target += 1
    while (target > drag.min && center < drag.centers[target - 1]!) target -= 1
    setDrag({ ...drag, dy, target })
  }
  const endDrag = () => {
    if (!drag) return
    if (drag.target !== drag.from) plan.moveCity(drag.key, drag.target)
    setDrag(null)
  }
  const rowStyle = (at: number): CSSProperties | undefined => {
    if (!drag) return undefined
    if (at === drag.from) return { transform: `translateY(${drag.dy}px) scale(1.02)`, zIndex: 5 }
    if (drag.target > drag.from && at > drag.from && at <= drag.target) return { transform: `translateY(${-drag.shift}px)` }
    if (drag.target < drag.from && at < drag.from && at >= drag.target) return { transform: `translateY(${drag.shift}px)` }
    return undefined
  }

  return (
    <>
      <div className="pl-night-top">
        <p className="pl-night-head">
          <span className="pl-night-bed" aria-hidden="true">
            <BedDouble size={21} />
          </span>
          <span className="pl-night-set">{st('Set the nights')}</span>
          <span className="pl-night-total">{nightsText(draft.nights)}</span>
        </p>
        <button type="button" className="pl-add-city" aria-haspopup="dialog" aria-expanded={addOpen} onClick={() => setAddOpen(true)}>
          <Plus size={18} strokeWidth={2.8} aria-hidden="true" />
          {st('Add City')}
        </button>
      </div>
      {chosenCities.length > 0 && (
      <div className="pl-timeline" data-dragging={drag ? true : undefined}>
        {connector(inLeg)}
        {chosenCities.map((one, i) => {
          const name = placeName(one.name, locale)
          const canDrag = draggable(one.key, i)
          return (
            <Fragment key={one.key}>
              <div
                className="pl-tl-row"
                data-lifted={drag?.key === one.key || undefined}
                data-draggable={canDrag || undefined}
                tabIndex={canDrag ? 0 : undefined}
                aria-label={canDrag ? st('Drag {city} to reorder', { city: name }) : undefined}
                onKeyDown={(event) => {
                  if (!canDrag) return
                  const { min, max } = bounds(i)
                  if (event.key === 'ArrowUp' && i > min) plan.moveCity(one.key, i - 1)
                  if (event.key === 'ArrowDown' && i < max) plan.moveCity(one.key, i + 1)
                }}
                style={{ ...rowStyle(i), touchAction: drag?.key === one.key ? 'none' : undefined }}
                ref={(node) => {
                  if (node) rows.current.set(one.key, node)
                  else rows.current.delete(one.key)
                }}
                onPointerDown={(event) => {
                  if (!canDrag || drag || (event.target as HTMLElement).closest('button')) return
                  const target = event.currentTarget
                  const { clientY, pointerId } = event
                  cancelPress()
                  press.current = {
                    y: clientY,
                    timer: window.setTimeout(() => {
                      press.current = null
                      startDrag({ clientY, pointerId, currentTarget: target }, one.key, i)
                    }, 380),
                  }
                }}
                onPointerMove={(event) => {
                  if (press.current && Math.abs(event.clientY - press.current.y) > 8) cancelPress()
                  if (drag?.key === one.key) moveDrag(event)
                }}
                onPointerUp={() => {
                  cancelPress()
                  if (drag?.key === one.key) endDrag()
                }}
                onPointerCancel={() => {
                  cancelPress()
                  if (drag?.key === one.key) endDrag()
                }}
                onContextMenu={(event) => canDrag && event.preventDefault()}
              >
                <span className="pl-tl-date">
                  <b>{when(one.key)}</b>
                  <small>{Math.max(1, plan.nightsIn(one.key))}d {plan.nightsIn(one.key)}n</small>
                </span>
                <span className="pl-tl-pin" data-first={i === 0 || undefined} aria-hidden="true">
                  <MapPin size={14} strokeWidth={2.2} />
                </span>
                <NightCard
                  one={one}
                  name={name}
                  tagline={placeTagline(one.tagline, locale)}
                  value={plan.nightsIn(one.key)}
                  min={single ? plan.nightsIn(one.key) : 0}
                  max={draft.nights}
                  onChange={(nights) => plan.shareCityNights(one.key, nights)}
                  onRemove={draft.autoCities.includes(one.key) ? undefined : () => plan.pickCity(one.key)}
                />
              </div>
              {i < chosenCities.length - 1
                ? connector(legInfo(`${one.key}>${chosenCities[i + 1]!.key}`, one, chosenCities[i + 1]!, null), true)
                : connector(outLeg)}
            </Fragment>
          )
        })}
      </div>
      )}
      <NoNightNotes />
      {/* A second sheet over the timeline: the map and its route stay visible
          above it, and the cities are rows he scrolls down. */}
      <Pop
        open={addOpen}
        title={st('Add a city')}
        onClose={() => setAddOpen(false)}
        half
        stacked
        mapClear
        foot={
          <button type="button" className="pl-leg-done" onClick={() => setAddOpen(false)}>
            {st('Done')}
          </button>
        }
      >
        <AddCityRows />
      </Pop>
    </>
  )
}

/** One city of the nights choice: its photo, its name, and the - count + pill. */
function NightCard({ one, name, tagline, value, min, max, onChange, onRemove }: { one: Destination; name: string; tagline: string; value: number; min: number; max: number; onChange: (value: number) => void; onRemove?: () => void }) {
  const st = useSt()
  const nightsText = useNights()
  const [broken, setBroken] = useState(false)
  const now = useRef(value)
  now.current = value
  const timer = useRef(0)
  const stop = () => window.clearTimeout(timer.current)
  useEffect(() => stop, [])
  const change = (by: number) => {
    const next = Math.min(max, Math.max(min, now.current + by))
    if (next === now.current) return stop()
    now.current = next
    onChange(next)
  }
  const hold = (by: number) => {
    const again = () => {
      change(by)
      timer.current = window.setTimeout(again, 85)
    }
    stop()
    timer.current = window.setTimeout(again, 450)
  }
  const key = (by: 1 | -1, text: string, Icon: LucideIcon) => (
    <button
      type="button"
      aria-label={`${text}: ${name}`}
      disabled={by < 0 ? value <= min : value >= max}
      onPointerDown={() => hold(by)}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onClick={() => change(by)}
    >
      <Icon size={17} aria-hidden="true" />
    </button>
  )
  return (
    <div className="pl-night-card" role="group" aria-label={name}>
      {onRemove && (
        <button type="button" className="pl-night-x" aria-label={st('Remove {city}', { city: name })} onClick={onRemove}>
          <X size={15} strokeWidth={2.6} aria-hidden="true" />
        </button>
      )}
      <span className="pl-night-photo">
        {one.image && !broken ? (
          <img src={one.image} alt="" style={{ objectPosition: one.focus }} draggable={false} loading="lazy" onError={() => setBroken(true)} />
        ) : (
          <em aria-hidden="true">{name.charAt(0)}</em>
        )}
      </span>
      <div className="pl-night-main">
        <b>
          <span>{name}</span>
        </b>
        {tagline && <small>{tagline}</small>}
        <div className="pl-night-pill" dir="ltr">
          {key(-1, st('Fewer'), Minus)}
          <output key={value} aria-live="polite">
            {nightsText(value)}
          </output>
          {key(1, st('More'), Plus)}
        </div>
      </div>
    </div>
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
        const none = value !== null && plan.staysReady && !plan.openStays.some((one) => one.stayKind === value)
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
      return st('{distance} from the airport, in a straight line', { distance: length(reason.km) })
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
      return { Icon: Wallet, short: st('{percent}% of your budget', { percent: reason.percent }), full }
    case 'budget-over':
      return { Icon: TriangleAlert, short: st('{amount} over your budget', { amount: plan.money(reason.overCents) }), full }
    case 'capacity':
      return { Icon: UsersRound, short: full, full }
    case 'distance':
      return { Icon: MapPin, short: full, full }
    case 'lowest-price':
      return { Icon: Tag, short: st('Lowest price'), full }
    case 'interests':
      return { Icon: Sparkles, short: full, full }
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

function StaySuggestionCard({ suggestion, index }: { suggestion: StaySuggestion; index: number }) {
  const plan = usePlan()
  const st = useSt()
  const nights = useNights()
  const sleeps = useSleeps()
  const { length } = useDrive()
  const { service } = suggestion
  const on = service.id === plan.draft.stayId
  const title = cleanServiceTitle(service.title)
  const area = /[\p{L}]/u.test(service.location ?? '') ? service.location! : plan.stayCityName
  const meta = [st(kindLabelOf(service)), service.level && st(LEVEL_LABEL[service.level]), area].filter(Boolean).join(' · ')
  // The room and the distance have their own line on the card already.
  const reasons = suggestion.reasons.filter((one) => one.key !== 'capacity' && one.key !== 'distance').slice(0, 2)
  const photos = stayPhotos(service).length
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
            {photos === 0 && <span className="pl-suggest-badge">{st('No photos yet')}</span>}
          </span>
          {photos > 1 && (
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
<UsersRound size={13} aria-hidden="true" /> {sleeps(suggestion.capacity)}
              </span>
            )}
            {suggestion.distanceKm !== null && (
              <span>
<MapPin size={13} aria-hidden="true" /> {st('{distance} from the airport, in a straight line', { distance: length(suggestion.distanceKm) })}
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
                <small>{st('average per night')}</small>
                <span>{st('{price} for {nights}', { price: plan.money(suggestion.totalCents), nights: nights(plan.stayNights) })}</span>
              </>
            ) : (
              <b>{st('Price on request')}</b>
            )}
          </span>
        </span>
      </button>
      <div className="pl-suggest-acts">
      {service.lat !== null && service.lon !== null && (
        <button type="button" className="pl-suggest-choose" aria-haspopup="dialog" aria-label={`${st('Show on the map')}: ${title}`} onClick={() => plan.openStaySpot(service.id)}>
          <MapPin size={16} aria-hidden="true" /> {st('Show on the map')}
        </button>
      )}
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
      </div>
    </article>
  )
}

/** Where a stay is. The map over the sheet shows its pin; from here he chooses it or goes back to the list. */
function StaySpot() {
  const plan = usePlan()
  const st = useSt()
  const nights = useNights()
  const { length } = useDrive()
  const suggestion = plan.stayDetail
  const service = suggestion?.service
  if (!suggestion || !service) return null
  const on = service.id === plan.draft.stayId
  const area = /[\p{L}]/u.test(service.location ?? '') ? service.location! : plan.stayCityName
  return (
    <Pop
      mapThrough
      half
      open={plan.layer === 'spot'}
      title={cleanServiceTitle(service.title)}
      onClose={plan.closeLayer}
      foot={
        <div className="pl-stay-detail-foot">
          <p className="pl-sum">
            <small>{suggestion.totalCents !== null ? st('{price} for {nights}', { price: plan.money(suggestion.totalCents), nights: nights(plan.stayNights) }) : st('Price on request')}</small>
            {suggestion.nightlyCents !== null && <b>{plan.money(suggestion.nightlyCents)} <small>{st('average per night')}</small></b>}
          </p>
          <button
            type="button"
            className="pl-cta"
            onClick={() => {
              if (!on) plan.chooseStay(service.id)
              plan.closeLayer()
            }}
          >
            <span>{on ? st('Selected') : st('Choose this stay')}</span>
            <i aria-hidden="true">
              <Check size={18} />
            </i>
          </button>
        </div>
      }
    >
      <div className="pl-spot">
        <p dir="auto">
          <MapPin size={16} aria-hidden="true" /> {[st(kindLabelOf(service)), area].join(' · ')}
        </p>
        {suggestion.distanceKm !== null && (
          <p>
            <Car size={16} aria-hidden="true" /> {st('{distance} from the airport, in a straight line', { distance: length(suggestion.distanceKm) })}
          </p>
        )}
      </div>
    </Pop>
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
        <small>{st('No preference? We choose the one that fits your group and budget.')}</small>
      </span>
      <button type="button" onClick={plan.letSafarChooseStay}>
        {st('Choose for me')}
      </button>
    </div>
  )
}

/** What becomes of the cities without a night. */
function NoNightNotes() {
  const plan = usePlan()
  const st = useSt()
  const { locale } = useLanguage()
  const named = (list: { name: string }[]) => list.map((one) => placeName(one.name, locale)).join(', ')
  return (
    <>
      {plan.legs.map((leg) => {
        const list = plan.trips.filter((one) => one.baseKey === leg.key).map((one) => one.dest)
        return list.length > 0 && <p key={leg.key} className="pl-hint">{st('Day trips from {city}: {list}. You are back every evening.', { city: placeName(leg.city, locale), list: named(list) })}</p>
      })}
      {plan.passing.length > 0 && <p className="pl-hint">{st('No night in {list}: you only pass through for your flight.', { list: named(plan.passing) })}</p>}
      {plan.leftOut.length > 0 && <p className="pl-hint">{st('Not in your plan, as it is too far or your trip is too short: {list}.', { list: named(plan.leftOut) })}</p>}
    </>
  )
}

/** A stay in each city, or one bed for the whole trip with the other cities as day trips. */
function StayBase() {
  const plan = usePlan()
  const st = useSt()
  const { baseKey, chosenCities } = plan
  if (chosenCities.length < 2) return null
  return (
    <div className="pl-base">
      <Segmented
        label={st('Where do you want to sleep?')}
        value={baseKey ? 'one' : 'each'}
        options={[
          { value: 'each', label: st('A stay in each city') },
          { value: 'one', label: st('One city only') },
        ]}
        onChange={(value) => plan.pickBase(value === 'one' ? (plan.stayCity?.key ?? chosenCities[0]!.key) : null)}
      />
      <NoNightNotes />
    </div>
  )
}

/**
 * The cities he sleeps in, as the tabs of a folder: everything under them is about the open one alone.
 * With one city for all his nights, the same tabs move them to another city.
 */
function StayCities({ children }: { children: ReactNode }) {
  const plan = usePlan()
  const st = useSt()
  const nights = useNights()
  const { locale } = useLanguage()
  const row = useRef<HTMLDivElement>(null)
  const open = plan.baseKey ?? plan.legs[plan.stayIndex]?.key
  useEffect(() => {
    const tab = row.current?.querySelector<HTMLElement>('[data-on]')
    if (tab && row.current) row.current.scrollTo({ left: tab.offsetLeft - (row.current.clientWidth - tab.offsetWidth) / 2, behavior: 'smooth' })
  }, [open])
  if (plan.legs.length < 2 && !plan.baseKey) return children
  const tabs = plan.baseKey
    ? plan.chosenCities.map((one) => ({ key: one.key, name: one.name, nights: one.key === plan.baseKey ? plan.draft.nights : 0 }))
    : plan.legs.map((leg) => ({ key: leg.key, name: leg.city, nights: leg.nights }))
  return (
    <div className="pl-nest">
      <div ref={row} className="pl-nest-tabs" role="group" aria-label={st('Your stay in each city')}>
        {tabs.map((tab) => {
          const ready = plan.bookedIn(tab.key) ? plan.draft.cityBooked[tab.key]!.name.trim().length >= 2 : Boolean(plan.draft.cityStays[tab.key])
          return (
            <button key={tab.key} type="button" aria-pressed={tab.key === open} data-on={tab.key === open || undefined} onClick={() => tab.key !== open && (plan.baseKey ? plan.pickBase(tab.key) : plan.lookStays(tab.key))}>
              <b dir="auto">
                {ready && tab.nights > 0 && <Check size={14} aria-hidden="true" />}
                {placeName(tab.name, locale)}
              </b>
              <small>{tab.nights > 0 ? nights(tab.nights) : st('Sleep here')}</small>
            </button>
          )
        })}
      </div>
      <div className="pl-nest-body">{children}</div>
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
  }, [plan.draft.stayKind, plan.stayCityName, plan.stayNights, plan.people, plan.draft.budgetMode, plan.draft.budget, plan.draft.level])
  const basis =
    plan.draft.budgetMode === 'set'
      ? st('Total budget {amount}', { amount: plan.money(plan.budgetCents) })
      : st('{level} level', { level: st(LEVEL_LABEL[plan.level]) })

  /** No partner here yet: there is nothing to sort. */
  const none = plan.staysReady && plan.allStays.length === 0
  return (
    <div className="pl-suggestions">
      {!none && <div className="pl-suggest-head">
        <p>{!plan.staysReady ? st('Loading stays…') : staysCount(suggestions.length)}</p>
        <div className="pl-stay-pref-chips" aria-label={st('Your choices so far')}>
          {[...(plan.legs.length > 1 ? [] : [plan.stayCityName, nights(plan.stayNights)]), people(plan.people), basis].filter(Boolean).map((one) => (
            <span key={one}>{one}</span>
          ))}
        </div>
      </div>}
      {!none && <div className="pl-suggest-categories">
        <StayKindChips inSheet />
      </div>}
      {plan.stayPrompt && (
        <div className="pl-stay-prompt" role="alert">
          <TriangleAlert size={17} aria-hidden="true" />
          <span>{st('Choose a stay, or let us pick the best fit for you.')}</span>
          <button type="button" onClick={plan.letSafarChooseStay}>
            {st('Choose for me')}
          </button>
        </div>
      )}
      {!plan.staysReady ? (
        <div className="pl-suggest-list" aria-hidden="true">
          {[0, 1, 2].map((one) => (
            <span key={one} className="pl-suggest-bone" />
          ))}
        </div>
      ) : suggestions.length === 0 ? (
        <p className="pl-empty">
          {plan.allStays.length === 0
            ? `${st('No stays in {city} yet: we open each city as our partners join.', { city: plan.stayCityName })} ${st('If you have a place there, tap “Already booked”.')}`
            : st('No stay in {city} is available for your dates and group. Change your dates, or continue without a stay.', { city: plan.stayCityName })}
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
      {(!plan.staysReady || suggestions.length > 0) && <StayEscape />}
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
  const area = service && /[\p{L}]/u.test(service.location ?? '') ? service.location! : plan.stayCityName
  const facts = service
    ? ([
        [st('Type'), st(kindLabelOf(service))],
        service.level && [st('Level'), st(LEVEL_LABEL[service.level])],
        suggestion?.capacity !== null && suggestion?.capacity !== undefined && [sleeps(suggestion.capacity), party(plan.draft.adults, plan.draft.children)],
        service.details?.rooms && [st('Rooms'), String(service.details.rooms)],
        service.details?.baths && [st('Bathrooms'), String(service.details.baths)],
        service.details?.areaM2 && [st('Size'), `${service.details.areaM2} m²`],
        service.minNights > 1 && [st('Minimum nights'), nights(service.minNights)],
        suggestion?.distanceKm !== null && suggestion?.distanceKm !== undefined && [st('From the airport'), st('{distance} in a straight line', { distance: length(suggestion.distanceKm) })],
      ].filter(Boolean) as [string, string][])
    : []
  const chef = service && plan.services?.find((one) => isHouseChef(one) && one.partnerId === service.partnerId && one.priceCents > 0)
  if (chef) facts.push([st('Private chef'), st(chef.unit === 'person' ? 'On request, from {price} per person' : 'On request, from {price} per dinner', { price: plan.money(chef.priceCents) })])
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
              <small>{suggestion.totalCents !== null ? st('{price} for {nights}', { price: plan.money(suggestion.totalCents), nights: nights(plan.stayNights) }) : st('Price on request')}</small>
              {suggestion.nightlyCents !== null && <b>{plan.money(suggestion.nightlyCents)} <small>{st('average per night')}</small></b>}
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
                  <dt>{nights(plan.stayNights)}</dt>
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
                  <b>{st('{distance} from the airport, in a straight line', { distance: length(suggestion.distanceKm) })}</b>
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

/** One screen: what kind he prefers, and under it the stays ranked from everything chosen before. */
function StayStep() {
  const plan = usePlan()
  const st = useSt()
  const { mode } = useStage()
  const { draft } = plan
  const problem = plan.problemFor('stay')
  return (
    <>
      {/* First the city, then the choice for that city alone. */}
      <StayBase />
      <StayCities>
      <Segmented
          label={plan.stayCityName ? st('Your stay in {city}', { city: plan.stayCityName }) : st('Your stay')}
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
            if (stayMode === 'booked' && !draft.stayName && mode === 'sheet') window.setTimeout(focusSearch, 30)
          }}
        />
      <div key={`${plan.stayIndex}:${draft.stayMode}`} className="pl-part">
      {draft.stayMode === 'recommend' ? (
        <StaySuggestions />
      ) : (
        <>
          <PlaceSearch step="stay" />
          {draft.stayName && (
            <div className="pl-booked">
              <i>
                <BedDouble size={20} aria-hidden="true" />
              </i>
              <span>
                <b dir="auto">{draft.stayName}</b>
                <small dir="auto">{draft.stayPlace ? shortAddress(draft.stayPlace.address, draft.stayName) || plan.stayCityName : st('We confirm the address with you on WhatsApp.')}</small>
              </span>
              <button type="button" className="pl-round" aria-label={st('Change stay')} onClick={focusSearch}>
                <PencilLine size={17} aria-hidden="true" />
              </button>
            </div>
          )}
          <Problem>{problem && st(problem)}</Problem>
          {draft.stayPlace && <DriveLine />}
        </>
      )}
      </div>
      </StayCities>
      <StayDetail />
      <StaySpot />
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
  driver: { label: 'Private driver', hint: 'Airport transfers, travel between cities and out-of-town activities', Icon: Car },
  rental: { label: 'Rent a car', hint: 'You drive, for the whole trip or only some days', Icon: CarFront },
  none: { label: 'No transport', hint: 'You get around on your own', Icon: Footprints },
}

/** Without a driver or a car: on a trip with several cities that means trains, buses and shared taxis. */
const BY_PUBLIC = { label: 'Public transport', hint: 'Train, bus or shared taxi between cities, on foot or by taxi inside them', Icon: TrainFront }
const rideOf = (mode: TransportMode, journeys: readonly unknown[]) => (mode === 'none' && journeys.length > 0 ? BY_PUBLIC : RIDES[mode])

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

/** The drivers of the city who are free on his dates, with their own prices. */
function Drivers() {
  const plan = usePlan()
  const st = useSt()
  const { rides } = plan
  if (rides === null) return <span className="pl-bone pl-rides-bone" aria-hidden="true" />
  if (rides.length === 0) return <p className="pl-hint">{st('No driver is available in {city} for your dates and group. Rent a car, or get around on your own.', { city: plan.cityName })}</p>
  return (
    <ul className="pl-rides" aria-label={st('Drivers available for your dates')}>
      {rides.map((one) => (
        <li key={one.id}>
          <i>
            <Car size={18} aria-hidden="true" />
          </i>
          <span>
            <b dir="auto">{cleanServiceTitle(one.title)}</b>
            <small>{[one.terms && cleanServiceTitle(one.terms.name), one.capacity && st('Up to {n} travellers', { n: one.capacity })].filter(Boolean).join(' · ')}</small>
          </span>
          <em>
            {one.details?.ride === 'fare'
              ? st('Price by distance')
              : priceOf(one.priceCents) === null
                ? st('Price on request')
                : st(one.unit === 'day' ? '{price} a day' : '{price} per trip', { price: plan.money(one.priceCents) })}
          </em>
        </li>
      ))}
    </ul>
  )
}

function TransportStep() {
  const plan = usePlan()
  const st = useSt()
  const carsAvailable = useCarsAvailable()
  const { mode: stage } = useStage()
  const fleet = useFleet()
  const { draft, cars, car, agencies, rideTab: tab } = plan
  const sheet = stage === 'sheet'
  const problem = plan.problemFor('driver')
  return (
    <>
      <div className="pl-journeys pl-ride-tabs">
        <Segmented
          label={st('How will you get around?')}
          value={tab}
          options={[
            { value: 'ways', label: st('Your journeys'), Icon: Route },
            { value: 'car', label: st('Rent a car'), Icon: CarFront },
          ]}
          onChange={plan.setRideTab}
        />
      </div>
      {tab === 'ways' && <Journeys />}
      {tab === 'car' && draft.transportMode !== 'rental' && (
        <>
          <button
            type="button"
            className="pl-date pl-rent"
            data-empty
            onClick={() => {
              plan.pickTransport('rental')
              // On a phone the catalogue opens at once: choosing a car is the next thing to do.
              if (sheet) plan.openLayer('cars')
            }}
          >
            <CarFront size={20} aria-hidden="true" />
            <span>
              <small>{st(RIDES.rental.hint)}</small>
              <b>{st('Choose your car')}</b>
            </span>
          </button>
          <p className="pl-hint">{st('Your journeys on the days you have the car are then made with it. You can change each one.')}</p>
        </>
      )}
      {tab === 'car' && draft.transportMode === 'rental' && (
        <>
          <CarDaysPicker />
          {plan.carsFailed ? (
            <div className="pl-days-off" role="alert" data-field="car">
              <p>{st('The rental cars could not be loaded. Try again, or choose a private driver.')}</p>
              <button type="button" className="pl-days-key" onClick={plan.loadOffers}>
                <RotateCw size={16} aria-hidden="true" />
                {st('Try again')}
              </button>
            </div>
          ) : cars !== null && agencies.length === 0 ? (
            <>
              <p className="pl-hint">{st('No rental car is available in {city} for your dates and group. Choose a private driver, or change your dates.', { city: plan.cityName })}</p>
              <Problem>{plan.problemFor('car') && st(plan.problemFor('car')!)}</Problem>
            </>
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
              {cars !== null && plan.driverMin !== null && <p className="pl-hint">{st('Required. The main driver must be at least {n} years old.', { n: plan.driverMin })}</p>}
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
          <button type="button" className="pl-days-key pl-rent-off" onClick={() => plan.set({ transportMode: 'driver', carId: null, agencyId: null, carDays: null })}>
            <X size={16} aria-hidden="true" />
            {st('Do not rent a car')}
          </button>
        </>
      )}
      <JourneySheet drivers={<Drivers />} />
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
              <span>{st(car ? 'Done' : agencies.length > 0 ? 'Choose for me' : 'Close')}</span>
              <i aria-hidden="true">
                <Check size={18} />
              </i>
            </button>
          </>
        }
      >
        {plan.carsFailed ? (
          <p className="pl-hint">{st('The rental cars could not be loaded. Try again, or choose a private driver.')}</p>
        ) : cars === null ? (
          <CarBones />
        ) : agencies.length === 0 ? (
          <p className="pl-empty">{st('No rental car is available in {city} for your dates and group. Choose a private driver, or change your dates.', { city: plan.cityName })}</p>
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
    <button type="button" data-card-id={one.id} className="pl-stay pl-car" data-on={on || undefined} aria-pressed={on} aria-label={`${st(on ? 'Selected' : 'Choose')}: ${cleanServiceTitle(one.title)}, ${say(GEARBOX[car.gearbox])}, ${st('{price} a day', { price: plan.money(price.day) })}, ${st('{price} in total', { price: plan.money(price.total) })}`} onClick={() => plan.set({ carId: on ? null : one.id })}>
      <span className="pl-car-photo">
        {one.imageUrl && !broken ? (
          // eslint-disable-next-line @next/next/no-img-element -- the agency's own photo, on its own site
          <img src={one.imageUrl} alt="" loading="lazy" onError={() => setBroken(true)} />
        ) : (
          <CarFront size={40} strokeWidth={1.4} aria-hidden="true" />
        )}
        {one.level && <em>{st(LEVEL_LABEL[one.level])}</em>}
      </span>
      {(!one.imageUrl || broken) && <small>{st('No photos yet')}</small>}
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
      <ChefChoice />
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
  const { locale } = useLanguage()
  // The draft keeps its budget in euros, as the API does; he reads and writes it in his currency.
  const { currency, exchange } = useCurrency()
  const rate = exchange.rates?.[currency] ?? 1
  /** 500 dirhams are as round as 50 euros: the slider and the quick amounts move in steps he would say. */
  const scale = [10, 5, 2].find((one) => rate >= one * 0.7) ?? 1
  const [typed, setTyped] = useState<{ text: string; budget: string; currency: string } | null>(null)
  const inHis = (euros: number) => Math.round(euros * rate)
  const budgetText = typed && typed.budget === draft.budget && typed.currency === currency ? typed.text : draft.budget && String(inHis(Number(draft.budget)))
  const setBudget = (text: string) => {
    const budget = !text ? '' : currency === 'EUR' ? text : String(Math.round((Number(text) / rate) * 100) / 100)
    setTyped({ text, budget, currency })
    plan.set({ budget })
  }
  const budgetNow = Number(budgetText) || 0
  const share = Math.min(1, Math.max(0, (budgetNow / scale - BUDGET_RANGE.min) / (BUDGET_RANGE.max - BUDGET_RANGE.min)))
  const budgetLabel = st('Total budget (EUR)').replace(/\((?:EUR|يورو)\)/, `(${currency})`)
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
            <span aria-hidden="true">{CURRENCY_SIGN[currency]}</span>
            <input
              data-field="budget"
              inputMode="numeric"
              autoComplete="off"
              maxLength={7}
              placeholder={st('e.g. 3000')}
              value={budgetText}
              aria-label={budgetLabel}
              aria-invalid={problem ? true : undefined}
              style={{ width: `${Math.max(2, budgetText.length || 4)}ch` }}
              onFocus={(event) => event.target.select()}
              onChange={(event) => setBudget(event.target.value.replace(/\D/g, ''))}
            />
          </label>
          <div className="pl-budget-chips" role="group" aria-label={budgetLabel}>
            {[500, 1000, 1500, 2500, 4000].map((one) => one * scale).map((quick) => (
              <button
                key={quick}
                type="button"
                className="pl-opt pl-budget-chip"
                data-on={budgetNow === quick || undefined}
                aria-pressed={budgetNow === quick}
                onClick={() => setBudget(String(quick))}
              >
                {writePrice(quick * 100, INTL_TAG[locale], { currency, rates: null }, { maximumFractionDigits: 0 })}
              </button>
            ))}
          </div>
          <input
            type="range"
            className="pl-range"
            min={BUDGET_RANGE.min * scale}
            max={BUDGET_RANGE.max * scale}
            step={BUDGET_RANGE.step * scale}
            value={Math.min(BUDGET_RANGE.max * scale, Math.max(BUDGET_RANGE.min * scale, budgetNow))}
            aria-label={budgetLabel}
            aria-valuetext={plan.money(plan.budgetCents)}
            style={{ '--t': share } as CSSProperties}
            onChange={(event) => setBudget(event.target.value)}
          />
          {plan.budgetCents > 0 && (
            <p className="pl-budget-context">
              {st('About {perPerson} per person · {perNight} per night for the whole group', {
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
      {field('name', 'Full name', { type: 'text', autoComplete: 'name', maxLength: 120, placeholder: st('First and last name') })}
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
        <p className="pl-hint">{st('Required: partners confirm on WhatsApp, and your itinerary link arrives there. Email is only a second contact.')} {st('Your name and number are seen only by Safar and the partners of this trip, to answer your request.')}</p>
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
  const { title } = useJourney()
  const ride = rideOf(draft.transportMode, plan.journeys)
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
              {draft.startDate && day(draft.startDate, { day: 'numeric', month: 'short' })}
              {' · '}
              {plan.clockChosen ? <bdi dir="ltr">{draft.clock}</bdi> : st('Time to confirm')}
              {draft.flight.trim() && <> · <bdi dir="ltr">{draft.flight.trim()}</bdi></>}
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
      <RoadNote />
      <PlanDays />
      <h3 className="pl-slip-head">{st('Check your choices')}</h3>
      <div className="pl-slip">
        <ul className="pl-slip-rows">
          {plan.destinations.filter((one) => !one.comingSoon).length > 1 && row('city', MapPin, 'Your route', 'Change city', plan.citiesName || plan.cityName, plan.legs.length > 1 ? plan.legs.map((leg) => `${placeName(leg.city, locale)}: ${nights(leg.nights)}`).join(' · ') : undefined)}
          {row('guests', UsersRound, 'Travellers', 'Change travellers', party(draft.adults, draft.children), draft.startDate && `${nights(draft.nights)} · ${st('Departure')}: ${day(leave)} · ${plan.leavesFrom && plan.leavesFrom !== airport ? `${placeName(plan.leavesFrom.city, locale)} · ` : ''}${draft.leaveClock ? `\u2066${draft.leaveClock}\u2069` : st('Time to confirm')}${draft.returnFlight.trim() ? ` · \u2066${draft.returnFlight.trim()}\u2069` : ''}`)}
          {row('level', LEVEL_INFO[plan.level].Icon, 'Comfort & budget', 'Change budget', draft.budgetMode === 'set' ? st('I have a budget') : st(LEVEL_LABEL[draft.level]), draft.budgetMode === 'set' ? st('Total budget {amount}', { amount: plan.money(plan.budgetCents) }) : st('Estimated from your comfort level'))}
          {draft.stayMode === 'booked' && plan.legs.length === 1
            ? row('stay', BedDouble, 'Your stay', 'Change stay', draft.stayName, [st('Already booked by you'), drive].filter(Boolean).join(' · '))
            : plan.legs.length > 1
              ? row('stay', BedDouble, 'Your stay', 'Change stay', plan.legs.map((leg) => `${placeName(leg.city, locale)}: ${plan.bookedIn(leg.key) ? `${draft.cityBooked[leg.key]!.name} (${st('Already booked by you')})` : cleanServiceTitle((plan.services ?? []).find((one) => one.id === draft.cityStays[leg.key])?.title) || st('We will choose for you')}`).join(' · '))
            : plan.stay
              ? row('stay', BedDouble, 'Your stay', 'Change stay', cleanServiceTitle(plan.stay.title), [priceOf(plan.stay.priceCents) !== null ? st('{price} average per night', { price: plan.money(plan.nightly(plan.stay)) }) : st('Price on request'), drive].filter(Boolean).join(' · '))
              : row('stay', kind.Icon, 'Your stay', 'Change stay', draft.stayKind ? st(kind.label) : st('We will choose for you'), st('Our local partner confirms your riad or hotel before you pay anything.'))}
          {row(
            'transport',
            ride.Icon,
            'Transport',
            'Change transport',
            plan.car ? cleanServiceTitle(plan.car.title) : st(ride.label),
            [
              ...(plan.car ? [plan.car.terms?.name, plan.money(plan.carPrice(plan.car).total)] : [draft.transportMode === 'rental' ? st('We will choose the car for you') : plan.ways.length === 0 && st(ride.hint)]),
              draft.transportMode === 'rental' && draft.carDays && `${day(addDaysIso(draft.startDate, plan.carRent.from))} – ${day(addDaysIso(draft.startDate, plan.carRent.to))}`,
              ...plan.ways.map((way) => `${way.journey ? title(way.journey) : st(way.kind === 'in' ? 'From the airport to your stay' : 'From your stay to the airport')}: ${st(JOURNEY_INFO[way.mode].label)}`),
            ]
              .filter(Boolean)
              .map((one) => `\u2068${one}\u2069`)
              .join(' · '),
          )}
          {row(
            'interests',
            Sparkles,
            'Interests',
            'Change interests',
            draft.interests.length + plan.outings.length > 0 ? [...draft.interests.map((one) => plan.interestList.find((row) => row.key === one)?.label ?? st(INTEREST_INFO[one]?.label ?? one)), ...plan.outings.map((one) => cleanServiceTitle(one.title))].join(', ') : st('We will choose activities for you'),
            `${st(PACE_INFO[draft.pace].label)} · ${st(PACE_INFO[draft.pace].hint)}`,
          )}
          {draft.chef && plan.chefsAround &&
            row(
              'interests',
              ChefHat,
              'Private chef',
              'Change your private chef',
              st(draft.chef.evenings === 'one' ? 'One dinner' : 'Every evening'),
              plan.chefId ? cleanServiceTitle(plan.chefs.find((one) => one.id === plan.chefId)?.title) : st('We will choose the chef for you'),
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
  if (plan.step === 'arrival') notes.push(st(HINTS[arrivalTimeOf(draft.clock)]))
  if (plan.step === 'guests') {
    if (plan.legs.length > 1)
      notes.push(st('Your trip covers {cities}. We plan a stay in each city and the transfers between them.', { cities: plan.legs.map((leg) => placeName(leg.city, locale)).join(' · ') }))
    if (draft.children > 0) notes.push(st('Children count as travellers in the price. We tell each partner how many there are.'))
  }
  if (plan.step === 'stay') {
    if (draft.stayMode === 'booked') {
      notes.push(plan.far ? st('We plan every day around it.') : st('We plan around it and take you there from the airport.'))
    } else if (plan.stay) {
      notes.push(plan.far ? st('We plan every day around it.') : st('We plan around it and take you there from the airport.'))
    } else if (plan.services !== null && plan.allStays.length === 0) {
      notes.push(st('No stays are on the map in {city} yet. A local partner confirms your riad or hotel before you pay anything.', { city: plan.cityName }))
    } else {
      notes.push(st('Choose a stay, or let us pick the best fit for you.'))
    }
  }
  if (plan.step === 'transport') {
    if (draft.transportMode === 'driver')
      notes.push(st('A local private driver for the airport, the road between your cities and out-of-town activities. Airport and intercity rides are priced by distance or at a fixed price; your itinerary shows which.'))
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
