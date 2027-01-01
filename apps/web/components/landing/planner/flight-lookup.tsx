'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { CalendarDays, Check, LoaderCircle, Plane, PlaneLanding, PlaneTakeoff, Search, TriangleAlert, X, type LucideIcon } from 'lucide-react'
import { addDaysIso } from '@safar/shared'
import { apiFetch, apiPath } from '@/lib/api'
import { useSt } from '../start-i18n'
import { Problem } from './parts'
import { usePlan } from './use-planner'
import { useDay } from './when'

/**
 * Step 1 by flight number: he types the number, our API asks AeroDataBox for
 * the nearest occurrence, and the airport, dates and times fill themselves in.
 * No date is asked up front — it comes with the flight; "Change date" on the
 * confirmation card re-looks-up the exact day he picks. Everything found is shown
 * back for checking, and manual entry stays one tap away — the lookup can
 * be unavailable (no key, quota spent) and the step must still work.
 */

type Movement = {
  airport: { iata: string | null; icao: string | null; name: string | null; city: string | null }
  scheduledLocal: string | null
  terminal: string | null
}
type Flight = {
  number: string
  airline: { name: string | null; iata: string | null }
  status: string | null
  departure: Movement
  arrival: Movement
}
type Answer = { status: 'ok' | 'not_found' | 'unavailable' | 'invalid'; flights: Flight[] }
type Leg = 'arrival' | 'return'
type LegState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'message'; text: string }
  | { kind: 'choices'; flights: Flight[] }
  | { kind: 'found'; flight: Flight; warning: string | null }

const NUMBER_OK = /^([A-Z]{2}|[A-Z]\d|\d[A-Z]|[A-Z]{3}) ?\d{1,4}[A-Z]?$/i
const bare = (value: string) => value.replace(/[\s-]+/g, '')
const dayOf = (local: string | null) => (local ? local.slice(0, 10) : '')
const clockOf = (local: string | null) => (local ? local.slice(11, 16) : '')
const placeOf = (movement: Movement) => movement.airport.city ?? movement.airport.name ?? movement.airport.iata ?? ''
const nightsBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)

/** "at1234" as it is printed on a ticket: "AT 1234". Anything else stays as typed. */
const spaced = (value: string) => value.trim().replace(/^([A-Z]{3}|[A-Z]{2}|[A-Z]\d|\d[A-Z])[\s-]*(\d{1,4}[A-Z]?)$/, '$1 $2')

/** One leg of the ticket: which flight it is, its number large, and how its search stands. */
function NumberRow({
  Icon,
  label,
  note,
  field,
  value,
  state,
  onChange,
  onFind,
}: {
  Icon: LucideIcon
  label: string
  note?: string
  field: string
  value: string
  state: LegState['kind']
  onChange: (value: string) => void
  onFind: () => void
}) {
  const st = useSt()
  const id = useId()
  const box = useRef<HTMLInputElement>(null)
  return (
    <div className="pl-ticket-row" data-state={state} data-filled={value ? true : undefined}>
      <label htmlFor={id}>
        <i className="pl-ticket-mark"><Icon size={19} aria-hidden="true" /></i>
        <span>
          <small>{label}</small>
          <input
            ref={box}
            id={id}
            data-field={field}
            dir="ltr"
            placeholder="AT 1234"
            maxLength={9}
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="search"
            aria-invalid={state === 'message' || undefined}
            value={value}
            onChange={(event) => onChange(event.target.value.toUpperCase().replace(/[^A-Z0-9 -]/g, ''))}
            onBlur={() => spaced(value) !== value && onChange(spaced(value))}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return
              event.preventDefault()
              onFind()
            }}
          />
        </span>
      </label>
      {note && !value && <em>{note}</em>}
      {state === 'loading' ? (
        <LoaderCircle className="pl-ticket-wait" size={20} aria-hidden="true" />
      ) : state === 'found' ? (
        <i className="pl-ticket-ok"><Check size={15} strokeWidth={3} aria-hidden="true" /></i>
      ) : null}
      {value && state !== 'loading' && (
        <button
          type="button"
          className="pl-ticket-clear"
          aria-label={`${st('Clear')}: ${label}`}
          onClick={() => {
            onChange('')
            box.current?.focus()
          }}
        >
          <X size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

export function FlightNumberEntry() {
  const plan = usePlan()
  const st = useSt()
  const day = useDay()
  const { draft } = plan
  const [legs, setLegs] = useState<Record<Leg, LegState>>({ arrival: { kind: 'idle' }, return: { kind: 'idle' } })
  const busy = legs.arrival.kind === 'loading' || legs.return.kind === 'loading'

  const setLeg = (leg: Leg, state: LegState) => setLegs((now) => ({ ...now, [leg]: state }))

  /** A found flight fills the draft; anything it cannot place is said out loud. */
  function apply(leg: Leg, flight: Flight, arrivalDate?: string) {
    let warning: string | null = null
    if (leg === 'arrival') {
      const lands = flight.arrival.airport.iata
      const served = lands ? plan.airports.find((airport) => airport.code === lands) : undefined
      if (served) {
        plan.pickAirport(served.code)
        // The airport pin card would cover the confirmation he has to check.
        plan.setFocus(null)
      }
      else warning = st('This flight lands in {airport}, which we do not serve yet. Choose your arrival airport manually.', { airport: placeOf(flight.arrival) || lands || '' })
      const date = dayOf(flight.arrival.scheduledLocal)
      const clock = clockOf(flight.arrival.scheduledLocal)
      plan.set({ flight: flight.number, ...(date ? { startDate: date } : {}) })
      if (clock) plan.chooseClock(clock)
    } else {
      const leaves = flight.departure.airport.iata
      const leavesFrom = plan.airports.find((airport) => airport.code === leaves)
      if (leavesFrom) plan.pickHome(leavesFrom.code)
      else if (leaves && draft.airport && leaves !== draft.airport)
        warning = st('This return flight leaves from {airport}, not your arrival airport. Check it before you continue.', { airport: placeOf(flight.departure) || leaves })
      const date = dayOf(flight.departure.scheduledLocal)
      const clock = clockOf(flight.departure.scheduledLocal)
      const from = arrivalDate || draft.startDate
      const nights = date && from ? nightsBetween(from, date) : 0
      plan.set({
        returnFlight: flight.number,
        ...(clock ? { leaveClock: clock } : {}),
        ...(nights >= 1 && nights <= 60 ? { nights } : {}),
      })
    }
    plan.setLow(false)
    setLeg(leg, { kind: 'found', flight, warning })
  }

  /**
   * One leg, nearest occurrence first (no date asked). `exactDate` is only for
   * the Change-date re-lookup; when that fails the chosen dates stay, with the
   * pattern times already in the draft, and the card says so.
   */
  async function lookUp(leg: Leg, exactDate?: string, arrivalDate?: string): Promise<Flight | null> {
    const typed = (leg === 'arrival' ? draft.flight : draft.returnFlight).trim()
    if (!typed) {
      setLeg(leg, { kind: 'idle' })
      return null
    }
    if (!NUMBER_OK.test(typed)) {
      setLeg(leg, { kind: 'message', text: st('Enter a flight number like AT 1234.') })
      return null
    }
    setLeg(leg, { kind: 'loading' })
    const query = exactDate ? `&date=${exactDate}` : ''
    const answer = await apiFetch<Answer>(
      apiPath(`/flights/lookup?number=${encodeURIComponent(bare(typed))}${query}`),
    ).catch(() => null)
    const failed = !answer || answer.status !== 'ok' || answer.flights.length === 0
    if (failed) {
      if (exactDate) {
        // Keep his dates and the times from the flight already found; say so.
        const held = legs[leg]
        if (held.kind === 'found') {
          const flight = structuredClone(held.flight)
          const movement = leg === 'arrival' ? flight.arrival : flight.departure
          if (movement.scheduledLocal) movement.scheduledLocal = `${exactDate} ${clockOf(movement.scheduledLocal)}`
          setLeg(leg, {
            kind: 'found',
            flight,
            warning: st(
              "We couldn't confirm this flight on your new date, so we kept your dates with the times from the flight we found. Check them before you continue.",
            ),
          })
          return flight
        }
      }
      setLeg(leg, {
        kind: 'message',
        text:
          answer?.status === 'not_found'
            ? st("We couldn't find that flight. Check the number, or enter the details manually.")
            : st('Flight lookup is unavailable right now. Enter the details manually.'),
      })
      return null
    }
    if (answer.flights.length > 1) {
      setLeg(leg, { kind: 'choices', flights: answer.flights })
      return null
    }
    const flight = answer.flights[0]!
    apply(leg, flight, arrivalDate)
    return flight
  }

  async function find() {
    const arrival = await lookUp('arrival')
    if (draft.returnFlight.trim()) await lookUp('return', undefined, arrival ? dayOf(arrival.arrival.scheduledLocal) : undefined)
  }

  const search = () => {
    if (!busy && draft.flight.trim()) void find()
  }

  // "Change date": the calendar picks his real days, then each leg is
  // re-looked-up on its exact date. Cancelling (dates unchanged) does nothing.
  const changingDate = useRef(false)
  const layerWas = useRef(plan.layer)
  useEffect(() => {
    const was = layerWas.current
    layerWas.current = plan.layer
    if (!changingDate.current || was !== 'calendar' || plan.layer === 'calendar') return
    changingDate.current = false
    const arrival = legs.arrival
    const foundDate = arrival.kind === 'found' ? dayOf(arrival.flight.arrival.scheduledLocal) : ''
    if (!draft.startDate || draft.startDate === foundDate) return
    void (async () => {
      await lookUp('arrival', draft.startDate)
      if (draft.returnFlight.trim()) await lookUp('return', addDaysIso(draft.startDate, draft.nights), draft.startDate)
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan.layer])

  const card = (leg: Leg) => {
    const state = legs[leg]
    if (state.kind === 'message') return <Problem>{state.text}</Problem>
    if (state.kind === 'choices')
      return (
        <div className="pl-flight-choices" role="group" aria-label={st('More than one flight matches. Choose yours:')}>
          <p>{st('More than one flight matches. Choose yours:')}</p>
          {state.flights.map((flight, at) => (
            <button key={at} type="button" className="pl-flight-choice" onClick={() => apply(leg, flight)}>
              <span dir="ltr">
                {flight.number} · {flight.departure.airport.iata ?? '?'} → {flight.arrival.airport.iata ?? '?'}
              </span>
              <small>
                {leg === 'arrival'
                  ? st('Lands {date} at {time}', { date: day(dayOf(flight.arrival.scheduledLocal)), time: clockOf(flight.arrival.scheduledLocal) })
                  : st('Departs {date} at {time}', { date: day(dayOf(flight.departure.scheduledLocal)), time: clockOf(flight.departure.scheduledLocal) })}
              </small>
            </button>
          ))}
        </div>
      )
    if (state.kind !== 'found') return null
    const { flight, warning } = state
    return (
      <div className="pl-flight-found" role="status">
        <p className="pl-flight-head">
          <Check size={16} strokeWidth={2.8} aria-hidden="true" />
          <b>{st('Check your flight')}</b>
        </p>
        <div className="pl-flight-route" dir="ltr">
          <span>
            <b>{flight.departure.airport.iata ?? '—'}</b>
            <small>{placeOf(flight.departure)}</small>
          </span>
          <i aria-hidden="true"><Plane size={17} /></i>
          <span>
            <b>{flight.arrival.airport.iata ?? '—'}</b>
            <small>{placeOf(flight.arrival)}</small>
          </span>
        </div>
        <p dir="auto">{[flight.airline.name, flight.number].filter(Boolean).join(' · ')}</p>
        <p className="pl-flight-when">
          {leg === 'arrival'
            ? st('Lands {date} at {time}', { date: day(dayOf(flight.arrival.scheduledLocal)), time: clockOf(flight.arrival.scheduledLocal) })
            : st('Departs {date} at {time}', { date: day(dayOf(flight.departure.scheduledLocal)), time: clockOf(flight.departure.scheduledLocal) })}
        </p>
        {warning && (
          <p className="pl-flight-warn">
            <TriangleAlert size={15} aria-hidden="true" /> {warning}
          </p>
        )}
        {leg === 'arrival' && (
          <button
            type="button"
            className="pl-flight-change"
            onClick={() => {
              changingDate.current = true
              plan.openLayer('calendar')
            }}
          >
            <CalendarDays size={15} aria-hidden="true" /> {st('Change date')}
          </button>
        )}
      </div>
    )
  }

  return (
    <>
      <p className="pl-flight-hint">{st('We fill in the airport, dates and times from your flight number. Check them before you continue.')}</p>
      <div className="pl-ticket">
        <NumberRow
          Icon={PlaneLanding}
          label={st('Arrival flight')}
          field="flight"
          value={draft.flight}
          state={legs.arrival.kind}
          onFind={search}
          onChange={(flight) => {
            plan.set({ flight })
            // Only tidying the spaces of a number already found keeps its answer.
            if (bare(flight) !== bare(draft.flight)) setLeg('arrival', { kind: 'idle' })
          }}
        />
        <span className="pl-ticket-cut" aria-hidden="true" />
        <NumberRow
          Icon={PlaneTakeoff}
          label={st('Return flight')}
          note={st('Optional')}
          field="return-flight"
          value={draft.returnFlight}
          state={legs.return.kind}
          onFind={search}
          onChange={(returnFlight) => {
            plan.set({ returnFlight })
            if (bare(returnFlight) !== bare(draft.returnFlight)) setLeg('return', { kind: 'idle' })
          }}
        />
        <button type="button" className="pl-flight-find" disabled={busy || !draft.flight.trim()} onClick={search}>
          <Search size={17} aria-hidden="true" />
          <span>{busy ? st('Looking up your flight…') : st('Find flight details')}</span>
        </button>
      </div>
      {card('arrival')}
      {card('return')}
      <p className="pl-flight-hint">
        <Plane size={14} aria-hidden="true" /> {st('You can still change everything by switching to manual entry.')}
      </p>
    </>
  )
}
