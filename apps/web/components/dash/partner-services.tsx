'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { CalendarCheck, ExternalLink, Layers, MapPin, MapPinOff, Moon, Pencil, Plus, Power, Trash2, Users, X } from 'lucide-react'
import type { Interest, Level, StayKind, Season, ServiceDto, ServiceType, Unit } from '@safar/shared'
import { INTERESTS, LEVELS, SEASONS, SERVICE_TYPES, STAY_KINDS, UNITS } from '@safar/shared'
import { apiFetch, apiPath } from '@/lib/api'
import type { DashKey } from './dict'
import { useDash } from './i18n'
import { Dots, Empty, Head, Pill } from './me/parts'
import { useW } from './me/words'
import { IconTile, P_INPUT, PButton, PError, PField, refreshPartnerChrome, TYPE_ICON, TYPE_TONE } from './partner-kit'
import { ServicePhoto, Sheet, Switch, Tabs } from './pro/parts'
import { usePro } from './pro/store'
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

/** /partner/services — what he offers, as the cards of /start, with the form in a sheet beside them. */
export function PartnerServices() {
  const w = useW()
  const { t, money } = useDash()
  const { cities } = useCities()
  const router = useRouter()
  const params = useSearchParams()
  const { services, profile, ahead, cityName, say } = usePro()
  const defaultCity = profile?.city || services?.[0]?.city || ''
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [filter, setFilter] = useState<ServiceType | 'all'>('all')
  // null = sheet closed, 'new' = creating, otherwise the id of the service being edited.
  const [editing, setEditing] = useState<string | null>(null)
  const [form, setForm] = useState<FormValues>(EMPTY_FORM)

  // Other pages lead here with ?new=1 or ?edit=<id>.
  const done = useRef('')
  useEffect(() => {
    const query = params.toString()
    if (!query) done.current = ''
    if (!services || !query || done.current === query) return
    done.current = query
    const wanted = services.find((one) => one.id === params.get('edit'))
    if (params.get('new') === '1') openNew()
    else if (wanted) openEdit(wanted)
    router.replace('/partner/services', { scroll: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- answers to the address, not to every refresh of the list
  }, [params, services === null])

  function openNew() {
    setFormError(null)
    setForm({ ...EMPTY_FORM, city: defaultCity || cities[0]?.city || '' })
    setEditing('new')
  }

  function openEdit(service: ServiceDto) {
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
        say(t('services.created'))
      } else {
        await apiFetch(apiPath(`/partner/services/${editing}`), { method: 'PATCH', body: JSON.stringify(body) })
        say(t('services.saved'))
      }
      setEditing(null)
      refreshPartnerChrome()
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : t('common.errorTitle'))
    } finally {
      setBusy(false)
    }
  }

  /** One change to a service, with its message at the bottom of the screen. */
  async function change(action: () => Promise<string>) {
    setBusy(true)
    try {
      say(await action())
      refreshPartnerChrome()
    } catch (caught) {
      say(caught instanceof Error && !(caught instanceof TypeError) ? w(caught.message) : t('common.connectionError'), { bad: true })
    } finally {
      setBusy(false)
    }
  }
  const toggle = (service: ServiceDto) =>
    void change(async () => {
      await apiFetch(apiPath(`/partner/services/${service.id}`), { method: 'PATCH', body: JSON.stringify({ active: !service.active }) })
      return w(service.active ? '{title} is paused' : '{title} can be booked', { title: service.title })
    })
  const remove = (service: ServiceDto) => {
    if (!window.confirm(`${t('services.delete')} – ${service.title}?\n${t('services.deleteHint')}`)) return
    void change(async () => {
      const result = await apiFetch<{ ok: boolean; deactivated?: boolean }>(apiPath(`/partner/services/${service.id}`), { method: 'DELETE' })
      return t(result.deactivated ? 'services.deactivated' : 'services.deleted')
    })
  }

  const count = (type: ServiceType | 'all') => (services ?? []).filter((one) => type === 'all' || one.type === type).length
  const shown = (services ?? []).filter((one) => filter === 'all' || one.type === filter)

  return (
    <>
      <Head title={t('services.title')} body={t('services.subtitle')}>
        <button type="button" className="sd-main" onClick={openNew}><span>{t('services.add')}</span><i><Plus size={18} aria-hidden="true" /></i></button>
      </Head>
      {services === null ? (
        <div className="sd-wait" aria-hidden="true"><span /><span /><span /></div>
      ) : services.length === 0 ? (
        <Empty Icon={Layers} title={t('services.empty')} body={t('services.emptyBody')} action={<button type="button" className="sd-main" onClick={openNew}>{t('services.add')}</button>} />
      ) : (
        <>
          <Tabs
            label={t('services.title')}
            value={filter}
            onPick={setFilter}
            options={[{ id: 'all' as const, label: t('inbox.filter.all'), count: count('all') }, ...SERVICE_TYPES.map((type) => ({ id: type, label: t(`types.${type}` as DashKey), count: count(type) }))]}
          />
          <ul className="sd-trips">
            {shown.map((service) => {
              const coming = ahead.filter((row) => row.service.id === service.id).length
              const placed = service.lat !== null && service.lon !== null
              return (
                <li key={service.id} data-paused={!service.active || undefined}>
                  <button type="button" className="sd-trip pro-service" onClick={() => openEdit(service)}>
                    <ServicePhoto service={service} sizes="(max-width: 720px) 100vw, 420px" />
                    <span className="sd-trip-text">
                      <b>{service.title}</b>
                      <small>{[cityName(service.city), service.location].filter(Boolean).join(' · ')}</small>
                      <span className="pro-tags">
                        <span><Users size={14} aria-hidden="true" />{service.capacity}</span>
                        {service.type === 'stay' && service.minNights > 1 && <span><Moon size={14} aria-hidden="true" />{w('from {n}', { n: service.minNights })}</span>}
                        {coming > 0 && <span><CalendarCheck size={14} aria-hidden="true" />{w('coming up: {n}', { n: coming })}</span>}
                        {!placed && service.type !== 'transport' && <span data-warn><MapPinOff size={14} aria-hidden="true" />{w('Not on the map')}</span>}
                      </span>
                      <span className="pro-cost"><b>{service.priceCents > 0 ? <bdi>{money(service.priceCents)}</bdi> : w('On request')}</b>{service.priceCents > 0 && <small>/ {t(`unit.${service.unit}.one` as DashKey)}</small>}</span>
                    </span>
                  </button>
                  <div className="sd-trip-top">
                    <Pill tone={service.active ? 'mint' : 'grey'}>{service.active ? t('services.statusActive') : w('Paused')}</Pill>
                    <Dots
                      label={w('Actions for {title}', { title: service.title })}
                      actions={[
                        { label: t('services.edit'), Icon: Pencil, run: () => openEdit(service) },
                        { label: service.active ? w('Pause') : t('services.activate'), Icon: Power, run: () => toggle(service) },
                        placed && { label: w('Open in Maps'), Icon: MapPin, href: `https://www.google.com/maps/search/?api=1&query=${service.lat},${service.lon}`, out: true },
                        service.website !== null && { label: w('Website'), Icon: ExternalLink, href: service.website, out: true },
                        { label: t('services.delete'), Icon: Trash2, run: () => remove(service), bad: true },
                      ]}
                    />
                  </div>
                  <div className="pro-service-switch"><Switch on={service.active} disabled={busy} label={service.active ? t('services.deactivate') : t('services.activate')} onChange={() => toggle(service)} /></div>
                </li>
              )
            })}
          </ul>
        </>
      )}

      {editing !== null ? (
        <Sheet label={editing === 'new' ? t('services.newTitle') : t('services.editTitle')} locked={busy} onClose={() => setEditing(null)}>
          <form onSubmit={submit} noValidate>
            <header>
              <IconTile Icon={TYPE_ICON[form.type]} tone={TYPE_TONE[form.type]} />
              <h2>{editing === 'new' ? t('services.newTitle') : t('services.editTitle')}</h2>
              <button type="button" className="sd-icon" onClick={() => setEditing(null)} disabled={busy} aria-label={t('common.close')}><X size={20} aria-hidden="true" /></button>
            </header>

            <div className="pro-form">
              {formError ? <PError message={t('common.errorTitle')} hint={formError} /> : null}

              <div className="pro-field">
                <p>{t('services.field.type')}</p>
                <div className="pro-kinds" role="group" aria-label={t('services.field.type')}>
                  {SERVICE_TYPES.map((type) => {
                    const Glyph = TYPE_ICON[type]
                    return <button key={type} type="button" data-tone={TYPE_TONE[type]} aria-pressed={form.type === type} onClick={() => update('type', type)}><i><Glyph size={19} aria-hidden="true" /></i>{t(`types.${type}` as DashKey)}</button>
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
                  className={P_INPUT}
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
                  <div className="col-span-2 pro-field">
                    <p>{t('services.field.interests')}</p>
                    <div className="pro-reasons">
                      {INTERESTS.map((interest) => {
                        const on = form.interests.includes(interest)
                        return <button key={interest} type="button" aria-pressed={on} onClick={() => update('interests', on ? form.interests.filter((one) => one !== interest) : [...form.interests, interest])}>{t(`interest.${interest}` as DashKey)}</button>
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
                  <div className="pro-money">
                    <span aria-hidden="true">€</span>
                    <input
                      id="svc-price"
                      type="number"
                      min="0.01"
                      step="0.01"
                      inputMode="decimal"
                      className={P_INPUT}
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

              <div className="pro-line"><span>{t('services.field.active')}</span><Switch on={form.active} label={t('services.field.active')} onChange={() => update('active', !form.active)} /></div>
            </div>

            <footer>
              <PButton variant="ghost" onClick={() => setEditing(null)} disabled={busy}>{t('services.cancel')}</PButton>
              <PButton type="submit" disabled={busy}>{busy ? t('services.saving') : editing === 'new' ? t('services.create') : t('services.save')}</PButton>
            </footer>
          </form>
        </Sheet>
      ) : null}
    </>
  )
}
