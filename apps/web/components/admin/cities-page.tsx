'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { ExternalLink, Pencil, Plus, Star, Trash2, X } from 'lucide-react'
import type { AdminCategoryDto, AdminCityDto } from '@safar/shared'
import { useDash } from '@/components/dash/i18n'
import { apiFetch, apiPath } from '@/lib/api'
import { cn } from '@/lib/utils'
import { BTN_OUTLINE, BTN_TEAL, CARD, INPUT, LABEL , CLOSE_BTN } from './styles'
import {
  AdminEmpty,
  AdminError,
  AdminNotice,
  AdminPageHeader,
  AdminRefreshButton,
  AdminSkeleton,
  AdminPortal,
} from './ui'

type Draft = {
  /** Saved row id, or null while the city is still being created. */
  id: string | null
  name: string
  slug: string
  tagline: string
  category: string
  image: string
  focus: string
  rating: string
  reviews: string
  lat: string
  lon: string
  description: string
  active: boolean
  comingSoon: boolean
}

function makeEmptyDraft(): Draft {
  return {
    id: null,
    name: '',
    slug: '',
    tagline: '',
    category: 'cities',
    image: '',
    focus: '50% 50%',
    rating: '4.5',
    reviews: '',
    lat: '',
    lon: '',
    description: '',
    active: true,
    comingSoon: false,
  }
}

function draftFrom(city: AdminCityDto): Draft {
  return {
    id: city.id,
    name: city.name,
    slug: city.slug,
    tagline: city.tagline,
    category: city.category,
    image: city.image,
    focus: city.focus,
    rating: String(city.rating),
    reviews: city.reviews,
    lat: city.lat ? String(city.lat) : '',
    lon: city.lon ? String(city.lon) : '',
    description: city.description,
    active: city.active,
    comingSoon: city.comingSoon,
  }
}

/** /admin/cities — destinations managed here feed the landing pages and the partner city pickers. */
export function AdminCitiesPage() {
  const { t } = useDash()
  const [cities, setCities] = useState<AdminCityDto[]>([])
  const [categories, setCategories] = useState<AdminCategoryDto[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<{ message: string; detail?: string } | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [draft, setDraft] = useState<Draft | null>(null)
  const [saving, setSaving] = useState(false)
  const [draftError, setDraftError] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [rowBusyId, setRowBusyId] = useState<string | null>(null)

  const load = useCallback(async (initial: boolean) => {
    if (initial) setLoading(true)
    else setBusy(true)
    try {
      const [rows, categoryRows] = await Promise.all([
        apiFetch<AdminCityDto[]>(apiPath('/admin/cities')),
        apiFetch<AdminCategoryDto[]>(apiPath('/admin/categories')),
      ])
      setCities(rows)
      setCategories(Array.isArray(categoryRows) ? categoryRows : [])
      setError(null)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '')
    } finally {
      setLoading(false)
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    void load(true)
  }, [load])

  useEffect(() => {
    if (!draft) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) setDraft(null)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [draft, saving])

  function openNew() {
    setDraftError(null)
    setActionError(null)
    setNotice(null)
    setDraft({ ...makeEmptyDraft(), category: categories[0]?.slug ?? 'cities' })
  }

  function categoryLabel(slug: string): string {
    return categories.find((category) => category.slug === slug)?.name ?? slug
  }

  function categoryOptions(current: string): Array<{ slug: string; name: string }> {
    const options = categories.map((category) => ({ slug: category.slug, name: category.name }))
    if (current && !options.some((option) => option.slug === current)) {
      options.push({ slug: current, name: current })
    }
    return options
  }

  function openEdit(city: AdminCityDto) {
    setDraftError(null)
    setActionError(null)
    setNotice(null)
    setDraft(draftFrom(city))
  }

  function updateDraft<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => (current ? { ...current, [key]: value } : current))
    setDraftError(null)
  }

  async function saveCity() {
    if (!draft) return
    if (draft.name.trim().length < 2) {
      setDraftError(t('admin.cities.nameRequired'))
      return
    }
    const rating = draft.rating.trim() === '' ? 0 : Number(draft.rating)
    if (!Number.isFinite(rating) || rating < 0 || rating > 5) {
      setDraftError(t('admin.cities.badRating'))
      return
    }
    const lat = draft.lat.trim() === '' ? 0 : Number(draft.lat)
    const lon = draft.lon.trim() === '' ? 0 : Number(draft.lon)
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
      setDraftError(t('admin.cities.badCoords'))
      return
    }

    setSaving(true)
    setDraftError(null)
    setActionError(null)
    try {
      const payload = {
        name: draft.name.trim(),
        slug: draft.slug.trim() || undefined,
        tagline: draft.tagline.trim(),
        category: draft.category,
        image: draft.image.trim(),
        focus: draft.focus.trim() || '50% 50%',
        rating,
        reviews: draft.reviews.trim(),
        lat,
        lon,
        description: draft.description.trim(),
        active: draft.active,
        comingSoon: draft.comingSoon,
      }
      if (draft.id) {
        await apiFetch<AdminCityDto>(apiPath(`/admin/cities/${draft.id}`), {
          method: 'PATCH',
          body: JSON.stringify(payload),
        })
      } else {
        await apiFetch<AdminCityDto>(apiPath('/admin/cities'), {
          method: 'POST',
          body: JSON.stringify(payload),
        })
      }
      setDraft(null)
      setNotice(t('admin.cities.saved'))
      await load(false)
    } catch (caught) {
      setDraftError(caught instanceof Error ? caught.message : t('admin.actionError'))
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(city: AdminCityDto) {
    setRowBusyId(city.id)
    setActionError(null)
    setNotice(null)
    try {
      await apiFetch<AdminCityDto>(apiPath(`/admin/cities/${city.id}`), {
        method: 'PATCH',
        body: JSON.stringify({ active: !city.active }),
      })
      await load(false)
    } catch (caught) {
      setActionError({ message: t('admin.actionError'), detail: caught instanceof Error ? caught.message : undefined })
    } finally {
      setRowBusyId(null)
    }
  }

  async function toggleComingSoon(city: AdminCityDto) {
    setRowBusyId(city.id)
    setActionError(null)
    setNotice(null)
    try {
      await apiFetch<AdminCityDto>(apiPath(`/admin/cities/${city.id}`), {
        method: 'PATCH',
        body: JSON.stringify({ comingSoon: !city.comingSoon }),
      })
      await load(false)
    } catch (caught) {
      setActionError({ message: t('admin.actionError'), detail: caught instanceof Error ? caught.message : undefined })
    } finally {
      setRowBusyId(null)
    }
  }

  async function removeCity(id: string) {
    setRowBusyId(id)
    setActionError(null)
    setNotice(null)
    try {
      await apiFetch(apiPath(`/admin/cities/${id}`), { method: 'DELETE' })
      setConfirmId(null)
      setNotice(t('admin.cities.deleted'))
      await load(false)
    } catch (caught) {
      setConfirmId(null)
      setActionError({ message: t('admin.actionError'), detail: caught instanceof Error ? caught.message : undefined })
    } finally {
      setRowBusyId(null)
    }
  }

  const addButton = (
    <button type="button" onClick={openNew} className={BTN_TEAL}>
      <Plus className="h-4 w-4" aria-hidden="true" />
      {t('admin.cities.add')}
    </button>
  )

  return (
    <div>
      <AdminPageHeader
        title={t('admin.cities.title')}
        subtitle={t('admin.cities.subtitle')}
        action={
          <div className="flex items-center gap-2">
            <AdminRefreshButton busy={busy} onClick={() => void load(false)} />
            {addButton}
          </div>
        }
      />

      {error !== null && <AdminError message={t('admin.loadError')} detail={error || undefined} className="mb-5" />}
      {actionError ? <AdminError message={actionError.message} detail={actionError.detail} className="mb-5" /> : null}
      {notice ? (
        <AdminNotice className="mb-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{notice}</span>
            <Link
              href="/start"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-sneat-teal hover:underline"
            >
              {t('admin.cities.openStart')}
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </AdminNotice>
      ) : null}

      <section className={`${CARD} overflow-hidden`}>
        {loading ? (
          <div className="p-5 sm:p-6">
            <AdminSkeleton rows={4} />
          </div>
        ) : cities.length === 0 ? (
          <AdminEmpty title={t('admin.cities.emptyTitle')} body={t('admin.cities.emptyBody')} action={addButton} />
        ) : (
          <ul className="admin-feed divide-y divide-sneat-lineSoft">
            {cities.map((city) => {
              const rowBusy = rowBusyId === city.id
              return (
                <li key={city.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
                  {/* Photo preview */}
                  <div className="relative h-[84px] w-[124px] shrink-0 overflow-hidden rounded-md bg-sneat-tint ring-1 ring-sneat-line">
                    {city.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={city.image}
                        alt=""
                        className="h-full w-full object-cover"
                        style={{ objectPosition: city.focus || '50% 50%' }}
                      />
                    ) : null}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-medium text-sneat-ink">{city.name}</p>
                      <span className="rounded bg-sneat-tint px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-sneat-faint">
                        {categoryLabel(city.category)}
                      </span>
                      <button
                        type="button"
                        onClick={() => void toggleActive(city)}
                        disabled={rowBusy}
                        title={t('admin.cities.activeHint')}
                        className={cn(
                          'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors disabled:opacity-60',
                          city.active
                            ? 'bg-sneat-teal/15 text-sneat-teal hover:bg-sneat-teal/25'
                            : 'bg-sneat-tint text-sneat-muted hover:bg-sneat-hover hover:text-sneat-ink',
                        )}
                      >
                        {city.active ? t('admin.cities.active') : t('admin.cities.inactive')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleComingSoon(city)}
                        disabled={rowBusy}
                        title={t('admin.cities.comingSoonHint')}
                        aria-pressed={city.comingSoon}
                        className={cn(
                          'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors disabled:opacity-60',
                          city.comingSoon
                            ? 'bg-sneat-gold/20 text-sneat-ink hover:bg-sneat-gold/30'
                            : 'bg-sneat-tint text-sneat-muted hover:bg-sneat-hover hover:text-sneat-ink',
                        )}
                      >
                        {city.comingSoon ? t('admin.cities.comingSoonOn') : t('admin.cities.comingSoonOff')}
                      </button>
                    </div>
                    <p className="mt-1 truncate text-sm text-sneat-muted">
                      {city.tagline || '—'}
                      <span className="ms-2 font-mono text-xs text-sneat-faint">/{city.slug}</span>
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-sneat-faint">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Star className="h-3 w-3 fill-sneat-gold text-sneat-gold" aria-hidden="true" />
                        {city.rating.toFixed(1)}
                        {city.reviews ? ` · ${city.reviews}` : ''}
                      </span>
                      <span>
                        {t('admin.cities.colPartners')}: <span className="tabular-nums text-sneat-muted">{city.partnersCount}</span>
                      </span>
                      <span>
                        {t('admin.cities.colServices')}: <span className="tabular-nums text-sneat-muted">{city.servicesCount}</span>
                      </span>
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <button type="button" onClick={() => openEdit(city)} className={BTN_OUTLINE}>
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      {t('admin.cities.edit')}
                    </button>
                    {confirmId === city.id ? (
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-sneat-red/40 bg-sneat-red/10 px-2 py-1">
                        <span className="hidden text-xs text-sneat-red sm:inline">{t('admin.cities.confirmDelete')}</span>
                        <button
                          type="button"
                          onClick={() => void removeCity(city.id)}
                          disabled={rowBusy}
                          className="inline-flex h-7 items-center rounded bg-sneat-red px-2.5 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                        >
                          {t('admin.cities.confirmYes')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmId(null)}
                          className="inline-flex h-7 items-center rounded px-2 text-xs font-medium text-sneat-muted hover:text-sneat-ink"
                        >
                          {t('admin.cities.cancel')}
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmId(city.id)}
                        disabled={rowBusy}
                        className={`${BTN_OUTLINE} hover:border-sneat-red hover:text-sneat-red`}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {t('admin.cities.delete')}
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {/* ---------- City editor ---------- */}
      {draft ? (
        <AdminPortal><div
          className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-black/45 p-4 backdrop-blur-md [&>*]:my-auto admin-fade"
          role="presentation"
          onClick={() => !saving && setDraft(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="city-dialog-title"
            onClick={(event) => event.stopPropagation()}
            className={`${CARD} relative my-auto w-full max-w-3xl p-5 sm:p-6`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="city-dialog-title" className="text-lg font-medium text-sneat-ink">
                  {draft.id ? t('admin.cities.editTitle') : t('admin.cities.newTitle')}
                </h2>
                <p className="mt-0.5 text-sm text-sneat-muted">{t('admin.cities.subtitle')}</p>
              </div>
              <button
                type="button"
                onClick={() => !saving && setDraft(null)}
                aria-label={t('admin.cities.cancel')}
                className={CLOSE_BTN}
              >
                <X className="h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
              </button>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className={LABEL}>{t('admin.cities.fieldName')}</span>
                <input
                  id="city-name"
                  className={INPUT}
                  value={draft.name}
                  maxLength={120}
                  onChange={(event) => updateDraft('name', event.target.value)}
                  placeholder="Marrakech"
                />
                <span className="mt-1 block text-xs text-sneat-faint">{t('admin.cities.fieldNameHint')}</span>
              </label>

              <label className="block">
                <span className={LABEL}>{t('admin.cities.fieldSlug')}</span>
                <input
                  id="city-slug"
                  className={INPUT}
                  value={draft.slug}
                  maxLength={120}
                  dir="ltr"
                  onChange={(event) => updateDraft('slug', event.target.value)}
                  placeholder="marrakech"
                />
                <span className="mt-1 block text-xs text-sneat-faint">{t('admin.cities.fieldSlugHint')}</span>
              </label>

              <label className="block">
                <span className={LABEL}>{t('admin.cities.fieldTagline')}</span>
                <input
                  id="city-tagline"
                  className={INPUT}
                  value={draft.tagline}
                  maxLength={160}
                  onChange={(event) => updateDraft('tagline', event.target.value)}
                  placeholder="The Red City"
                />
                <span className="mt-1 block text-xs text-sneat-faint">{t('admin.cities.fieldTaglineHint')}</span>
              </label>

              <label className="block">
                <span className={LABEL}>{t('admin.cities.fieldCategory')}</span>
                <select
                  id="city-category"
                  className={INPUT}
                  value={draft.category}
                  onChange={(event) => updateDraft('category', event.target.value)}
                >
                  {categoryOptions(draft.category).map((category) => (
                    <option key={category.slug} value={category.slug}>
                      {category.name}
                    </option>
                  ))}
                </select>
                <span className="mt-1 block text-xs text-sneat-faint">
                  <Link href="/admin/categories" className="text-sneat-teal hover:underline">
                    {t('admin.nav.categories')}
                  </Link>
                </span>
              </label>

              <label className="block sm:col-span-2">
                <span className={LABEL}>{t('admin.cities.fieldImage')}</span>
                <input
                  id="city-image"
                  className={INPUT}
                  value={draft.image}
                  maxLength={500}
                  dir="ltr"
                  onChange={(event) => updateDraft('image', event.target.value)}
                  placeholder="/media/destinations/marrakech.jpg"
                />
                <span className="mt-1 block text-xs text-sneat-faint">{t('admin.cities.fieldImageHint')}</span>
              </label>

              <label className="block">
                <span className={LABEL}>{t('admin.cities.fieldFocus')}</span>
                <input
                  id="city-focus"
                  className={INPUT}
                  value={draft.focus}
                  maxLength={40}
                  dir="ltr"
                  onChange={(event) => updateDraft('focus', event.target.value)}
                  placeholder="50% 38%"
                />
                <span className="mt-1 block text-xs text-sneat-faint">{t('admin.cities.fieldFocusHint')}</span>
              </label>

              <div className="grid grid-cols-2 gap-4">
                <label className="block">
                  <span className={LABEL}>{t('admin.cities.fieldRating')}</span>
                  <input
                    id="city-rating"
                    type="number"
                    min="0"
                    max="5"
                    step="0.1"
                    inputMode="decimal"
                    className={INPUT}
                    value={draft.rating}
                    onChange={(event) => updateDraft('rating', event.target.value)}
                  />
                  <span className="mt-1 block text-xs text-sneat-faint">{t('admin.cities.fieldRatingHint')}</span>
                </label>
                <label className="block">
                  <span className={LABEL}>{t('admin.cities.fieldReviews')}</span>
                  <input
                    id="city-reviews"
                    className={INPUT}
                    value={draft.reviews}
                    maxLength={40}
                    onChange={(event) => updateDraft('reviews', event.target.value)}
                    placeholder="2.5k"
                  />
                  <span className="mt-1 block text-xs text-sneat-faint">{t('admin.cities.fieldReviewsHint')}</span>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <label className="block">
                  <span className={LABEL}>{t('admin.cities.fieldLat')}</span>
                  <input
                    id="city-lat"
                    type="number"
                    step="any"
                    inputMode="decimal"
                    className={INPUT}
                    value={draft.lat}
                    dir="ltr"
                    onChange={(event) => updateDraft('lat', event.target.value)}
                    placeholder="31.6295"
                  />
                </label>
                <label className="block">
                  <span className={LABEL}>{t('admin.cities.fieldLon')}</span>
                  <input
                    id="city-lon"
                    type="number"
                    step="any"
                    inputMode="decimal"
                    className={INPUT}
                    value={draft.lon}
                    dir="ltr"
                    onChange={(event) => updateDraft('lon', event.target.value)}
                    placeholder="-7.9811"
                  />
                </label>
                <span className="col-span-2 -mt-2 block text-xs text-sneat-faint">{t('admin.cities.fieldCoordsHint')}</span>
              </div>

              <label className="block sm:col-span-2">
                <span className={LABEL}>{t('admin.cities.fieldDescription')}</span>
                <textarea
                  id="city-description"
                  rows={4}
                  className={`${INPUT} h-auto py-2.5`}
                  value={draft.description}
                  maxLength={4000}
                  onChange={(event) => updateDraft('description', event.target.value)}
                />
                <span className="mt-1 block text-xs text-sneat-faint">{t('admin.cities.fieldDescriptionHint')}</span>
              </label>

              <label className="flex items-start gap-2.5 sm:col-span-2">
                <input
                  id="city-active"
                  type="checkbox"
                  checked={draft.active}
                  onChange={(event) => updateDraft('active', event.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-sneat-teal"
                />
                <span>
                  <span className="block text-sm font-medium text-sneat-ink">{t('admin.cities.active')}</span>
                  <span className="block text-xs text-sneat-faint">{t('admin.cities.activeHint')}</span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 sm:col-span-2">
                <input
                  id="city-coming-soon"
                  type="checkbox"
                  checked={draft.comingSoon}
                  onChange={(event) => updateDraft('comingSoon', event.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-sneat-teal"
                />
                <span>
                  <span className="block text-sm font-medium text-sneat-ink">{t('admin.cities.fieldComingSoon')}</span>
                  <span className="block text-xs text-sneat-faint">{t('admin.cities.fieldComingSoonHint')}</span>
                </span>
              </label>
            </div>

            {draftError ? <AdminError message={draftError} className="mt-4" /> : null}

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <button type="button" onClick={() => setDraft(null)} disabled={saving} className={BTN_OUTLINE}>
                {t('admin.cities.cancel')}
              </button>
              <button type="button" onClick={() => void saveCity()} disabled={saving} className={BTN_TEAL}>
                {saving ? t('admin.cities.saving') : t('admin.cities.save')}
              </button>
            </div>
          </div>
        </div></AdminPortal>
      ) : null}
    </div>
  )
}
