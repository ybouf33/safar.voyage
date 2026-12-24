'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import type { CreatedInviteDto, InviteDto } from '@safar/shared'
import type { DashKey } from '@/components/dash/dict'
import { useDash } from '@/components/dash/i18n'
import { CityField } from '@/components/places/city-field'
import { apiFetch, apiPath } from '@/lib/api'
import { moduleSay } from '@/lib/module-words'
import { cn } from '@/lib/utils'
import { BTN_OUTLINE, BTN_TEAL, CARD, INPUT, LABEL, TD, TH, TH_END, THEAD_ROW, TR } from './styles'
import { InviteRevoke, KindSelect, PartnerEdit, useKindName } from './edit-tools'
import { PartnerFile } from './partner-file'
import type { AdminPartner } from './types'
import { isWaiting, tellWaiting } from './waiting-partners'
import {
  AdminEmpty,
  AdminError,
  AdminPageHeader,
  AdminRefreshButton,
  AdminSkeleton,
  AdminModal,
} from './ui'

type ActionError = { message: string; detail?: string }
type InviteRole = 'partner' | 'admin'

const ACCOUNT_FILTERS: { value: string; key: DashKey }[] = [
  { value: '', key: 'admin.partners.filterAll' },
  { value: 'active', key: 'admin.partners.filterActive' },
  { value: 'inactive', key: 'admin.partners.filterInactive' },
  { value: 'none', key: 'admin.partners.filterNoAccount' },
]

function inviteState(invite: InviteDto): 'accepted' | 'pending' | 'expired' {
  if (invite.acceptedAt) return 'accepted'
  return new Date(invite.expiresAt).getTime() < Date.now() ? 'expired' : 'pending'
}

export function AdminPartnersPage() {
  const { t, dateTime, locale } = useDash()
  const kindName = useKindName()
  const say = moduleSay(locale)
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const account = searchParams.get('account') ?? ''

  const [partners, setPartners] = useState<AdminPartner[]>([])
  const [invites, setInvites] = useState<InviteDto[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<ActionError | null>(null)

  const [modal, setModal] = useState<'invite' | 'company' | null>(null)
  const closeModal = useCallback(() => setModal(null), [])
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<InviteRole>('partner')
  const [partnerId, setPartnerId] = useState('')
  const [inviting, setInviting] = useState(false)
  const [createdInvite, setCreatedInvite] = useState<CreatedInviteDto | null>(null)
  const [copied, setCopied] = useState(false)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  const [newCompany, setNewCompany] = useState<Pick<AdminPartner, 'name' | 'type' | 'kind' | 'city' | 'phone' | 'whatsapp'>>({ name: '', type: 'stay', kind: null, city: '', phone: '', whatsapp: '' })
  const [creatingCompany, setCreatingCompany] = useState(false)
  const [companyNotice, setCompanyNotice] = useState<string | null>(null)

  /** `quiet` looks for new registrations without a sign on the page. */
  const load = useCallback(async (initial: boolean, quiet = false) => {
    if (initial) setLoading(true)
    else if (!quiet) setBusy(true)
    try {
      const [partnerRows, inviteRows] = await Promise.all([
        apiFetch<AdminPartner[]>(apiPath('/admin/partners')),
        apiFetch<InviteDto[]>(apiPath('/admin/invites')),
      ])
      setPartners(partnerRows)
      tellWaiting(partnerRows)
      setInvites(inviteRows)
      setError(null)
    } catch (caught) {
      if (!quiet) setError(caught instanceof Error ? caught.message : '')
    } finally {
      setLoading(false)
      if (!quiet) setBusy(false)
    }
  }, [])

  useEffect(() => {
    void load(true)
    const again = () => {
      if (document.visibilityState === 'visible') void load(false, true)
    }
    const timer = window.setInterval(again, 30_000)
    window.addEventListener('focus', again)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', again)
    }
  }, [load])

  const setAccountFilter = useCallback(
    (value: string) => {
      const params = new URLSearchParams(searchParams.toString())
      if (value) params.set('account', value)
      else params.delete('account')
      const next = params.toString()
      router.replace(next ? `${pathname}?${next}` : pathname, { scroll: false })
    },
    [pathname, router, searchParams],
  )

  const visiblePartners = useMemo(
    () =>
      partners.filter((partner) => {
        if (account === 'active') return partner.active
        if (account === 'inactive') return !partner.active
        if (account === 'none') return partner.userId === null
        return true
      }),
    [partners, account],
  )

  const waiting = useMemo(() => partners.filter(isWaiting), [partners])
  const unlinkedPartners = useMemo(() => partners.filter((partner) => partner.userId === null), [partners])

  function partnerName(id: string | null): string | null {
    if (!id) return null
    return partners.find((partner) => partner.id === id)?.name ?? null
  }

  async function submitInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setActionError(null)
    if (!email.trim()) {
      setActionError({ message: t('admin.partners.inviteNeedsEmail') })
      return
    }
    if (role === 'partner' && !partnerId) {
      // A partner account without a company has nothing to manage, so require the link.
      setActionError({ message: t('admin.partners.inviteNeedsPartner') })
      return
    }
    setInviting(true)
    try {
      const created = await apiFetch<CreatedInviteDto>(apiPath('/admin/invites'), {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim(),
          role,
          partnerId: role === 'partner' && partnerId ? partnerId : undefined,
        }),
      })
      setCreatedInvite(created)
      setCopied(false)
      setEmail('')
      setPartnerId('')
      await load(false)
    } catch (caught) {
      setActionError({ message: t('admin.actionError'), detail: caught instanceof Error ? caught.message : undefined })
    } finally {
      setInviting(false)
    }
  }

  async function copyInviteLink(link: string) {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard can be blocked; the link stays selectable in the input.
    }
  }

  /** Creates a partner company (no account yet) so an invite can be linked to it. */
  async function submitCompany(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setActionError(null)
    setCompanyNotice(null)
    if (!newCompany.name.trim() || !newCompany.city.trim()) {
      setActionError({ message: t('admin.partners.companyNeedsName') })
      return
    }
    if (!newCompany.phone.trim() || !newCompany.whatsapp.trim()) {
      setActionError({ message: t('admin.partners.companyNeedsContact') })
      return
    }
    setCreatingCompany(true)
    try {
      const created = await apiFetch<AdminPartner>(apiPath('/admin/partners'), {
        method: 'POST',
        body: JSON.stringify({
          name: newCompany.name.trim(),
          type: newCompany.type,
          kind: newCompany.kind ?? undefined,
          city: newCompany.city.trim(),
          phone: newCompany.phone.trim(),
          whatsapp: newCompany.whatsapp.trim(),
        }),
      })
      setCompanyNotice(t('admin.partners.companyCreated', { name: created.name }))
      setNewCompany({ name: '', type: 'stay', kind: null, city: '', phone: '', whatsapp: '' })
      await load(false)
    } catch (caught) {
      setActionError({ message: t('admin.actionError'), detail: caught instanceof Error ? caught.message : undefined })
    } finally {
      setCreatingCompany(false)
    }
  }

  async function togglePartner(partner: AdminPartner) {
    setTogglingId(partner.id)
    setActionError(null)
    try {
      await apiFetch(apiPath(`/admin/partners/${partner.id}`), {
        method: 'PATCH',
        body: JSON.stringify({ active: !partner.active }),
      })
      // An approved application gets its link to sign in at once; the admin sends it.
      const mail = partner.details?.email
      const waiting = invites.some((invite) => invite.partnerId === partner.id && inviteState(invite) === 'pending')
      if (!partner.active && partner.userId === null && mail && !waiting) {
        setCreatedInvite(await apiFetch<CreatedInviteDto>(apiPath('/admin/invites'), { method: 'POST', body: JSON.stringify({ email: mail, role: 'partner', partnerId: partner.id }) }))
        setCopied(false)
        setModal('invite')
      }
      await load(false)
    } catch (caught) {
      setActionError({ message: t('admin.actionError'), detail: caught instanceof Error ? caught.message : undefined })
    } finally {
      setTogglingId(null)
    }
  }

  return (
    <div>
      <AdminPageHeader
        title={t('admin.partners.title')}
        subtitle={t('admin.partners.subtitle')}
        action={
          <div className="flex flex-wrap gap-2">
            <AdminRefreshButton busy={busy} onClick={() => void load(false)} />
            <button type="button" onClick={() => setModal('company')} className={BTN_OUTLINE}>
              + {t('admin.partners.companyTitle')}
            </button>
            <button type="button" onClick={() => setModal('invite')} className={BTN_TEAL}>
              + {t('admin.partners.inviteTitle')}
            </button>
          </div>
        }
      />

      {error !== null && <AdminError message={t('admin.loadError')} detail={error || undefined} className="mb-5" />}
      {actionError ? <AdminError message={actionError.message} detail={actionError.detail} className="mb-5" /> : null}

      {/* ---------- Invite a partner or admin ---------- */}
      <AdminModal open={modal === 'invite'} onClose={closeModal} title={t('admin.partners.inviteTitle')} subtitle={t('admin.partners.inviteHint')}>
        <form onSubmit={submitInvite} className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className={LABEL}>{t('admin.partners.inviteEmail')}</span>
            <input
              id="invite-email"
              type="email"
              autoComplete="off"
              placeholder="name@example.com"
              className={INPUT}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>

          <label className="block">
            <span className={LABEL}>{t('admin.partners.inviteRole')}</span>
            <select
              id="invite-role"
              className={INPUT}
              value={role}
              onChange={(event) => setRole(event.target.value as InviteRole)}
            >
              <option value="partner">{t('admin.partners.rolePartner')}</option>
              <option value="admin">{t('admin.partners.roleAdmin')}</option>
            </select>
          </label>

          {role === 'partner' ? (
            <label className="block">
              <span className={LABEL}>{t('admin.partners.invitePartnerLink')}</span>
              <select
                id="invite-partner"
                className={INPUT}
                value={partnerId}
                onChange={(event) => setPartnerId(event.target.value)}
              >
                <option value="">{t('admin.partners.invitePartnerPick')}</option>
                {unlinkedPartners.map((partner) => (
                  <option key={partner.id} value={partner.id}>
                    {partner.name} · {partner.city}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <div className="sm:col-span-2">
            <button type="submit" disabled={inviting} className={`${BTN_TEAL} w-full`}>
              {inviting ? t('admin.partners.inviting') : t('admin.partners.inviteSubmit')}
            </button>
          </div>
        </form>

        {createdInvite ? (
          <div className="mt-4 rounded-md border border-sneat-teal/30 bg-sneat-teal/10 p-4">
            <p role="status" className="text-sm text-sneat-ink">
              {t('admin.partners.inviteCreated', { email: createdInvite.email })}
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
              <label htmlFor="invite-link" className="sr-only">
                {t('admin.partners.inviteLink')}
              </label>
              <input
                id="invite-link"
                readOnly
                dir="ltr"
                value={createdInvite.link}
                onFocus={(event) => event.target.select()}
                className={`${INPUT} flex-1 font-mono text-xs`}
              />
              <button type="button" onClick={() => void copyInviteLink(createdInvite.link)} className={BTN_OUTLINE}>
                {copied ? t('common.copied') : t('admin.partners.inviteCopy')}
              </button>
            </div>
            <p className="mt-2 text-xs text-sneat-muted">
              {t('admin.partners.inviteExpires', { date: dateTime(createdInvite.expiresAt) })}
            </p>
          </div>
        ) : null}
      </AdminModal>

      {/* ---------- New partner company ---------- */}
      <AdminModal open={modal === 'company'} onClose={closeModal} title={t('admin.partners.companyTitle')} subtitle={t('admin.partners.companyHint')}>
        <form onSubmit={submitCompany} className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className={LABEL}>{t('admin.partners.companyName')}</span>
            <input
              id="company-name"
              autoComplete="off"
              className={INPUT}
              value={newCompany.name}
              onChange={(event) => setNewCompany((value) => ({ ...value, name: event.target.value }))}
            />
          </label>

          <label className="block">
            <span className={LABEL}>{t('admin.partners.companyType')}</span>
            <select
              id="company-type"
              className={INPUT}
              value={newCompany.type}
              onChange={(event) => setNewCompany((value) => ({ ...value, type: event.target.value, kind: null }))}
            >
              <option value="stay">{t('types.stay')}</option>
              <option value="activity">{t('types.activity')}</option>
              <option value="transport">{t('types.transport')}</option>
            </select>
          </label>

          <KindSelect type={newCompany.type} value={newCompany.kind} onChange={(kind) => setNewCompany((value) => ({ ...value, kind }))} />

          <div>
            <label className={LABEL} htmlFor="company-city">{t('admin.partners.companyCity')}</label>
            <CityField id="company-city" value={newCompany.city} onChange={(city) => setNewCompany((value) => ({ ...value, city }))} locale={locale} inputClass={INPUT} placeholder={t('admin.partners.companyCityPick')} />
          </div>

          <label className="block">
            <span className={LABEL}>{t('admin.partners.companyPhone')}</span>
            <input
              id="company-phone"
              autoComplete="off"
              dir="ltr"
              className={INPUT}
              value={newCompany.phone}
              onChange={(event) => setNewCompany((value) => ({ ...value, phone: event.target.value }))}
            />
          </label>

          <label className="block">
            <span className={LABEL}>{t('admin.partners.companyWhatsapp')}</span>
            <input
              id="company-whatsapp"
              autoComplete="off"
              dir="ltr"
              className={INPUT}
              value={newCompany.whatsapp}
              onChange={(event) => setNewCompany((value) => ({ ...value, whatsapp: event.target.value }))}
            />
          </label>

          <div className="sm:col-span-2">
            <button type="submit" disabled={creatingCompany} className={`${BTN_TEAL} w-full`}>
              {creatingCompany ? t('admin.partners.companyCreating') : t('admin.partners.companySubmit')}
            </button>
          </div>
        </form>

        {companyNotice ? (
          <p role="status" className="mt-3 text-sm text-sneat-teal">
            {companyNotice}
          </p>
        ) : null}
      </AdminModal>

      {/* ---------- New registrations: first thing on the page while someone waits ---------- */}
      {waiting.length > 0 && (
        <section className={`${CARD} mt-5 p-5 sm:p-6`} aria-labelledby="waiting-title">
          <h2 id="waiting-title" className="flex items-center gap-2 text-lg font-medium text-sneat-ink">
            {say('New registrations')}
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-sneat-red px-1.5 text-[11px] font-semibold leading-none text-white">{waiting.length}</span>
          </h2>
          <p className="mt-1 text-sm text-sneat-muted">{say('These partners wait for your approval.')}</p>
          <ul className="mt-4 grid gap-3 lg:grid-cols-2">
            {waiting.map((partner) => (
              <li key={partner.id} className="flex flex-col gap-4 rounded-md bg-sneat-sub p-4">
                <div className="min-w-0">
                  <p className="break-words font-medium text-sneat-ink">{partner.name}</p>
                  <p className="mt-0.5 text-sm text-sneat-muted">
                    {kindName(partner)} · {partner.city} · <span dir="ltr">{partner.whatsapp}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-sneat-muted">
                    {say('Registered {date}', { date: dateTime(partner.createdAt) })} · {partner.userId ? t('admin.partners.linked') : t('admin.partners.noAccount')}
                  </p>
                  {partner.notes ? <p className="mt-2 line-clamp-3 whitespace-pre-line text-xs text-sneat-muted">{partner.notes}</p> : null}
                </div>
                <div className="mt-auto flex flex-wrap items-center gap-y-2">
                  <PartnerFile partner={partner} />
                  <PartnerEdit partner={partner} onSaved={() => void load(false)} />
                  <button type="button" onClick={() => void togglePartner(partner)} disabled={togglingId === partner.id || busy} className={`${BTN_TEAL} ms-auto`}>
                    {say('Approve')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ---------- Invites ---------- */}
      <section className={`${CARD} mt-5 p-5 sm:p-6`}>
        <h2 className="text-lg font-medium text-sneat-ink">{t('admin.partners.invitesTitle')}</h2>
        {loading ? (
          <div className="mt-4">
            <AdminSkeleton rows={2} />
          </div>
        ) : invites.length === 0 ? (
          <p className="mt-3 text-sm text-sneat-faint">{t('admin.partners.invitesEmpty')}</p>
        ) : (
          <ul className="admin-feed mt-3 divide-y divide-sneat-lineSoft">
            {invites.map((invite) => {
              const state = inviteState(invite)
              const linkedName = partnerName(invite.partnerId)
              return (
                <li key={invite.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <p className="truncate font-medium text-sneat-ink" dir="ltr">
                      {invite.email}
                    </p>
                    <span className="rounded-full bg-sneat-tint px-2 py-0.5 text-[11px] text-sneat-muted">
                      {invite.role === 'admin' ? t('admin.partners.roleAdmin') : t('admin.partners.rolePartner')}
                    </span>
                    {linkedName ? (
                      <span className="text-xs text-sneat-faint">
                        {t('admin.partners.inviteFor', { name: linkedName })}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-sneat-faint">
                    <span>
                      {state === 'accepted'
                        ? t('admin.partners.inviteAccepted')
                        : state === 'expired'
                          ? t('admin.partners.inviteExpired')
                          : t('admin.partners.invitePending')}
                    </span>
                    <span className="text-sneat-muted">
                      {t('admin.partners.inviteExpires', { date: dateTime(invite.expiresAt) })}
                    </span>
                    {state === 'pending' ? <InviteRevoke id={invite.id} onSaved={() => void load(false)} /> : null}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {/* ---------- Partners ---------- */}
      <section className={`${CARD} mt-5 p-5 sm:p-6`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-medium text-sneat-ink">{t('admin.nav.partners')}</h2>
          <div className="flex flex-wrap gap-1.5">
            {ACCOUNT_FILTERS.map((filter) => {
              const active = account === filter.value
              return (
                <button
                  key={filter.value || 'all'}
                  type="button"
                  onClick={() => setAccountFilter(filter.value)}
                  aria-pressed={active}
                  className={cn(
                    'h-8 rounded-md px-3 text-xs font-medium transition-colors',
                    active
                      ? 'bg-sneat-teal text-white'
                      : 'border border-sneat-line text-sneat-muted hover:border-sneat-teal/60 hover:text-sneat-ink',
                  )}
                >
                  {t(filter.key)}
                </button>
              )
            })}
          </div>
        </div>

        {loading ? (
          <div className="mt-4">
            <AdminSkeleton rows={5} />
          </div>
        ) : partners.length === 0 ? (
          <AdminEmpty title={t('admin.partners.empty')} body={t('admin.partners.emptyBody')} />
        ) : visiblePartners.length === 0 ? (
          <AdminEmpty
            title={t('admin.partners.emptyFiltered')}
            action={
              <button type="button" onClick={() => setAccountFilter('')} className={BTN_OUTLINE}>
                {t('admin.partners.filterAll')}
              </button>
            }
          />
        ) : (
          <>
            <div className="mt-4 hidden overflow-x-auto md:block">
              <table className="w-full min-w-[920px] text-sm">
                <thead>
                  <tr className={THEAD_ROW}>
                    <th className={TH}>{t('admin.partners.colName')}</th>
                    <th className={TH}>{t('admin.partners.colType')}</th>
                    <th className={TH}>{t('admin.partners.colCity')}</th>
                    <th className={TH}>{t('admin.partners.colWhatsapp')}</th>
                    <th className={TH}>{t('admin.partners.colTarget')}</th>
                    <th className={TH}>{t('admin.partners.colAccount')}</th>
                    <th className={TH}>{t('admin.partners.colStatus')}</th>
                    <th className={TH_END}>{t('admin.partners.colActions')}</th>
                  </tr>
                </thead>
                <tbody className="admin-feed">
                  {visiblePartners.map((partner) => (
                    <tr key={partner.id} className={TR}>
                      <td className="py-3 pe-4">
                        <p className="font-medium text-sneat-ink">{partner.name}</p>
                        {partner.notes ? (
                          <p className="max-w-[280px] truncate text-xs text-sneat-faint" title={partner.notes}>
                            {partner.notes}
                          </p>
                        ) : null}
                      </td>
                      <td className={cn(TD, 'text-sneat-muted')}>{kindName(partner)}</td>
                      <td className={cn(TD, 'text-sneat-muted')}>{partner.city}</td>
                      <td className={cn(TD, 'whitespace-nowrap text-sneat-muted')} dir="ltr">
                        {partner.whatsapp}
                      </td>
                      <td className={cn(TD, 'whitespace-nowrap tabular-nums text-sneat-muted')}>
                        {t('admin.partners.targetHours', { n: partner.responseTargetHours })}
                      </td>
                      <td className={TD}>
                        <span className={partner.userId ? 'text-xs text-sneat-muted' : 'text-xs font-medium text-sneat-gold'}>
                          {partner.userId ? t('admin.partners.linked') : t('admin.partners.noAccount')}
                        </span>
                      </td>
                      <td className={TD}>
                        <span
                          className={cn(
                            'inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                            partner.active ? 'bg-sneat-green/10 text-sneat-green' : isWaiting(partner) ? 'bg-sneat-gold/15 text-sneat-gold' : 'bg-sneat-tint text-sneat-faint',
                          )}
                        >
                          {partner.active ? t('admin.partners.active') : isWaiting(partner) ? say('Waiting for approval') : t('admin.partners.inactive')}
                        </span>
                      </td>
                      <td className="whitespace-nowrap py-3 text-end">
                        <PartnerFile partner={partner} />
                        <PartnerEdit partner={partner} onSaved={() => void load(false)} />
                        <button
                          type="button"
                          onClick={() => void togglePartner(partner)}
                          disabled={togglingId === partner.id || busy}
                          className={`${BTN_OUTLINE} h-8`}
                        >
                          {partner.active ? t('admin.partners.deactivate') : isWaiting(partner) ? say('Approve') : t('admin.partners.activate')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 space-y-3 md:hidden">
              {visiblePartners.map((partner) => (
                <article key={partner.id} className="rounded-md bg-sneat-sub p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-sneat-ink">{partner.name}</p>
                      <p className="mt-0.5 text-xs text-sneat-faint">
                        {kindName(partner)} · {partner.city}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                        partner.active ? 'bg-sneat-green/10 text-sneat-green' : isWaiting(partner) ? 'bg-sneat-gold/15 text-sneat-gold' : 'bg-sneat-tint text-sneat-faint',
                      )}
                    >
                      {partner.active ? t('admin.partners.active') : isWaiting(partner) ? say('Waiting for approval') : t('admin.partners.inactive')}
                    </span>
                  </div>
                  <div className="mt-3 space-y-1 text-xs text-sneat-muted">
                    <p>
                      {t('admin.partners.colWhatsapp')}:{' '}
                      <span dir="ltr" className="text-sneat-ink">
                        {partner.whatsapp}
                      </span>
                    </p>
                    <p>
                      {t('admin.partners.colTarget')}:{' '}
                      <span className="text-sneat-ink">
                        {t('admin.partners.targetHours', { n: partner.responseTargetHours })}
                      </span>
                    </p>
                    <p>
                      {t('admin.partners.colAccount')}:{' '}
                      <span className={partner.userId ? 'text-sneat-ink' : 'font-medium text-sneat-gold'}>
                        {partner.userId ? t('admin.partners.linked') : t('admin.partners.noAccount')}
                      </span>
                    </p>
                    {partner.notes ? <p className="whitespace-pre-line text-sneat-faint">{partner.notes}</p> : null}
                  </div>
                  <div className="mt-3">
                  <PartnerFile partner={partner} />
                        <PartnerEdit partner={partner} onSaved={() => void load(false)} />
                  <button
                    type="button"
                    onClick={() => void togglePartner(partner)}
                    disabled={togglingId === partner.id || busy}
                    className={`${BTN_OUTLINE} h-8`}
                  >
                    {partner.active ? t('admin.partners.deactivate') : isWaiting(partner) ? say('Approve') : t('admin.partners.activate')}
                  </button>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  )
}
