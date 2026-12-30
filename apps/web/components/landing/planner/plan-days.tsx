'use client'

import { useEffect, useMemo, useState } from 'react'
import { BedDouble, Car, Check, Compass, PencilLine, PlaneLanding, Plus, RotateCw, Trash2, type LucideIcon } from 'lucide-react'
import { addDaysIso, arrivalTimeOf, buildTimeline, cleanServiceTitle, weekdayOf, type PlanPreviewDto, type ServiceDto, type ServiceType } from '@safar/shared'
import { useSt } from '../start-i18n'
import { cleanText, SLOT_LABEL } from '../trip/model'
import type { PlaceSubject } from './place-page'
import { Pop } from './pop'
import { useStage } from './stage'
import { usePlan } from './use-planner'
import { useDay, useNights } from './when'

type Item = PlanPreviewDto['items'][number]
const ICON: Record<ServiceType, LucideIcon> = { stay: BedDouble, activity: Compass, transport: Car }
/** More than this in one day is a list, not a day. */
const DAY_MAX = 3
const LOST = 'An activity you chose is no longer available that day, so we left it out of your itinerary.'

/** What the sheet is changing: the stay, one activity of a day, or a new one for that day. */
type Swap = { kind: 'stay' } | { kind: 'activity'; day: number; service: ServiceDto | null }

function Picture({ service }: { service: ServiceDto }) {
  const [broken, setBroken] = useState(false)
  const Icon = ICON[service.type]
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
  // The last plan stays on screen while the next one is drawn, so a change does not empty the page.
  const [held, setHeld] = useState(preview)
  if (preview && preview !== held) setHeld(preview)
  const shown = preview ?? held
  const days = useMemo(() => (shown ? buildTimeline(shown.items, draft.startDate, shown.nights) : []), [shown, draft.startDate])
  const [swap, setSwap] = useState<Swap | null>(null)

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

  const open = (next: Swap) => {
    setSwap(next)
    plan.openLayer('swap')
  }
  /** Days that have room for an activity: not after a late landing, and not the day he flies home. */
  const hasRoom = (index: number) => (index === 0 ? arrivalTimeOf(draft.clock) !== 'evening' : index < shown.nights || shown.nights === 1)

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
    const by = [service.type === 'stay' ? nights(item.quantity) : '', cleanServiceTitle(service.terms?.name)].filter(Boolean).join(' · ')
    const change =
      service.type === 'stay'
        ? { label: 'Change stay', run: () => open({ kind: 'stay' }) }
        : service.type === 'transport'
          ? { label: 'Change transport', run: () => plan.edit('transport') }
          : { label: 'Change this activity', run: () => open({ kind: 'activity', day: item.dayIndex, service }) }
    const inside = (
      <>
        <Picture service={service} />
        <span className="pl-item-text">
          <small>{st(label)}</small>
          <b dir="auto">{title}</b>
          {by && <i dir="auto">{by}</i>}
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
      one.entries.some(({ item }) => item.service?.type === 'transport'),
  )
  const { totals } = shown
  const bill: [string, number][] = [
    ['Your stay', totals.stayCents],
    ['Activities', totals.activitiesCents],
    ['Transport', totals.transportCents],
  ]
  return (
    <>
      {shown.nights > draft.nights && <p className="pl-hint">{st('This stay needs a minimum of {nights}, so your trip is that long.', { nights: nights(shown.nights) })}</p>}
      {totals.messages.includes(LOST) && (
        <p className="pl-hint" role="status">
          {st(LOST)}
        </p>
      )}
      <ol className="pl-days" aria-busy={!preview}>
        {days.map((one) => {
          const count = one.entries.filter(({ item }) => item.service?.type === 'activity').length
          return (
            <li key={one.dayIndex}>
              <h3>
                {st('Day {n}', { n: one.dayIndex + 1 })} <span>{day(one.date)}</span>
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
                      <em dir="ltr">{draft.clock}</em>
                    </div>
                    <button type="button" className="pl-round" aria-label={st('Change arrival')} onClick={() => plan.edit('arrival')}>
                      <PencilLine size={17} aria-hidden="true" />
                    </button>
                  </li>
                )}
                {one.entries.map(({ item, slot }) => row(item, SLOT_LABEL[slot]))}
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
                {one.entries.length === 0 && one.kind !== 'arrival' && <li className="pl-days-free">{st(one.kind === 'return' ? 'Departure' : 'Free day')}</li>}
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
    const weekdays = one.details?.weekdays
    return !weekdays?.length || weekdays.includes(weekdayOf(addDaysIso(draft.startDate, index)))
  }
  const now = swap?.kind === 'activity' ? swap.service : null
  const at = swap?.kind === 'activity' ? swap.day : 0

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

  const stays = swap?.kind === 'stay' ? plan.stays.filter((one) => one.priceCents > 0 && one.minNights <= draft.nights) : []
  const sleeping = shown.items.find((one) => one.service?.type === 'stay')?.service?.id
  const taken = new Set(shown.items.map((one) => one.service?.id))
  const wanted = new Set(plan.matching.map((one) => one.id))
  const others =
    swap?.kind === 'activity'
      ? plan.activities
          .filter((one) => one.priceCents > 0 && !taken.has(one.id) && (one.details?.minPeople ?? 0) <= people && runsOn(one, at))
          // What he said he loves comes first.
          .sort((a, b) => Number(wanted.has(b.id)) - Number(wanted.has(a.id)))
      : []
  const elsewhere = now ? Array.from({ length: shown.nights + 1 }, (_, index) => index).filter((index) => index === at || (hasRoom(index) && runsOn(now, index))) : []

  return (
    <Pop
      tall
      open={plan.layer === 'swap' && swap !== null}
      title={st(swap?.kind === 'stay' ? 'Change your stay' : now ? 'Change this activity' : 'Add an activity')}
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
        <ul className="pl-swap">{stays.map((one) => choice(one, st('{price} per night', { price: plan.money(plan.nightly(one)) }), one.id === sleeping, () => one.id !== draft.stayId && plan.pickStay(one.id)))}</ul>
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
            <p className="pl-empty">{st('Nothing else runs on this day for your group.')}</p>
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
