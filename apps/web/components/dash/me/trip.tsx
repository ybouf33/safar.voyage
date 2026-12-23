'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useCallback, useMemo, useState } from 'react'
import { ArrowLeft, Copy, ExternalLink, RefreshCw } from 'lucide-react'
import type { PlanResponse } from '@safar/shared'
import { LanguageProvider } from '@/components/landing/language'
import { PlanTimelinePage, type OpenAt } from '@/components/landing/plan-timeline-page'
import { apiFetch, apiPath } from '@/lib/api'
import { useDash } from '../i18n'
import { TripChat, TripReviews } from '../trip-care'
import { NoteRow } from './notes'
import { copyLink } from './parts'
import { useMe } from './store'
import { useW } from './words'

const VIEWS = ['item', 'swap', 'move', 'add', 'trip', 'send', 'cancel'] as const

/** /me/plans/[id] — the trip itself with every edit, then its link, conversation, reviews and history. */
export function MeTrip({ id }: { id: string }) {
  const w = useW()
  const { locale } = useDash()
  const { trips, keep, notes, say, reload } = useMe()
  const params = useSearchParams()
  const [busy, setBusy] = useState(false)
  const trip = trips?.find((one) => one.plan.id === id)

  // Menus elsewhere open the trip on one booking or one action.
  const view = VIEWS.find((one) => one === params.get('do'))
  const item = params.get('item')
  const day = Number(params.get('day')) || 0
  const openAt = useMemo<OpenAt | undefined>(() => (view ? { view, item, day } : undefined), [view, item, day])
  const onOpened = useCallback(() => window.history.replaceState(null, '', `/me/plans/${id}`), [id])
  const onChange = useCallback((next: PlanResponse) => { keep(next); void reload() }, [keep, reload])

  async function renew() {
    setBusy(true)
    try {
      const { publicToken } = await apiFetch<{ publicToken: string }>(apiPath(`/me/plans/${id}/share`), { method: 'POST' })
      if (trip) keep({ ...trip, plan: { ...trip.plan, publicToken } })
      say(w('New link ready'))
    } catch {
      say(w('Something went wrong. Please try again.'), { bad: true })
    } finally {
      setBusy(false)
    }
  }

  const history = (notes ?? []).filter((note) => note.planId === id).slice(0, 8)
  return (
    <div className="sd-tripview">
      <Link href="/me/trips" className="sd-back"><ArrowLeft size={17} className="rtl:rotate-180" aria-hidden="true" />{w('My trips')}</Link>
      <div className="plan-page">
        <LanguageProvider key={locale}>
          <PlanTimelinePage key={id} id={id} embedded openAt={openAt} onOpened={onOpened} onChange={onChange} />
        </LanguageProvider>
      </div>
      {trip && (
        <div className="sd-after">
          <div className="sd-stack">
            <TripReviews items={trip.items} startDate={trip.plan.startDate} cancelled={trip.plan.status === 'cancelled'} />
            <TripChat planId={id} as="traveller" onSent={() => void reload()} />
          </div>
          <div className="sd-stack">
            <section className="sd-card">
              <h2>{w('Private link')}</h2>
              <p>{w('Anyone with this link can follow the trip. It never shows your contact details.')}</p>
              <div className="sd-buttons">
                <button type="button" className="sd-soft" onClick={() => void copyLink(trip.plan.publicToken).then((ok) => say(ok ? w('Link copied') : `${window.location.origin}/status/${trip.plan.publicToken}`))}><Copy size={16} aria-hidden="true" />{w('Copy the link')}</button>
                <a className="sd-soft" href={`/status/${trip.plan.publicToken}`} target="_blank" rel="noreferrer"><ExternalLink size={16} aria-hidden="true" />{w('Open')}</a>
                <button type="button" className="sd-soft" disabled={busy} onClick={() => void renew()}><RefreshCw size={16} aria-hidden="true" />{w('Make a new link')}</button>
              </div>
              <small>{w('The old link stops working at once.')}</small>
            </section>
            {history.length > 0 && (
              <section className="sd-card">
                <h2>{w('History')}</h2>
                <ul className="sd-notes">{history.map((note) => <NoteRow key={note.id} note={note} />)}</ul>
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
