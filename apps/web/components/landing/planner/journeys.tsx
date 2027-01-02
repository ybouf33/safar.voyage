'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { BusFront, Car, CarFront, CarTaxiFront, Check, ExternalLink, ChevronLeft, ChevronRight, PlaneLanding, PlaneTakeoff, Route, Signpost, TrainFront, type LucideIcon } from 'lucide-react'
import { addDaysIso, airportOptions, arrivesAfter, oncfBookUrl, type TrainDeparture, type TrainSearchDto, carPeriod, convertCents, fareOf, faresBetween, isPublicMode, journeyOptions, legOn, type AirportMode, type GeoRouteDto, type Journey, type JourneyMode } from '@safar/shared'
import { apiPath } from '@/lib/api'
import { useCurrency, writePrice } from '@/lib/currency'
import { INTL_TAG } from '../format'
import { placeName } from '../home/names'
import { useLanguage } from '../language'
import { useSt } from '../start-i18n'
import { Opt, Segmented } from './parts'
import { Pop } from './pop'
import { useWayLines } from '../trip/ways'
import { usePlan, type Way } from './use-planner'
import { useDay, useDrive } from './when'

/** The roads from one city to the next: what he takes, what it costs, and the days of his rental car. */

export const JOURNEY_INFO: Record<JourneyMode, { label: string; Icon: LucideIcon }> = {
  driver: { label: 'Private driver', Icon: Car },
  rental: { label: 'Your rental car', Icon: CarFront },
  train: { label: 'Train', Icon: TrainFront },
  bus: { label: 'Bus', Icon: BusFront },
  taxi: { label: 'Shared taxi', Icon: CarTaxiFront },
  own: { label: 'I arrange it myself', Icon: Signpost },
}

/** Words for one journey, the same on every page that shows it. */
export function useJourney() {
  const st = useSt()
  const { locale } = useLanguage()
  const { time } = useDrive()
  const { exchange } = useCurrency()
  const one = (mad: number) =>
    exchange.rates
      ? writePrice(convertCents(mad * 100, 'MAD', 'EUR', exchange.rates), INTL_TAG[locale], exchange, { minimumFractionDigits: 0, maximumFractionDigits: 0 })
      : new Intl.NumberFormat(INTL_TAG[locale], { style: 'currency', currency: 'MAD', maximumFractionDigits: 0 }).format(mad)
  /** Published fares are kept in dirhams, and written in the currency he reads. */
  const fare = (low: number, high: number) => (one(low) === one(high) ? one(low) : `\u2068${one(low)}\u2069 – \u2068${one(high)}\u2069`)
  const title = ({ from, to }: Pick<Journey, 'from' | 'to'>) => st('{from} → {to}', { from: placeName(from, locale), to: placeName(to, locale) })
  /** What the ticket is, and that he buys it himself; or who takes care of the road. */
  const about = (journey: Journey) => {
    const ticket = fareOf(journey)
    if (ticket) return [journey.ticket && ticketHours(journey.ticket), ticket.operator, st('about {time}', { time: time(ticket.minutes * 60) }), st('you buy the ticket yourself')].filter(Boolean).join(' · ')
    if (isPublicMode(journey.mode)) return st('you buy the ticket yourself')
    return st(journey.mode === 'rental' ? 'You drive this road yourself' : journey.mode === 'own' ? 'Not included: you arrange it yourself' : 'Priced in your itinerary')
  }
  return { fare, title, about }
}

/** From departure to arrival, as on the ticket. */
export const ticketHours = (ticket: TrainDeparture) => `\u2066${ticket.departs} – ${ticket.arrives}${arrivesAfter(ticket) > 0 ? ` (+${arrivesAfter(ticket)})` : ''}\u2069`

/** ONCF's page for one journey, where he buys the ticket. */
export function BuyTicket({ from, to, date }: { from: string; to: string; date: string }) {
  const st = useSt()
  const url = oncfBookUrl(from, to, date)
  return url ? (
    <a className="pl-buy" href={url} target="_blank" rel="noopener noreferrer">
      {st('Buy the ticket at ONCF')}
      <ExternalLink size={15} aria-hidden="true" />
    </a>
  ) : null
}

/** How long a way takes: what its ticket says, otherwise the drive. */
export const waySeconds = (way: Way, line: GeoRouteDto) => (way.journey && fareOf(way.journey)?.minutes ? fareOf(way.journey)!.minutes * 60 : line.seconds)

/** What every journey is called, and the line under its name. */
function useWayText() {
  const plan = usePlan()
  const st = useSt()
  const day = useDay()
  const { locale } = useLanguage()
  const { time, length } = useDrive()
  const { title } = useJourney()
  const lines = useWayLines(plan.ways.map(({ from, to, fromCity, toCity, mode }) => ({ from, to, fromCity, toCity, train: mode === 'train' })))
  return plan.ways.map((way, i) => {
    const { journey } = way
    const line = lines[i]
    const ticket = journey ? fareOf(journey) : null
    return {
      name: journey ? title(journey) : st(way.kind === 'in' ? 'From the airport to your stay' : 'From your stay to the airport'),
      facts: [
        plan.draft.startDate && day(addDaysIso(plan.draft.startDate, way.day)),
        !journey && placeName(way.kind === 'in' ? way.toCity : way.fromCity, locale),
        journey?.ticket && ticketHours(journey.ticket),
        ticket ? time(ticket.minutes * 60) : line && time(waySeconds(way, line)),
        line && length(line.meters / 1000),
      ]
        .filter(Boolean)
        .map((one) => `\u2068${one}\u2069`)
        .join(' · '),
    }
  })
}

const WAY_ICON = { in: PlaneLanding, out: PlaneTakeoff, road: Route } as const
/** In three words: a driver, public transport, or the car he rents. */
const BY_PUBLIC: { label: string; Icon: LucideIcon } = { label: 'Public transport', Icon: BusFront }

/** From landing to take-off, one by one. A tap opens the sheet of that journey, with its road on the map. */
export function Journeys() {
  const plan = usePlan()
  const st = useSt()
  const texts = useWayText()
  const { fare } = useJourney()
  const { ways, draft } = plan
  const rents = draft.transportMode === 'rental'
  return (
    <section className="pl-journeys" aria-label={st('Your journeys')}>
      <p className="pl-hint">{st(ways.length > 0 ? 'Tap a journey to choose its transport.' : 'Choose your airport and your cities to see your journeys here.')}</p>
      {ways.map((way, i) => {
        const Icon = WAY_ICON[way.kind]
        const Mode = JOURNEY_INFO[way.mode]
        const ticket = way.journey ? fareOf(way.journey) : null
        return (
          <button key={way.id} type="button" className="pl-journey" aria-haspopup="dialog" onClick={() => plan.openRide(way.id)}>
            <i aria-hidden="true">
              <Icon size={18} />
            </i>
            <span>
              <b dir="auto">{texts[i]!.name}</b>
              <small>{texts[i]!.facts}</small>
              <em>
                <Mode.Icon size={14} aria-hidden="true" />
                {[st(Mode.label), ticket && st('{price} per person', { price: fare(ticket.lowMad, ticket.highMad) })].filter(Boolean).join(' · ')}
              </em>
            </span>
            <ChevronRight size={18} className="rtl:-scale-x-100" aria-hidden="true" />
          </button>
        )
      })}
      {!rents && (
        <>
          <p className="pl-swap-label">{st('For all journeys')}</p>
          <div className="pl-kinds" role="group" aria-label={st('For all journeys')}>
            {(['driver', 'none'] as const).map((mode) => {
              const { label, Icon } = mode === 'driver' ? JOURNEY_INFO.driver : BY_PUBLIC
              return (
                <Opt key={mode} on={draft.transportMode === mode && plan.sameForAll} className="pl-kind" onPick={() => plan.pickTransport(mode)}>
                  <Icon size={16} aria-hidden="true" />
                  <span>{st(label)}</span>
                </Opt>
              )
            })}
          </div>
          <p className="pl-hint">{st('This also covers your out-of-town activities.')}</p>
        </>
      )}
    </section>
  )
}

/** What ONCF sells on one road that day, asked when its sheet opens. Null while it answers. */
function useTrains(from: string, to: string, date: string | null, open: boolean) {
  const key = open && date ? `/trains?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&date=${date}` : null
  const [held, setHeld] = useState<{ key: string; answer: TrainSearchDto } | null>(null)
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    if (!key) return
    const gone = new AbortController()
    setHeld((now) => (now?.key === key && now.answer.status !== 'unavailable' ? now : null))
    fetch(apiPath(key), { signal: gone.signal })
      .then((response) => (response.ok ? (response.json() as Promise<TrainSearchDto>) : Promise.reject(new Error(String(response.status)))))
      .then((answer) => setHeld({ key, answer }))
      .catch(() => !gone.signal.aborted && setHeld({ key, answer: { status: 'unavailable', departures: [], bookUrl: null } }))
    return () => gone.abort()
  }, [key, turn])
  return { trains: held && held.key === key ? held.answer : null, retry: () => setTurn((now) => now + 1) }
}

const SHOWN = 6

/** One departure, drawn as the ticket he will hold: stub, perforation, price. */
function RailTicket({ one, from, to, picked, onPick }: { one: TrainDeparture; from: string; to: string; picked: boolean; onPick: () => void }) {
  const st = useSt()
  const { locale } = useLanguage()
  const { time } = useDrive()
  const { fare } = useJourney()
  const Icon = one.by === 'coach' ? BusFront : TrainFront
  const kind = st(one.by === 'coach' ? 'Supratours coach' : one.by === 'both' ? 'Train, then coach' : one.fast ? 'Al Boraq train' : 'Train')
  const after = arrivesAfter(one)
  return (
    <button type="button" className="pl-train" data-on={picked || undefined} aria-pressed={picked} onClick={onPick}>
      <span className="pl-train-main">
        <span className="pl-train-top">
          <em>
            <Icon size={15} aria-hidden="true" />
            {kind}
          </em>
          <em>{st(one.changes === 0 ? 'Direct' : one.changes === 1 ? '1 change' : '{n} changes', { n: one.changes })}</em>
        </span>
        <span className="pl-train-route">
          <span className="pl-train-stop">
            <b dir="ltr">{one.departs}</b>
            <small>{placeName(from, locale)}</small>
          </span>
          <span className="pl-train-line" aria-hidden="true">
            <i />
            <small>{time(one.minutes * 60)}</small>
            <i />
          </span>
          <span className="pl-train-stop pl-train-stop-end">
            <b dir="ltr">
              {one.arrives}
              {after > 0 && <sup>+{after}</sup>}
            </b>
            <small>{placeName(to, locale)}</small>
          </span>
        </span>
      </span>
      <span className="pl-train-stub">
        <b>{fare(one.priceMad, one.priceMad)}</b>
        <small>{st('per person')}</small>
        {picked && (
          <i className="pl-train-check" aria-hidden="true">
            <Check size={14} />
          </i>
        )}
      </span>
    </button>
  )
}

/** While ONCF answers: a train running its track, and the tickets taking shape under it. */
function RailLoading({ from, to }: { from: string; to: string }) {
  const st = useSt()
  const { locale } = useLanguage()
  return (
    <div className="pl-train-wait" role="status" aria-live="polite">
      <div className="pl-train-track" aria-hidden="true">
        <span className="pl-train-runner">
          <TrainFront size={30} />
        </span>
        <span className="pl-train-sleepers" />
      </div>
      <p>
        <b>{st('Searching ONCF…')}</b>
        <small>{st('{from} → {to}', { from: placeName(from, locale), to: placeName(to, locale) })}</small>
      </p>
      {[0, 1, 2].map((one) => (
        <span key={one} className="pl-train-bone" aria-hidden="true" />
      ))}
    </div>
  )
}

/** The second sheet: ONCF departures for this road, as tickets to choose from. */
function TrainSheet({
  open,
  onClose,
  journey,
  date,
  facts,
  trains,
  retry,
  onPickTicket,
  onDriver,
  onPublic,
}: {
  open: boolean
  onClose: () => void
  journey: Journey
  date: string
  facts: string
  trains: TrainSearchDto | null
  retry: () => void
  onPickTicket: (one: TrainDeparture) => void
  onDriver: () => void
  onPublic: () => void
}) {
  const st = useSt()
  const departures = trains?.departures ?? []
  const same = (one: TrainDeparture) => journey.ticket?.departs === one.departs && journey.ticket.by === one.by
  const [all, setAll] = useState(false)
  useEffect(() => {
    if (open) setAll(departures.findIndex(same) >= SHOWN)
    // Only when the sheet opens: the list itself must not fold back under his finger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  const empty = trains && trains.status !== 'ok'
  return (
    <Pop
      stacked
      tall
      open={open}
      title={st('Choose your train')}
      onClose={onClose}
      foot={
        journey.ticket ? (
          <button type="button" className="pl-cta pl-clock-done" onClick={onClose}>
            <span>{st('Done')}</span>
            <i aria-hidden="true">
              <Check size={18} />
            </i>
          </button>
        ) : undefined
      }
    >
      <p className="pl-hint pl-ride-facts">{facts}</p>
      {!trains ? (
        <RailLoading from={journey.from} to={journey.to} />
      ) : empty ? (
        <div className="pl-train-empty">
          <span className="pl-train-empty-icon" aria-hidden="true">
            <TrainFront size={26} />
          </span>
          <p>{trains.status === 'none' ? st('ONCF has no train or coach on this road that day') : st('ONCF is not answering right now. Tap to try again.')}</p>
          {trains.status === 'unavailable' && (
            <button type="button" className="pl-train-retry" onClick={retry}>
              {st('Try again')}
            </button>
          )}
          <div className="pl-train-fallbacks">
            <button type="button" onClick={onDriver}>
              <Car size={17} aria-hidden="true" />
              {st('Take a private driver instead')}
            </button>
            <button type="button" onClick={onPublic}>
              <BusFront size={17} aria-hidden="true" />
              {st('Use public transport instead')}
            </button>
          </div>
        </div>
      ) : (
        <div className="pl-train-list" role="group" aria-label={st('Departures')}>
          {(all ? departures : departures.slice(0, SHOWN)).map((one) => (
            <RailTicket key={`${one.departs}${one.by}`} one={one} from={journey.from} to={journey.to} picked={same(one)} onPick={() => onPickTicket(one)} />
          ))}
          {!all && departures.length > SHOWN && (
            <button type="button" className="pl-suggest-more" onClick={() => setAll(true)}>
              {st('Show all {n} departures', { n: departures.length })}
            </button>
          )}
          {journey.ticket && <BuyTicket from={journey.from} to={journey.to} date={date} />}
          <p className="pl-hint">{st('Times and prices from ONCF for one adult seat. You buy the ticket yourself; it is not in your total.')}</p>
        </div>
      )}
    </Pop>
  )
}

/** One journey: how he makes it. The map over the sheet shows where it starts, where it ends and its road. */
export function JourneySheet({ drivers }: { drivers: ReactNode }) {
  const plan = usePlan()
  const st = useSt()
  const { time } = useDrive()
  const texts = useWayText()
  const { fare, about } = useJourney()
  const { ways, route, draft } = plan
  const at = Math.max(0, ways.findIndex((one) => one.id === plan.rideId))
  const way = ways[at]
  const open = plan.layer === 'ride' && plan.step === 'transport' && way !== undefined
  const date = plan.draft.startDate && way ? addDaysIso(plan.draft.startDate, way.day) : null
  const { trains, retry } = useTrains(way?.journey?.from ?? '', way?.journey?.to ?? '', date, open && Boolean(way?.journey))
  /** The journey whose train sheet is open over this one. */
  const [trainFor, setTrainFor] = useState<string | null>(null)
  if (!way) return null
  const { journey } = way
  const options: JourneyMode[] = journey ? journeyOptions(route, journey) : airportOptions(route, way.day)
  const published = journey ? faresBetween(journey.from, journey.to) : []
  const fares = published.filter((one) => one.mode !== 'train')
  const byTrain = Boolean(journey?.ticket) || way.mode === 'train'
  const departures = trains?.departures ?? []
  const cheapest = Math.min(...departures.map((one) => one.priceMad))
  const trainHint = !date
    ? st('Choose your dates first')
    : !trains
      ? st('Searching ONCF…')
      : trains.status === 'unavailable'
        ? st('ONCF is not answering right now. Tap to try again.')
        : trains.status === 'none'
          ? st('ONCF has no train or coach on this road that day')
          : st(departures.every((one) => one.by === 'coach') ? 'No train on this road: ONCF sells its Supratours coach, from {price}' : departures.length === 1 ? 'One departure with ONCF, {price}' : '{n} departures with ONCF, from {price}', { n: departures.length, price: fare(cheapest, cheapest) })
  const pick = (mode: JourneyMode) => (journey ? plan.pickJourney(journey, mode) : plan.pickAirportRide(way.kind === 'in' ? 'in' : 'out', mode as AirportMode))
  const byPublic = !byTrain && (way.mode === 'own' || isPublicMode(way.mode))
  const rents = draft.transportMode === 'rental'
  const hasCar = options.includes('rental')
  const big = (key: string, { label, Icon }: { label: string; Icon: LucideIcon }, hint: string, on: boolean, onPick: () => void, disabled = false) => (
    <Opt key={key} on={on} disabled={disabled} className="pl-level" onPick={onPick}>
      <Icon size={24} aria-hidden="true" />
      <span>
        <strong>{st(label)}</strong>
        <small>{hint}</small>
      </span>
    </Opt>
  )
  return (
    <>
    <Pop
      mapThrough
      half
      open={open}
      title={texts[at]!.name}
      onClose={plan.closeLayer}
      foot={
        <>
          {ways.length > 1 && (
            <div className="pl-ride-steps">
              <button type="button" className="pl-round" disabled={at === 0} aria-label={st('Previous journey')} onClick={() => plan.openRide(ways[at - 1]!.id)}>
                <ChevronLeft size={18} className="rtl:-scale-x-100" aria-hidden="true" />
              </button>
              <small>{st('{n} of {total}', { n: at + 1, total: ways.length })}</small>
              <button type="button" className="pl-round" disabled={at === ways.length - 1} aria-label={st('Next journey')} onClick={() => plan.openRide(ways[at + 1]!.id)}>
                <ChevronRight size={18} className="rtl:-scale-x-100" aria-hidden="true" />
              </button>
            </div>
          )}
          <button type="button" className="pl-cta pl-clock-done" onClick={plan.closeLayer}>
            <span>{st('Done')}</span>
            <i aria-hidden="true">
              <Check size={18} />
            </i>
          </button>
        </>
      }
    >
      <p className="pl-hint pl-ride-facts">{texts[at]!.facts}</p>
      <div className="pl-levels" role="group" aria-label={`${st('How do you make this journey?')} ${texts[at]!.name}`}>
        {big('driver', JOURNEY_INFO.driver, st('A local driver takes you from door to door'), way.mode === 'driver', () => pick('driver'))}
        {journey &&
          big(
            'train',
            JOURNEY_INFO.train,
            trainHint,
            byTrain,
            () => {
              if (trains?.status === 'unavailable') retry()
              setTrainFor(way.id)
            },
            !date,
          )}
        {big(
          'public',
          BY_PUBLIC,
          st(journey ? (fares.length > 0 ? 'Bus or shared taxi: you buy the ticket yourself' : 'We know no fare for this road: you arrange it yourself') : 'Taxi, or a bus or train where there is one: you pay it yourself'),
          byPublic,
          () => !byPublic && pick(options.find((one) => one === 'bus' || one === 'taxi') ?? 'own'),
        )}
        {byPublic && fares.length > 0 && (
          <div className="pl-tickets" role="group" aria-label={st('Public transport')}>
            {fares.map((one) => {
              const { label, Icon } = JOURNEY_INFO[one.mode]
              return (
                <Opt key={one.mode} on={way.mode === one.mode && !journey?.ticket} className="pl-ticket-opt" onPick={() => pick(one.mode)}>
                  <Icon size={18} aria-hidden="true" />
                  <span>
                    <b>{st(label)}</b>
                    <small>{[one.operator, st('about {time}', { time: time(one.minutes * 60) })].filter(Boolean).join(' · ')}</small>
                  </span>
                  <em>{st('{price} per person', { price: fare(one.lowMad, one.highMad) })}</em>
                </Opt>
              )
            })}
            <Opt on={way.mode === 'own'} className="pl-ticket-opt" onPick={() => pick('own')}>
              <Signpost size={18} aria-hidden="true" />
              <span>
                <b>{st('I arrange it myself')}</b>
              </span>
            </Opt>
            <p className="pl-hint">{st('Published fares for one seat, checked in January 2027. They are not in your total and can change: check before you buy.')}</p>
          </div>
        )}
        {rents
          ? big('rental', JOURNEY_INFO.rental, hasCar ? about({ mode: 'rental', from: way.fromCity, to: way.toCity, day: way.day }) : st('You do not have the car on this day'), way.mode === 'rental', () => pick('rental'), !hasCar)
          : big('rental', { label: 'Rent a car', Icon: CarFront }, st('Choose your car first, then drive this road yourself'), false, () => {
              plan.setRideTab('car')
              plan.closeLayer()
            })}
      </div>
      {way.mode === 'driver' && (
        <>
          <p className="pl-swap-label">{st('Drivers available for your dates')}</p>
          {drivers}
        </>
      )}
    </Pop>
    {journey && date && (
      <TrainSheet
        open={open && trainFor === way.id}
        onClose={() => setTrainFor(null)}
        journey={journey}
        date={date}
        facts={texts[at]!.facts}
        trains={trains}
        retry={retry}
        onPickTicket={(one) => {
          plan.pickTicket(journey, one)
          setTrainFor(null)
        }}
        onDriver={() => {
          pick('driver')
          setTrainFor(null)
        }}
        onPublic={() => {
          pick(options.find((one) => one === 'bus' || one === 'taxi') ?? 'own')
          setTrainFor(null)
        }}
      />
    )}
    </>
  )
}

/** The whole trip, or only some of its days. */
export function CarDaysPicker() {
  const plan = usePlan()
  const st = useSt()
  const day = useDay()
  const { locale } = useLanguage()
  const { draft, route } = plan
  if (!draft.startDate || draft.nights < 2) return null
  const { from, to } = carPeriod(draft.nights, draft.carDays)
  const label = (index: number) => day(addDaysIso(draft.startDate, index), { weekday: 'short', day: 'numeric', month: 'short' })
  const days = (title: string, first: number, last: number, at: number, pick: (index: number) => void) => (
    <>
      <p className="pl-swap-label">{st(title)}</p>
      <div className="pl-kinds" role="group" aria-label={st(title)}>
        {Array.from({ length: last - first + 1 }, (_, i) => first + i).map((index) => (
          <Opt key={index} on={index === at} className="pl-kind" onPick={() => pick(index)}>
            <span>{label(index)}</span>
          </Opt>
        ))}
      </div>
    </>
  )
  // On a day he travels, he gives it back where that road ends, when he drives it.
  const lastRoad = plan.ways.filter((way) => way.journey && way.day === to && way.mode === 'rental').at(-1)
  const back = lastRoad?.toCity ?? legOn(plan.legs, to).city
  return (
    <div className="pl-journeys">
      <h3 className="pl-slip-head">{st('When do you need the car?')}</h3>
      <Segmented
        label={st('When do you need the car?')}
        value={draft.carDays ? 'some' : 'whole'}
        options={[
          { value: 'whole', label: st('The whole trip') },
          { value: 'some', label: st('Some days only') },
        ]}
        onChange={(value) => plan.set({ carDays: value === 'whole' ? null : { from, to } })}
      />
      {draft.carDays && (
        <div className="pl-part">
          {days('Pick-up day', 0, draft.nights - 1, from, (index) => plan.set({ carDays: { from: index, to: Math.max(index + 1, to) } }))}
          {days('Return day', from + 1, draft.nights, to, (index) => plan.set({ carDays: { from, to: index } }))}
        </div>
      )}
      {route.cities.length > 1 && plan.carCity !== back && (
        <p className="pl-hint">{st('Pick-up in {from}, return in {to}. The agency confirms whether it accepts a return in another city, and its price.', { from: placeName(plan.carCity, locale), to: placeName(back, locale) })}</p>
      )}
    </div>
  )
}
