'use client'

import { useEffect, useMemo, useState } from 'react'
import { BedDouble, Car, Check, ChefHat, Compass, PencilLine, PlaneLanding, PlaneTakeoff, Plus, RotateCw, Trash2, type LucideIcon } from 'lucide-react'
import { addDaysIso, arrivalTimeOf, buildTimeline, distanceKm, fareOf, fillsDay, ticketsMad, citiesOn, cleanServiceTitle, isChef, legOn, weekdayOf, type PlanPreviewDto, type ServiceDto, type ServiceType } from '@safar/shared'
import { LANGUAGE } from '@/components/modules/labels'
import { fromEuros, toEuros, useCurrency } from '@/lib/currency'
import { moduleSay } from '@/lib/module-words'
import { useLanguage } from '../language'
import { placeName } from '../home/names'
import { planNote, useSt } from '../start-i18n'
import { cleanText, lineLabel } from '../trip/model'
import { BuyTicket, JOURNEY_INFO, useJourney } from './journeys'
import type { PlaceSubject } from './place-page'
import { Pop } from './pop'
import { useStage } from './stage'
import { usePlan } from './use-planner'
import { useDay, useDrive, useNights } from './when'

type Item = PlanPreviewDto['items'][number]
const ICON: Record<ServiceType, LucideIcon> = { stay: BedDouble, activity: Compass, transport: Car }
/** More than this in one day is a list, not a day. */
const DAY_MAX = 3
/** What the planner could not do, said where he reads the plan. */
const TOLD = [
  'No private chef is free for your stay, dates and group, so none is in your plan yet.',
  'A private chef is not available every evening within your plan, so some evenings are without one.',
  'An activity you chose is not available on that day any more, so it is not in your plan.',
  'No driver is available between two of your cities, so that journey is not priced in your plan yet.',
  'The stay you chose does not fit your dates, group or budget, so we suggest another one.',
  'No rental car is free for your dates, group and budget, so a driver takes you instead.',
  'An airport transfer is missing because none fits your group and budget.',
  'You land at an airport of another city, so the journey between the two is not in this plan.',
  'You fly home from an airport of another city, so the journey to it is not in this plan.',
  'No stay is published here yet, so the plan has no accommodation yet.',
  'No stay in our catalogue fits this budget and group, so the plan has no accommodation yet.',
]

/** What the sheet is changing: the stay, one activity of a day, or a new one for that day. */
type Swap = { kind: 'stay' } | { kind: 'activity'; day: number; service: ServiceDto | null }

export function Picture({ service }: { service: ServiceDto }) {
  const [broken, setBroken] = useState(false)
  const Icon = isChef(service) ? ChefHat : ICON[service.type]
  return (
    <span className="pl-item-pic" aria-hidden="true">
      {service.imageUrl && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element -- partners host their own photos
        <img src={service.imageUrl} alt="" loading="lazy" onError={() => setBroken(true)} />
      ) : (
        <Icon size={19} />
      )}
    </span>
  )
}

/**
 * The plan exactly as it will be created, day by day, before he gives a name or a number. Every line
 * can be changed where it stands; the plan is then drawn again with its real prices.
 */
export function PlanDays() {
  const plan = usePlan()
  const st = useSt()
  const day = useDay()
  const nights = useNights()
  const { showPlace } = useStage()
  const { draft, preview, previewError, layer, closeLayer } = plan
  const { locale } = useLanguage()
  const say = moduleSay(locale)
  const { exchange } = useCurrency()
  const { time } = useDrive()
  // The last plan stays on screen while the next one is drawn, so a change does not empty the page.
  const [held, setHeld] = useState(preview)
  if (preview && preview !== held) setHeld(preview)
  const shown = preview ?? held
  const days = useMemo(() => (shown ? buildTimeline(shown.items, draft.startDate, shown.nights) : []), [shown, draft.startDate])
  const [swap, setSwap] = useState<Swap | null>(null)
  const { fare, title: roadTitle, about } = useJourney()
  const spot = (name: string) => [...plan.legs, ...plan.trips].find((leg) => leg.city === name)?.dest ?? [plan.airport, plan.leavesFrom].find((one) => one?.city === name) ?? undefined
  /** A long road takes the whole day: nothing else fits on it. */
  const onTheRoad = (index: number) =>
    (shown?.journeys ?? []).some((one) => {
      const [from, to] = [spot(one.from), spot(one.to)]
      return one.day === index && index < (shown?.nights ?? 0) && fillsDay(one, from && to ? distanceKm(from.lat, from.lon, to.lat, to.lon) * 1.3 : null)
    })

  // Going forward in the browser can ask for a sheet that has nothing to show any more.
  const lostSheet = layer === 'swap' && swap === null
  useEffect(() => {
    if (lostSheet) closeLayer()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lostSheet])

  if (previewError !== null)
    return (
      <div className="pl-days-off" role="alert">
        <p>{previewError}</p>
        <button type="button" className="pl-days-key" onClick={plan.drawAgain}>
          <RotateCw size={16} aria-hidden="true" />
          {st('Try again')}
        </button>
      </div>
    )
  if (!shown)
    return (
      <div className="pl-days-wait" role="status">
        <span>{st('Building your itinerary…')}</span>
        {[0, 1, 2, 3].map((one) => (
          <i key={one} aria-hidden="true" />
        ))}
      </div>
    )

  const open = (next: Swap, city?: string) => {
    const leg = plan.legs.find((one) => one.city === city)
    if (leg) plan.lookStays(leg.key)
    setSwap(next)
    plan.openLayer('swap')
  }
  /** Days that have room for an activity: not after a late landing, and not the day he flies home. */
  const hasRoom = (index: number) => !onTheRoad(index) && (index === 0 ? arrivalTimeOf(draft.clock) !== 'evening' : index < shown.nights || shown.nights === 1)

  const price = (cents: number | null) => (cents ? plan.exact(cents) : st('Price on request'))
  const subject = (service: ServiceDto, cents: number | null): PlaceSubject | null =>
    service.type === 'transport' || service.lat === null || service.lon === null
      ? null
      : {
          kind: service.type === 'stay' ? 'stay' : 'activity',
          title: cleanServiceTitle(service.title),
          lat: service.lat,
          lon: service.lon,
          meta: service.location || plan.cityName,
          price: price(cents),
          text: cleanText(service.description) || undefined,
          imageUrl: service.imageUrl,
          phone: service.phone,
          website: service.website ?? service.sourceUrl,
        }

  const row = (item: Item, label: string) => {
    const { service } = item
    if (!service) return null
    const place = subject(service, item.proposedTotalCents)
    const title = cleanServiceTitle(service.title)
    const tariff = service.terms?.tariff
    /** What a ride costs comes from its road, or from one fixed price: either way he can check it. */
    const basis =
      service.type !== 'transport' || service.details?.car
        ? ''
        : item.roadKm !== null && tariff
          ? item.proposedTotalCents === tariff.minimumCents
            ? st('Estimated {km} km by road · minimum fare', { km: item.roadKm })
            : st(tariff.baseCents > 0 ? 'Estimated {km} km by road × {rate}/km + {base} start' : 'Estimated {km} km by road × {rate}/km', { km: item.roadKm, rate: plan.exact(tariff.perKmCents), base: plan.exact(tariff.baseCents) })
          : st(service.unit === 'day' ? 'Car with driver for the day' : 'Fixed price')
    const by = [service.type === 'stay' ? nights(item.quantity) : service.details?.car ? `${day(addDaysIso(draft.startDate, item.dayIndex))} – ${day(addDaysIso(draft.startDate, item.dayIndex + item.quantity))}` : '', cleanServiceTitle(service.terms?.name), basis].filter(Boolean).map((one) => `\u2068${one}\u2069`).join(' · ')
    const { details, terms } = service
    /** What he should know about this line before he sends. What the partner has not written is named, not hidden. */
    const unknown: string[] = []
    const known = (label: string, value: string | false | null | undefined) => {
      if (!value) unknown.push(st(label))
      return value || ''
    }
    const spoken = details?.languages?.length ? details.languages : terms?.languages
    const facts = [
      ...(service.type === 'activity'
        ? [
            known('duration', details?.minutes ? time(details.minutes * 60) : ''),
            known('meeting point', (isChef(service) && st('At your stay')) || details?.meeting || (terms?.pickupIncluded && say('We pick you up at your stay'))),
            known('language', spoken?.map((one) => say(LANGUAGE[one])).join(', ')),
            details?.private ? st('Private group') : known('group size', service.capacity ? st('Up to {n} travellers', { n: service.capacity }) : ''),
          ]
        : []),
      ...(service.type === 'stay' ? [known('check-in time', terms?.checkIn && `${say('Check-in')} ${say('from {from}', { from: terms.checkIn })}`)] : []),
      known('cancellation terms', terms?.cancelHours === undefined ? '' : `${say('Cancellation')}: ${terms.cancelHours > 0 ? say('Free until {n} hours before', { n: terms.cancelHours }) : say('Not refundable')}`),
    ].filter(Boolean)
    if (unknown.length > 0) facts.push(st('The partner will confirm: {list}', { list: unknown.join(', ') }))
    const change =
      service.type === 'stay'
        ? { label: 'Change stay', run: () => open({ kind: 'stay' }, service.city) }
        : service.type === 'transport'
          ? { label: 'Change transport', run: () => plan.edit('transport') }
          : { label: isChef(service) ? 'Change your private chef' : 'Change this activity', run: () => open({ kind: 'activity', day: item.dayIndex, service }) }
    const inside = (
      <>
        <Picture service={service} />
        <span className="pl-item-text">
          <small>{st(label)}</small>
          <b dir="auto">{title}</b>
          {by && <i dir="auto">{by}</i>}
          <i dir="auto">{facts.map((one) => `\u2068${one}\u2069`).join(' · ')}</i>
        </span>
        <em>{price(item.proposedTotalCents)}</em>
      </>
    )
    return (
      <li key={item.id} className="pl-line">
        {place ? (
          <button type="button" className="pl-item" onClick={(event) => showPlace(place, event.currentTarget)}>
            {inside}
          </button>
        ) : (
          <div className="pl-item">{inside}</div>
        )}
        <button type="button" className="pl-round" aria-label={`${st(change.label)}: ${title}`} onClick={change.run}>
          <PencilLine size={17} aria-hidden="true" />
        </button>
      </li>
    )
  }

  const bed = shown.items.some((one) => one.service?.type === 'stay')
  // A day out of town shows two lines that look like one charge twice: name what each pays for.
  const outingWithDriver = days.some(
    (one) =>
      one.entries.some(({ item }) => item.service?.type === 'activity') &&
      one.entries.some(({ item }) => item.service?.type === 'transport' && item.service.unit === 'day' && !item.service.details?.car),
  )
  const { totals } = shown
  const tickets = ticketsMad(shown.journeys, plan.people)
  // Counted from the amounts as they are written, so that they add up in every currency.
  const written = (cents: number) => (exchange.currency === 'EUR' ? cents : Math.round(fromEuros(cents, exchange) / 100) * 100)
  const gap = written(plan.budgetCents) - written(totals.totalCents)
  const left = exchange.currency === 'EUR' ? gap : toEuros(gap, exchange)
  const taxes = [...new Set(shown.items.flatMap(({ service }) => (service?.type === 'stay' && service.terms?.touristTaxCents ? [plan.exact(service.terms.touristTaxCents)] : [])))]
  const bill: [string, number][] = [
    ['Your stay', totals.stayCents],
    ['Activities', totals.activitiesCents],
    ['Transport', totals.transportCents],
  ]
  return (
    <>
      {shown.nights > draft.nights && <p className="pl-hint">{st('This stay needs a minimum of {nights}, so your trip is that long.', { nights: nights(shown.nights) })}</p>}
      {TOLD.filter((one) => totals.messages.includes(one)).map((one) => (
        <p key={one} className="pl-hint" role="status">
          {planNote(st, one)}
        </p>
      ))}
      <ol className="pl-days" aria-busy={!preview}>
        {days.map((one) => {
          const count = one.entries.filter(({ item }) => item.service?.type === 'activity').length
          return (
            <li key={one.dayIndex}>
              <h3>
                {st('Day {n}', { n: one.dayIndex + 1 })} <span>{[day(one.date), (plan.legs.length > 1 || plan.trips.length > 0) && placeName(plan.trips.find((trip) => trip.day === one.dayIndex)?.city ?? legOn(plan.legs, one.dayIndex).city, locale), one.kind === 'day' && shown.journeys.some((road) => road.day === one.dayIndex) && st('Travel day')].filter(Boolean).join(' · ')}</span>
              </h3>
              <ul>
                {one.kind === 'arrival' && (
                  <li className="pl-line">
                    <div className="pl-item">
                      <span className="pl-item-pic" aria-hidden="true">
                        <PlaneLanding size={19} className="pl-flip" />
                      </span>
                      <span className="pl-item-text">
                        <small>{st('Arrival')}</small>
                        <b dir="auto">{plan.airport?.name ?? plan.cityName}</b>
                      </span>
                      {plan.clockChosen ? <em dir="ltr">{draft.clock}</em> : <em>{st('Time to confirm')}</em>}
                    </div>
                    <button type="button" className="pl-round" aria-label={st('Change arrival')} onClick={() => plan.edit('arrival')}>
                      <PencilLine size={17} aria-hidden="true" />
                    </button>
                  </li>
                )}
                {shown.journeys.filter((road) => road.day === one.dayIndex && (one.kind !== 'return' || road.day === shown.nights)).map((road) => {
                  // A driver has his own line, with his price.
                  if (road.mode === 'driver') return null
                  const { label, Icon } = JOURNEY_INFO[road.mode]
                  const ticket = fareOf(road)
                  return (
                    <li key={`road-${road.from}-${road.to}`} className="pl-line">
                      <div className="pl-item">
                        <span className="pl-item-pic" aria-hidden="true">
                          <Icon size={19} />
                        </span>
                        <span className="pl-item-text">
                          <small>{st(label)}</small>
                          <b dir="auto">{roadTitle(road)}</b>
                          <i dir="auto">{about(road)}</i>
                          {ticket && <i>{st('{price} for your group', { price: fare(ticket.lowMad * plan.people, ticket.highMad * plan.people) })}</i>}
                          {road.ticket && <BuyTicket from={road.from} to={road.to} date={road.ticket.date} />}
                        </span>
                      </div>
                      <button type="button" className="pl-round" aria-label={`${st('Change transport')}: ${roadTitle(road)}`} onClick={() => plan.edit('transport')}>
                        <PencilLine size={17} aria-hidden="true" />
                      </button>
                    </li>
                  )
                })}
                {one.entries.map(({ item, slot }) => row(item, lineLabel(item, slot)))}
                {plan.legs.filter((leg) => leg.from === one.dayIndex && plan.bookedIn(leg.key)).map((leg) => (
                  <li key={`own-${leg.key}`} className="pl-line">
                    <div className="pl-item">
                      <span className="pl-item-pic" aria-hidden="true">
                        <BedDouble size={19} />
                      </span>
                      <span className="pl-item-text">
                        <small>{st('Already booked by you')}</small>
                        <b dir="auto">{draft.cityBooked[leg.key]!.name}</b>
                      </span>
                    </div>
                    <button type="button" className="pl-round" aria-label={st('Change stay')} onClick={() => plan.edit('stay')}>
                      <PencilLine size={17} aria-hidden="true" />
                    </button>
                  </li>
                ))}
                {one.kind === 'arrival' && draft.stayMode === 'recommend' && !bed && (
                  <li>
                    <button type="button" className="pl-item" onClick={() => open({ kind: 'stay' })}>
                      <span className="pl-item-pic" aria-hidden="true">
                        <BedDouble size={19} />
                      </span>
                      <span className="pl-item-text">
                        <small>{st('Your stay')}</small>
                        <b>{st('Choose where to stay')}</b>
                      </span>
                    </button>
                  </li>
                )}
                {shown.items.map(({ id, service, dayIndex, quantity }) =>
                  service?.type === 'stay' && dayIndex + quantity === one.dayIndex ? (
                    <li key={`out-${id}`} className="pl-line">
                      <div className="pl-item">
                        <span className="pl-item-pic" aria-hidden="true">
                          <BedDouble size={19} />
                        </span>
                        <span className="pl-item-text">
                          <small>{say('Check-out')}</small>
                          <b dir="auto">{cleanServiceTitle(service.title)}</b>
                        </span>
                        <em>{service.terms?.checkOut ? say('until {until}', { until: service.terms.checkOut }) : st('Time to confirm')}</em>
                      </div>
                    </li>
                  ) : null,
                )}
                {shown.items.map(({ id, service, dayIndex, quantity }) =>
                  service?.details?.car && dayIndex + quantity === one.dayIndex ? (
                    <li key={`back-${id}`} className="pl-line">
                      <div className="pl-item">
                        <span className="pl-item-pic" aria-hidden="true">
                          <Car size={19} />
                        </span>
                        <span className="pl-item-text">
                          <small>{st('Car return')}</small>
                          <b dir="auto">{cleanServiceTitle(service.title)}</b>
                        </span>
                        <em>{st('Time to confirm')}</em>
                      </div>
                    </li>
                  ) : null,
                )}
                {one.entries.length === 0 && one.kind === 'day' && !shown.journeys.some((road) => road.day === one.dayIndex) && <li className="pl-days-free">{st('Free day')}</li>}
                {one.kind === 'return' && (
                  <li className="pl-line">
                    <div className="pl-item">
                      <span className="pl-item-pic" aria-hidden="true">
                        <PlaneTakeoff size={19} className="pl-flip" />
                      </span>
                      <span className="pl-item-text">
                        <small>{st('Departure')}</small>
                        <b dir="auto">{plan.leavesFrom?.name ?? plan.cityName}</b>
                      </span>
                      {draft.leaveClock ? <em dir="ltr">{draft.leaveClock}</em> : <em>{st('Time to confirm')}</em>}
                    </div>
                    <button type="button" className="pl-round" aria-label={st('Departure time')} onClick={() => plan.edit('arrival')}>
                      <PencilLine size={17} aria-hidden="true" />
                    </button>
                  </li>
                )}
                {hasRoom(one.dayIndex) && count < DAY_MAX && plan.activities.length > 0 && (
                  <li>
                    <button type="button" className="pl-item pl-add" onClick={() => open({ kind: 'activity', day: one.dayIndex, service: null })}>
                      <span className="pl-item-pic" aria-hidden="true">
                        <Plus size={19} />
                      </span>
                      <span className="pl-item-text">
                        <b>{st('Add an activity')}</b>
                      </span>
                    </button>
                  </li>
                )}
              </ul>
            </li>
          )
        })}
      </ol>
      {outingWithDriver && (
        <p className="pl-hint">
          {st('On a day out of town, the activity and the transport are separate lines: one pays for the guide and experience, the other for the driver and car.')}
        </p>
      )}
      <dl className="pl-bill">
        {bill.map(
          ([label, cents]) =>
            cents > 0 && (
              <div key={label}>
                <dt>{st(label)}</dt>
                <dd>{plan.exact(cents)}</dd>
              </div>
            ),
        )}
        <div>
          <dt>{st('Estimated total')}</dt>
          <dd>{plan.exact(totals.totalCents)}</dd>
        </div>
      </dl>
      <dl className="pl-bill">
        <div>
          <dt>{st('Average per person')}</dt>
          <dd>{plan.exact(Math.round(totals.totalCents / plan.people))}</dd>
        </div>
        {draft.budgetMode === 'set' && plan.budgetCents > 0 && (
          <>
            <div>
              <dt>{st('Your budget')}</dt>
              <dd>{st('{spent} of {budget}', { spent: plan.exact(totals.totalCents), budget: plan.exact(plan.budgetCents) })}</dd>
            </div>
            <div>
              <dt>{st(left >= 0 ? 'Left in your budget' : 'Over your budget')}</dt>
              <dd>{plan.exact(Math.abs(left))}</dd>
            </div>
          </>
        )}
      </dl>
      <p className="pl-hint">{st('You pay each partner directly, only after they confirm.')}</p>
      <div className="pl-next">
        <b>{st('Not included in this total')}</b>
        <ul>
          <li>{st('Flights to and from Morocco')}</li>
          {tickets && <li>{st('Public transport tickets between cities: {price} for your group', { price: fare(tickets.low, tickets.high) })}</li>}
          <li>{st('Meals outside your activities')}</li>
          <li>{taxes.length > 0 ? st('Tourist tax, paid at your stay: {price} per person and night', { price: taxes.join(' / ') }) : st('Tourist tax, paid at your stay')}</li>
          <li>{st('Tips and getting around inside the city')}</li>
        </ul>
      </div>
      <SwapSheet swap={swap} shown={shown} hasRoom={hasRoom} />
    </>
  )
}

/** One sheet for every change: the other places to sleep, or the other activities of that day. */
function SwapSheet({ swap, shown, hasRoom }: { swap: Swap | null; shown: PlanPreviewDto; hasRoom: (day: number) => boolean }) {
  const plan = usePlan()
  const st = useSt()
  const day = useDay()
  const { draft, people } = plan
  const runsOn = (one: ServiceDto, index: number) => {
    if (!citiesOn(plan.legs, index, plan.trips).includes(one.city)) return false
    const weekdays = one.details?.weekdays
    return !weekdays?.length || weekdays.includes(weekdayOf(addDaysIso(draft.startDate, index)))
  }
  const now = swap?.kind === 'activity' ? swap.service : null
  const at = swap?.kind === 'activity' ? swap.day : 0
  const dinner = isChef(now)

  const choice = (one: ServiceDto, cost: string, on: boolean, choose: () => void) => (
    <li key={one.id}>
      <button
        type="button"
        className="pl-item"
        data-on={on || undefined}
        aria-pressed={on}
        onClick={() => {
          if (!on) choose()
          plan.closeLayer()
        }}
      >
        <Picture service={one} />
        <span className="pl-item-text">
          <b dir="auto">{cleanServiceTitle(one.title)}</b>
          <i dir="auto">{one.location || plan.cityName}</i>
          <small>{cost}</small>
        </span>
        {on && <Check size={18} aria-hidden="true" />}
      </button>
    </li>
  )

  const stays = swap?.kind === 'stay' ? plan.stays.filter((one) => one.priceCents > 0 && one.minNights <= plan.stayNights) : []
  const sleeping = shown.items.find((one) => one.service?.type === 'stay' && one.service.city === plan.stayCity?.name)?.service?.id
  const taken = new Set(shown.items.map((one) => one.service?.id))
  const wanted = new Set(plan.matching.map((one) => one.id))
  const others =
    swap?.kind === 'activity'
      ? (dinner ? plan.chefs : plan.activities)
          // The same chef can cook on several evenings.
          .filter((one) => one.priceCents > 0 && (dinner ? one.id !== now?.id : !taken.has(one.id)) && (one.details?.minPeople ?? 0) <= people && runsOn(one, at))
          // What he said he loves comes first.
          .sort((a, b) => Number(wanted.has(b.id)) - Number(wanted.has(a.id)))
      : []
  const elsewhere = now ? Array.from({ length: shown.nights + 1 }, (_, index) => index).filter((index) => index === at || (hasRoom(index) && runsOn(now, index) && !(dinner && (index >= shown.nights || shown.items.some((one) => one.dayIndex === index && isChef(one.service)))))) : []

  return (
    <Pop
      tall
      open={plan.layer === 'swap' && swap !== null}
      title={st(swap?.kind === 'stay' ? 'Change your stay' : dinner ? 'Change your private chef' : now ? 'Change this activity' : 'Add an activity')}
      onClose={plan.closeLayer}
      foot={
        swap?.kind === 'stay' ? (
          <>
            <button
              type="button"
              className="pl-swap-out"
              onClick={() => {
                plan.pickStay(null)
                plan.closeLayer()
              }}
            >
              {st('Choose for me')}
            </button>
            <button type="button" className="pl-swap-out" onClick={() => plan.edit('stay')}>
              {st('More options')}
            </button>
          </>
        ) : now ? (
          <button
            type="button"
            className="pl-swap-out"
            onClick={() => {
              plan.changeDay({ day: at, serviceId: now.id }, null)
              plan.closeLayer()
            }}
          >
            <Trash2 size={17} aria-hidden="true" />
            {st('Remove from my itinerary')}
          </button>
        ) : undefined
      }
    >
      {swap?.kind === 'stay' ? (
        <ul className="pl-swap">{stays.map((one) => choice(one, st('{price} average per night', { price: plan.money(plan.nightly(one)) }), one.id === sleeping, () => one.id !== draft.stayId && plan.pickStay(one.id)))}</ul>
      ) : (
        <>
          {now && (
            <>
              <p className="pl-swap-label" dir="auto">
                {cleanServiceTitle(now.title)}
              </p>
              {elsewhere.length > 1 && (
                <>
                  <p className="pl-swap-label">{st('Move it to another day')}</p>
                  <div className="pl-kinds">
                    {elsewhere.map((index) => (
                      <button
                        key={index}
                        type="button"
                        className="pl-opt pl-kind"
                        data-on={index === at || undefined}
                        aria-pressed={index === at}
                        onClick={() => {
                          if (index !== at) plan.changeDay({ day: at, serviceId: now.id }, { day: index, serviceId: now.id })
                          plan.closeLayer()
                        }}
                      >
                        {day(addDaysIso(draft.startDate, index), { weekday: 'short', day: 'numeric' })}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {others.length > 0 && <p className="pl-swap-label">{st('Replace it with')}</p>}
            </>
          )}
          {others.length === 0 ? (
            <p className="pl-empty">{st(dinner ? 'No other chef can cook at your stay that evening.' : 'Nothing else runs on this day for your group.')}</p>
          ) : (
            <ul className="pl-swap">
              {others.map((one) =>
                choice(one, st('{price} in total', { price: plan.money(one.unit === 'person' ? one.priceCents * people : one.priceCents) }), false, () => plan.changeDay(now ? { day: at, serviceId: now.id } : null, { day: at, serviceId: one.id })),
              )}
            </ul>
          )}
        </>
      )}
    </Pop>
  )
}
