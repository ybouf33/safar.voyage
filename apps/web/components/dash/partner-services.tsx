'use client'

import { usePathname, useRouter } from 'next/navigation'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Layers, Pencil, Plus, Trash2, X } from 'lucide-react'
import type { Interest, Level, StayKind, PartnerProfileDto, Season, ServiceDto, ServiceType, Unit } from '@safar/shared'
import { INTERESTS, LEVELS, SEASONS, SERVICE_TYPES, STAY_KINDS, UNITS } from '@safar/shared'
import { apiFetch, apiPath } from '@/lib/api'
import { cn } from '@/lib/utils'
import type { DashKey } from './dict'
import { useDash } from './i18n'
import {
  EmptyBlock,
  IconTile,
  PButton,
  PError,
  PField,
  PNotice,
  PSkeleton,
  PT_CARD,
  PT_SCOPE,
  P_INPUT,
  PartnerTitle,
  Pill,
  TYPE_ICON,
  TYPE_TONE,
  TypeBadge,
} from './partner-kit'
import { cityOptions, useCities } from './use-cities'

type FormValues = {
  title: string
  type: ServiceType
  city: string
  description: string
  price: string
  unit: Unit
  capacity: string
  minNights: string
  season: Season
  active: boolean
  location: string
  /** "latitude, longitude", as copied from Google Maps. */
  position: string
  interests: Interest[]
  stayKind: StayKind | ''
  level: Level | ''
}

const EMPTY_FORM: FormValues = {
  title: '',
  type: 'stay',
  city: '',
  description: '',
  price: '',
  unit: 'night',
  capacity: '2',
  minNights: '1',
  season: 'all',
  active: true,
  location: '',
  position: '',
  interests: [],
  stayKind: '',
  level: '',
}

function formFrom(service: ServiceDto): FormValues {
  return {
    title: service.title,
    type: service.type,
    city: service.city,
    description: service.description ?? '',
    price: (service.priceCents / 100).toFixed(2),
    unit: service.unit,
    capacity: String(service.capacity),
    minNights: String(service.minNights),
    season: service.season,
    active: service.active,
    location: service.location ?? '',
    position: service.lat !== null && service.lon !== null ? `${service.lat}, ${service.lon}` : '',
    interests: service.interests,
    stayKind: service.stayKind ?? '',
    level: service.level ?? '',
  }
}

/** On/off switch used for the "bookable" state. */
function Switch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean
  onChange: () => void
  disabled?: boolean
  label: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onChange}
      className={cn(
        'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-partner-brand/30 disabled:opacity-55',
        checked ? 'bg-partner-brand' : 'bg-partner-lineStrong',
      )}
    >
      <span
        className={cn(
          'inline-block h-4 w-4 rounded-full bg-white shadow transition-transform',
          checked ? 'translate-x-[18px] rtl:-translate-x-[18px]' : 'translate-x-0.5 rtl:-translate-x-0.5',
        )}
      />
    </button>
  )
}

/** /partner/services — the partner's catalogue as a table, with add / edit in a side drawer. */
export function PartnerServices() {
  const { t, money } = useDash()
  const { cities } = useCities()
  const router = useRouter()
  const pathname = usePathname()
  const [services, setServices] = useState<ServiceDto[] | null>(null)
  const [defaultCity, setDefaultCity] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [typeFilter, setTypeFilter] = useState<ServiceType | ''>('')
  // null = drawer closed, 'new' = creating, otherwise the id of the service being edited.
  const [editing, setEditing] = useState<string | null>(null)
  const [form, setForm] = useState<FormValues>(EMPTY_FORM)

  const load = useCallback(async () => {
    try {
      const [rows, profile] = await Promise.all([
        apiFetch<ServiceDto[]>(apiPath('/partner/services')),
        apiFetch<PartnerProfileDto>(apiPath('/partners/me')).catch(() => null),
      ])
      setServices(rows)
      setError(null)
      // The partner's own city is the natural default for a new service.
      const fallback = profile?.city || rows[0]?.city || ''
      setDefaultCity(fallback)
      setForm((current) => (current.city ? current : { ...current, city: fallback }))
    } catch {
      setError(t('common.connectionError'))
    }
  }, [t])

  useEffect(() => {
    void load()
  }, [load, attempt])

  // "Add a service" shortcuts elsewhere link here with ?new=1.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('new') === '1') {
      setEditing('new')
      router.replace(pathname)
    }
  }, [pathname, router])

  // When the drawer was opened before the default city was known, fill it in.
  useEffect(() => {
    if (editing === 'new' && defaultCity) setForm((current) => (current.city ? current : { ...current, city: defaultCity }))
  }, [defaultCity, editing])

  useEffect(() => {
    if (editing === null) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) setEditing(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editing, busy])

  function openNew() {
    setNotice(null)
    setFormError(null)
    setForm({ ...EMPTY_FORM, city: defaultCity || cities[0]?.city || '' })
    setEditing('new')
  }

  function openEdit(service: ServiceDto) {
    setNotice(null)
    setFormError(null)
    setForm(formFrom(service))
    setEditing(service.id)
  }

  function update<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setFormError(null)
    setNotice(null)

    const price = Number(form.price)
    const capacity = Number(form.capacity)
    const minNights = Number(form.minNights)
    if (!form.city.trim()) {
      setFormError(t('services.cityRequired'))
      return
    }
    if (form.title.trim().length < 2 || !Number.isFinite(price) || price <= 0 || !Number.isInteger(capacity) || capacity < 1) {
      setFormError(t('services.invalid'))
      return
    }

    const [lat, lon, ...extra] = form.position.trim() ? form.position.split(',').map((part) => (part.trim() ? Number(part) : NaN)) : []
    if (form.position.trim() && !(extra.length === 0 && Math.abs(lat ?? NaN) <= 90 && Math.abs(lon ?? NaN) <= 180)) {
      setFormError(t('services.positionInvalid'))
      return
    }

    const body = {
      location: form.location.trim() || null,
      lat: lat ?? null,
      lon: lon ?? null,
      interests: form.type === 'activity' ? form.interests : [],
      stayKind: form.type === 'stay' ? form.stayKind || null : null,
      level: form.level || null,
      type: form.type,
      title: form.title.trim(),
      city: form.city.trim(),
      description: form.description.trim() || null,
      priceCents: Math.round(price * 100),
      currency: 'EUR',
      unit: form.unit,
      capacity,
      minNights: Number.isFinite(minNights) && minNights >= 1 ? Math.round(minNights) : 1,
      season: form.season,
      active: form.active,
    }

    setBusy(true)
    try {
      if (editing === 'new') {
        await apiFetch(apiPath('/partner/services'), { method: 'POST', body: JSON.stringify(body) })
        setNotice(t('services.created'))
      } else {
        await apiFetch(apiPath(`/partner/services/${editing}`), { method: 'PATCH', body: JSON.stringify(body) })
        setNotice(t('services.saved'))
      }
      setEditing(null)
      await load()
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : t('common.errorTitle'))
    } finally {
      setBusy(false)
    }
  }

  async function toggleActive(service: ServiceDto) {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      await apiFetch(apiPath(`/partner/services/${service.id}`), {
        method: 'PATCH',
        body: JSON.stringify({ active: !service.active }),
      })
      await load()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('common.errorTitle'))
    } finally {
      setBusy(false)
    }
  }

  async function remove(service: ServiceDto) {
    if (!window.confirm(t('services.deleteHint'))) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const result = await apiFetch<{ ok: boolean; deactivated?: boolean }>(apiPath(`/partner/services/${service.id}`), {
        method: 'DELETE',
      })
      setNotice(result.deactivated ? t('services.deactivated') : t('services.deleted'))
      await load()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('common.errorTitle'))
    } finally {
      setBusy(false)
    }
  }

  const activeCount = services?.filter((service) => service.active).length ?? 0
  const visible = (services ?? []).filter((service) => !typeFilter || service.type === typeFilter)
  const countFor = (type: ServiceType | '') => (services ?? []).filter((service) => !type || service.type === type).length

  return (
    <div className={PT_SCOPE}>
      <PartnerTitle
        title={t('services.title')}
        subtitle={t('services.subtitle')}
        action={
          <PButton onClick={openNew} disabled={busy}>
            <Plus className="h-4 w-4" />
            {t('services.add')}
          </PButton>
        }
      />

      {error || notice ? (
        <div className="mb-4 space-y-2">
          {error ? (
            <PError
              message={t('common.errorTitle')}
              hint={error}
              action={
                services ? null : (
                  <PButton variant="secondary" size="sm" onClick={() => setAttempt((value) => value + 1)}>
                    {t('common.retry')}
                  </PButton>
                )
              }
            />
          ) : null}
          {notice ? <PNotice>{notice}</PNotice> : null}
        </div>
      ) : null}

      {!services && !error ? (
        <div className={cn(PT_CARD, 'divide-y divide-partner-line')}>
          {[0, 1, 2, 3].map((key) => (
            <div key={key} className="flex items-center gap-4 px-5 py-4">
              <PSkeleton className="h-9 w-9 rounded-lg" />
              <div className="flex-1 space-y-2">
                <PSkeleton className="h-3.5 w-1/3" />
                <PSkeleton className="h-3 w-1/4" />
              </div>
              <PSkeleton className="h-4 w-20" />
              <PSkeleton className="h-5 w-9 rounded-full" />
            </div>
          ))}
        </div>
      ) : null}

      {services && services.length === 0 ? (
        <div className={PT_CARD}>
          <EmptyBlock
            Icon={Layers}
            tone="brand"
            className="py-16"
            title={t('services.empty')}
            body={t('services.emptyBody')}
            action={
              <PButton onClick={openNew}>
                <Plus className="h-4 w-4" />
                {t('services.add')}
              </PButton>
            }
          />
        </div>
      ) : null}

      {services && services.length > 0 ? (
        <section className={cn(PT_CARD, 'overflow-hidden')}>
          {/* Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-partner-line px-4 py-3">
            <div className="inline-flex rounded-lg bg-partner-sunken p-0.5" role="group">
              {(['', ...SERVICE_TYPES] as const).map((type) => {
                const active = typeFilter === type
                return (
                  <button
                    key={type || 'all'}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTypeFilter(type)}
                    className={cn(
                      'inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition-colors',
                      active ? 'bg-partner-surface text-partner-ink shadow-sm' : 'text-partner-muted hover:text-partner-ink',
                    )}
                  >
                    {type ? t(`partner.type.${type}` as DashKey) : t('inbox.filter.all')}
                    <span className="tabular-nums text-partner-faint">{countFor(type)}</span>
                  </button>
                )
              })}
            </div>
            <div className="flex items-center gap-2">
              <Pill tone="ok">
                {t('services.statusActive')} · {activeCount}
              </Pill>
              <Pill tone="neutral">
                {t('services.statusInactive')} · {services.length - activeCount}
              </Pill>
            </div>
          </div>

          {/* Table (md and up) */}
          <table className="hidden w-full text-sm md:table">
            <thead>
              <tr className="border-b border-partner-line bg-partner-canvas/60 text-start text-[11px] font-semibold text-partner-faint">
                <th className="px-5 py-2.5 text-start font-semibold">{t('services.field.title')}</th>
                <th className="px-3 py-2.5 text-start font-semibold">{t('services.field.city')}</th>
                <th className="hidden px-3 py-2.5 text-start font-semibold lg:table-cell">{t('services.field.season')}</th>
                <th className="hidden px-3 py-2.5 text-end font-semibold lg:table-cell">{t('services.field.capacity')}</th>
                <th className="px-3 py-2.5 text-end font-semibold">{t('services.field.price')}</th>
                <th className="px-3 py-2.5 text-center font-semibold">{t('services.field.active')}</th>
                <th className="w-24 px-5 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-partner-line">
              {visible.map((service) => (
                <tr key={service.id} className={cn('group transition-colors hover:bg-partner-canvas/70', !service.active && 'text-partner-muted')}>
                  <td className="w-full max-w-0 px-5 py-3">
                    <div className="flex items-center gap-3">
                      <span className={cn(!service.active && 'opacity-50')}>
                        <IconTile Icon={TYPE_ICON[service.type]} tone={TYPE_TONE[service.type]} />
                      </span>
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => openEdit(service)}
                          className="block max-w-full truncate text-start font-semibold text-partner-ink hover:text-partner-brand"
                        >
                          {service.title}
                        </button>
                        <div className="mt-0.5 flex items-center gap-2">
                          <TypeBadge type={service.type} />
                          {service.description ? (
                            <span className="truncate text-xs text-partner-faint">{service.description}</span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">{service.city}</td>
                  <td className="hidden whitespace-nowrap px-3 py-3 lg:table-cell">{t(`seasons.${service.season}` as DashKey)}</td>
                  <td className="hidden px-3 py-3 text-end tabular-nums lg:table-cell">{service.capacity}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-end">
                    <span className="font-semibold tabular-nums text-partner-ink">{money(service.priceCents)}</span>
                    <span className="text-xs text-partner-faint"> / {t(`unit.${service.unit}.one` as DashKey)}</span>
                  </td>
                  <td className="px-3 py-3 text-center">
                    <Switch
                      checked={service.active}
                      disabled={busy}
                      onChange={() => void toggleActive(service)}
                      label={service.active ? t('services.deactivate') : t('services.activate')}
                    />
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex justify-end gap-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => openEdit(service)}
                        title={t('services.edit')}
                        aria-label={t('services.edit')}
                        className="flex h-8 w-8 items-center justify-center rounded-md text-partner-muted transition-colors hover:bg-partner-sunken hover:text-partner-ink disabled:opacity-55"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void remove(service)}
                        title={t('services.delete')}
                        aria-label={t('services.delete')}
                        className="flex h-8 w-8 items-center justify-center rounded-md text-partner-faint transition-colors hover:bg-partner-badSoft hover:text-partner-bad disabled:opacity-55"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Cards (small screens) */}
          <ul className="divide-y divide-partner-line md:hidden">
            {visible.map((service) => (
              <li key={service.id} className="flex items-start gap-3 px-4 py-3.5">
                <span className={cn(!service.active && 'opacity-50')}>
                  <IconTile Icon={TYPE_ICON[service.type]} tone={TYPE_TONE[service.type]} />
                </span>
                <div className="min-w-0 flex-1">
                  <button type="button" onClick={() => openEdit(service)} className="block max-w-full truncate text-start text-sm font-semibold text-partner-ink">
                    {service.title}
                  </button>
                  <p className="mt-0.5 truncate text-xs text-partner-muted">
                    {service.city} · {t(`seasons.${service.season}` as DashKey)} · {t('services.field.capacity')} {service.capacity}
                  </p>
                  <p className="mt-1.5 text-sm font-semibold tabular-nums text-partner-ink">
                    {t('services.priceUnit', { price: money(service.priceCents), unit: t(`unit.${service.unit}.one` as DashKey) })}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-3">
                  <Switch
                    checked={service.active}
                    disabled={busy}
                    onChange={() => void toggleActive(service)}
                    label={service.active ? t('services.deactivate') : t('services.activate')}
                  />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void remove(service)}
                    aria-label={t('services.delete')}
                    className="flex h-8 w-8 items-center justify-center rounded-md text-partner-faint hover:bg-partner-badSoft hover:text-partner-bad"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>

          <p className="border-t border-partner-line bg-partner-canvas/60 px-5 py-2.5 text-xs text-partner-faint">
            {t('services.deleteHint')}
          </p>
        </section>
      ) : null}

      {/* Drawer */}
      {editing !== null ? (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="svc-drawer-title">
          <button
            type="button"
            aria-label={t('common.close')}
            className="absolute inset-0 bg-partner-ink/25 backdrop-blur-[1px]"
            onClick={() => (busy ? null : setEditing(null))}
          />
          <form
            onSubmit={submit}
            noValidate
            className="partner-drawer relative flex h-full w-full max-w-[480px] flex-col border-s border-partner-line bg-partner-surface shadow-[var(--p-shadow-pop)]"
          >
            <header className="flex items-center justify-between gap-3 border-b border-partner-line px-5 py-4">
              <div className="flex items-center gap-3">
                <IconTile Icon={TYPE_ICON[form.type]} tone={TYPE_TONE[form.type]} />
                <h2 id="svc-drawer-title" className="text-lg font-semibold tracking-tight text-partner-ink">
                  {editing === 'new' ? t('services.newTitle') : t('services.editTitle')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                disabled={busy}
                aria-label={t('common.close')}
                className="flex h-8 w-8 items-center justify-center rounded-md text-partner-muted hover:bg-partner-sunken hover:text-partner-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
              {formError ? <PError message={t('common.errorTitle')} hint={formError} /> : null}

              {/* Type picker */}
              <div>
                <p className="mb-1.5 text-[13px] font-medium text-partner-ink">{t('services.field.type')}</p>
                <div className="grid grid-cols-3 gap-2">
                  {SERVICE_TYPES.map((type) => {
                    const Glyph = TYPE_ICON[type]
                    const active = form.type === type
                    return (
                      <button
                        key={type}
                        type="button"
                        aria-pressed={active}
                        onClick={() => update('type', type)}
                        className={cn(
                          'flex flex-col items-center gap-1.5 rounded-lg border px-2 py-3 text-xs font-semibold transition-colors',
                          active
                            ? 'border-partner-brand bg-partner-brandSoft/60 text-partner-brandDeep ring-1 ring-partner-brand'
                            : 'border-partner-line text-partner-muted hover:border-partner-lineStrong hover:text-partner-ink',
                        )}
                      >
                        <Glyph className="h-5 w-5" strokeWidth={1.8} />
                        {t(`types.${type}` as DashKey)}
                      </button>
                    )
                  })}
                </div>
              </div>

              <PField label={t('services.field.title')} htmlFor="svc-title">
                <input id="svc-title" className={P_INPUT} value={form.title} onChange={(event) => update('title', event.target.value)} />
              </PField>

              <PField label={t('services.field.description')} htmlFor="svc-description">
                <textarea
                  id="svc-description"
                  rows={3}
                  className={cn(P_INPUT, 'h-auto resize-none py-2')}
                  value={form.description}
                  onChange={(event) => update('description', event.target.value)}
                />
              </PField>

              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <PField label={t('services.field.city')} htmlFor="svc-city">
                    <select id="svc-city" className={P_INPUT} required value={form.city} onChange={(event) => update('city', event.target.value)}>
                      {form.city === '' ? <option value="">—</option> : null}
                      {cityOptions(cities, form.city).map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </PField>
                </div>
                <div className="col-span-2">
                  <PField label={t('services.field.location')} htmlFor="svc-location">
                    <input id="svc-location" maxLength={200} className={P_INPUT} value={form.location} onChange={(event) => update('location', event.target.value)} />
                  </PField>
                </div>
                <div className="col-span-2">
                  <PField label={t('services.field.position')} htmlFor="svc-position">
                    <input id="svc-position" dir="ltr" placeholder="31.6258, -7.9892" className={P_INPUT} value={form.position} onChange={(event) => update('position', event.target.value)} />
                  </PField>
                </div>
                {form.type === 'activity' ? (
                  <div className="col-span-2">
                    <p className="mb-1.5 text-[13px] font-medium text-partner-ink">{t('services.field.interests')}</p>
                    <div className="flex flex-wrap gap-2">
                      {INTERESTS.map((interest) => {
                        const on = form.interests.includes(interest)
                        return (
                          <button
                            key={interest}
                            type="button"
                            aria-pressed={on}
                            onClick={() => update('interests', on ? form.interests.filter((i) => i !== interest) : [...form.interests, interest])}
                            className={cn(
                              'h-8 rounded-full border px-3 text-xs font-semibold transition-colors',
                              on ? 'border-partner-brand bg-partner-brandSoft/60 text-partner-brandDeep' : 'border-partner-line text-partner-muted hover:text-partner-ink',
                            )}
                          >
                            {t(`interest.${interest}` as DashKey)}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                ) : null}
                {form.type === 'stay' ? (
                  <div className="col-span-2">
                    <PField label={t('services.field.stayKind')} htmlFor="svc-stay-kind">
                      <select id="svc-stay-kind" className={P_INPUT} value={form.stayKind} onChange={(event) => update('stayKind', event.target.value as StayKind | '')}>
                        <option value="">—</option>
                        {STAY_KINDS.map((kind) => <option key={kind} value={kind}>{t(`stayKind.${kind}` as DashKey)}</option>)}
                      </select>
                    </PField>
                  </div>
                ) : null}
                <div className="col-span-2">
                  <PField label={t('services.field.level')} htmlFor="svc-level">
                    <select id="svc-level" className={P_INPUT} value={form.level} onChange={(event) => update('level', event.target.value as Level | '')}>
                      <option value="">{t('level.any')}</option>
                      {LEVELS.map((level) => <option key={level} value={level}>{t(`level.${level}` as DashKey)}</option>)}
                    </select>
                  </PField>
                </div>
                <PField label={t('services.field.price')} htmlFor="svc-price">
                  <div className="relative">
                    <span className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-sm text-partner-faint">€</span>
                    <input
                      id="svc-price"
                      type="number"
                      min="0.01"
                      step="0.01"
                      inputMode="decimal"
                      className={cn(P_INPUT, 'ps-7 tabular-nums')}
                      value={form.price}
                      onChange={(event) => update('price', event.target.value)}
                    />
                  </div>
                </PField>
                <PField label={t('services.field.unit')} htmlFor="svc-unit">
                  <select id="svc-unit" className={P_INPUT} value={form.unit} onChange={(event) => update('unit', event.target.value as Unit)}>
                    {UNITS.map((unit) => (
                      <option key={unit} value={unit}>
                        {t(`unit.${unit}.one` as DashKey)}
                      </option>
                    ))}
                  </select>
                </PField>
                <PField label={t('services.field.capacity')} htmlFor="svc-capacity">
                  <input
                    id="svc-capacity"
                    type="number"
                    min="1"
                    step="1"
                    inputMode="numeric"
                    className={P_INPUT}
                    value={form.capacity}
                    onChange={(event) => update('capacity', event.target.value)}
                  />
                </PField>
                <PField label={t('services.field.minNights')} htmlFor="svc-min-nights">
                  <input
                    id="svc-min-nights"
                    type="number"
                    min="1"
                    step="1"
                    inputMode="numeric"
                    className={P_INPUT}
                    value={form.minNights}
                    onChange={(event) => update('minNights', event.target.value)}
                  />
                </PField>
                <div className="col-span-2">
                  <PField label={t('services.field.season')} htmlFor="svc-season">
                    <select id="svc-season" className={P_INPUT} value={form.season} onChange={(event) => update('season', event.target.value as Season)}>
                      {SEASONS.map((season) => (
                        <option key={season} value={season}>
                          {t(`seasons.${season}` as DashKey)}
                        </option>
                      ))}
                    </select>
                  </PField>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-lg border border-partner-line px-4 py-3">
                <span className="text-sm font-medium text-partner-ink">{t('services.field.active')}</span>
                <Switch checked={form.active} onChange={() => update('active', !form.active)} label={t('services.field.active')} />
              </div>
            </div>

            <footer className="flex items-center justify-end gap-2 border-t border-partner-line bg-partner-canvas/60 px-5 py-3.5">
              <PButton variant="ghost" onClick={() => setEditing(null)} disabled={busy}>
                {t('services.cancel')}
              </PButton>
              <PButton type="submit" disabled={busy}>
                {busy ? t('services.saving') : editing === 'new' ? t('services.create') : t('services.save')}
              </PButton>
            </footer>
          </form>
        </div>
      ) : null}
    </div>
  )
}
