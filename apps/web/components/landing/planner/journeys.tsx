'use client'

import { BusFront, Car, CarFront, CarTaxiFront, Signpost, TrainFront, type LucideIcon } from 'lucide-react'
import { addDaysIso, carPeriod, convertCents, fareOf, faresBetween, isPublicMode, journeyOptions, legOn, type Journey, type JourneyMode } from '@safar/shared'
import { useCurrency, writePrice } from '@/lib/currency'
import { INTL_TAG } from '../format'
import { placeName } from '../home/names'
import { useLanguage } from '../language'
import { useSt } from '../start-i18n'
import { Opt, Segmented } from './parts'
import { usePlan } from './use-planner'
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
    if (ticket) return [ticket.operator, st('about {time}', { time: time(ticket.minutes * 60) }), st('you buy the ticket yourself')].filter(Boolean).join(' · ')
    return st(journey.mode === 'rental' ? 'You drive this road yourself' : journey.mode === 'own' ? 'Not included: you arrange it yourself' : 'Priced in your itinerary')
  }
  return { fare, title, about }
}

/** How he makes each journey, one by one: whatever he chose for the rest of the trip. */
export function Journeys() {
  const plan = usePlan()
  const st = useSt()
  const day = useDay()
  const { fare, title, about } = useJourney()
  const { journeys, route, draft } = plan
  if (journeys.length === 0) return null
  return (
    <section className="pl-journeys" aria-label={st('Between your cities')}>
      <h3 className="pl-slip-head">{st('Between your cities')}</h3>
      {journeys.map((one) => {
        const ticket = fareOf(one)
        const name = title(one)
        return (
          <div key={`${one.from}>${one.to}`} className="pl-journey">
            <p>
              <b dir="auto">{name}</b>
              <small>{draft.startDate && day(addDaysIso(draft.startDate, one.day))}</small>
            </p>
            <div className="pl-kinds" role="group" aria-label={`${st('How do you make this journey?')} ${name}`}>
              {journeyOptions(route, one).map((mode) => {
                const { label, Icon } = JOURNEY_INFO[mode]
                return (
                  <Opt key={mode} on={one.mode === mode} className="pl-kind" onPick={() => plan.pickJourney(one, mode)}>
                    <Icon size={16} aria-hidden="true" />
                    <span>{st(label)}</span>
                  </Opt>
                )
              })}
            </div>
            <p className="pl-hint">
              {ticket && (
                <>
                  <b>{st('{price} per person', { price: fare(ticket.lowMad, ticket.highMad) })}</b>
                  {' · '}
                </>
              )}
              {about(one)}
            </p>
          </div>
        )
      })}
      {journeys.some((one) => isPublicMode(one.mode)) && <p className="pl-hint">{st('Published fares for one seat, checked in January 2027. They are not in your total and can change: check before you buy.')}</p>}
      {journeys.some((one) => faresBetween(one.from, one.to).length === 0) && <p className="pl-hint">{st('We only list public transport where we know the fare. Other lines may exist.')}</p>}
    </section>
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
  const back = legOn(plan.legs, to).city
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
