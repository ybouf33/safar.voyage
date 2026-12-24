'use client'

import { useMemo, useState } from 'react'
import { BedDouble, Car, Compass, PlaneLanding, RotateCw, type LucideIcon } from 'lucide-react'
import { buildTimeline, cleanServiceTitle, type PlanPreviewDto, type ServiceDto, type ServiceType } from '@safar/shared'
import { useSt } from '../start-i18n'
import { cleanText, SLOT_LABEL } from '../trip/model'
import type { PlaceSubject } from './place-page'
import { useStage } from './stage'
import { usePlan } from './use-planner'
import { useDay, useNights } from './when'

type Item = PlanPreviewDto['items'][number]
const ICON: Record<ServiceType, LucideIcon> = { stay: BedDouble, activity: Compass, transport: Car }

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

/** The plan exactly as it will be created, day by day: he reads it before he gives a name or a number. */
export function PlanDays() {
  const plan = usePlan()
  const st = useSt()
  const day = useDay()
  const nights = useNights()
  const { showPlace } = useStage()
  const { draft, preview, previewError } = plan
  const days = useMemo(() => (preview ? buildTimeline(preview.items, draft.startDate, preview.nights) : []), [preview, draft.startDate])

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
  if (!preview)
    return (
      <div className="pl-days-wait" role="status">
        <span>{st('Building your plan…')}</span>
        {[0, 1, 2, 3].map((one) => (
          <i key={one} aria-hidden="true" />
        ))}
      </div>
    )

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
    const by = [service.type === 'stay' ? nights(item.quantity) : '', cleanServiceTitle(service.terms?.name)].filter(Boolean).join(' · ')
    const inside = (
      <>
        <Picture service={service} />
        <span className="pl-item-text">
          <small>{st(label)}</small>
          <b dir="auto">{cleanServiceTitle(service.title)}</b>
          {by && <i dir="auto">{by}</i>}
        </span>
        <em>{price(item.proposedTotalCents)}</em>
      </>
    )
    return (
      <li key={item.id}>
        {place ? (
          <button type="button" className="pl-item" onClick={(event) => showPlace(place, event.currentTarget)}>
            {inside}
          </button>
        ) : (
          <div className="pl-item">{inside}</div>
        )}
      </li>
    )
  }

  const bed = preview.items.some((one) => one.service?.type === 'stay')
  const { totals } = preview
  const bill: [string, number][] = [
    ['Your stay', totals.stayCents],
    ['Activities', totals.activitiesCents],
    ['Transport', totals.transportCents],
    ['Service fee (15%)', totals.serviceFeeCents],
  ]
  return (
    <>
      {preview.nights > draft.nights && <p className="pl-hint">{st('This stay takes at least {n} nights, so your trip is that long.', { n: preview.nights })}</p>}
      <ol className="pl-days">
        {days.map((one) => (
          <li key={one.dayIndex}>
            <h3>
              {st('Day {n}', { n: one.dayIndex + 1 })} <span>{day(one.date)}</span>
            </h3>
            <ul>
              {one.kind === 'arrival' && (
                <li>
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
                </li>
              )}
              {one.entries.map(({ item, slot }) => row(item, SLOT_LABEL[slot]))}
              {one.kind === 'arrival' && draft.stayMode === 'recommend' && !bed && (
                <li>
                  <button type="button" className="pl-item" onClick={() => plan.edit('stay')}>
                    <span className="pl-item-pic" aria-hidden="true">
                      <BedDouble size={19} />
                    </span>
                    <span className="pl-item-text">
                      <small>{st('Your stay')}</small>
                      <b>{st('Choose where you sleep')}</b>
                    </span>
                  </button>
                </li>
              )}
              {one.entries.length === 0 && one.kind !== 'arrival' && <li className="pl-days-free">{st(one.kind === 'return' ? 'Departure' : 'Free day')}</li>}
            </ul>
          </li>
        ))}
      </ol>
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
          <dt>{st('Total')}</dt>
          <dd>{plan.exact(totals.totalCents)}</dd>
        </div>
      </dl>
    </>
  )
}
