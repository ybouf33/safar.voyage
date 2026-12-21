'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import {
  Building2,
  Compass,
  ExternalLink,
  Landmark,
  Mountain,
  MountainSnow,
  Pencil,
  Plus,
  Sun,
  Trash2,
  Umbrella,
  Waves,
  X,
  type LucideIcon,
} from 'lucide-react'
import { CATEGORY_ICONS, type AdminCategoryDto, type CategoryIcon } from '@safar/shared'
import type { DashKey } from '@/components/dash/dict'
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

export const CATEGORY_ICON_GLYPH: Record<CategoryIcon, LucideIcon> = {
  compass: Compass,
  building: Building2,
  mountain: Mountain,
  'mountain-snow': MountainSnow,
  waves: Waves,
  sun: Sun,
  landmark: Landmark,
  umbrella: Umbrella,
}

type Draft = {
  id: string | null
  name: string
  slug: string
  icon: CategoryIcon
  sortOrder: string
  active: boolean
}

function makeEmptyDraft(): Draft {
  return {
    id: null,
    name: '',
    slug: '',
    icon: 'compass',
    sortOrder: '0',
    active: true,
  }
}

function draftFrom(category: AdminCategoryDto): Draft {
  return {
    id: category.id,
    name: category.name,
    slug: category.slug,
    icon: category.icon,
    sortOrder: String(category.sortOrder),
    active: category.active,
  }
}

/** /admin/categories — groups used to classify cities and filter the /start explorer. */
export function AdminCategoriesPage() {
  const { t } = useDash()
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
      const rows = await apiFetch<AdminCategoryDto[]>(apiPath('/admin/categories'))
      setCategories(rows)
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

  function openEdit(category: AdminCategoryDto) {
    setDraftError(null)
    setActionError(null)
    setNotice(null)
    setDraft(draftFrom(category))
  }

  function updateDraft<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => (current ? { ...current, [key]: value } : current))
    setDraftError(null)
  }

  async function saveCategory() {
    if (!draft) return
    if (draft.name.trim().length < 2) {
      setDraftError(t('admin.categories.nameRequired'))
      return
    }
    const sortOrder = draft.sortOrder.trim() === '' ? 0 : Number(draft.sortOrder)
    const sort = Number.isFinite(sortOrder) ? Math.min(999, Math.max(0, Math.round(sortOrder))) : 0

    setSaving(true)
    setDraftError(null)
    setActionError(null)
    try {
      const payload = {
        name: draft.name.trim(),
        slug: draft.slug.trim() || undefined,
        icon: draft.icon,
        sortOrder: sort,
        active: draft.active,
      }
      if (draft.id) {
        await apiFetch<AdminCategoryDto>(apiPath(`/admin/categories/${draft.id}`), {
          method: 'PATCH',
          body: JSON.stringify(payload),
        })
      } else {
        await apiFetch<AdminCategoryDto>(apiPath('/admin/categories'), {
          method: 'POST',
          body: JSON.stringify(payload),
        })
      }
      setDraft(null)
      setNotice(t('admin.categories.saved'))
      await load(false)
    } catch (caught) {
      setDraftError(caught instanceof Error ? caught.message : t('admin.actionError'))
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(category: AdminCategoryDto) {
    setRowBusyId(category.id)
    setActionError(null)
    setNotice(null)
    try {
      await apiFetch<AdminCategoryDto>(apiPath(`/admin/categories/${category.id}`), {
        method: 'PATCH',
        body: JSON.stringify({ active: !category.active }),
      })
      await load(false)
    } catch (caught) {
      setActionError({ message: t('admin.actionError'), detail: caught instanceof Error ? caught.message : undefined })
    } finally {
      setRowBusyId(null)
    }
  }

  async function removeCategory(id: string) {
    setRowBusyId(id)
    setActionError(null)
    setNotice(null)
    try {
      await apiFetch(apiPath(`/admin/categories/${id}`), { method: 'DELETE' })
      setConfirmId(null)
      setNotice(t('admin.categories.deleted'))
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
      {t('admin.categories.add')}
    </button>
  )

  const DraftGlyph = draft ? CATEGORY_ICON_GLYPH[draft.icon] : null

  return (
    <div>
      <AdminPageHeader
        title={t('admin.categories.title')}
        subtitle={t('admin.categories.subtitle')}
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
        ) : categories.length === 0 ? (
          <AdminEmpty title={t('admin.categories.emptyTitle')} body={t('admin.categories.emptyBody')} action={addButton} />
        ) : (
          <ul className="admin-feed divide-y divide-sneat-lineSoft">
            {categories.map((category) => {
              const rowBusy = rowBusyId === category.id
              const Glyph = CATEGORY_ICON_GLYPH[category.icon] ?? Compass
              return (
                <li key={category.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-sneat-tint text-sneat-teal ring-1 ring-sneat-line">
                    <Glyph className="h-5 w-5" aria-hidden="true" />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-medium text-sneat-ink">{category.name}</p>
                      <span className="rounded bg-sneat-tint px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-sneat-faint">
                        {category.slug}
                      </span>
                      <button
                        type="button"
                        onClick={() => void toggleActive(category)}
                        disabled={rowBusy}
                        title={t('admin.categories.activeHint')}
                        className={cn(
                          'inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors disabled:opacity-60',
                          category.active
                            ? 'bg-sneat-teal/15 text-sneat-teal hover:bg-sneat-teal/25'
                            : 'bg-sneat-tint text-sneat-muted hover:bg-sneat-hover hover:text-sneat-ink',
                        )}
                      >
                        {category.active ? t('admin.categories.active') : t('admin.categories.inactive')}
                      </button>
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-sneat-faint">
                      <span>
                        {t('admin.categories.fieldSort')}: <span className="tabular-nums text-sneat-muted">{category.sortOrder}</span>
                      </span>
                      <span>
                        {t('admin.categories.citiesCount')}:{' '}
                        <span className="tabular-nums text-sneat-muted">{category.citiesCount}</span>
                      </span>
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <button type="button" onClick={() => openEdit(category)} className={BTN_OUTLINE}>
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      {t('admin.categories.edit')}
                    </button>
                    {confirmId === category.id ? (
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-sneat-red/40 bg-sneat-red/10 px-2 py-1">
                        <span className="hidden text-xs text-sneat-red sm:inline">
                          {t('admin.categories.confirmDelete')}
                        </span>
                        <button
                          type="button"
                          onClick={() => void removeCategory(category.id)}
                          disabled={rowBusy}
                          className="inline-flex h-7 items-center rounded bg-sneat-red px-2.5 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                        >
                          {t('admin.categories.confirmYes')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmId(null)}
                          className="inline-flex h-7 items-center rounded px-2 text-xs font-medium text-sneat-muted hover:text-sneat-ink"
                        >
                          {t('admin.categories.cancel')}
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmId(category.id)}
                        disabled={rowBusy}
                        className={`${BTN_OUTLINE} hover:border-sneat-red hover:text-sneat-red`}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {t('admin.categories.delete')}
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {/* ---------- Category editor ---------- */}
      {draft ? (
        <AdminPortal><div
          className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-black/45 p-4 backdrop-blur-md [&>*]:my-auto admin-fade"
          role="presentation"
          onClick={() => !saving && setDraft(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="category-dialog-title"
            onClick={(event) => event.stopPropagation()}
            className={`${CARD} relative my-auto w-full max-w-xl p-5 sm:p-6`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="category-dialog-title" className="text-lg font-medium text-sneat-ink">
                  {draft.id ? t('admin.categories.editTitle') : t('admin.categories.newTitle')}
                </h2>
                <p className="mt-0.5 text-sm text-sneat-muted">{t('admin.categories.subtitle')}</p>
              </div>
              <button
                type="button"
                onClick={() => !saving && setDraft(null)}
                aria-label={t('admin.categories.cancel')}
                className={CLOSE_BTN}
              >
                <X className="h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
              </button>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className={LABEL}>{t('admin.categories.fieldName')}</span>
                <input
                  id="category-name"
                  className={INPUT}
                  value={draft.name}
                  maxLength={120}
                  onChange={(event) => updateDraft('name', event.target.value)}
                  placeholder="Coast"
                />
                <span className="mt-1 block text-xs text-sneat-faint">{t('admin.categories.fieldNameHint')}</span>
              </label>

              <label className="block">
                <span className={LABEL}>{t('admin.categories.fieldSlug')}</span>
                <input
                  id="category-slug"
                  className={INPUT}
                  value={draft.slug}
                  maxLength={120}
                  dir="ltr"
                  onChange={(event) => updateDraft('slug', event.target.value)}
                  placeholder="coast"
                />
                <span className="mt-1 block text-xs text-sneat-faint">{t('admin.categories.fieldSlugHint')}</span>
              </label>

              <label className="block">
                <span className={LABEL}>{t('admin.categories.fieldIcon')}</span>
                <div className="flex items-center gap-2">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-sneat-tint text-sneat-teal ring-1 ring-sneat-line">
                    {DraftGlyph ? <DraftGlyph className="h-4 w-4" aria-hidden="true" /> : null}
                  </span>
                  <select
                    id="category-icon"
                    className={INPUT}
                    value={draft.icon}
                    onChange={(event) => updateDraft('icon', event.target.value as CategoryIcon)}
                  >
                    {CATEGORY_ICONS.map((icon) => (
                      <option key={icon} value={icon}>
                        {t(`admin.categories.icon.${icon}` as DashKey)}
                      </option>
                    ))}
                  </select>
                </div>
              </label>

              <label className="block">
                <span className={LABEL}>{t('admin.categories.fieldSort')}</span>
                <input
                  id="category-sort"
                  type="number"
                  min="0"
                  max="999"
                  step="1"
                  className={INPUT}
                  value={draft.sortOrder}
                  onChange={(event) => updateDraft('sortOrder', event.target.value)}
                />
                <span className="mt-1 block text-xs text-sneat-faint">{t('admin.categories.fieldSortHint')}</span>
              </label>

              <label className="flex items-start gap-2.5 sm:col-span-2">
                <input
                  id="category-active"
                  type="checkbox"
                  checked={draft.active}
                  onChange={(event) => updateDraft('active', event.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-sneat-teal"
                />
                <span>
                  <span className="block text-sm font-medium text-sneat-ink">{t('admin.categories.active')}</span>
                  <span className="block text-xs text-sneat-faint">{t('admin.categories.activeHint')}</span>
                </span>
              </label>
            </div>

            {draftError ? <AdminError message={draftError} className="mt-4" /> : null}

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <button type="button" onClick={() => setDraft(null)} disabled={saving} className={BTN_OUTLINE}>
                {t('admin.categories.cancel')}
              </button>
              <button type="button" onClick={() => void saveCategory()} disabled={saving} className={BTN_TEAL}>
                {saving ? t('admin.categories.saving') : t('admin.categories.save')}
              </button>
            </div>
          </div>
        </div></AdminPortal>
      ) : null}
    </div>
  )
}
