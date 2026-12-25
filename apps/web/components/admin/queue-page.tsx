'use client'

import Link from 'next/link'
import { RotateCw, Send, X } from 'lucide-react'
import type { AdminQueueDto } from '@safar/shared'
import { useDash } from '@/components/dash/i18n'
import { Empty, Pill, type Tone } from '@/components/dash/me/parts'
import { Tabs } from '@/components/dash/pro/parts'
import { FindBox, fits, Listed, PageHead, Refresh, useAct, useFilters, useHub, useLoad, useMore, useTyped } from './kit'
import { useAgo } from './wa-i18n'
import { useA } from './words'

const STATE: Record<AdminQueueDto['status'], [string, Tone]> = { pending: ['Waiting', 'sun'], sending: ['Leaving now', 'sky'], sent: ['Sent', 'mint'], failed: ['Failed', 'rose'] }
const inTab = (one: AdminQueueDto, tab: string) => tab === 'all' || (tab === 'pending' ? one.status === 'pending' || one.status === 'sending' : one.status === tab)

/** /admin/whatsapp/queue: messages leave one by one, a few seconds apart. */
export function QueuePage() {
  const a = useA()
  const ago = useAgo()
  const { dateTime } = useDash()
  const { ask } = useHub()
  const { busy, act } = useAct()
  const list = useLoad<AdminQueueDto[]>('/admin/queue', 10_000)
  const { get, set } = useFilters()
  const [typed, setTyped] = useTyped()
  const tab = get('state') || 'all'
  const found = (list.data ?? []).filter((one) => fits(typed, one.toNumber, one.partnerName, one.message))
  const kept = found.filter((one) => inTab(one, tab))
  const { shown, more } = useMore(kept, `${tab}|${typed}`, 20)
  const when = (one: AdminQueueDto) => (one.status === 'sent' && one.sentAt ? a('Sent {when}', { when: ago(one.sentAt) }) : one.status === 'pending' && Date.parse(one.notBefore) > Date.now() ? a('Leaves after {when}', { when: dateTime(one.notBefore) }) : a('Written {when}', { when: ago(one.createdAt) }))
  return (
    <>
      <PageHead title={a('Sending queue')} body={a('Messages leave one by one, a few seconds apart, so the number is not blocked')}><Refresh busy={list.busy} onClick={() => void list.load()} /></PageHead>
      <Listed from={list} Icon={Send} empty={a('No message was written yet.')}>
        {() => (
          <>
            <div className="ad-bar-row">
              <Tabs value={tab} label={a('State')} onPick={(id) => set({ state: id === 'all' ? '' : id })} options={[['all', 'All'], ['pending', 'Waiting'], ['failed', 'Failed'], ['sent', 'Sent']].map(([id, label]) => ({ id: id!, label: a(label!), count: found.filter((one) => inTab(one, id!)).length }))} />
              <FindBox value={typed} label={a('Number, partner or text')} onChange={setTyped} />
            </div>
            {kept.length === 0 ? <Empty Icon={Send} title={a(tab === 'failed' ? 'No message failed.' : 'Nothing matches.')} /> : (
              <section className="sd-card">
                <ul>
                  {shown.map((one) => (
                    <li key={one.id} className="adm-item">
                      <div>
                        <p className="sd-two"><b dir={one.partnerName ? undefined : 'ltr'}>{one.partnerName ?? `+${one.toNumber}`}</b><small>{one.partnerName && <span dir="ltr">+{one.toNumber} · </span>}{when(one)}{one.attempts > 1 && ` · ${a('{n} tries', { n: one.attempts })}`}</small></p>
                        <Pill tone={STATE[one.status][1]}>{a(STATE[one.status][0])}</Pill>
                      </div>
                      <p className="adm-code" dir="auto">{one.message}</p>
                      {one.error && <p className="pro-error">{one.error}</p>}
                      <div className="ad-acts" style={{ paddingInlineStart: 0 }}>
                        {one.status === 'failed' && <button type="button" className="sd-soft" disabled={busy !== null} onClick={async () => { if (await act(one.id, `/admin/queue/${one.id}/retry`, {}, a('The message is in the queue again.'))) void list.load(true) }}><RotateCw size={15} aria-hidden="true" />{a('Send again')}</button>}
                        {(one.status === 'failed' || one.status === 'pending') && <button type="button" className="sd-soft pro-danger" disabled={busy !== null} onClick={async () => { if ((await ask({ title: a('Cancel this message?'), body: a('It is not sent to anyone.'), yes: a('Cancel the message'), bad: true })) && (await act(one.id, `/admin/queue/${one.id}`, { method: 'DELETE' }, a('Message cancelled.')))) void list.load(true) }}><X size={15} aria-hidden="true" />{a('Cancel the message')}</button>}
                        {one.planId && <Link href={`/admin/plans/${one.planId}`} className="sd-soft">{a('Open the trip')}</Link>}
                      </div>
                    </li>
                  ))}
                </ul>
                {more}
              </section>
            )}
          </>
        )}
      </Listed>
    </>
  )
}
