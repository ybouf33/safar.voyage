'use client'

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Clock3, MapPin, MessageCircle, Phone } from 'lucide-react'
import type { PartnerProfileDto, ServiceType } from '@safar/shared'
import { SERVICE_TYPES } from '@safar/shared'
import { ApiError, apiFetch, apiPath } from '@/lib/api'
import { USER_CHANGED_EVENT } from '@/lib/prefs'
import { cn } from '@/lib/utils'
import type { DashKey } from './dict'
import { useDash } from './i18n'
import {
  PButton,
  PError,
  PField,
  PNotice,
  PSkeleton,
  PT_CARD,
  P_INPUT,
  PartnerTitle,
  Pill,
  TYPE_ICON,
  TYPE_TONE,
  refreshPartnerChrome,
} from './partner-kit'
import { cityOptions, useCities } from './use-cities'

type FormValues = {
  name: string
  type: ServiceType
  city: string
  phone: string
  whatsapp: string
  responseTargetHours: string
  notes: string
}

function valuesFrom(profile: PartnerProfileDto): FormValues {
  return {
    name: profile.name,
    type: profile.type,
    city: profile.city,
    phone: profile.phone,
    whatsapp: profile.whatsapp,
    responseTargetHours: String(profile.responseTargetHours),
    notes: profile.notes ?? '',
  }
}

/** Settings group: title and hint on the start side, fields on the end side. */
function Section({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <div className="grid gap-4 px-2 py-6 md:grid-cols-[260px_minmax(0,1fr)] md:gap-8">
      <div>
        <h2>{title}</h2>
        <p className="mt-1 text-[13.5px] leading-relaxed text-sneat-muted">{hint}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </div>
  )
}

/** /partner/profile — business name, city, contact numbers and the response target as grouped settings. */
export function PartnerProfile() {
  const { t } = useDash()
  const { cities } = useCities()
  const [form, setForm] = useState<FormValues | null>(null)
  const [saved, setSaved] = useState<FormValues | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)

  const load = useCallback(async () => {
    try {
      const profile = await apiFetch<PartnerProfileDto>(apiPath('/partners/me'))
      setForm(valuesFrom(profile))
      setSaved(valuesFrom(profile))
      setError(null)
    } catch (caught) {
      // No company yet: start with an empty form; saving creates it.
      if (caught instanceof ApiError && caught.status === 404) {
        const blank: FormValues = { name: '', type: 'stay', city: '', phone: '', whatsapp: '', responseTargetHours: '24', notes: '' }
        setForm(blank)
        setSaved(blank)
        setError(null)
      } else setError(t('common.connectionError'))
    }
  }, [t])

  useEffect(() => {
    void load()
  }, [load, attempt])

  function update<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setNotice(null)
    setForm((current) => (current ? { ...current, [key]: value } : current))
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!form) return
    setError(null)
    setNotice(null)

    const hours = Number(form.responseTargetHours)
    setBusy(true)
    try {
      const updated = await apiFetch<PartnerProfileDto>(apiPath('/partners/me'), {
        method: 'PATCH',
        body: JSON.stringify({
          name: form.name.trim(),
          type: form.type,
          city: form.city.trim(),
          phone: form.phone.trim(),
          whatsapp: form.whatsapp.trim(),
          notes: form.notes.trim() || null,
          responseTargetHours: Number.isFinite(hours) && hours >= 1 && hours <= 168 ? Math.round(hours) : 24,
        }),
      })
      setForm(valuesFrom(updated))
      setSaved(valuesFrom(updated))
      setNotice(t('profile.saved'))
      refreshPartnerChrome()
      window.dispatchEvent(new Event(USER_CHANGED_EVENT))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('common.errorTitle'))
    } finally {
      setBusy(false)
    }
  }

  const dirty = !!form && !!saved && (Object.keys(form) as (keyof FormValues)[]).some((key) => form[key] !== saved[key])
  const initials = form
    ? form.name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() ?? '')
        .join('')
    : ''

  return (
    <div>
      <PartnerTitle title={t('profile.title')} subtitle={t('profile.subtitle')} />

      {error ? (
        <div className="mb-4">
          <PError
            message={t('common.errorTitle')}
            hint={error}
            action={
              form ? null : (
                <PButton variant="secondary" onClick={() => setAttempt((value) => value + 1)}>
                  {t('common.retry')}
                </PButton>
              )
            }
          />
        </div>
      ) : null}

      {!form ? (
        !error ? (
          <div className="space-y-5">
            <PSkeleton className="h-28 w-full" />
            <PSkeleton className="h-[520px] w-full" />
          </div>
        ) : null
      ) : (
        <form onSubmit={submit} noValidate className="space-y-5">
          {/* Identity summary */}
          <section className={cn(PT_CARD, 'pro-id')}>
            <div className="pro-band" />
            <div className="pro-who">
              <div className="-mt-7 flex min-w-0 items-end gap-4">
                <span className="pro-badge">
                  {initials || 'S'}
                </span>
                <div className="min-w-0 pb-0.5">
                  <p className="truncate text-base font-semibold tracking-tight text-sneat-ink">{form.name || '—'}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-sneat-muted">
                    <MapPin className="h-3 w-3" />
                    {form.city || '—'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-sneat-muted">
                <Pill tone={TYPE_TONE[form.type]}>{t(`types.${form.type}` as DashKey)}</Pill>
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-sneat-muted" />
                  {form.phone || '—'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MessageCircle className="h-3.5 w-3.5 text-sneat-muted" />
                  {form.whatsapp || '—'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock3 className="h-3.5 w-3.5 text-sneat-muted" />
                  {form.responseTargetHours ? t('partner.heroTarget', { hours: form.responseTargetHours }) : '—'}
                </span>
              </div>
            </div>
          </section>

          {/* Settings */}
          <section className={cn(PT_CARD, 'pro-groups divide-y divide-sneat-line')}>
            <Section title={t('profile.sectionBusiness')} hint={t('profile.sectionBusinessHint')}>
              <div className="sm:col-span-2">
                <PField label={t('profile.name')} htmlFor="profile-name">
                  <input id="profile-name" className={P_INPUT} required value={form.name} onChange={(event) => update('name', event.target.value)} />
                </PField>
              </div>
              <div className="sm:col-span-2">
                <div className="pro-field">
                  <p>{t('profile.type')}</p>
                  <div className="pro-kinds" role="group" aria-label={t('profile.type')}>
                    {SERVICE_TYPES.map((type) => {
                      const Glyph = TYPE_ICON[type]
                      return <button key={type} type="button" data-tone={TYPE_TONE[type]} aria-pressed={form.type === type} onClick={() => update('type', type)}><i><Glyph size={19} aria-hidden="true" /></i>{t(`types.${type}` as DashKey)}</button>
                    })}
                  </div>
                </div>
              </div>
              <PField label={t('profile.city')} htmlFor="profile-city">
                <select id="profile-city" className={P_INPUT} required value={form.city} onChange={(event) => update('city', event.target.value)}>
                  {form.city === '' ? <option value="">—</option> : null}
                  {cityOptions(cities, form.city).map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </PField>
            </Section>

            <Section title={t('profile.sectionContact')} hint={t('profile.sectionContactHint')}>
              <PField label={t('profile.phone')} htmlFor="profile-phone">
                <input id="profile-phone" type="tel" className={P_INPUT} required value={form.phone} onChange={(event) => update('phone', event.target.value)} />
              </PField>
              <PField label={t('profile.whatsapp')} htmlFor="profile-whatsapp">
                <input
                  id="profile-whatsapp"
                  type="tel"
                  className={P_INPUT}
                  required
                  value={form.whatsapp}
                  onChange={(event) => update('whatsapp', event.target.value)}
                />
              </PField>
            </Section>

            <Section title={t('profile.sectionResponse')} hint={t('profile.sectionResponseHint')}>
              <PField label={t('profile.target')} hint={t('profile.targetHint')} htmlFor="profile-target">
                <input
                  id="profile-target"
                  type="number"
                  min="1"
                  max="168"
                  step="1"
                  inputMode="numeric"
                  className={P_INPUT}
                  value={form.responseTargetHours}
                  onChange={(event) => update('responseTargetHours', event.target.value)}
                />
              </PField>
              <div className="sm:col-span-2">
                <PField label={`${t('profile.notes')} · ${t('common.optional')}`} htmlFor="profile-notes">
                  <textarea
                    id="profile-notes"
                    rows={3}
                    className={P_INPUT}
                    value={form.notes}
                    onChange={(event) => update('notes', event.target.value)}
                  />
                </PField>
              </div>
            </Section>
          </section>

          {/* Save bar */}
          <div
            className={cn(
              PT_CARD,
              'pro-save',
            )}
          >
            <div className="min-w-0 flex-1 text-sm">
              {notice ? (
                <PNotice>{notice}</PNotice>
              ) : (
                <span className={cn('flex items-center gap-2', dirty ? 'text-sneat-ink' : 'text-sneat-muted')}>
                  <span className={cn('h-2 w-2 rounded-full', dirty ? 'bg-sneat-teal' : 'bg-sneat-line')} />
                  {dirty ? t('profile.save') : t('profile.subtitle')}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {dirty ? (
                <PButton variant="ghost" disabled={busy} onClick={() => saved && setForm(saved)}>
                  {t('common.cancel')}
                </PButton>
              ) : null}
              <PButton type="submit" disabled={busy || !dirty}>
                {busy ? t('profile.saving') : t('profile.save')}
              </PButton>
            </div>
          </div>
        </form>
      )}
    </div>
  )
}
