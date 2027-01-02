'use client'

import { BedDouble, Bell, BellRing, Binoculars, Check, Loader2, MapPin, Navigation, Plane } from 'lucide-react'
import { useSt } from '../start-i18n'
import type { LiveState, PushState } from './use-live'
import type { Stop } from './trip-map'

const ICON = { airport: Plane, stay: BedDouble, city: MapPin, activity: Binoculars }
const TILE = { airport: 'flight', stay: 'stay', city: 'stay', activity: 'activity' }

/** A place still to reach today. One without an address has no road. */
export type LiveStop = Omit<Stop, 'at'> & { at: Stop['at'] | null }

const PUSH_NOTE: Partial<Record<PushState, string>> = {
  blocked: 'Notifications are blocked. Allow them for this site in your browser settings.',
  install: 'On iPhone, add this page to your Home Screen from the Share menu, then open it there to receive notifications.',
  none: 'This browser cannot receive notifications here.',
}
const LIVE_NOTE: Partial<Record<LiveState, string>> = {
  finding: 'Finding your location…',
  blocked: 'Location is blocked. Allow it for this site in your browser settings.',
  lost: 'Your location cannot be found right now. We keep trying.',
  none: 'This browser cannot share your location here.',
}

/** The trip as it happens: news in the browser, and on a day of the trip the next place and the road to it. */
export function LiveTrip({
  today,
  from,
  stops,
  next,
  road,
  here,
  away,
  done,
  live,
  push,
  busy,
  directions,
  onDone,
  onStart,
  onStop,
  onPush,
  onShow,
}: {
  /** The name of today, or null while the trip has not begun. */
  today: string | null
  /** The day it begins. */
  from: string
  stops: LiveStop[]
  next: LiveStop | null
  /** "25 min · 12 km", from where he stands. */
  road: string | null
  /** He is at the next place. */
  here: boolean
  away: boolean
  done: (id: string) => boolean
  live: { on: boolean; state: LiveState }
  push: PushState
  busy: boolean
  directions: string | null
  onDone: (id: string) => void
  onStart: () => void
  onStop: () => void
  onPush: () => void
  onShow: (() => void) | null
}) {
  const st = useSt()
  const liveNote = away ? 'You are not in Morocco yet. The route appears once you arrive.' : LIVE_NOTE[live.state]
  const pushNote = PUSH_NOTE[push]
  const all = stops.length > 0 && !next
  return (
    <section className="tp-card tp-live" aria-label={st('Live trip')}>
      <div className="tp-live-head">
        <h2>
          {st('Live trip')}
          <small>{today ?? st('Starts on {date}', { date: from })}</small>
        </h2>
        <button type="button" className="tp-key" aria-pressed={push === 'on'} aria-label={st(push === 'on' ? 'Turn off notifications' : 'Turn on notifications')} disabled={busy || push === 'none' || push === 'install' || push === 'blocked'} onClick={onPush}>
          {push === 'on' ? <BellRing size={19} aria-hidden="true" /> : <Bell size={19} aria-hidden="true" />}
        </button>
      </div>

      {today !== null && stops.length > 0 && (
        <ul>
          {stops.map((stop) => {
            const Icon = ICON[stop.kind]
            const ticked = done(stop.id)
            const now = stop.id === next?.id
            return (
              <li key={stop.id} className="tp-row" data-quiet data-lit={now || undefined} data-done={ticked || undefined}>
                <span className="tp-tile" data-type={TILE[stop.kind]}>
                  <Icon size={18} aria-hidden="true" />
                </span>
                <p className="tp-row-text">
                  {now && <small>{st(here ? 'You are here' : 'Next stop')}</small>}
                  <b>{stop.name}</b>
                  {now && road && !here && (
                    <small>
                      <bdi>{road}</bdi>
                    </small>
                  )}
                  {now && !stop.at && <small>{st('Exact location to be confirmed')}</small>}
                </p>
                <button type="button" className="tp-key tp-tick" aria-pressed={ticked} aria-label={st('Mark as done: {title}', { title: stop.name })} onClick={() => onDone(stop.id)}>
                  <Check size={18} strokeWidth={2.6} aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>
      )}

      <p className="tp-live-note" aria-live="polite">
        {today === null
          ? st(push === 'on' ? 'We will notify you when a partner replies and every morning of your trip.' : 'Turn on notifications to know when a partner replies, and what each day holds.')
          : liveNote
            ? st(liveNote)
            : all
              ? st('Everything planned for today is done.')
              : st(live.on ? 'Keep this page open to follow your route.' : 'Follow your day live, with the route from where you are to the next stop.')}
      </p>
      {pushNote && <p className="tp-live-note">{st(pushNote)}</p>}

      <div className="tp-live-keys">
        {today === null ? (
          push === 'off' && (
            <button type="button" className="tp-cta" disabled={busy} onClick={onPush}>
              {busy ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : <Bell size={17} aria-hidden="true" />}
              {st('Turn on notifications')}
            </button>
          )
        ) : live.on ? (
          <>
            {onShow && (
              <button type="button" className="tp-cta" onClick={onShow}>
                <MapPin size={17} aria-hidden="true" />
                {st('Show the route')}
              </button>
            )}
            {directions && (
              <a className="tp-cta tp-cta--soft" href={directions} target="_blank" rel="noopener noreferrer">
                <Navigation size={17} aria-hidden="true" />
                {st('Directions')}
              </a>
            )}
            <button type="button" className="tp-cta tp-cta--soft" onClick={onStop}>
              {st('Stop')}
            </button>
          </>
        ) : (
          <button type="button" className="tp-cta" disabled={busy || live.state === 'none'} onClick={onStart}>
            {busy ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : <Navigation size={17} aria-hidden="true" />}
            {st('Start live trip')}
          </button>
        )}
      </div>
      {today !== null && <small>{st('Your location is only used to find the route. Safar does not save it.')}</small>}
    </section>
  )
}
