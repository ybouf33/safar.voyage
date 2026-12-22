'use client'

import { useEffect, useState } from 'react'
import { ArrowRight, BedDouble, Car, Check, ChevronDown, Compass } from 'lucide-react'
import type { CatalogCityDto } from '@safar/shared'
import { apiFetch, apiPath } from '@/lib/api'
import { useCopy } from './home/copy'
import { placeName } from './home/names'
import { useLanguage } from './language'
import { PhoneField } from './phone-field'

type Status = 'idle' | 'sending' | 'sent' | 'error'
type Kind = 'stay' | 'activity' | 'transport'

const KINDS: [Kind, typeof BedDouble][] = [
  ['stay', BedDouble],
  ['activity', Compass],
  ['transport', Car],
]

/** Partner application on the landing page. Styled by .hm-form in home.css. */
export function PartnerForm() {
  const { t, locale } = useLanguage()
  const copy = useCopy()
  const f = t.partners.form
  const [name, setName] = useState('')
  const [type, setType] = useState<Kind>('stay')
  const [city, setCity] = useState('')
  const [cities, setCities] = useState<CatalogCityDto[]>([])
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [notes, setNotes] = useState('')
  const [status, setStatus] = useState<Status>('idle')

  // Cities come from the cities table (managed in admin). If the request fails the
  // form keeps its plain text input so an application can still be sent.
  useEffect(() => {
    let cancelled = false
    apiFetch<CatalogCityDto[]>(apiPath('/catalog/cities'))
      .then((rows) => {
        if (!cancelled) setCities(Array.isArray(rows) ? rows : [])
      })
      .catch(() => {
        if (!cancelled) setCities([])
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (name.trim().length < 2 || city.trim().length < 1 || phone.trim().length < 5) {
      setStatus('error')
      return
    }
    setStatus('sending')
    try {
      await apiFetch(apiPath('/partners/apply'), {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          type,
          city: city.trim(),
          phone: phone.trim(),
          whatsapp: phone.trim(),
          email: email.trim() || undefined,
          notes: notes.trim() || undefined,
        }),
      })
      setStatus('sent')
    } catch {
      setStatus('error')
    }
  }

  function reset() {
    setName('')
    setType('stay')
    setCity('')
    setPhone('')
    setEmail('')
    setNotes('')
    setStatus('idle')
  }

  if (status === 'sent') {
    return (
      <div className="hm-form hm-form--sent" role="status">
        <span>
          <Check strokeWidth={2.6} aria-hidden="true" />
        </span>
        <h3>{f.successTitle}</h3>
        <p>{f.successBody}</p>
        <button type="button" onClick={reset} className="hm-btn hm-btn--navy">
          {f.another}
        </button>
      </div>
    )
  }

  return (
    <form onSubmit={submit} noValidate className="hm-form">
      <h3>{t.partners.formTitle}</h3>
      <p className="hm-form-intro">{t.partners.formIntro}</p>

      <fieldset>
        <legend>{f.type}</legend>
        <div className="hm-kinds">
          {KINDS.map(([kind, Icon]) => {
            const [label, detail] = f.types[kind].split(/\s[—–-]\s/)
            return (
              <label key={kind} title={detail}>
                <input type="radio" name="partner-type" value={kind} checked={type === kind} onChange={() => setType(kind)} aria-label={f.types[kind]} />
                <Icon strokeWidth={1.8} aria-hidden="true" />
                <span>{label}</span>
              </label>
            )
          })}
        </div>
      </fieldset>

      <div className="hm-form-grid">
        <div>
          <label htmlFor="partner-name">{f.name}</label>
          <input id="partner-name" className="hm-input" value={name} onChange={(event) => setName(event.target.value)} autoComplete="organization" />
        </div>
        <div>
          <label htmlFor="partner-city">{f.city}</label>
          {cities.length > 0 ? (
            <div className="hm-select">
              <select id="partner-city" className="hm-input" value={city} onChange={(event) => setCity(event.target.value)}>
                <option value="">{f.cityPlaceholder}</option>
                {cities.map((row) => (
                  <option key={row.city} value={row.city}>
                    {placeName(row.city, locale)}
                  </option>
                ))}
              </select>
              <ChevronDown aria-hidden="true" />
            </div>
          ) : (
            <input id="partner-city" className="hm-input" value={city} onChange={(event) => setCity(event.target.value)} autoComplete="address-level2" />
          )}
        </div>
        <div className="hm-form-wide">
          <label htmlFor="partner-phone">{f.phone}</label>
          <PhoneField id="partner-phone" value={phone} onChange={setPhone} locale={locale} searchLabel={copy.partners.country} noResults={copy.partners.noCountry} inputClassName="hm-input" />
        </div>
        <div className="hm-form-wide">
          <label htmlFor="partner-email">
            {f.email} <small>({f.emailHint})</small>
          </label>
          <input id="partner-email" type="email" className="hm-input" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" />
        </div>
        <div className="hm-form-wide">
          <label htmlFor="partner-notes">{f.notes}</label>
          <textarea id="partner-notes" rows={2} className="hm-input" placeholder={f.notesPlaceholder} value={notes} onChange={(event) => setNotes(event.target.value)} />
        </div>
      </div>

      {status === 'error' ? (
        <p role="alert" className="hm-form-error">
          {f.error}
        </p>
      ) : null}

      <button type="submit" disabled={status === 'sending'} className="hm-btn hm-btn--navy">
        {status === 'sending' ? f.submitting : f.submit}
        <span className="hm-btn-dot" aria-hidden="true">
          <ArrowRight className="h-[18px] w-[18px] rtl:-scale-x-100" />
        </span>
      </button>
    </form>
  )
}
