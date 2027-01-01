'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Baby, CalendarDays, Plane, PlaneLanding, PlaneTakeoff, UserRound } from 'lucide-react'
import { addDaysIso, type Airport } from '@safar/shared'
import { useLanguage } from '../language'
import { FlyHome } from '../planner/fly-home'
import { DEFAULT_CLOCK, MAX_PEOPLE, STEP_INFO } from '../planner/model'
import { CardRow, Opt, Stepper } from '../planner/parts'
import { StageContext, type Stage } from '../planner/stage'
import { CalendarPop, FlightTimes, useDay } from '../planner/when'
import { useSt } from '../start-i18n'
import { useCopy } from './copy'
import { placeKey, placeName } from './names'
import '../planner/planner.css'

/**
 * The first questions of /start, asked with its own controls: the airport, the dates, the flight
 * times and who travels. The link carries the answers, and the planner goes on from there.
 */
export function Ask({ airports, stage: node }: { airports: Airport[]; stage: HTMLElement | null }) {
  const { t, locale } = useLanguage()
  const copy = useCopy()
  const st = useSt()
  const day = useDay()
  const [code, setCode] = useState(() => (airports.find((one) => placeKey(one.city) === 'marrakech') ?? airports[0])?.code ?? null)
  const [home, setHome] = useState<string | null>(null)
  const [start, setStart] = useState('')
  const [nights, setNights] = useState(3)
  const [clock, setClock] = useState<string | null>(null)
  const [leave, setLeave] = useState('')
  const [adults, setAdults] = useState(2)
  const [children, setChildren] = useState(0)
  const [layer, setLayer] = useState<'calendar' | 'clock' | 'leave' | null>(null)
  const stage = useMemo<Stage>(() => ({ node, deck: null, mode: 'sheet', showPlace: () => undefined }), [node])
  const close = () => setLayer(null)

  // The page behind stays put while a picker is open.
  useEffect(() => {
    if (!layer) return
    document.documentElement.style.overflow = 'hidden'
    return () => {
      document.documentElement.style.overflow = ''
    }
  }, [layer])

  const query = new URLSearchParams({ people: String(adults + children) })
  if (children) query.set('children', String(children))
  if (code) query.set('airport', code)
  if (home && home !== code) query.set('home', home)
  if (start) {
    query.set('start', start)
    query.set('nights', String(nights))
  }
  if (clock) query.set('arrive', clock)
  if (leave) query.set('leave', leave)

  return (
    <StageContext.Provider value={stage}>
      <div className="hm-ask">
        <h2>{st(STEP_INFO.arrival.title)}</h2>
        <p>{st(STEP_INFO.arrival.hint)}</p>
        <CardRow chosen={code} label={st('Arrival airport')} className="pl-cards--airports">
          {airports.map((one) => (
            <Opt key={one.code} on={one.code === code} className="pl-airport" onPick={() => setCode(one.code)}>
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
        <div className="pl-when pl-when--one">
          <button type="button" className="pl-date" aria-haspopup="dialog" aria-expanded={layer === 'calendar'} data-empty={!start || undefined} onClick={() => setLayer('calendar')}>
            <CalendarDays size={20} aria-hidden="true" />
            <span>
              <small>{st('Arrival & departure')}</small>
              <b>{start ? `${day(start)} → ${day(addDaysIso(start, nights))}` : st('Choose your dates')}</b>
            </span>
          </button>
        </div>
        <FlyHome airports={airports} code={code} home={home === code ? null : home} onPick={setHome} />
        <div className="pl-add-times">
          {([
            ['clock', PlaneLanding, 'Arrival time', clock, 'Add a time'],
            ['leave', PlaneTakeoff, 'Departure time', leave, 'Optional'],
          ] as const).map(([name, Icon, label, time, empty]) => (
            <button key={name} type="button" className="pl-add-time" data-on={time ? true : undefined} aria-haspopup="dialog" onClick={() => setLayer(name)}>
              <Icon size={18} aria-hidden="true" />
              <span>
                <small>{st(label)}</small>
                {time ? <b dir="ltr">{time}</b> : <b>{st(empty)}</b>}
              </span>
            </button>
          ))}
        </div>
        <div className="pl-counts">
          <Stepper Icon={UserRound} label={st('Adults')} hint={st('13 and over')} value={adults} min={1} max={MAX_PEOPLE - children} onChange={setAdults} />
          <Stepper Icon={Baby} label={st('Children')} hint={st('12 and under')} value={children} min={0} max={MAX_PEOPLE - adults} onChange={setChildren} />
        </div>
        <Link
          href={`/start?${query}`}
          className="hm-btn hm-btn--navy"
          onClick={(event) => {
            // The day is the one thing nobody can guess for him: as on /start, the calendar opens.
            if (start) return
            event.preventDefault()
            setLayer('calendar')
          }}
        >
          {copy.hero.start}
          <span className="hm-btn-dot" aria-hidden="true">
            <ArrowRight className="h-[18px] w-[18px] rtl:-scale-x-100" />
          </span>
        </Link>
        <p className="hm-ask-note">{t.how.rule}</p>
      </div>
      <CalendarPop
        open={layer === 'calendar'}
        value={start}
        nights={nights}
        onClose={close}
        onConfirm={(from, count) => {
          setStart(from)
          setNights(count)
          setLayer(null)
        }}
      />
      <FlightTimes
        tab={layer === 'clock' || layer === 'leave' ? layer : null}
        onTab={setLayer}
        onClose={close}
        leave={leave}
        onLeave={setLeave}
        clock={clock ?? DEFAULT_CLOCK}
        clockOn={clock !== null}
        onClock={setClock}
        city={airports.find((one) => one.code === code) ?? null}
        home={airports.find((one) => one.code === (home ?? code)) ?? null}
        from={start || null}
        to={start ? addDaysIso(start, nights) : null}
      />
    </StageContext.Provider>
  )
}
