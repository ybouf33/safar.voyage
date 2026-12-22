'use client'

import { useEffect, useState } from 'react'
import { ArrowRight, Check, ChevronDown, Store } from 'lucide-react'
import type { CatalogCityDto } from '@safar/shared'
import { apiFetch, apiPath } from '@/lib/api'
import { MoroccanRosette, ZelligePattern } from './bits'
import { useLanguage } from './language'

const FIELD_LABEL =
  'mb-1.5 block text-[12px] font-semibold uppercase tracking-[0.16em] text-[#8A6A55] rtl:tracking-normal'
const FIELD_INPUT =
  'h-11 w-full rounded-xl border border-[#F0DCCB] bg-[#FFFBF7] px-3.5 text-sm text-[#162332] outline-none transition placeholder:text-[#162332]/30 focus:border-safar-orange focus:bg-white focus:ring-4 focus:ring-safar-orange'

type Status = 'idle' | 'sending' | 'sent' | 'error'

export function PartnerForm() {
  const { t } = useLanguage()
  const f = t.partners.form
  const [name, setName] = useState('')
  const [type, setType] = useState<'stay' | 'activity' | 'transport'>('stay')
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

  const cityNames = cities.map((row) => row.city)
  if (city && !cityNames.includes(city)) cityNames.unshift(city)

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
      <div className="flex h-full w-full flex-col overflow-hidden rounded-[26px] border-2 border-white bg-white/95 shadow-[0_20px_48px_rgba(195,120,70,0.12)] backdrop-blur-sm">
        <div className="relative overflow-hidden bg-[#162332] px-7 py-7 text-white sm:px-8 sm:py-8">
          <div
            className="pointer-events-none absolute -end-16 -top-20 h-56 w-56 rounded-full bg-safar-orange/35 blur-3xl"
            aria-hidden="true"
          />
          <ZelligePattern
            id="partner-success-zellige"
            className="pointer-events-none absolute inset-y-0 end-0 h-full w-1/2 text-white/[0.05] [mask-image:linear-gradient(to_left,black,transparent)] rtl:[mask-image:linear-gradient(to_right,black,transparent)]"
          />
          <MoroccanRosette className="pointer-events-none absolute -bottom-12 -end-10 h-44 w-44 opacity-40" />
          <h3 className="relative font-display text-[24px] font-bold leading-tight sm:text-[28px]">
            {f.successTitle}
          </h3>
        </div>
        <div className="flex flex-1 flex-col p-7 sm:p-8">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFEFE3] text-safar-orangeInk shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]">
            <Check className="h-6 w-6" strokeWidth={2.2} aria-hidden="true" />
          </span>
          <p className="mt-4 text-sm leading-[1.65] text-[#4D5968]">{f.successBody}</p>
          <button
            type="button"
            onClick={reset}
            className="mt-6 inline-flex h-11 items-center justify-center self-start rounded-full border border-[#F0DCCB] bg-[#FFFBF7] px-5 text-sm font-semibold text-[#162332] transition-colors hover:border-safar-orange hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-safar-orange focus-visible:ring-offset-2"
          >
            {f.another}
          </button>
        </div>
      </div>
    )
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="flex h-full w-full flex-col overflow-hidden rounded-[26px] border-2 border-white bg-white/95 shadow-[0_20px_48px_rgba(195,120,70,0.12)] backdrop-blur-sm"
    >
      <div className="relative flex items-start gap-4 overflow-hidden border-b border-[#F5E4D5] bg-[#FFFBF7] px-6 py-6 sm:px-8 sm:py-7">
        <MoroccanRosette className="pointer-events-none absolute -end-10 -top-12 h-40 w-40 opacity-70" />
        <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FFEFE3] text-safar-orangeInk shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]">
          <Store className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
        </span>
        <div className="relative">
          <h3 className="font-display text-[24px] font-bold leading-tight text-[#162332] sm:text-[28px]">
            {t.partners.formTitle}
          </h3>
          <p className="mt-2 text-sm leading-[1.6] text-[#4D5968]">{t.partners.formIntro}</p>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-6 sm:p-8">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className={FIELD_LABEL} htmlFor="partner-name">
              {f.name}
            </label>
            <input
              id="partner-name"
              className={FIELD_INPUT}
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="organization"
            />
          </div>

          <div className="sm:col-span-2">
            <label className={FIELD_LABEL} htmlFor="partner-type">
              {f.type}
            </label>
            <div className="relative">
              <select
                id="partner-type"
                className={`${FIELD_INPUT} appearance-none pe-9`}
                value={type}
                onChange={(event) => setType(event.target.value as 'stay' | 'activity' | 'transport')}
              >
                <option value="stay">{f.types.stay}</option>
                <option value="activity">{f.types.activity}</option>
                <option value="transport">{f.types.transport}</option>
              </select>
              <ChevronDown
                className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A08570]"
                aria-hidden="true"
              />
            </div>
          </div>

          <div>
            <label className={FIELD_LABEL} htmlFor="partner-city">
              {f.city}
            </label>
            {cities.length > 0 ? (
              <div className="relative">
                <select
                  id="partner-city"
                  className={`${FIELD_INPUT} appearance-none pe-9`}
                  value={city}
                  onChange={(event) => setCity(event.target.value)}
                >
                  <option value="">{f.cityPlaceholder}</option>
                  {cityNames.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A08570]"
                  aria-hidden="true"
                />
              </div>
            ) : (
              <input
                id="partner-city"
                className={FIELD_INPUT}
                value={city}
                onChange={(event) => setCity(event.target.value)}
                autoComplete="address-level2"
              />
            )}
          </div>

          <div>
            <label className={FIELD_LABEL} htmlFor="partner-phone">
              {f.phone}
            </label>
            <input
              id="partner-phone"
              type="tel"
              className={FIELD_INPUT}
              placeholder={f.phoneHint}
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              autoComplete="tel"
            />
          </div>

          <div className="sm:col-span-2">
            <label className={FIELD_LABEL} htmlFor="partner-email">
              {f.email}{' '}
              <span className="font-normal normal-case tracking-normal text-[#A08570]">· {f.emailHint}</span>
            </label>
            <input
              id="partner-email"
              type="email"
              className={FIELD_INPUT}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
            />
          </div>

          <div className="sm:col-span-2">
            <label className={FIELD_LABEL} htmlFor="partner-notes">
              {f.notes}
            </label>
            <textarea
              id="partner-notes"
              rows={3}
              className="w-full rounded-xl border border-[#F0DCCB] bg-[#FFFBF7] px-3.5 py-3 text-sm text-[#162332] outline-none transition placeholder:text-[#162332]/30 focus:border-safar-orange focus:bg-white focus:ring-4 focus:ring-safar-orange"
              placeholder={f.notesPlaceholder}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          </div>
        </div>

        {status === 'error' && (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-[#F5C6C6] bg-[#FDF0F0] px-4 py-3 text-xs font-medium text-[#B42318]"
          >
            {f.error}
          </p>
        )}

        <button
          type="submit"
          disabled={status === 'sending'}
          className="group mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-safar-orange px-6 text-sm font-semibold text-white shadow-md shadow-safar-orange transition-colors hover:bg-safar-orangeHover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-safar-orange focus-visible:ring-offset-2 disabled:opacity-70"
        >
          {status === 'sending' ? f.submitting : f.submit}
          <ArrowRight
            className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
            aria-hidden="true"
          />
        </button>
      </div>
    </form>
  )
}
