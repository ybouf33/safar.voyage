import { Fragment } from 'react'
import { BedDouble, Car, ChevronLeft, ChevronRight, MapPin, Plane } from 'lucide-react'
import type { GeoRouteDto } from '@safar/shared'
import { useDrive } from '../planner/when'
import { useSt } from '../start-i18n'
import type { Stop } from './trip-map'

const ICON = { airport: Plane, stay: BedDouble, city: MapPin, activity: MapPin }

/** The day on show, at the foot of the map: its stops in order, the drive between them, and the days beside it. */
export function DayRoute({
  title,
  date,
  stops,
  legs,
  focus,
  onFocus,
  onLight,
  onBack,
  onNext,
}: {
  title: string
  date: string
  stops: Stop[]
  /** One less than the stops. */
  legs: (GeoRouteDto | null | undefined)[]
  focus: string | null
  onFocus: (id: string | null) => void
  onLight: (id: string | null) => void
  onBack?: () => void
  onNext?: () => void
}) {
  const st = useSt()
  const { time, length } = useDrive()
  return (
    <section className="tp-route" aria-label={`${title}, ${date}`}>
      <button type="button" className="tp-key" aria-label={st('Previous day')} disabled={!onBack} onClick={onBack}>
        <ChevronLeft size={20} className="rtl:rotate-180" aria-hidden="true" />
      </button>
      <div className="tp-route-day" aria-live="polite">
        <b>{title}</b>
        <small>{date}</small>
      </div>
      <ol>
        {stops.map((stop, index) => {
          const Icon = ICON[stop.kind]
          const leg = index > 0 ? legs[index - 1] : null
          return (
            <Fragment key={stop.id}>
              {index > 0 && (
                <li className="tp-route-leg">
                  {leg && leg.meters > 150 && (
                    <>
                      <Car size={13} aria-hidden="true" />
                      <bdi title={length(leg.meters / 1000)}>{time(leg.seconds)}</bdi>
                    </>
                  )}
                </li>
              )}
              <li>
                <button
                  type="button"
                  data-kind={stop.kind}
                  aria-pressed={focus === stop.id}
                  onClick={() => onFocus(focus === stop.id ? null : stop.id)}
                  onPointerEnter={() => onLight(stop.id)}
                  onPointerLeave={() => onLight(null)}
                >
                  <i>{stop.n ?? <Icon size={14} aria-hidden="true" />}</i>
                  <span>{stop.name}</span>
                </button>
              </li>
            </Fragment>
          )
        })}
      </ol>
      <button type="button" className="tp-key" aria-label={st('Next day')} disabled={!onNext} onClick={onNext}>
        <ChevronRight size={20} className="rtl:rotate-180" aria-hidden="true" />
      </button>
    </section>
  )
}
