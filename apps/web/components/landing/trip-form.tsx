'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, ChevronDown, Compass } from 'lucide-react'
import type { CityRow } from './types'
import { useLanguage } from './language'

const FIELD_LABEL =
  'mb-2 block text-[12px] font-semibold uppercase tracking-[0.14em] text-safar-ink/60 rtl:tracking-normal'
const FIELD_INPUT =
  'h-12 w-full rounded-2xl border border-[#eadfd6] bg-[#fcfaf8] px-4 text-sm font-medium text-safar-ink outline-none transition placeholder:text-safar-ink/35 focus:border-safar-clay focus:bg-white focus:ring-4 focus:ring-safar-clay/10'

export function TripForm({ cities }: { cities: CityRow[] }) {
  const { t } = useLanguage()
  const router = useRouter()
  const f = t.hero.form
  const options = cities.length > 0 ? cities.map((row) => row.city) : ['Marrakech']

  const [city, setCity] = useState(options[0] ?? 'Marrakech')
  const [startDate, setStartDate] = useState('')
  const [nights, setNights] = useState('3')
  const [people, setPeople] = useState('2')
  const [budget, setBudget] = useState('900')
  const [minDate, setMinDate] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setMinDate(new Date().toISOString().slice(0, 10))
  }, [])

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const n = Number(nights)
    const p = Number(people)
    const b = Number(budget)

    if (!options.includes(city)) {
      setError(f.errors.city)
      return
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      setError(f.errors.date)
      return
    }
    if (!Number.isInteger(n) || n < 1 || n > 60) {
      setError(f.errors.nights)
      return
    }
    if (!Number.isInteger(p) || p < 1 || p > 20) {
      setError(f.errors.people)
      return
    }
    if (!Number.isFinite(b) || b < 10) {
      setError(f.errors.budget)
      return
    }

    setError(null)
    setBusy(true)
    const params = new URLSearchParams({
      city,
      start: startDate,
      nights: String(n),
      people: String(p),
      budget: String(Math.round(b)),
    })
    router.push(`/start?${params.toString()}`)
  }

  return (
    <form
      id="trip-form-form"
      onSubmit={submit}
      noValidate
      className="scroll-mt-28 overflow-hidden rounded-[2rem] border border-white bg-white/95 text-safar-ink shadow-[0_32px_70px_-34px_rgba(143,63,31,0.24)] backdrop-blur-md"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#f0e6dd] bg-gradient-to-r from-[#fdf8f3] to-white px-6 py-5 sm:px-8">
        <div className="flex items-center gap-3.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#fae6da] text-safar-clayDark">
            <Compass className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div>
            <p className="font-serif text-xl font-bold tracking-tight sm:text-2xl">{f.title}</p>
            <p className="text-xs text-safar-ink/60">{f.cityHint}</p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fae6da] px-3.5 py-1 text-[12px] font-semibold text-safar-clayDarkDark">
          <span className="h-1.5 w-1.5 rounded-full bg-safar-clay" aria-hidden="true" />
          {f.budgetHint}
        </span>
      </div>

      <div className="p-6 sm:p-8">
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-6 sm:gap-4">
          <div className="col-span-2 sm:col-span-3">
            <label className={FIELD_LABEL} htmlFor="trip-city">
              {f.city}
            </label>
            <div className="relative">
              <select
                id="trip-city"
                className={`${FIELD_INPUT} appearance-none pe-9`}
                value={city}
                onChange={(event) => setCity(event.target.value)}
              >
                {options.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-safar-ink/40"
                aria-hidden="true"
              />
            </div>
          </div>

          <div className="col-span-2 sm:col-span-3">
            <label className={FIELD_LABEL} htmlFor="trip-start">
              {f.start}
            </label>
            <input
              id="trip-start"
              type="date"
              className={FIELD_INPUT}
              min={minDate || undefined}
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
            />
          </div>

          <div className="col-span-1 sm:col-span-2">
            <label className={FIELD_LABEL} htmlFor="trip-nights">
              {f.nights}
            </label>
            <input
              id="trip-nights"
              type="number"
              inputMode="numeric"
              min={1}
              max={60}
              className={FIELD_INPUT}
              value={nights}
              onChange={(event) => setNights(event.target.value)}
            />
          </div>

          <div className="col-span-1 sm:col-span-2">
            <label className={FIELD_LABEL} htmlFor="trip-people">
              {f.people}
            </label>
            <input
              id="trip-people"
              type="number"
              inputMode="numeric"
              min={1}
              max={20}
              className={FIELD_INPUT}
              value={people}
              onChange={(event) => setPeople(event.target.value)}
            />
          </div>

          <div className="col-span-2 sm:col-span-2">
            <label className={FIELD_LABEL} htmlFor="trip-budget">
              {f.budget}
            </label>
            <input
              id="trip-budget"
              type="number"
              inputMode="decimal"
              min={10}
              step={10}
              className={FIELD_INPUT}
              value={budget}
              onChange={(event) => setBudget(event.target.value)}
            />
          </div>

          {error && (
            <p
              role="alert"
              className="col-span-2 rounded-xl border border-red-100 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700 sm:col-span-6"
            >
              {error}
            </p>
          )}

          <div className="col-span-2 mt-1 sm:col-span-6">
            <button
              type="submit"
              disabled={busy}
              className="group inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-safar-clay px-5 text-sm font-semibold text-white shadow-[0_16px_30px_-14px_rgba(180,85,45,0.9)] transition-colors hover:bg-safar-clayDark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-safar-clay focus-visible:ring-offset-2 disabled:opacity-70"
            >
              {f.submit}
              <ArrowRight
                className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
                aria-hidden="true"
              />
            </button>
          </div>
        </div>

        <div className="mt-4 space-y-1.5">
          <p className="text-[12px] leading-relaxed text-safar-ink/55">{f.footnote}</p>
          <p className="flex items-center gap-1.5 text-[12px] leading-relaxed text-safar-ink/45">
            <span className="h-1 w-1 shrink-0 rounded-full bg-safar-olive" aria-hidden="true" />
            {f.cityHint}
          </p>
        </div>
      </div>
    </form>
  )
}
