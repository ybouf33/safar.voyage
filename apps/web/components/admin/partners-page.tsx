'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Building2, Check, Eye, Mail, MessageCircle, PenLine, Plus, Power, Trash2, X } from 'lucide-react'
import { SERVICE_TYPES, type CreatedInviteDto, type InviteDto } from '@safar/shared'
import type { DashKey } from '@/components/dash/dict'
import { useDash } from '@/components/dash/i18n'
import { Dots, Empty, Pill, TYPE_ICON, TYPE_TONE, type Tone } from '@/components/dash/me/parts'
import { Tabs } from '@/components/dash/pro/parts'
import { CsvButton, FindBox, fits, Listed, PageHead, Pick, Refresh, saveCsv, Table, useAct, useChoices, useFilters, useLoad, useMore, useTyped, waLink } from './kit'
import { InviteForm, InviteLink, inviteState, PartnerForm, useKindName, usePartnerTools } from './partner-tools'
import type { AdminPartner } from './types'
import { useAgo } from './wa-i18n'
import { isWaiting } from './waiting-partners'
import { useA } from './words'

const SHOW = {
  all: () => true,
  waiting: (one: AdminPartner) => isWaiting(one),
  active: (one: AdminPartner) => one.active,
  off: (one: AdminPartner) => !one.active && !isWaiting(one),
  none: (one: AdminPartner) => one.userId === null,
}
type Show = keyof typeof SHOW
const NAME: Record<Show, string> = { all: 'All', waiting: 'To approve', active: 'Active', off: 'Switched off', none: 'Without an account' }

export function PartnerState({ partner }: { partner: AdminPartner }) {
  const a = useA()
  return isWaiting(partner) ? <Pill tone="sun">{a('To approve')}</Pill> : partner.active ? <Pill tone="mint">{a('Active')}</Pill> : <Pill tone="grey">{a('Switched off')}</Pill>
}

/** /admin/partners: who registered, the companies, and the invites that are out. */
export function AdminPartnersPage() {
  const a = useA()
  const ago = useAgo()
  const { t } = useDash()
  const kindName = useKindName()
  const list = useLoad<AdminPartner[]>('/admin/partners', 30_000)
  const { get, set } = useFilters()
  const [typed, setTyped] = useTyped()
  const [open, setOpen] = useState<'invite' | 'new' | AdminPartner | null>(null)
  const [made, setMade] = useState<{ invite: CreatedInviteDto; partner?: AdminPartner } | null>(null)
  const invites = useLoad<InviteDto[]>('/admin/invites')
  const tools = usePartnerTools({ onDone: () => { void list.load(true); void invites.load(true) } })

  const rows = list.data ?? []
  const asked = get('show') as Show
  const tab: Show = asked in SHOW ? asked : 'all'
  const [type, city] = [get('type'), get('city')]
  const cities = useChoices(list.data, (one) => one.city)
  const found = rows.filter((one) => (!type || one.type === type) && (!city || one.city === city) && fits(typed, one.name, one.city, one.phone, one.whatsapp, one.details?.email))
  const kept = found.filter(SHOW[tab]).sort((x, y) => Number(isWaiting(y)) - Number(isWaiting(x)))
  const { shown, more } = useMore(kept, `${tab}|${type}|${city}|${typed}`)

  return (
    <>
      <PageHead title={a('Partners')} body={a('Registrations, companies and invites')}>
        <CsvButton
          disabled={kept.length === 0}
          onClick={() => saveCsv('partners', [
            [a('Name'), a('Type'), a('City'), a('Phone'), 'WhatsApp', a('Email'), a('State'), a('Since')],
            ...kept.map((one) => [one.name, kindName(one), one.city, one.phone, one.whatsapp, one.details?.email ?? '', a(isWaiting(one) ? 'To approve' : one.active ? 'Active' : 'Switched off'), one.createdAt.slice(0, 10)]),
          ])}
        />
        <Refresh busy={list.busy} onClick={() => { void list.load(); void invites.load() }} />
        <button type="button" className="sd-soft" onClick={() => setOpen('new')}><Plus size={17} aria-hidden="true" />{a('New company')}</button>
        <button type="button" className="sd-main" onClick={() => setOpen('invite')}>{a('Invite')}<i aria-hidden="true"><Mail size={17} /></i></button>
      </PageHead>
      <Listed from={list} Icon={Building2} empty={a('No partners yet.')} body={a('They appear when a business registers, or when you add one.')}>
        {() => (
          <>
            <div className="ad-bar-row"><Tabs value={tab} label={a('State')} onPick={(id) => set({ show: id === 'all' ? '' : id })} options={(Object.keys(SHOW) as Show[]).map((id) => ({ id, label: a(NAME[id]), count: found.filter(SHOW[id]).length }))} /></div>
            <div className="ad-bar-row">
              <FindBox value={typed} label={a('Name, city, phone or email')} onChange={setTyped} />
              <Pick value={type} label={a('All types')} options={SERVICE_TYPES.map((one) => [one, t(`types.${one}` as DashKey)])} onPick={(value) => set({ type: value })} />
              <Pick value={city} label={a('All cities')} options={cities} onPick={(value) => set({ city: value })} />
            </div>
            {kept.length === 0 ? <Empty Icon={Building2} title={a(tab === 'waiting' ? 'No registration waits for you.' : 'Nothing matches.')} /> : (
              <>
                <Table columns={[{ label: a('Company') }, { label: a('City') }, { label: a('Contact') }, { label: a('Account') }, { label: a('State') }, { label: a('Since') }, { label: a('Actions'), hidden: true }]}>
                  {shown.map((one) => {
                    const Icon = TYPE_ICON[one.type as keyof typeof TYPE_ICON]
                    const chat = waLink(one.whatsapp)
                    const waits = isWaiting(one)
                    return (
                      <tr key={one.id} data-off={(!one.active && !waits) || undefined}>
                        <td><Link href={`/admin/partners/${one.id}`} className="ad-who"><span className="sd-chip" data-tone={TYPE_TONE[one.type as keyof typeof TYPE_TONE]}><Icon size={18} aria-hidden="true" /></span><span className="sd-two"><b>{one.name}</b><small>{kindName(one)}</small></span></Link></td>
                        <td data-label={a('City')}>{one.city}</td>
                        <td data-label={a('Contact')}><span className="sd-two"><span dir="ltr">{one.whatsapp}</span>{one.details?.email && <small dir="ltr">{one.details.email}</small>}</span></td>
                        <td data-label={a('Account')}>{a(one.userId ? 'Has an account' : 'No account')}</td>
                        <td data-label={a('State')}><PartnerState partner={one} /></td>
                        <td data-label={a('Since')} className="ad-nowrap">{ago(one.createdAt)}</td>
                        <td className="ad-end"><div>
                          {waits && <button type="button" className="sd-soft" disabled={tools.busy !== null} onClick={() => void tools.approve(one)}><Check size={16} aria-hidden="true" />{a('Approve')}</button>}
                          <Dots
                            label={a('Actions')}
                            actions={[
                              { label: a('Open the file'), Icon: Eye, href: `/admin/partners/${one.id}` },
                              { label: t('common.edit'), Icon: PenLine, run: () => setOpen(one) },
                              chat !== null && { label: a('Open WhatsApp'), Icon: MessageCircle, href: chat, out: true },
                              !waits && (one.active ? { label: a('Switch off'), Icon: Power, run: () => void tools.stop(one) } : { label: a('Switch on'), Icon: Power, run: () => void tools.approve(one) }),
                              { label: a(waits ? 'Refuse and delete' : 'Delete for good'), Icon: Trash2, bad: true, run: () => void tools.remove(one) },
                            ]}
                          />
                        </div></td>
                      </tr>
                    )
                  })}
                </Table>
                {more}
              </>
            )}
          </>
        )}
      </Listed>
      {invites.data && invites.data.length > 0 && <Invites invites={invites.data} partners={rows} onChanged={() => void invites.load(true)} />}
      {open === 'invite' && <InviteForm partners={rows} onClose={() => setOpen(null)} onMade={(invite, partner) => { setOpen(null); setMade({ invite, partner }); void invites.load(true) }} />}
      {open !== null && open !== 'invite' && <PartnerForm partner={open === 'new' ? undefined : open} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); void list.load(true) }} />}
      {made && <InviteLink {...made} onClose={() => setMade(null)} />}
      {tools.layer}
    </>
  )
}

const INVITE: Record<ReturnType<typeof inviteState>, [string, Tone]> = { pending: ['Not used yet', 'sun'], accepted: ['Used', 'mint'], expired: ['Expired', 'grey'] }

function Invites({ invites, partners, onChanged }: { invites: InviteDto[]; partners: AdminPartner[]; onChanged: () => void }) {
  const a = useA()
  const { dateTime } = useDash()
  const { busy, act } = useAct()
  const { shown, more } = useMore(invites, 'invites', 8)
  return (
    <section className="sd-card mt-5">
      <div className="sd-title"><h2>{a('Invites')}</h2></div>
      <ul className="ad-lines">
        {shown.map((invite) => {
          const [text, tone] = INVITE[inviteState(invite)]
          const company = partners.find((one) => one.id === invite.partnerId)?.name
          return (
            <li key={invite.id}>
              <p className="sd-two"><b dir="ltr">{invite.email}</b><small>{company ?? a(invite.role === 'admin' ? 'Administrator' : 'Partner')} · {invite.acceptedAt ? a('Used on {when}', { when: dateTime(invite.acceptedAt) }) : a('Works until {when}', { when: dateTime(invite.expiresAt) })}</small></p>
              <Pill tone={tone}>{a(text)}</Pill>
              {!invite.acceptedAt && (
                <button type="button" className="sd-icon" disabled={busy !== null} aria-label={a('Cancel this invite')} title={a('Cancel this invite')} onClick={async () => { if (await act(invite.id, `/admin/invites/${invite.id}`, { method: 'DELETE' }, a('Invite cancelled.'))) onChanged() }}><X size={18} aria-hidden="true" /></button>
              )}
            </li>
          )
        })}
      </ul>
      {more}
    </section>
  )
}
