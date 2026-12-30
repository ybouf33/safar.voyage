'use client'

import { useId, useState } from 'react'
import { Check, Plane, PlaneLanding, PlaneTakeoff, Search, TriangleAlert, type LucideIcon } from 'lucide-react'
import { AIRPORTS, addDaysIso } from '@safar/shared'
import { apiFetch, apiPath } from '@/lib/api'
import { useSt } from '../start-i18n'
import { Problem } from './parts'
import { usePlan } from './use-planner'
import { useDay } from './when'

/**
 * Step 1 by flight number: he types the number, our API asks AeroDataBox,
 * and the airport and times fill themselves in. Everything found is shown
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
const dayOf = (local: string | null) => (local ? local.slice(0, 10) : '')
const clockOf = (local: string | null) => (local ? local.slice(11, 16) : '')
const placeOf = (movement: Movement) => movement.airport.city ?? movement.airport.name ?? movement.airport.iata ?? ''
const nightsBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)

function NumberLine({
  Icon,
  label,
  field,
  value,
  onChange,
}: {
  Icon: LucideIcon
  label: string
  field: string
  value: string
  onChange: (value: string) => void
}) {
  const id = useId()
  return (
    <label className="pl-date pl-line" htmlFor={id}>
      <Icon size={20} aria-hidden="true" />
      <span>
        <small>{label}</small>
        <input
          id={id}
          data-field={field}
          dir="ltr"
          placeholder="AT 1234"
          maxLength={9}
          autoCapitalize="characters"
          autoComplete="off"
          value={value}
          onChange={(event) => onChange(event.target.value.toUpperCase())}
        />
      </span>
    </label>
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
  function apply(leg: Leg, flight: Flight) {
    let warning: string | null = null
    if (leg === 'arrival') {
      const lands = flight.arrival.airport.iata
      const served = lands ? AIRPORTS.find((airport) => airport.code === lands) : undefined
      if (served) {
        plan.pickAirport(served.code)
        // The airport pin card would cover the confirmation he has to check.
        plan.setFocus(null)
      }
      else warning = st('This flight lands in {airport}, which we do not serve yet. Choose your arrival airport manually.', { airport: placeOf(flight.arrival) || lands || '' })
      const date = dayOf(flight.arrival.scheduledLocal)
      const clock = clockOf(flight.arrival.scheduledLocal)
      plan.set({ flight: flight.number, ...(date ? { startDate: date } : {}), ...(clock ? { clock } : {}) })
      if (clock) plan.chooseClock()
    } else {
      const leaves = flight.departure.airport.iata
      if (leaves && draft.airport && leaves !== draft.airport)
        warning = st('This return flight leaves from {airport}, not your arrival airport. Check it before you continue.', { airport: placeOf(flight.departure) || leaves })
      const date = dayOf(flight.departure.scheduledLocal)
      const clock = clockOf(flight.departure.scheduledLocal)
      const nights = date && draft.startDate ? nightsBetween(draft.startDate, date) : 0
      plan.set({
        returnFlight: flight.number,
        ...(clock ? { leaveClock: clock } : {}),
        ...(nights >= 1 && nights <= 60 ? { nights } : {}),
      })
    }
    plan.setLow(false)
    setLeg(leg, { kind: 'found', flight, warning })
  }

  async function lookUp(leg: Leg): Promise<void> {
    const typed = (leg === 'arrival' ? draft.flight : draft.returnFlight).trim()
    if (!typed) return setLeg(leg, { kind: 'idle' })
    if (!NUMBER_OK.test(typed)) return setLeg(leg, { kind: 'message', text: st('Enter a flight number like AT 1234.') })
    if (!draft.startDate) {
      setLeg(leg, { kind: 'message', text: st('Choose your travel dates first, then we can look up the flight.') })
      plan.openLayer('calendar')
      return
    }
    const date = leg === 'arrival' ? draft.startDate : addDaysIso(draft.startDate, draft.nights)
    setLeg(leg, { kind: 'loading' })
    const answer = await apiFetch<Answer>(
      apiPath(`/flights/lookup?number=${encodeURIComponent(typed.replace(/[\s-]+/g, ''))}&date=${date}`),
    ).catch(() => null)
    if (!answer || answer.status === 'unavailable' || answer.status === 'invalid')
      return setLeg(leg, { kind: 'message', text: st('Flight lookup is unavailable right now. Enter the details manually.') })
    if (answer.status === 'not_found' || answer.flights.length === 0)
      return setLeg(leg, {
        kind: 'message',
        text: st("We couldn't find that flight. Check the number and date, or enter the details manually."),
      })
    if (answer.flights.length > 1) return setLeg(leg, { kind: 'choices', flights: answer.flights })
    apply(leg, answer.flights[0]!)
  }

  async function find() {
    await lookUp('arrival')
    if (draft.returnFlight.trim()) await lookUp('return')
  }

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
        <p dir="auto">
          {[flight.airline.name, flight.number].filter(Boolean).join(' · ')}
          {' — '}
          {placeOf(flight.departure)} → {placeOf(flight.arrival)}
        </p>
        <p>
          {leg === 'arrival'
            ? st('Lands {date} at {time}', { date: day(dayOf(flight.arrival.scheduledLocal)), time: clockOf(flight.arrival.scheduledLocal) })
            : st('Departs {date} at {time}', { date: day(dayOf(flight.departure.scheduledLocal)), time: clockOf(flight.departure.scheduledLocal) })}
        </p>
        {warning && (
          <p className="pl-flight-warn">
            <TriangleAlert size={15} aria-hidden="true" /> {warning}
          </p>
        )}
      </div>
    )
  }

  return (
    <>
      <p className="pl-flight-hint">{st('We fill in the airport and times from your flight number. Check them before you continue.')}</p>
      <div className="pl-when">
        <NumberLine
          Icon={PlaneLanding}
          label={st('Arrival flight number')}
          field="flight"
          value={draft.flight}
          onChange={(flight) => {
            plan.set({ flight })
            setLeg('arrival', { kind: 'idle' })
          }}
        />
        <NumberLine
          Icon={PlaneTakeoff}
          label={st('Return flight number (optional)')}
          field="return-flight"
          value={draft.returnFlight}
          onChange={(returnFlight) => {
            plan.set({ returnFlight })
            setLeg('return', { kind: 'idle' })
          }}
        />
      </div>
      <button type="button" className="pl-flight-find" disabled={busy || !draft.flight.trim()} onClick={() => void find()}>
        <Search size={17} aria-hidden="true" />
        <span>{busy ? st('Looking up your flight…') : st('Find flight details')}</span>
      </button>
      {card('arrival')}
      {card('return')}
      <p className="pl-flight-hint">
        <Plane size={14} aria-hidden="true" /> {st('You can still change everything by switching to manual entry.')}
      </p>
    </>
  )
}
