'use client'

import { useState, type ReactNode } from 'react'
import { BellRing, Check, MessageCircle, Repeat, Send, X } from 'lucide-react'
import type { AdminBookingDto, BookingAction } from '@safar/shared'
import { useDash } from '@/components/dash/i18n'
import { Pill, type Action } from '@/components/dash/me/parts'
import { BOOKING_STATE, bookingState, Dialog, Field, useAct, useHub, waLink } from './kit'
import { useA } from './words'

export function BookingPill({ booking }: { booking: AdminBookingDto }) {
  const a = useA()
  const [text, tone] = BOOKING_STATE[bookingState(booking)]
  return <Pill tone={tone}>{a(text)}</Pill>
}
/** The price that counts now: the agreed one, or the one that was asked for. */
export const priceOf = (one: AdminBookingDto) => (one.status === 'accepted' ? (one.confirmedPriceCents ?? one.proposedTotalCents) : one.proposedTotalCents)

/** What an admin can do with a booking, and the window it opens. `onDone` gets the bookings of that trip as they are now. */
export function useBookingTools(onDone: (rows: AdminBookingDto[]) => void): { actionsOf: (booking: AdminBookingDto) => Exclude<Action, false | null | undefined>[]; busy: boolean; layer: ReactNode } {
  const a = useA()
  const { t, money } = useDash()
  const { ask } = useHub()
  const { busy, act } = useAct()
  const [answer, setAnswer] = useState<{ booking: AdminBookingDto; yes: boolean } | null>(null)
  const [price, setPrice] = useState('')
  const [reason, setReason] = useState('')

  const send = async (booking: AdminBookingDto, body: BookingAction, done: string) => {
    const rows = await act<AdminBookingDto[]>(booking.id, `/admin/bookings/${booking.id}`, { body }, done)
    if (rows) onDone(rows)
    return Boolean(rows)
  }
  const actionsOf = (booking: AdminBookingDto) => {
    const { status, partnerName: name } = booking
    const chat = waLink(booking.partnerWhatsapp)
    const open = booking.planStatus !== 'cancelled'
    const waits = open && status === 'sent' && booking.offeredPriceCents === null
    const list: Action[] = [
      open && status === 'proposed' && {
        label: a('Send to the partner'),
        Icon: Send,
        run: async () => {
          if (await ask({ title: a('Send this request to {name}?', { name }), body: a('The partner gets it on WhatsApp, with every service of this trip that is his.'), yes: a('Send') })) void send(booking, { action: 'send' }, a('Request sent.'))
        },
      },
      waits && {
        label: a('Remind the partner'),
        Icon: BellRing,
        run: async () => {
          if (await ask({ title: a('Remind {name}?', { name }), body: a('A short WhatsApp message goes out, once an hour at most.'), yes: a('Remind') })) void send(booking, { action: 'remind' }, a('Reminder queued.'))
        },
      },
      waits && { label: a('Confirm for the partner'), Icon: Check, run: () => { setPrice(String((booking.proposedTotalCents ?? 0) / 100)); setAnswer({ booking, yes: true }) } },
      waits && { label: a('Decline for the partner'), Icon: X, bad: true, run: () => { setReason(''); setAnswer({ booking, yes: false }) } },
      open && (status === 'declined' || status === 'expired') && {
        label: a('Find a replacement'),
        Icon: Repeat,
        run: async () => {
          if (await ask({ title: a('Look for a replacement?'), body: a('Safar takes another free service of the same kind in the same city and adds it to the trip.'), yes: a('Find one') })) void send(booking, { action: 'replace' }, a('Replacement added to the trip.'))
        },
      },
      chat !== null && { label: a('Open WhatsApp'), Icon: MessageCircle, href: chat, out: true },
    ]
    return list.filter((one): one is Exclude<Action, false | null | undefined> => Boolean(one))
  }

  const cents = Math.round(Number(price.replace(',', '.')) * 100)
  const layer = answer && (
    <Dialog
      title={a(answer.yes ? 'Confirm for {name}' : 'Decline for {name}', { name: answer.booking.partnerName })}
      body={a('Use this when the partner answered you by phone or in person.')}
      onClose={() => setAnswer(null)}
    >
      <form
        className="ad-form"
        onSubmit={async (event) => {
          event.preventDefault()
          const done = answer.yes
            ? await send(answer.booking, { action: 'accept', priceCents: cents }, a(cents === answer.booking.proposedTotalCents ? 'Booking confirmed.' : 'The traveller is asked to accept the new price.'))
            : await send(answer.booking, { action: 'decline', reason: reason.trim() }, a('Booking declined.'))
          if (done) setAnswer(null)
        }}
      >
        {answer.yes ? (
          <>
            <Field label={a('Total price')} wide>
              <span className="pro-money"><input className="pro-input" inputMode="decimal" required autoFocus value={price} onChange={(event) => setPrice(event.target.value)} /></span>
            </Field>
            {cents > 0 && cents !== answer.booking.proposedTotalCents && (
              <p className="pro-note" data-tone="sky">{a('This is not the price the traveller read ({price}), so the traveller must accept it first.', { price: money(answer.booking.proposedTotalCents) })}</p>
            )}
          </>
        ) : (
          <Field label={a('Reason')} wide>
            <textarea className="pro-input" rows={3} required minLength={2} maxLength={500} autoFocus placeholder={a('For example: fully booked on these dates')} value={reason} onChange={(event) => setReason(event.target.value)} />
          </Field>
        )}
        <footer>
          <button type="button" className="sd-soft" onClick={() => setAnswer(null)}>{t('common.cancel')}</button>
          <button type="submit" className={answer.yes ? 'sd-main' : 'sd-main pro-bad'} disabled={busy !== null || (answer.yes ? !(cents > 0) : reason.trim().length < 2)}>{a(answer.yes ? 'Confirm' : 'Decline')}</button>
        </footer>
      </form>
    </Dialog>
  )
  return { actionsOf, busy: busy !== null, layer }
}
