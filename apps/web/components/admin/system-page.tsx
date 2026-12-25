'use client'

import Link from 'next/link'
import { Database, Globe2, KeyRound, MessageCircle, Send, Server, type LucideIcon } from 'lucide-react'
import type { AdminSystemDto } from '@safar/shared'
import { useDash } from '@/components/dash/i18n'
import { Pill } from '@/components/dash/me/parts'
import { Failed, PageHead, Refresh, useLoad, Wait } from './kit'
import { useAgo } from './wa-i18n'
import { useA } from './words'

const COUNT: [keyof AdminSystemDto['counts'], string, string][] = [
  ['travellers', 'Travellers', '/admin/users?role=traveller'],
  ['partners', 'Partner accounts', '/admin/users?role=partner'],
  ['admins', 'Administrators', '/admin/users?role=admin'],
  ['businesses', 'Companies', '/admin/partners'],
  ['services', 'Services', '/admin/catalogue'],
  ['trips', 'Trips', '/admin/plans'],
  ['bookings', 'Bookings', '/admin/bookings'],
  ['reviews', 'Reviews', '/admin/reviews'],
  ['sessions', 'Open sign-ins', '/admin/users'],
]

/** /admin/system: is everything that Safar needs working? */
export function SystemPage() {
  const a = useA()
  const ago = useAgo()
  const { dateTime } = useDash()
  const { data, failed, busy, load } = useLoad<AdminSystemDto>('/admin/system', 30_000)
  const lines: { Icon: LucideIcon; name: string; note: string; ok: boolean; bad: string; href?: string }[] = !data ? [] : [
    { Icon: Server, name: 'Server', note: a('Running since {when} · Node {v}', { when: dateTime(data.startedAt), v: data.node.replace('v', '') }), ok: true, bad: '' },
    { Icon: Database, name: 'Database', note: a('Answers in {n} ms', { n: data.databaseMs }), ok: data.databaseMs < 500, bad: 'Slow' },
    { Icon: MessageCircle, name: 'WhatsApp', note: data.whatsappNumber ? `+${data.whatsappNumber.replace(/^\+/, '')}` : a('No phone is linked'), ok: data.whatsapp === 'connected', bad: 'Not connected', href: '/admin/whatsapp/link' },
    { Icon: Send, name: 'Sending queue', note: a('{n} waiting, {f} failed, {s} sent today', { n: data.queue.pending, f: data.queue.failed, s: data.queue.sentToday }), ok: data.queue.failed === 0, bad: 'Look at it', href: '/admin/whatsapp/queue' },
    { Icon: Globe2, name: 'Website address', note: data.websitePublic ? data.websiteUrl : a('{url} opens only on this computer or network, so links in WhatsApp messages do not work outside it', { url: data.websiteUrl }), ok: data.websitePublic, bad: 'Local only' },
    { Icon: KeyRound, name: 'Address search', note: a(data.placesKey ? 'A key is saved' : 'No key: the free search is used'), ok: true, bad: '', href: '/admin/keys' },
  ]
  return (
    <div className="adm-stack">
      <PageHead title={a('System status')} body={a('Database, WhatsApp and website')}><Refresh busy={busy} onClick={() => void load()} /></PageHead>
      {!data ? (failed ? <Failed onRetry={() => void load()} /> : <Wait />) : (
        <>
          <section className="sd-card">
            <ul className="ad-lines">
              {lines.map(({ Icon, name, note, ok, bad, href }) => (
                <li key={name}>
                  <span className="sd-chip" data-tone={ok ? 'mint' : 'peach'}><Icon size={18} aria-hidden="true" /></span>
                  <p className="sd-two"><b>{a(name)}</b><small>{note}</small></p>
                  <Pill tone={ok ? 'mint' : 'peach'}>{a(ok ? 'Works' : bad)}</Pill>
                  {href && <Link href={href} className="sd-soft">{a('Open')}</Link>}
                </li>
              ))}
            </ul>
          </section>
          <ul className="ad-stats">
            {COUNT.map(([key, label, href]) => <li key={key}><span>{a(label)}</span><b><Link href={href}>{data.counts[key]}</Link></b></li>)}
          </ul>
          <small>{a('Server started {when}', { when: ago(data.startedAt) })}</small>
        </>
      )}
    </div>
  )
}
