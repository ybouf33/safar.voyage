'use client'

import Link from 'next/link'
import { Activity, BellRing, Check, CircleSlash, CirclePlus, Clock, PenLine, Repeat, Send, Tag, Trash2, X, type LucideIcon } from 'lucide-react'
import type { AdminActivityDto } from '@safar/shared'
import { useDash } from '@/components/dash/i18n'
import type { Tone } from '@/components/dash/me/parts'
import { useAgo } from './wa-i18n'
import { useA } from './words'

/** The steps of a trip, as the server names them. */
const STEP: Record<string, [text: string, Icon: LucideIcon, tone: Tone]> = {
  plan_created: ['New trip request', CirclePlus, 'sun'],
  plan_updated: ['Trip changed', PenLine, 'sky'],
  plan_sent: ['Trip sent to partners', Send, 'peach'],
  plan_cancelled: ['Trip cancelled', X, 'rose'],
  item_accepted: ['Booking confirmed', Check, 'mint'],
  item_declined: ['Booking declined', X, 'rose'],
  item_expired: ['Partner did not answer', Clock, 'grey'],
  price_offered: ['Partner asked for another price', Tag, 'sky'],
  change_offered: ['Partner proposed a change', PenLine, 'sky'],
  offer_refused: ['Traveller refused the proposal', X, 'rose'],
  partner_reminded: ['Partner reminded', BellRing, 'peach'],
  replacement_proposed: ['Replacement proposed', Repeat, 'sky'],
  replacement_unavailable: ['No replacement was free', CircleSlash, 'grey'],
}
/** What an admin did, by address of the tool. */
const DID: Record<string, string> = {
  'DELETE /categories/:id': 'Deleted a category',
  'DELETE /cities/:id': 'Deleted a city',
  'DELETE /hero-slides/:id': 'Deleted a home page slide',
  'DELETE /invites/:id': 'Cancelled an invite',
  'DELETE /partners/:id': 'Deleted a partner',
  'DELETE /plans/:id': 'Deleted a trip',
  'DELETE /queue/:id': 'Cancelled a WhatsApp message',
  'DELETE /reviews/:id': 'Deleted a review',
  'DELETE /services/:id': 'Deleted a service',
  'DELETE /settings/channex': 'Removed the Airbnb and Booking.com key',
  'DELETE /settings/geocoder': 'Removed the search key',
  'DELETE /users/:id': 'Deleted an account',
  'PATCH /categories/:id': 'Changed a category',
  'PATCH /cities/:id': 'Changed a city',
  'PATCH /hero-slides/:id': 'Changed a home page slide',
  'PATCH /partners/:id': 'Changed a partner',
  'PATCH /plans/:id': 'Changed a trip',
  'PATCH /services/:id': 'Changed a service',
  'PATCH /users/:id': 'Changed an account',
  'POST /bookings/:id': 'Handled a booking',
  'POST /categories': 'Added a category',
  'POST /cities': 'Added a city',
  'POST /hero-slides': 'Added a home page slide',
  'POST /hero-slides/order': 'Reordered the home page slides',
  'POST /invites': 'Sent an invite',
  'POST /media': 'Uploaded a picture',
  'POST /partners': 'Added a partner',
  'POST /plans/:id/dispatch': 'Sent a trip to partners',
  'POST /plans/:id/messages': 'Wrote to a traveller',
  'POST /queue/:id/retry': 'Sent a WhatsApp message again',
  'POST /services': 'Added a service',
  'POST /settings/channex': 'Changed the Airbnb and Booking.com key',
  'POST /settings/geocoder': 'Changed the search key',
  'POST /settings/map': 'Changed the map',
  'POST /users/:id/reset-link': 'Made a password link',
  'POST /users/:id/sign-out': 'Signed an account out',
  'POST /whatsapp/confirm': 'Asked for a confirmation on WhatsApp',
  'POST /whatsapp/connect': 'Connected WhatsApp',
  'POST /whatsapp/disconnect': 'Disconnected WhatsApp',
  'POST /whatsapp/send': 'Sent a WhatsApp message',
  'POST /whatsapp/test': 'Sent a WhatsApp test',
}

/** The words, icon and colour of one line of the log. */
export function useStep() {
  const a = useA()
  return (one: Pick<AdminActivityDto, 'source' | 'type'>): { text: string; Icon: LucideIcon; tone: Tone } => {
    if (one.source === 'admin') {
      const Icon = one.type.startsWith('DELETE') ? Trash2 : one.type.startsWith('PATCH') ? PenLine : CirclePlus
      return { text: a(DID[one.type] ?? one.type), Icon, tone: one.type.startsWith('DELETE') ? 'rose' : 'grey' }
    }
    const [text, Icon, tone] = STEP[one.type] ?? [one.type, Activity, 'grey']
    return { text: a(text), Icon, tone }
  }
}

export function ActivityLines({ rows }: { rows: AdminActivityDto[] }) {
  const step = useStep()
  const ago = useAgo()
  const { dateTime } = useDash()
  return (
    <ul className="ad-lines">
      {rows.map((one) => {
        const { text, Icon, tone } = step(one)
        return (
          <li key={one.id}>
            <span className="sd-chip" data-tone={tone}><Icon size={17} aria-hidden="true" /></span>
            <p className="sd-two">
              <b>{text}</b>
              <small>{one.planId ? <Link href={`/admin/plans/${one.planId}`} className="underline-offset-2 hover:underline">{[one.about, one.who].filter((name, at, all) => name && all.indexOf(name) === at).join(' · ')}</Link> : [one.who, one.about].filter(Boolean).join(' · ')}</small>
            </p>
            <time dateTime={one.at} title={dateTime(one.at)}>{ago(one.at)}</time>
          </li>
        )
      })}
    </ul>
  )
}
