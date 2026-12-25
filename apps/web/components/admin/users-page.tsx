'use client'

import { useState, type FormEvent } from 'react'
import { KeyRound, Lock, LockOpen, LogOut, PenLine, ShieldPlus, Trash2, UsersRound } from 'lucide-react'
import { ROLES, type AdminUserDto, type CreatedInviteDto } from '@safar/shared'
import { useDash } from '@/components/dash/i18n'
import { Dots, Empty, Pill, type Tone } from '@/components/dash/me/parts'
import { Tabs } from '@/components/dash/pro/parts'
import { PhoneField } from '@/components/landing/phone-field'
import { CopyLine, CsvButton, Dialog, Field, FindBox, fits, Listed, PageHead, Refresh, saveCsv, Table, useAct, useFilters, useHub, useLoad, useMore, useTyped } from './kit'
import { InviteForm, InviteLink } from './partner-tools'
import { useAgo } from './wa-i18n'
import { useA } from './words'

const ROLE: Record<AdminUserDto['role'], [one: string, many: string, tone: Tone]> = { traveller: ['Traveller', 'Travellers', 'sky'], partner: ['Partner', 'Partners', 'mint'], admin: ['Administrator', 'Administrators', 'sun'] }

/** /admin/users: every account and what can be done for its owner. */
export function AdminUsersPage({ me }: { me: string }) {
  const a = useA()
  const ago = useAgo()
  const { t, date } = useDash()
  const { ask } = useHub()
  const { act } = useAct()
  const list = useLoad<AdminUserDto[]>('/admin/users')
  const { get, set } = useFilters()
  const [typed, setTyped] = useTyped()
  const [editing, setEditing] = useState<AdminUserDto | null>(null)
  const [reset, setReset] = useState<{ user: AdminUserDto; link: string } | null>(null)
  const [invite, setInvite] = useState<'form' | CreatedInviteDto | null>(null)
  const rows = list.data ?? []
  const role = get('role')
  const found = rows.filter((one) => fits(typed, one.name, one.email, one.phone))
  const kept = found.filter((one) => !role || (role === 'blocked' ? !one.active : one.role === role))
  const { shown, more } = useMore(kept, `${role}|${typed}`)

  const actionsOf = (user: AdminUserDto) => {
    const { name } = user
    const own = user.id === me
    return [
      { label: t('common.edit'), Icon: PenLine, run: () => setEditing(user) },
      {
        label: a('New password link'),
        Icon: KeyRound,
        run: async () => {
          const made = await act<{ link: string }>(user.id, `/admin/users/${user.id}/reset-link`)
          if (made) setReset({ user, link: made.link })
        },
      },
      !own && {
        label: a('Sign out everywhere'),
        Icon: LogOut,
        run: async () => {
          if (await ask({ title: a('Sign {name} out everywhere?', { name }), body: a('Every phone and computer has to sign in again.'), yes: a('Sign out') })) void act(user.id, `/admin/users/${user.id}/sign-out`, {}, a('{name} is signed out.', { name }))
        },
      },
      !own && {
        label: a(user.active ? 'Block' : 'Unblock'),
        Icon: user.active ? Lock : LockOpen,
        run: async () => {
          if (user.active && !(await ask({ title: a('Block {name}?', { name }), body: a('They are signed out at once and cannot sign in.'), yes: a('Block'), bad: true }))) return
          const next = await act<AdminUserDto[]>(user.id, `/admin/users/${user.id}`, { method: 'PATCH', body: { active: !user.active } }, a(user.active ? '{name} is blocked.' : '{name} can sign in again.', { name }))
          if (next) list.setData(next)
        },
      },
      !own && {
        label: a('Delete for good'),
        Icon: Trash2,
        bad: true,
        run: async () => {
          if (!(await ask({ title: a('Delete the account of {name}?', { name }), body: a('The person cannot sign in any more. This cannot be undone.'), yes: a('Delete for good'), bad: true }))) return
          if (await act(user.id, `/admin/users/${user.id}`, { method: 'DELETE' }, a('{name} is deleted.', { name }))) void list.load(true)
        },
      },
    ]
  }

  return (
    <>
      <PageHead title={a('Accounts')} body={a('Travellers, partners and administrators')}>
        <CsvButton disabled={kept.length === 0} onClick={() => saveCsv('accounts', [[a('Name'), a('Email'), a('Phone'), a('Role'), a('Trips'), a('Since'), a('State')], ...kept.map((one) => [one.name, one.email, one.phone, a(ROLE[one.role][0]), one.tripsCount, one.createdAt.slice(0, 10), a(one.active ? 'Active' : 'Blocked')])])} />
        <Refresh busy={list.busy} onClick={() => void list.load()} />
        <button type="button" className="sd-main" onClick={() => setInvite('form')}>{a('Invite an administrator')}<i aria-hidden="true"><ShieldPlus size={17} /></i></button>
      </PageHead>
      <Listed from={list} Icon={UsersRound} empty={a('No account found.')}>
        {() => (
          <>
            <div className="ad-bar-row">
              <Tabs value={role || 'all'} label={a('Role')} onPick={(id) => set({ role: id === 'all' ? '' : id })} options={[{ id: 'all', label: a('All'), count: found.length }, ...ROLES.map((id) => ({ id: id as string, label: a(ROLE[id][1]), count: found.filter((one) => one.role === id).length })), { id: 'blocked', label: a('Blocked'), count: found.filter((one) => !one.active).length }]} />
              <FindBox value={typed} label={a('Name, email or phone')} onChange={setTyped} />
            </div>
            {kept.length === 0 ? <Empty Icon={UsersRound} title={a('No account found.')} /> : (
              <>
                <Table columns={[{ label: a('Name') }, { label: a('Phone') }, { label: a('Role') }, { label: a('Trips'), num: true }, { label: a('Since') }, { label: a('Last sign-in') }, { label: a('State') }, { label: a('Actions'), hidden: true }]}>
                  {shown.map((one) => (
                    <tr key={one.id} data-off={!one.active || undefined}>
                      <td><span className="ad-who"><span className="sd-face">{(one.name.trim()[0] ?? '?').toUpperCase()}</span><span className="sd-two"><b>{one.name}{one.id === me && ` (${a('You')})`}</b><small dir="ltr">{one.email}</small></span></span></td>
                      <td data-label={a('Phone')} className="ad-nowrap"><span dir="ltr">{one.phone ?? '—'}</span></td>
                      <td data-label={a('Role')}><Pill tone={ROLE[one.role][2]}>{a(ROLE[one.role][0])}</Pill></td>
                      <td data-label={a('Trips')} className="ad-num">{one.tripsCount}</td>
                      <td data-label={a('Since')} className="ad-nowrap">{date(one.createdAt)}</td>
                      <td data-label={a('Last sign-in')} className="ad-nowrap">{one.lastLoginAt ? ago(one.lastLoginAt) : a('Never')}</td>
                      <td data-label={a('State')}><Pill tone={one.active ? 'mint' : 'rose'}>{a(one.active ? 'Active' : 'Blocked')}</Pill></td>
                      <td className="ad-end"><div><Dots label={a('Actions')} actions={actionsOf(one)} /></div></td>
                    </tr>
                  ))}
                </Table>
                {more}
              </>
            )}
          </>
        )}
      </Listed>
      {editing && <EditUser user={editing} onClose={() => setEditing(null)} onSaved={(next) => { list.setData(next); setEditing(null) }} />}
      {reset && (
        <Dialog title={a('New password link')} body={a('Send this link to {name}. It works once, for 60 minutes.', { name: reset.user.name })} onClose={() => setReset(null)}>
          <CopyLine value={reset.link} label={a('New password link')} />
        </Dialog>
      )}
      {invite === 'form' && <InviteForm partners={[]} role="admin" onClose={() => setInvite(null)} onMade={(made) => setInvite(made)} />}
      {invite && invite !== 'form' && <InviteLink invite={invite} onClose={() => setInvite(null)} />}
    </>
  )
}

function EditUser({ user, onClose, onSaved }: { user: AdminUserDto; onClose: () => void; onSaved: (rows: AdminUserDto[]) => void }) {
  const a = useA()
  const { t, locale } = useDash()
  const { busy, act } = useAct()
  const [form, setForm] = useState({ name: user.name, email: user.email, phone: user.phone ?? '' })
  async function submit(event: FormEvent) {
    event.preventDefault()
    // Only what changed is sent, so an old number that is still there is not checked again.
    const body = Object.fromEntries(Object.entries(form).filter(([key, value]) => value !== (user[key as keyof typeof form] ?? '')))
    if (Object.keys(body).length === 0) return onClose()
    const next = await act<AdminUserDto[]>('user', `/admin/users/${user.id}`, { method: 'PATCH', body }, a('{name} is saved.', { name: form.name }))
    if (next) onSaved(next)
  }
  return (
    <Dialog title={a('Edit {name}', { name: user.name })} onClose={onClose}>
      <form className="ad-form" onSubmit={submit}>
        <Field label={a('Name')} wide><input className="pro-input" required minLength={2} maxLength={120} placeholder={a('First and last name')} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field>
        <Field label={a('Email')} wide><input className="pro-input" type="email" dir="ltr" required placeholder="name@example.com" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></Field>
        <div className="adm-field" data-wide=""><label htmlFor="user-phone">{a('Phone')}</label><PhoneField id="user-phone" value={form.phone} onChange={(phone) => setForm((now) => ({ ...now, phone }))} locale={locale} searchLabel={a('Search a country or code')} noResults={a('No country found')} inputClassName="pro-input" look="pro-phone" /></div>
        <footer>
          <button type="button" className="sd-soft" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" className="sd-main" disabled={busy !== null}>{t('common.save')}</button>
        </footer>
      </form>
    </Dialog>
  )
}
