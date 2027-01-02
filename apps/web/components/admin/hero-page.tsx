'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  ImagePlus,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import type { AdminCityDto, HeroSlideDto } from '@safar/shared'
import { useDash } from '@/components/dash/i18n'
import { apiFetch, apiPath } from '@/lib/api'
import { compressImage } from '@/lib/photo'
import {
  HERO_CROP_DEFAULT,
  HERO_CROP_MIN,
  heroCropImageStyle,
  type CropValues,
} from '@/lib/hero-crop'
import { cn } from '@/lib/utils'
import { BTN_OUTLINE, BTN_TEAL, CARD, INPUT, LABEL , CLOSE_BTN } from './styles'
import { HeroCropPicker } from './hero-crop-picker'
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
  /** Saved row id, or null while the slide is still being created. */
  id: string | null
  /** Id used for the slide's media folder and for creating the row. */
  draftId: string
  title: string
  description: string
  backdropUrl: string
  /** The card's own photo; unused while the card is cropped from the backdrop. */
  cardUrl: string
  cardFromBackdrop: boolean
  /** The crop of the other source, so switching back and forth loses nothing. */
  otherCrop: CropValues
  linkUrl: string
  cardFocusX: number
  cardFocusY: number
  cardCropSize: number
  /** Linked city id, or '' when the slide is a custom slide. */
  cityId: string
  active: boolean
}

type ImageField = 'backdropUrl' | 'cardUrl'
const CENTERED: CropValues = { focusX: 50, focusY: 50, cropSize: HERO_CROP_DEFAULT }

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = (Math.random() * 16) | 0
    const value = char === 'x' ? random : (random & 0x3) | 0x8
    return value.toString(16)
  })
}

function makeEmptyDraft(): Draft {
  return {
    id: null,
    draftId: newId(),
    title: '',
    description: '',
    backdropUrl: '',
    cardUrl: '',
    cardFromBackdrop: true,
    otherCrop: CENTERED,
    linkUrl: '',
    cardFocusX: 50,
    cardFocusY: 50,
    cardCropSize: HERO_CROP_DEFAULT,
    cityId: '',
    active: true,
  }
}

/** Folder/file slug for a slide title: lowercase words separated by dashes. */
function slugifyTitle(value: string): string {
  const slug = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  return slug || 'slide'
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 50
  return Math.min(100, Math.max(0, Math.round(value)))
}

function clampCropSize(value: number | undefined): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return HERO_CROP_DEFAULT
  return Math.min(100, Math.max(HERO_CROP_MIN, Math.round(value)))
}

/** Largest sides kept for uploads; the browser re-encodes them as high-quality JPEG. */
const MAX_SIDE: Record<ImageField, number> = { backdropUrl: 2400, cardUrl: 2400 }
const JPEG_QUALITY: Record<ImageField, number> = { backdropUrl: 0.9, cardUrl: 0.94 }

export function AdminHeroPage() {
  const { t } = useDash()
  const [slides, setSlides] = useState<HeroSlideDto[]>([])
  const [cities, setCities] = useState<AdminCityDto[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<{ message: string; detail?: string } | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [draft, setDraft] = useState<Draft | null>(null)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState<ImageField | null>(null)
  const [draftError, setDraftError] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [rowBusyId, setRowBusyId] = useState<string | null>(null)

  const backdropInput = useRef<HTMLInputElement>(null)
  const cardInput = useRef<HTMLInputElement>(null)

  const load = useCallback(async (initial: boolean) => {
    if (initial) setLoading(true)
    else setBusy(true)
    try {
      const [rows, cityRows] = await Promise.all([
        apiFetch<HeroSlideDto[]>(apiPath('/admin/hero-slides')),
        apiFetch<AdminCityDto[]>(apiPath('/admin/cities')),
      ])
      setSlides(rows)
      setCities(Array.isArray(cityRows) ? cityRows : [])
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
    setDraft(makeEmptyDraft())
  }

  function openEdit(slide: HeroSlideDto) {
    setDraftError(null)
    setActionError(null)
    setNotice(null)
    setDraft({
      id: slide.id,
      draftId: slide.id,
      title: slide.title,
      description: slide.description,
      backdropUrl: slide.backdropUrl,
      cardUrl: slide.cardUrl === slide.backdropUrl ? '' : slide.cardUrl,
      cardFromBackdrop: slide.cardUrl === slide.backdropUrl,
      otherCrop: CENTERED,
      linkUrl: slide.linkUrl,
      cardFocusX: clampPercent(slide.cardFocusX ?? 50),
      cardFocusY: clampPercent(slide.cardFocusY ?? 50),
      cardCropSize: clampCropSize(slide.cardCropSize),
      cityId: slide.cityId ?? '',
      active: slide.active,
    })
  }

  function cityOptions(current: string): Array<{ id: string; name: string }> {
    const options = cities.map((city) => ({ id: city.id, name: city.name }))
    if (current && !options.some((option) => option.id === current)) {
      const currentSlide = slides.find((slide) => slide.cityId === current)
      options.push({ id: current, name: currentSlide?.cityName ?? current })
    }
    return options
  }

  function updateDraft<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => (current ? { ...current, [key]: value } : current))
    setDraftError(null)
  }

  function setCrop(values: CropValues) {
    setDraft((current) =>
      current
        ? {
            ...current,
            cardFocusX: clampPercent(values.focusX),
            cardFocusY: clampPercent(values.focusY),
            cardCropSize: clampCropSize(values.cropSize),
          }
        : current,
    )
    setDraftError(null)
  }

  /** The card shows its own photo, or a part of the backdrop. */
  function setCardSource(fromBackdrop: boolean) {
    setDraft((current) =>
      current && current.cardFromBackdrop !== fromBackdrop
        ? {
            ...current,
            cardFromBackdrop: fromBackdrop,
            otherCrop: { focusX: current.cardFocusX, focusY: current.cardFocusY, cropSize: current.cardCropSize },
            cardFocusX: current.otherCrop.focusX,
            cardFocusY: current.otherCrop.focusY,
            cardCropSize: current.otherCrop.cropSize,
          }
        : current,
    )
    setDraftError(null)
  }

  /** A new photo starts with a centred crop; the crop of the other source stays. */
  function setImage(field: ImageField, url: string) {
    setDraft((current) => {
      if (!current) return current
      const shown = current.cardFromBackdrop === (field === 'backdropUrl')
      return {
        ...current,
        [field]: url,
        ...(shown
          ? { cardFocusX: CENTERED.focusX, cardFocusY: CENTERED.focusY, cardCropSize: CENTERED.cropSize }
          : { otherCrop: CENTERED }),
      }
    })
    setDraftError(null)
  }

  async function handleFile(field: ImageField, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !draft) return
    setUploading(field)
    setDraftError(null)
    try {
      const dataUrl = await compressImage(file, MAX_SIDE[field], JPEG_QUALITY[field])
      // Uploads live in the slide's own folder: hero/<slug>-<slideId>/<slug>-<kind>.jpg
      const uploaded = await apiFetch<{ url: string }>(apiPath('/admin/media'), {
        method: 'POST',
        body: JSON.stringify({
          dataUrl,
          slideId: draft.draftId,
          slideSlug: slugifyTitle(draft.title),
          kind: field === 'backdropUrl' ? 'slider' : 'card',
        }),
      })
      setImage(field, uploaded.url)
    } catch (caught) {
      setDraftError(
        `${t('admin.hero.uploadFailed')} ${caught instanceof Error ? caught.message : ''}`.trim(),
      )
    } finally {
      setUploading(null)
    }
  }

  async function saveSlide() {
    if (!draft) return
    if (!draft.title.trim()) {
      setDraftError(t('admin.hero.titleRequired'))
      return
    }
    const cardUrl = (draft.cardFromBackdrop ? draft.backdropUrl : draft.cardUrl).trim()
    if (!draft.backdropUrl.trim() || !cardUrl) {
      setDraftError(t('admin.hero.imagesRequired'))
      return
    }
    setSaving(true)
    setDraftError(null)
    setActionError(null)
    try {
      const payload = {
        title: draft.title.trim(),
        description: draft.description.trim(),
        backdropUrl: draft.backdropUrl.trim(),
        cardUrl,
        linkUrl: draft.linkUrl.trim(),
        cardFocusX: draft.cardFocusX,
        cardFocusY: draft.cardFocusY,
        cardCropSize: draft.cardCropSize,
        cityId: draft.cityId || null,
        active: draft.active,
      }
      if (draft.id) {
        await apiFetch<HeroSlideDto>(apiPath(`/admin/hero-slides/${draft.id}`), {
          method: 'PATCH',
          body: JSON.stringify(payload),
        })
      } else {
        await apiFetch<HeroSlideDto>(apiPath('/admin/hero-slides'), {
          method: 'POST',
          body: JSON.stringify({ ...payload, id: draft.draftId }),
        })
      }
      setDraft(null)
      setNotice(t('admin.hero.saved'))
      await load(false)
    } catch (caught) {
      setDraftError(caught instanceof Error ? caught.message : t('admin.actionError'))
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(slide: HeroSlideDto) {
    setRowBusyId(slide.id)
    setActionError(null)
    setNotice(null)
    try {
      await apiFetch<HeroSlideDto>(apiPath(`/admin/hero-slides/${slide.id}`), {
        method: 'PATCH',
        body: JSON.stringify({ active: !slide.active }),
      })
      await load(false)
    } catch (caught) {
      setActionError({ message: t('admin.actionError'), detail: caught instanceof Error ? caught.message : undefined })
    } finally {
      setRowBusyId(null)
    }
  }

  async function move(index: number, direction: -1 | 1) {
    const target = index + direction
    if (target < 0 || target >= slides.length) return
    const next = [...slides]
    const [moved] = next.splice(index, 1)
    if (!moved) return
    next.splice(target, 0, moved)
    // Optimistic reorder; the API returns the saved order.
    setSlides(next)
    setActionError(null)
    setNotice(null)
    try {
      const rows = await apiFetch<HeroSlideDto[]>(apiPath('/admin/hero-slides/order'), {
        method: 'POST',
        body: JSON.stringify({ ids: next.map((slide) => slide.id) }),
      })
      setSlides(rows)
    } catch (caught) {
      setActionError({ message: t('admin.actionError'), detail: caught instanceof Error ? caught.message : undefined })
      await load(false)
    }
  }

  async function removeSlide(id: string) {
    setRowBusyId(id)
    setActionError(null)
    setNotice(null)
    try {
      await apiFetch(apiPath(`/admin/hero-slides/${id}`), { method: 'DELETE' })
      setConfirmId(null)
      setNotice(t('admin.hero.deleted'))
      await load(false)
    } catch (caught) {
      setActionError({ message: t('admin.actionError'), detail: caught instanceof Error ? caught.message : undefined })
    } finally {
      setRowBusyId(null)
    }
  }

  const addButton = (
    <button type="button" onClick={openNew} className={BTN_TEAL}>
      <Plus className="h-4 w-4" aria-hidden="true" />
      {t('admin.hero.add')}
    </button>
  )

  return (
    <div>
      <AdminPageHeader
        title={t('admin.hero.title')}
        subtitle={t('admin.hero.subtitle')}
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
              href="/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-sneat-teal hover:underline"
            >
              {t('admin.hero.openLanding')}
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
        ) : slides.length === 0 ? (
          <AdminEmpty
            title={t('admin.hero.emptyTitle')}
            body={t('admin.hero.emptyBody')}
            action={addButton}
          />
        ) : (
          <ul className="admin-feed divide-y divide-sneat-lineSoft">
            {slides.map((slide, index) => {
              const rowBusy = rowBusyId === slide.id
              return (
                <li key={slide.id} className="group flex flex-col gap-3 px-4 py-2.5 transition-colors duration-150 hover:bg-sneat-hover sm:flex-row sm:items-center sm:px-5">
                  {/* Card + backdrop previews */}
                  <div className="flex shrink-0 items-center gap-2">
                    <div className="relative h-14 w-10 overflow-hidden rounded bg-sneat-tint ring-1 ring-sneat-line transition-transform duration-300 group-hover:scale-105">
                      {slide.cardUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={slide.cardUrl}
                          alt=""
                          draggable={false}
                          className="select-none"
                          style={heroCropImageStyle(
                            slide.cardFocusX ?? 50,
                            slide.cardFocusY ?? 50,
                            slide.cardCropSize ?? HERO_CROP_DEFAULT,
                          )}
                        />
                      ) : null}
                    </div>
                    <div className="relative hidden h-14 w-[100px] overflow-hidden rounded bg-sneat-tint ring-1 ring-sneat-line transition-transform duration-300 group-hover:scale-105 md:block">
                      {slide.backdropUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={slide.backdropUrl} alt="" className="h-full w-full object-cover" />
                      ) : null}
                    </div>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-sneat-tint px-1.5 py-0.5 text-[11.5px] font-semibold text-sneat-faint">
                        {t('admin.hero.slide', { n: index + 1 })}
                      </span>
                      <p className="truncate text-sm font-medium text-sneat-ink">{slide.title}</p>
                      {slide.cityName ? (
                        <>
                          <span className="rounded-full bg-sneat-teal/10 px-2 py-0.5 text-xs font-medium text-sneat-teal">
                            {slide.cityName}
                          </span>
                          {slide.comingSoon ? (
                            <span className="rounded-full bg-sneat-gold/20 px-2 py-0.5 text-xs font-medium text-sneat-ink">
                              {t('admin.hero.comingSoonBadge')}
                            </span>
                          ) : null}
                        </>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => void toggleActive(slide)}
                        disabled={rowBusy}
                        title={t('admin.hero.activeHint')}
                        className={cn(
                          'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors disabled:opacity-60',
                          slide.active
                            ? 'bg-sneat-teal/15 text-sneat-teal hover:bg-sneat-teal/25'
                            : 'bg-sneat-tint text-sneat-muted hover:bg-sneat-hover hover:text-sneat-ink',
                        )}
                      >
                        {slide.active ? t('admin.hero.active') : t('admin.hero.inactive')}
                      </button>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-sneat-muted">
                      {slide.description || '—'}
                      <span className="text-sneat-faint"> · {slide.linkUrl || t('admin.hero.linkNone')}</span>
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1 transition-opacity duration-200 sm:opacity-60 sm:focus-within:opacity-100 sm:group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() => void move(index, -1)}
                      disabled={index === 0 || rowBusy}
                      aria-label={t('admin.hero.moveUp')}
                      title={t('admin.hero.moveUp')}
                      className={`${BTN_OUTLINE} h-8 w-8 px-0`}
                    >
                      <ArrowUp className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void move(index, 1)}
                      disabled={index === slides.length - 1 || rowBusy}
                      aria-label={t('admin.hero.moveDown')}
                      title={t('admin.hero.moveDown')}
                      className={`${BTN_OUTLINE} h-8 w-8 px-0`}
                    >
                      <ArrowDown className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button type="button" onClick={() => openEdit(slide)} className={`${BTN_OUTLINE} h-8`}>
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      {t('admin.hero.edit')}
                    </button>
                    {confirmId === slide.id ? (
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-sneat-red/40 bg-sneat-red/10 px-2 py-1">
                        <span className="hidden text-xs text-sneat-red sm:inline">
                          {t('admin.hero.confirmDelete')}
                        </span>
                        <button
                          type="button"
                          onClick={() => void removeSlide(slide.id)}
                          disabled={rowBusy}
                          className="inline-flex h-7 items-center rounded bg-sneat-red px-2.5 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                        >
                          {t('admin.hero.confirmYes')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmId(null)}
                          className="inline-flex h-7 items-center rounded px-2 text-xs font-medium text-sneat-muted hover:text-sneat-ink"
                        >
                          {t('admin.hero.cancel')}
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmId(slide.id)}
                        disabled={rowBusy}
                        className={`${BTN_OUTLINE} h-8 hover:border-sneat-red hover:bg-sneat-red/10 hover:text-sneat-red`}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {t('admin.hero.delete')}
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {/* ---------- Slide editor ---------- */}
      {draft ? (
        <AdminPortal><div
          className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-black/45 p-4 backdrop-blur-md [&>*]:my-auto admin-fade"
          role="presentation"
          onClick={() => !saving && setDraft(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="hero-slide-dialog-title"
            onClick={(event) => event.stopPropagation()}
            className={`${CARD} relative my-auto w-full max-w-6xl p-5 sm:p-6`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="hero-slide-dialog-title" className="text-lg font-medium text-sneat-ink">
                  {draft.id ? t('admin.hero.editTitle') : t('admin.hero.newTitle')}
                </h2>
                <p className="mt-0.5 text-sm text-sneat-muted">{t('admin.hero.subtitle')}</p>
              </div>
              <button
                type="button"
                onClick={() => !saving && setDraft(null)}
                aria-label={t('admin.hero.cancel')}
                className={CLOSE_BTN}
              >
                <X className="h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 grid gap-5 lg:grid-cols-3">
              <div className="space-y-4">
              <label className="block">
                <span className={LABEL}>{t('admin.hero.fieldTitle')}</span>
                <input
                  className={INPUT}
                  value={draft.title}
                  maxLength={120}
                  onChange={(event) => updateDraft('title', event.target.value)}
                  placeholder="Marrakech"
                />
                <span className="mt-1 block text-xs text-sneat-faint">{t('admin.hero.fieldTitleHint')}</span>
              </label>

              <label className="block">
                <span className={LABEL}>{t('admin.hero.fieldDescription')}</span>
                <input
                  className={INPUT}
                  value={draft.description}
                  maxLength={240}
                  onChange={(event) => updateDraft('description', event.target.value)}
                  placeholder="The Red City"
                />
                <span className="mt-1 block text-xs text-sneat-faint">{t('admin.hero.fieldDescriptionHint')}</span>
              </label>

              <label className="block">
                <span className={LABEL}>{t('admin.hero.fieldCity')}</span>
                <select
                  id="hero-city"
                  className={INPUT}
                  value={draft.cityId}
                  onChange={(event) =>
                    updateDraft('cityId', event.target.value)
                  }
                >
                  <option value="">{t('admin.hero.cityNone')}</option>
                  {cityOptions(draft.cityId).map((city) => (
                    <option key={city.id} value={city.id}>
                      {city.name}
                    </option>
                  ))}
                </select>
                <span className="mt-1 block text-xs text-sneat-faint">{t('admin.hero.fieldCityHint')}</span>
              </label>

              <label className="block">
                <span className={LABEL}>{t('admin.hero.fieldLink')}</span>
                <input
                  className={INPUT}
                  value={draft.linkUrl}
                  maxLength={500}
                  onChange={(event) => updateDraft('linkUrl', event.target.value)}
                  placeholder="/start"
                />
                <span className="mt-1 block text-xs text-sneat-faint">{t('admin.hero.fieldLinkHint')}</span>
              </label>

              <label className="flex items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={draft.active}
                  onChange={(event) => updateDraft('active', event.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-sneat-teal"
                />
                <span>
                  <span className="block text-sm font-medium text-sneat-ink">{t('admin.hero.active')}</span>
                  <span className="block text-xs text-sneat-faint">{t('admin.hero.activeHint')}</span>
                </span>
              </label>
              </div>
              {/* Backdrop image */}
              <div className="block">
                <span className={LABEL}>{t('admin.hero.fieldBackdrop')}</span>
                <button
                  type="button"
                  onClick={() => backdropInput.current?.click()}
                  disabled={uploading !== null || saving}
                  aria-label={`${t('admin.hero.fieldBackdrop')}: ${draft.backdropUrl ? t('admin.hero.replace') : t('admin.hero.upload')}`}
                  className="group/pick relative block aspect-video w-full overflow-hidden rounded-md border border-sneat-line bg-sneat-bg transition-colors hover:border-sneat-teal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sneat-teal/50"
                >
                  {draft.backdropUrl ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={draft.backdropUrl} alt="" className="h-full w-full object-cover" />
                      <span className="absolute bottom-2 end-2 inline-flex items-center gap-1.5 rounded-md bg-black/60 px-2.5 py-1.5 text-xs font-medium text-white transition-colors group-hover/pick:bg-sneat-teal">
                        <ImagePlus className="h-4 w-4" aria-hidden="true" />
                        {uploading === 'backdropUrl' ? t('admin.hero.uploading') : t('admin.hero.replace')}
                      </span>
                    </>
                  ) : (
                    <span className="flex h-full w-full flex-col items-center justify-center gap-2 text-sm font-medium text-sneat-faint transition-colors group-hover/pick:text-sneat-teal">
                      <ImagePlus className="h-7 w-7" aria-hidden="true" />
                      {uploading === 'backdropUrl' ? t('admin.hero.uploading') : t('admin.hero.tapToUpload')}
                    </span>
                  )}
                </button>
                <div className="mt-2">
                  <input
                    ref={backdropInput}
                    id="hero-backdrop-file"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    className="hidden"
                    onChange={(event) => void handleFile('backdropUrl', event)}
                  />
                  <span className="text-xs text-sneat-faint">{t('admin.hero.orUrl')}</span>
                </div>
                <input
                  className={`${INPUT} mt-2`}
                  value={draft.backdropUrl}
                  onChange={(event) => setImage('backdropUrl', event.target.value)}
                  placeholder="/media/hero/backdrop.jpg"
                  aria-label={t('admin.hero.fieldBackdrop')}
                />
                <span className="mt-1 block text-xs text-sneat-faint">{t('admin.hero.fieldBackdropHint')}</span>
              </div>

              {/* Card image + square crop picker */}
              <div className="block">
                <span className={LABEL}>{t('admin.hero.fieldCard')}</span>
                <div className="grid grid-cols-2 gap-1 rounded-md bg-sneat-tint p-1" role="group" aria-label={t('admin.hero.fieldCard')}>
                  {([true, false] as const).map((fromBackdrop) => (
                    <button
                      key={String(fromBackdrop)}
                      type="button"
                      aria-pressed={draft.cardFromBackdrop === fromBackdrop}
                      onClick={() => setCardSource(fromBackdrop)}
                      disabled={uploading !== null || saving}
                      className={cn(
                        'min-h-9 rounded px-2 py-1.5 text-xs font-medium transition-colors disabled:opacity-60',
                        draft.cardFromBackdrop === fromBackdrop ? 'bg-sneat-card text-sneat-teal shadow-sm' : 'text-sneat-muted hover:text-sneat-ink',
                      )}
                    >
                      {t(fromBackdrop ? 'admin.hero.cardFromBackdrop' : 'admin.hero.cardOwn')}
                    </button>
                  ))}
                </div>
                <HeroCropPicker
                  key={draft.cardFromBackdrop ? 'backdrop' : 'own'}
                  imageUrl={draft.cardFromBackdrop ? draft.backdropUrl : draft.cardUrl}
                  onPick={() => (draft.cardFromBackdrop ? backdropInput : cardInput).current?.click()}
                  busy={uploading !== null || saving}
                  focusX={draft.cardFocusX}
                  focusY={draft.cardFocusY}
                  cropSize={draft.cardCropSize}
                  onChange={setCrop}
                />
                <input
                  ref={cardInput}
                  id="hero-card-file"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  className="hidden"
                  onChange={(event) => void handleFile('cardUrl', event)}
                />
                {!draft.cardFromBackdrop ? (
                  <>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => cardInput.current?.click()}
                        disabled={uploading !== null || saving}
                        className={BTN_OUTLINE}
                      >
                        {uploading === 'cardUrl'
                          ? t('admin.hero.uploading')
                          : draft.cardUrl
                            ? t('admin.hero.replace')
                            : t('admin.hero.upload')}
                      </button>
                      <span className="text-xs text-sneat-faint">{t('admin.hero.orUrl')}</span>
                    </div>
                    <input
                      className={`${INPUT} mt-2`}
                      value={draft.cardUrl}
                      onChange={(event) => setImage('cardUrl', event.target.value)}
                      placeholder="/media/hero/card.jpg"
                      aria-label={t('admin.hero.fieldCard')}
                    />
                  </>
                ) : null}
                <span className="mt-1 block text-xs text-sneat-faint">{t('admin.hero.fieldCardHint')}</span>
              </div>

            </div>

            {draftError ? <AdminError message={draftError} className="mt-4" /> : null}

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDraft(null)}
                disabled={saving}
                className={BTN_OUTLINE}
              >
                {t('admin.hero.cancel')}
              </button>
              <button
                type="button"
                onClick={() => void saveSlide()}
                disabled={saving || uploading !== null}
                className={BTN_TEAL}
              >
                {saving ? t('admin.hero.saving') : t('admin.hero.save')}
              </button>
            </div>
          </div>
        </div></AdminPortal>
      ) : null}
    </div>
  )
}
