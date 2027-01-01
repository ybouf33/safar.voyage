'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { BedDouble, CalendarCheck, CalendarOff, Check, ChevronRight, Copy, ExternalLink, Link2, RefreshCw, TriangleAlert, Unlink, X } from 'lucide-react'
import { channelOfUrl, DECLINE_REASONS, type ChannelLinkDto, type OutsideChannel, type OutsideReservationDto, type PartnerChannelsDto } from '@safar/shared'
import { moroccoToday } from '@/components/landing/planner/model'
import { apiFetch, apiPath } from '@/lib/api'
import { useDash } from '../i18n'
import { Empty, Head, Pill, type Tone } from '../me/parts'
import { useW } from '../me/words'
import { Sheet, Tabs, useClock, useLength, useSpan } from '../pro/parts'
import { isLive, toCheck, usePro } from '../pro/store'
import { DirectSites } from './direct'
import './modules.css'

export const CHANNEL: Record<OutsideChannel, { name: string; tone: Tone }> = { airbnb: { name: 'Airbnb', tone: 'peach' }, booking: { name: 'Booking.com', tone: 'sky' } }
const WHERE: Record<OutsideChannel, { take: string; give: string }> = {
  airbnb: {
    take: 'On Airbnb: Calendar, Availability, Connect calendars. Copy the Airbnb calendar link.',
    give: 'On Airbnb: Calendar, Availability, Connect calendars. Paste this link as the other website.',
  },
  booking: {
    take: 'On Booking.com: Rates and availability, Calendar sync. Export the calendar and copy its link.',
    give: 'On Booking.com: Rates and availability, Calendar sync. Import a calendar and paste this link.',
  },
}
const PROBLEM = {
  unreachable: 'This site does not answer now. Your dates stay as they were.',
  refused: 'This link does not work any more. Unlink it and paste a new one.',
  not_calendar: 'This link no longer gives a calendar. Unlink it and paste a new one.',
}

/** Changes something; the server answers with the whole list. */
export function useChannels() {
  const w = useW()
  const { t } = useDash()
  const { setChannels, say } = usePro()
  const [busy, setBusy] = useState(false)
  const change = async (path: string, init: RequestInit, done: string) => {
    setBusy(true)
    try {
      setChannels(await apiFetch<PartnerChannelsDto>(apiPath(`/partner/channels${path}`), init))
      say(done)
      return null
    } catch (caught) {
      const text = caught instanceof Error && !(caught instanceof TypeError) ? w(caught.message) : t('common.connectionError')
      say(text, { bad: true })
      return text
    } finally {
      setBusy(false)
    }
  }
  return { busy, change }
}

function useTitle() {
  const w = useW()
  return (one: OutsideReservationDto) => one.guestName ?? w(one.kind === 'closed' ? 'Closed on {site}' : 'Guest from {site}', { site: CHANNEL[one.channel].name })
}

/** One line of the calendar page. */
export function OutsideLine({ one }: { one: OutsideReservationDto }) {
  const w = useW()
  const title = useTitle()
  const span = useSpan()
  return (
    <li>
      <Link href="/partner/channels" className="pro-ask">
        <span className="sd-chip" data-tone={CHANNEL[one.channel].tone}>{one.kind === 'closed' ? <CalendarOff size={18} aria-hidden="true" /> : <BedDouble size={18} aria-hidden="true" />}</span>
        <span className="sd-two"><b>{title(one)}</b><span>{one.serviceTitle}</span><small>{span(one.startDate, one.endDate)} · {one.conflict ? w('Booked twice') : toCheck(one) ? w('To confirm') : CHANNEL[one.channel].name}</small></span>
        <ChevronRight size={17} className="rtl:rotate-180" aria-hidden="true" />
      </Link>
    </li>
  )
}

const VIEWS = ['check', 'ahead', 'closed', 'off'] as const
type View = (typeof VIEWS)[number]

/** /partner/channels — the rooms he also sells on Airbnb and Booking.com, in one calendar with Safar. */
export function PartnerChannels() {
  const w = useW()
  const { channels, services } = usePro()
  const { busy, change } = useChannels()
  const [picked, setPicked] = useState<View | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  if (!channels || services === null) return <><Head title={w('Airbnb and Booking')} /><div className="sd-wait" aria-hidden="true"><span /><span /><span /></div></>

  const { direct } = channels
  const on = direct?.sites.some((site) => site.state === 'on') ?? false
  const today = moroccoToday()
  const { links, reservations } = channels
  const coming = reservations.filter((one) => one.endDate >= today)
  const lists: Record<View, OutsideReservationDto[]> = {
    check: coming.filter((one) => toCheck(one) || one.conflict),
    ahead: coming.filter((one) => one.status === 'confirmed' && one.kind !== 'closed'),
    closed: coming.filter((one) => isLive(one) && one.kind === 'closed'),
    off: coming.filter((one) => !isLive(one)),
  }
  const view = picked ?? (lists.check.length > 0 ? 'check' : 'ahead')
  const rooms = services.filter((one) => one.type === 'stay')
  const chosen = reservations.find((one) => one.id === open)
  const body = w('Their reservations close the same nights on Safar, and your Safar bookings close them there.')

  if (rooms.length === 0) return <><Head title={w('Airbnb and Booking')} body={body} /><Empty Icon={BedDouble} title={w('Add your first room')} action={<Link href="/partner/services?new=1" className="sd-main">{w('Add a room')}</Link>} /></>
  return (
    <>
      <Head title={w('Airbnb and Booking')} body={body}>
        {(links.length > 0 || on) && <button type="button" className="sd-soft" disabled={busy} onClick={() => void change('/sync', { method: 'POST' }, w('Reservations are up to date'))}><RefreshCw size={17} aria-hidden="true" />{w('Sync now')}</button>}
        {(links.length > 0 || direct) && !adding && <button type="button" className="sd-soft" onClick={() => setAdding(true)}><Link2 size={17} aria-hidden="true" />{w('Link a calendar')}</button>}
      </Head>
      <div className="sd-stack pm-channels">
        {direct && <DirectSites direct={direct} />}
        {((links.length === 0 && !direct) || adding) && <AddLink onDone={() => setAdding(false)} closable={links.length > 0 || direct !== null} />}
        {(links.length > 0 || on || reservations.length > 0) && (
          <section className="sd-card pro-pane">
            <h2>{w('Reservations')}</h2>
            <p>{w('Their nights are closed on Safar as soon as they arrive, before you confirm.')}</p>
            <Tabs
              label={w('Reservations')}
              value={view}
              onPick={setPicked}
              options={[
                { id: 'check', label: w('To confirm'), count: lists.check.length },
                { id: 'ahead', label: w('Confirmed'), count: lists.ahead.length },
                { id: 'closed', label: w('Closed dates'), count: lists.closed.length },
                { id: 'off', label: w('Cancelled'), count: lists.off.length },
              ]}
            />
            {lists[view].length === 0 ? <p className="sd-quiet">{w(view === 'check' ? 'Nothing waits for you.' : 'Nothing here yet.')}</p> : <ul className="pm-sites">{lists[view].map((one) => <Reservation key={one.id} one={one} onOpen={() => setOpen(one.id)} />)}</ul>}
          </section>
        )}
        {links.map((link) => <LinkCard key={link.id} link={link} ready={channels.feedReady} />)}
      </div>
      {chosen && (chosen.answerBy ? <Answer key={chosen.id} one={chosen} until={chosen.answerBy} onClose={() => setOpen(null)} /> : <Details key={chosen.id} one={chosen} onClose={() => setOpen(null)} />)}
    </>
  )
}

function Reservation({ one, onOpen }: { one: OutsideReservationDto; onOpen: () => void }) {
  const w = useW()
  const { unit } = useDash()
  const title = useTitle()
  const span = useSpan()
  const nights = Math.round((Date.parse(one.endDate) - Date.parse(one.startDate)) / 86_400_000)
  const pill: [string, Tone] = one.status === 'cancelled' ? ['Cancelled', 'grey'] : one.status === 'ignored' ? ['Not counted', 'grey'] : one.conflict ? ['Booked twice', 'rose'] : one.answerBy ? ['Waits for your answer', 'peach'] : one.kind === 'closed' ? ['Closed', 'grey'] : one.status === 'confirmed' ? ['Confirmed', 'mint'] : ['To confirm', 'peach']
  return (
    <li>
      <span className="sd-chip" data-tone={CHANNEL[one.channel].tone}>{one.kind === 'closed' ? <CalendarOff size={18} aria-hidden="true" /> : <BedDouble size={18} aria-hidden="true" />}</span>
      <span className="sd-two">
        <b>{title(one)}</b>
        <span>{one.serviceTitle} · {CHANNEL[one.channel].name}</span>
        <small>{span(one.startDate, one.endDate)} · {unit('night', nights)}{one.people ? ` · ${unit('person', one.people)}` : ''}</small>
      </span>
      <Pill tone={pill[1]}>{w(pill[0])}</Pill>
      {one.status !== 'cancelled' && <button type="button" className={toCheck(one) ? 'sd-main' : 'sd-soft'} onClick={onOpen}>{w(one.answerBy ? 'Answer' : toCheck(one) ? 'Check and confirm' : 'Details')}</button>}
      {one.conflict && <p className="pm-clash"><TriangleAlert size={16} aria-hidden="true" />{w('More guests than rooms on these nights. Move or cancel one of them.')}</p>}
    </li>
  )
}

const REASONS: Record<(typeof DECLINE_REASONS)[number], string> = {
  dates_not_available: 'These dates are taken',
  not_a_good_fit: 'It does not suit my place',
  waiting_for_better_reservation: 'I prefer a longer stay',
  not_comfortable: 'I am not comfortable with this request',
}
/** An Airbnb guest who asked first. The answer leaves for Airbnb at once. */
function Answer({ one, until, onClose }: { one: OutsideReservationDto; until: string; onClose: () => void }) {
  const w = useW()
  const title = useTitle()
  const span = useSpan()
  const length = useLength()
  const now = useClock()
  const { busy, change } = useChannels()
  const [refusing, setRefusing] = useState(false)
  const [reason, setReason] = useState<keyof typeof REASONS>('dates_not_available')
  const [problem, setProblem] = useState<string | null>(null)
  const left = (Date.parse(until) - now) / 60_000
  const send = async (accept: boolean) => {
    const failed = await change(`/reservations/${one.id}/answer`, { method: 'POST', body: JSON.stringify(accept ? { accept } : { accept, reason }) }, w(accept ? 'Your yes was sent to Airbnb' : 'Your no was sent to Airbnb'))
    setProblem(failed)
    if (!failed) onClose()
  }
  return (
    <Sheet label={title(one)} locked={busy} onClose={onClose}>
      <div className="pm-site">
        <header>
          <span className="sd-two"><b>{title(one)}</b><span>{one.serviceTitle} · {CHANNEL[one.channel].name}</span><small>{span(one.startDate, one.endDate)}</small></span>
          <button type="button" className="sd-icon" aria-label={w('Close')} disabled={busy} onClick={onClose}><X size={18} aria-hidden="true" /></button>
        </header>
        {one.conflict && <p className="pm-clash"><TriangleAlert size={16} aria-hidden="true" />{w('More guests than rooms on these nights. Move or cancel one of them.')}</p>}
        <p className="pm-tell">{w('This guest asks Airbnb for your room. Your answer is final.')}{left > 0 ? ` ${w('Time left: {time}.', { time: length(left) })}` : ''}</p>
        {one.note && <p className="pm-tell">{one.note}</p>}
        {refusing && <div className="pro-field"><label htmlFor="an-why">{w('Why?')}</label><select id="an-why" className="pro-input" value={reason} onChange={(event) => setReason(event.target.value as keyof typeof REASONS)}>{DECLINE_REASONS.map((key) => <option key={key} value={key}>{w(REASONS[key])}</option>)}</select></div>}
        {problem && <p role="alert" className="pm-problem">{problem}</p>}
        <footer>
          {refusing ? (
            <>
              <button type="button" className="sd-main" disabled={busy} onClick={() => void send(false)}>{w('Refuse this guest')}</button>
              <button type="button" className="sd-soft" disabled={busy} onClick={() => setRefusing(false)}>{w('Back')}</button>
            </>
          ) : (
            <>
              <button type="button" className="sd-main" disabled={busy || one.conflict} onClick={() => void send(true)}><Check size={17} aria-hidden="true" />{w('Accept this guest')}</button>
              <button type="button" className="sd-soft" disabled={busy} onClick={() => setRefusing(true)}>{w('Refuse')}</button>
            </>
          )}
        </footer>
      </div>
    </Sheet>
  )
}

/** A calendar link only sends dates: the rest is written here by the partner. */
function Details({ one, onClose }: { one: OutsideReservationDto; onClose: () => void }) {
  const w = useW()
  const title = useTitle()
  const span = useSpan()
  const { busy, change } = useChannels()
  const [name, setName] = useState(one.guestName ?? '')
  const [phone, setPhone] = useState(one.guestPhone ?? '')
  const [people, setPeople] = useState(one.people ? String(one.people) : '')
  const [note, setNote] = useState(one.note ?? '')
  const [problem, setProblem] = useState<string | null>(null)
  const site = CHANNEL[one.channel].name
  const save = async (status: 'new' | 'confirmed' | 'ignored', done: string) => {
    const failed = await change(`/reservations/${one.id}`, { method: 'PATCH', body: JSON.stringify({ status, guestName: name, guestPhone: phone, people: Number(people) || null, note }) }, done)
    setProblem(failed)
    if (!failed) onClose()
  }
  return (
    <Sheet label={title(one)} locked={busy} onClose={onClose}>
      <form className="pm-site" onSubmit={(event) => { event.preventDefault(); void save('confirmed', w('Reservation confirmed')) }}>
        <header>
          <span className="sd-two"><b>{title(one)}</b><span>{one.serviceTitle} · {site}</span><small>{span(one.startDate, one.endDate)}{one.phoneEnd ? <> · {w('Phone ending in')} <bdi dir="ltr">{one.phoneEnd}</bdi></> : null}</small></span>
          <button type="button" className="sd-icon" aria-label={w('Close')} disabled={busy} onClick={onClose}><X size={18} aria-hidden="true" /></button>
        </header>
        {one.conflict && <p className="pm-clash"><TriangleAlert size={16} aria-hidden="true" />{w('More guests than rooms on these nights. Move or cancel one of them.')}</p>}
        <p className="pm-tell">{w(one.kind === 'unsure' ? 'Booking.com does not say whether this is a guest or dates you closed yourself. Check it there first.' : one.kind === 'closed' ? 'You closed these dates on {site}, so they are closed on Safar too.' : 'It is already booked on {site}. Confirm that you have seen it, and add what you want to remember.', { site })}</p>
        {one.pageUrl && <a className="sd-soft" href={one.pageUrl} target="_blank" rel="noreferrer"><ExternalLink size={16} aria-hidden="true" />{w('Open on {site}', { site })}</a>}
        {one.kind !== 'closed' && (
          <>
            <div className="pro-field"><label htmlFor="ch-name">{w('Name of the guest')}</label><input id="ch-name" className="pro-input" maxLength={120} autoComplete="off" value={name} onChange={(event) => setName(event.target.value)} /></div>
            <div className="pro-field"><label htmlFor="ch-phone">{w('Phone')}</label><input id="ch-phone" className="pro-input" dir="ltr" type="tel" maxLength={60} autoComplete="off" value={phone} onChange={(event) => setPhone(event.target.value)} /></div>
            <div className="pro-field"><label htmlFor="ch-people">{w('Number of guests')}</label><input id="ch-people" className="pro-input" type="number" min={1} max={50} value={people} onChange={(event) => setPeople(event.target.value)} /></div>
            <div className="pro-field"><label htmlFor="ch-note">{w('Note (only you see it)')}</label><input id="ch-note" className="pro-input" maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} /></div>
          </>
        )}
        {problem && <p role="alert" className="pm-problem">{problem}</p>}
        <footer>
          {one.status === 'ignored' ? (
            <button type="button" className="sd-main" disabled={busy} onClick={() => void save('new', w('These nights are closed again'))}>{w('Close these nights again')}</button>
          ) : (
            <>
              {one.kind !== 'closed' && <button type="submit" className="sd-main" disabled={busy}><Check size={17} aria-hidden="true" />{w(one.status === 'confirmed' ? 'Save' : 'Confirm the reservation')}</button>}
              {one.kind !== 'reservation' && <button type="button" className="sd-soft" disabled={busy} onClick={() => void save('ignored', w('These nights are open on Safar'))}>{w('Not a guest: open these nights on Safar')}</button>}
            </>
          )}
        </footer>
        {one.kind !== 'closed' && <small className="pm-tell">{w('To refuse or cancel it, do it on {site}. Safar follows by itself.', { site })}</small>}
      </form>
    </Sheet>
  )
}

function AddLink({ onDone, closable }: { onDone: () => void; closable: boolean }) {
  const w = useW()
  const { services } = usePro()
  const { busy, change } = useChannels()
  const rooms = (services ?? []).filter((one) => one.type === 'stay')
  const [site, setSite] = useState<OutsideChannel>('airbnb')
  const [room, setRoom] = useState(rooms[0]?.id ?? '')
  const [url, setUrl] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const count = rooms.find((one) => one.id === room)?.details?.rooms
  async function add(event: FormEvent) {
    event.preventDefault()
    if (channelOfUrl(url) !== site) return setProblem(w('This is not a calendar link of {site}. It starts with https:// and contains “ical”.', { site: CHANNEL[site].name }))
    const failed = await change('', { method: 'POST', body: JSON.stringify({ serviceId: room, url }) }, w('Calendar linked'))
    setProblem(failed)
    if (!failed) onDone()
  }
  return (
    <form className="sd-card pro-pane" onSubmit={add}>
      <header><h2>{w('Link a calendar')}</h2>{closable && <button type="button" className="sd-icon" aria-label={w('Close')} onClick={onDone}><X size={18} aria-hidden="true" /></button>}</header>
      <p>{w('Safar reads your dates with a calendar link. It never asks for your password of these sites.')}</p>
      <Tabs label={w('Site')} value={site} onPick={(next) => { setSite(next); setProblem(null) }} options={[{ id: 'airbnb', label: 'Airbnb' }, { id: 'booking', label: 'Booking.com' }]} />
      <div className="pro-field">
        <label htmlFor="ch-room">{w('Room')}</label>
        <select id="ch-room" className="pro-input" value={room} onChange={(event) => setRoom(event.target.value)}>{rooms.map((one) => <option key={one.id} value={one.id}>{one.title}</option>)}</select>
        <small>{w('Safar sells {n} of this kind for one night. You change it in My rooms.', { n: count ?? 1 })}</small>
      </div>
      <div className="pro-field">
        <label htmlFor="ch-url">{w('Calendar link')}</label>
        <input id="ch-url" className="pro-input" dir="ltr" required maxLength={700} autoComplete="off" placeholder={site === 'airbnb' ? 'https://www.airbnb.com/calendar/ical/…' : 'https://ical.booking.com/v1/export?t=…'} value={url} onChange={(event) => { setUrl(event.target.value.trim()); setProblem(null) }} />
        <small>{w(WHERE[site].take)}</small>
      </div>
      {problem && <p role="alert" className="pm-problem">{problem}</p>}
      <button type="submit" className="sd-main" disabled={busy || !room}><span>{w(busy ? 'Reading the calendar…' : 'Link this calendar')}</span><i><Link2 size={17} aria-hidden="true" /></i></button>
    </form>
  )
}

function LinkCard({ link, ready }: { link: ChannelLinkDto; ready: boolean }) {
  const w = useW()
  const { t } = useDash()
  const { say } = usePro()
  const length = useLength()
  const now = useClock()
  const { busy, change } = useChannels()
  const [sure, setSure] = useState(false)
  const site = CHANNEL[link.channel]
  const ago = (at: string) => w('{time} ago', { time: length(Math.max(1, (now - Date.parse(at)) / 60_000)) })
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link.feedUrl)
      say(w('Link copied'))
    } catch {
      say(t('common.errorTitle'), { bad: true })
    }
  }
  return (
    <section className="sd-card pro-pane">
      <header>
        <span className="sd-chip" data-tone={site.tone}><CalendarCheck size={18} aria-hidden="true" /></span>
        <h2>{site.name} · {link.serviceTitle}</h2>
        {link.error ? <Pill tone="rose">{w('Not reading')}</Pill> : <Pill tone="mint">{w('Linked')}</Pill>}
      </header>
      <p>{link.error ? w(PROBLEM[link.error]) : w('Safar reads it every 10 minutes.')}{link.syncedAt ? ` ${w('Last read: {ago}.', { ago: ago(link.syncedAt) })}` : ''}</p>
      <div className="pro-field">
        <label htmlFor={`feed-${link.id}`}>{w('Your Safar calendar for {site}', { site: site.name })}</label>
        <div className="pm-feed"><input id={`feed-${link.id}`} className="pro-input" dir="ltr" readOnly value={link.feedUrl} onFocus={(event) => event.target.select()} /><button type="button" className="sd-soft" onClick={() => void copy()}><Copy size={16} aria-hidden="true" />{w('Copy')}</button></div>
        <small>{w(WHERE[link.channel].give)}</small>
      </div>
      {link.feedReadAt ? <p>{w('{site} last read it {ago}.', { site: site.name, ago: ago(link.feedReadAt) })}</p> : <p className="pm-clash" data-soft><TriangleAlert size={16} aria-hidden="true" />{w(ready ? '{site} has not read it yet. Until then your Safar bookings do not close dates there.' : 'Safar is not online yet, so {site} cannot read this link. Your Safar bookings do not close dates there.', { site: site.name })}</p>}
      {sure ? (
        <div className="pm-unlink">
          <p>{w('Its coming reservations leave Safar and their nights open again.')}</p>
          <button type="button" className="sd-main" disabled={busy} onClick={() => void change(`/${link.id}`, { method: 'DELETE' }, w('Calendar unlinked'))}>{w('Unlink')}</button>
          <button type="button" className="sd-soft" disabled={busy} onClick={() => setSure(false)}>{w('Keep it')}</button>
        </div>
      ) : (
        <div className="pm-unlink"><button type="button" className="sd-soft" onClick={() => setSure(true)}><Unlink size={16} aria-hidden="true" />{w('Unlink')}</button></div>
      )}
    </section>
  )
}
