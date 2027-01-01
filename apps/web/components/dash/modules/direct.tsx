'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { BedDouble, ExternalLink, LogIn, TriangleAlert, Unlink, X } from 'lucide-react'
import type { DirectDto, DirectRoomDto, DirectSiteDto, OutsideChannel } from '@safar/shared'
import { apiFetch, apiPath } from '@/lib/api'
import { useDash } from '../i18n'
import { Pill } from '../me/parts'
import { useW } from '../me/words'
import { Sheet } from '../pro/parts'
import { usePro } from '../pro/store'
import { CHANNEL, useChannels } from './channels'

/** Asks the server something that is not the whole list. */
function useAsk() {
  const w = useW()
  const { t } = useDash()
  return async <T,>(path: string, body?: unknown): Promise<{ data: T } | { problem: string }> => {
    try {
      return { data: await apiFetch<T>(apiPath(`/partner/channels/direct${path}`), { method: 'POST', ...(body === undefined ? {} : { body: JSON.stringify(body) }) }) }
    } catch (caught) {
      return { problem: caught instanceof Error && !(caught instanceof TypeError) ? w(caught.message) : t('common.connectionError') }
    }
  }
}

/** Airbnb and Booking.com with a login: reservations come in and free nights go out by themselves. */
export function DirectSites({ direct }: { direct: DirectDto }) {
  const w = useW()
  const { say } = usePro()
  const ask = useAsk()
  const { change } = useChannels()
  const params = useSearchParams()
  const router = useRouter()
  const path = usePathname()
  const [matching, setMatching] = useState<OutsideChannel | null>(null)
  const [leaving, setLeaving] = useState(false)
  const back = params.get('success')
  const seen = useRef(false)

  // He comes back from Airbnb's own page. What is connected is asked from the server, not read from the address.
  useEffect(() => {
    if (!back || seen.current) return
    seen.current = true
    router.replace(path)
    if (back !== 'true') return say(w('Airbnb was not connected. Try again when you are ready.'), { bad: true })
    void change('/direct/refresh', { method: 'POST' }, w('You are logged in to Airbnb')).then((failed) => {
      if (!failed) setMatching('airbnb')
    })
  }, [back, change, path, router, say, w])

  async function login() {
    setLeaving(true)
    const answer = await ask<{ url: string }>('/airbnb/login')
    if ('data' in answer) return window.location.assign(answer.data.url)
    setLeaving(false)
    say(answer.problem, { bad: true })
  }

  return (
    <section className="sd-card pro-pane">
      <h2>{w('Connect your accounts')}</h2>
      <p>{w('You log in on their own site, so Safar never sees your password. Reservations then arrive here by themselves.')}</p>
      <p className="pm-clash" data-soft><TriangleAlert size={16} aria-hidden="true" />{w('Once connected, your Safar prices and free dates replace the ones on that site. Check them in My rooms first.')}</p>
      <ul className="pm-sites">
        {direct.sites.map((site) => <Site key={site.channel} site={site} leaving={leaving} onLogin={() => void login()} onMatch={() => setMatching(site.channel)} />)}
      </ul>
      {direct.problem && <p className="pm-clash"><TriangleAlert size={16} aria-hidden="true" />{w(direct.problem === 'room' ? 'A reservation came for a room that is not matched with Safar. Look at it on that site and tell the Safar team.' : 'Your last prices or dates did not reach these sites. Safar tries again every minute.')}</p>}
      {matching && <Match key={matching} site={matching} onClose={() => setMatching(null)} />}
    </section>
  )
}

function Site({ site, leaving, onLogin, onMatch }: { site: DirectSiteDto; leaving: boolean; onLogin: () => void; onMatch: () => void }) {
  const w = useW()
  const { services } = usePro()
  const { busy, change } = useChannels()
  const [sure, setSure] = useState(false)
  const { name, tone } = CHANNEL[site.channel]
  const airbnb = site.channel === 'airbnb'
  const rooms = (services ?? []).filter((one) => site.rooms.includes(one.id)).map((one) => one.title)
  const note = site.state === 'on' ? rooms.join(', ') : site.state === 'rooms' ? w('One step left: say which room is which.') : w(airbnb ? 'Log in and agree on Airbnb.' : 'You need your hotel number.')
  return (
    <li>
      <span className="sd-chip" data-tone={tone}><BedDouble size={18} aria-hidden="true" /></span>
      <span className="sd-two"><b>{name}</b><small>{note}</small></span>
      {site.state === 'on' && <Pill tone="mint">{w('Connected')}</Pill>}
      {site.state === 'off' && <button type="button" className="sd-main" disabled={leaving} onClick={airbnb ? onLogin : onMatch}><LogIn size={17} aria-hidden="true" />{w(airbnb ? (leaving ? 'Opening Airbnb…' : 'Log in with Airbnb') : 'Connect Booking.com')}</button>}
      {airbnb && site.state !== 'off' && <button type="button" className={site.state === 'rooms' ? 'sd-main' : 'sd-soft'} onClick={onMatch}>{w(site.state === 'rooms' ? 'Choose the rooms' : 'Add a room')}</button>}
      {site.state !== 'off' && !sure && <button type="button" className="sd-soft" onClick={() => setSure(true)}><Unlink size={16} aria-hidden="true" />{w('Disconnect')}</button>}
      {sure && (
        <div className="pm-unlink">
          <p>{w('Its coming reservations leave Safar and their nights open again.')}</p>
          <button type="button" className="sd-main" disabled={busy} onClick={() => void change(`/direct/${site.channel}`, { method: 'DELETE' }, w('{site} is disconnected', { site: name })).then((failed) => { if (!failed) setSure(false) })}>{w('Disconnect')}</button>
          <button type="button" className="sd-soft" disabled={busy} onClick={() => setSure(false)}>{w('Keep it')}</button>
        </div>
      )}
    </li>
  )
}

/** Which room there is which room here. Booking.com asks for the hotel number first. */
function Match({ site, onClose }: { site: OutsideChannel; onClose: () => void }) {
  const w = useW()
  const ask = useAsk()
  const { services } = usePro()
  const { busy, change } = useChannels()
  const mine = (services ?? []).filter((one) => one.type === 'stay' && one.active && (one.priceCents ?? 0) > 0)
  const [there, setThere] = useState<DirectRoomDto[] | null>(null)
  const [hotelId, setHotelId] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [loading, setLoading] = useState(false)
  const [picked, setPicked] = useState<Record<string, string>>({})
  const [problem, setProblem] = useState<string | null>(null)
  const { name } = CHANNEL[site]
  const pairs = Object.entries(picked).filter(([, serviceId]) => serviceId).map(([roomId, serviceId]) => ({ roomId, serviceId }))

  async function read() {
    setLoading(true)
    setProblem(null)
    const answer = await ask<DirectRoomDto[]>(`/${site}/list`, site === 'booking' ? { hotelId } : undefined)
    if ('data' in answer) {
      setThere(answer.data)
      // One room on each side: there is nothing to choose.
      if (answer.data.length === 1 && mine.length === 1) setPicked({ [answer.data[0]!.id]: mine[0]!.id })
    } else setProblem(answer.problem)
    setLoading(false)
  }
  const started = useRef(false)
  useEffect(() => {
    if (site !== 'airbnb' || started.current) return
    started.current = true
    void read()
  })

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!there) return read()
    const failed = await change(`/direct/${site}/rooms`, { method: 'POST', body: JSON.stringify({ pairs, ...(site === 'booking' ? { hotelId } : {}) }) }, w('{site} is connected', { site: name }))
    setProblem(failed)
    if (!failed) onClose()
  }

  return (
    <Sheet label={name} locked={busy || loading} onClose={onClose}>
      <form className="pm-site" onSubmit={(event) => void submit(event)}>
        <header>
          <span className="sd-two"><b>{w('Connect {site}', { site: name })}</b><small>{w(there || site === 'airbnb' ? 'Say which room is which.' : 'Two steps in your Booking.com account, then your hotel number.')}</small></span>
          <button type="button" className="sd-icon" aria-label={w('Close')} disabled={busy || loading} onClick={onClose}><X size={18} aria-hidden="true" /></button>
        </header>

        {site === 'booking' && !there && (
          <>
            <ol className="pm-steps">
              <li>{w('In Booking.com, open Account, then Connectivity provider.')}</li>
              <li>{w('Search for “Channex”, choose it and accept. It is the company that carries your bookings to Safar.')}</li>
              <li>{w('Copy the hotel number shown next to your hotel’s name and write it here.')}</li>
            </ol>
            <a className="sd-soft" href="https://admin.booking.com/" target="_blank" rel="noreferrer"><ExternalLink size={16} aria-hidden="true" />{w('Open Booking.com')}</a>
            <p className="pm-clash" data-soft><TriangleAlert size={16} aria-hidden="true" />{w('When you accept, Booking.com erases your prices and free dates there. Finish here right after: Safar sends its own.')}</p>
            <div className="pro-field"><label htmlFor="dr-hotel">{w('Hotel number')}</label><input id="dr-hotel" className="pro-input" dir="ltr" inputMode="numeric" required pattern="[0-9]{3,15}" maxLength={15} autoComplete="off" value={hotelId} onChange={(event) => { setHotelId(event.target.value.replace(/\D/g, '')); setProblem(null) }} /></div>
          </>
        )}

        {loading && !there && <div className="sd-wait" aria-hidden="true"><span /><span /></div>}
        {there?.length === 0 && <p className="pm-tell">{w('No room was found in this account.')}</p>}
        {there && there.length > 0 && (
          <>
            {there.map((room) => (
              <div key={room.id} className="pro-field">
                <label htmlFor={`dr-${room.id}`}><bdi>{room.title}</bdi></label>
                <select id={`dr-${room.id}`} className="pro-input" value={picked[room.id] ?? ''} onChange={(event) => setPicked({ ...picked, [room.id]: event.target.value })}>
                  <option value="">{w('Do not connect this room')}</option>
                  {mine.map((one) => <option key={one.id} value={one.id}>{one.title}</option>)}
                </select>
              </div>
            ))}
            {mine.length === 0 && <p className="pm-problem">{w('Add a room with a price first.')}</p>}
            <label className="pm-agree"><input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} /><span>{w('Use my Safar prices and free dates on {site}, for every rate of these rooms.', { site: name })}</span></label>
          </>
        )}

        {problem && <p role="alert" className="pm-problem">{problem}</p>}
        <footer>
          {there ? (
            <button type="submit" className="sd-main" disabled={busy || !agreed || pairs.length === 0}>{w(busy ? 'Connecting…' : 'Connect {site}', { site: name })}</button>
          ) : (site === 'booking' || problem) ? (
            <button type="submit" className="sd-main" disabled={loading || (site === 'booking' && hotelId.length < 3)}>{w(loading ? 'Reading your rooms…' : site === 'booking' ? 'Show my rooms' : 'Try again')}</button>
          ) : null}
        </footer>
      </form>
    </Sheet>
  )
}
