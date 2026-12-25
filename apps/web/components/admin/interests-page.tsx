'use client'

import { useCallback, useEffect, useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { INTEREST_ICONS, INTEREST_ICON_LABELS, type InterestDto } from '@safar/shared'
import { ANY_ICON, INTEREST_ICON_BY_NAME } from '../landing/interests'
import { apiFetch, apiPath } from '@/lib/api'
import { BTN_OUTLINE, BTN_TEAL, CARD, INPUT, LABEL } from './styles'
import { AdminEmpty, AdminError, AdminModal, AdminNotice, AdminRefreshButton, AdminSkeleton } from './ui'

type Draft = {
  id: string | null
  key: string
  labelEn: string
  labelFr: string
  labelEs: string
  labelAr: string
  hintEn: string
  hintFr: string
  hintEs: string
  hintAr: string
  icon: string
  sortOrder: number
  active: boolean
}

const EMPTY: Draft = {
  id: null,
  key: '',
  labelEn: '',
  labelFr: '',
  labelEs: '',
  labelAr: '',
  hintEn: '',
  hintFr: '',
  hintEs: '',
  hintAr: '',
  icon: 'compass',
  sortOrder: 0,
  active: true,
}

const LANGS = [
  { code: 'En', name: 'English' },
  { code: 'Ar', name: 'العربية' },
  { code: 'Fr', name: 'Français' },
  { code: 'Es', name: 'Español' },
] as const

export function AdminInterestsPage() {
  const [rows, setRows] = useState<InterestDto[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setBusy(true)
    setError(null)
    try {
      setRows(await apiFetch<InterestDto[]>(apiPath('/admin/interests')))
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not load the interests.')
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const edit = (row: InterestDto) =>
    setDraft({
      id: (row as InterestDto & { id?: string }).id ?? null,
      key: row.key,
      labelEn: row.labelEn,
      labelFr: row.labelFr,
      labelEs: row.labelEs,
      labelAr: row.labelAr,
      hintEn: row.hintEn,
      hintFr: row.hintFr,
      hintEs: row.hintEs,
      hintAr: row.hintAr,
      icon: row.icon,
      sortOrder: row.sortOrder,
      active: row.active,
    })

  const save = async () => {
    if (!draft) return
    setSaving(true)
    setError(null)
    try {
      const body = {
        key: draft.key,
        labelEn: draft.labelEn,
        labelFr: draft.labelFr,
        labelEs: draft.labelEs,
        labelAr: draft.labelAr,
        hintEn: draft.hintEn,
        hintFr: draft.hintFr,
        hintEs: draft.hintEs,
        hintAr: draft.hintAr,
        icon: draft.icon,
        sortOrder: draft.sortOrder,
        active: draft.active,
      }
      if (draft.id) await apiFetch<InterestDto>(apiPath(`/admin/interests/${draft.id}`), { method: 'PATCH', body: JSON.stringify(body) })
      else await apiFetch<InterestDto>(apiPath('/admin/interests'), { method: 'POST', body: JSON.stringify(body) })
      setDraft(null)
      setNotice(draft.id ? 'Interest saved.' : 'Interest added.')
      await load()
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not save the interest.')
    } finally {
      setSaving(false)
    }
  }

  const remove = async (row: InterestDto) => {
    const id = (row as InterestDto & { id?: string }).id
    if (!id) return
    if (!window.confirm(`Delete “${row.labelEn}”? Services already tagged with it keep the tag.`)) return
    try {
      await apiFetch(apiPath(`/admin/interests/${id}`), { method: 'DELETE' })
      setNotice('Interest deleted.')
      await load()
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not delete the interest.')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-medium text-sneat-ink">Interests</h1>
          <p className="mt-0.5 text-sm text-sneat-muted">What a traveller can ask for in step 6 of the planner, in the order shown here.</p>
        </div>
        <div className="flex items-center gap-2">
          <AdminRefreshButton busy={busy} onClick={() => void load()} />
          <button type="button" className={BTN_TEAL} onClick={() => setDraft({ ...EMPTY, sortOrder: (rows?.length ?? 0) * 10 + 10 })}>
            <Plus className="me-1 h-4 w-4" aria-hidden /> Add interest
          </button>
        </div>
      </div>

      {notice && <AdminNotice>{notice}</AdminNotice>}
      {error && <AdminError message={error} />}

      {rows === null ? (
        <AdminSkeleton rows={6} />
      ) : rows.length === 0 ? (
        <AdminEmpty title="No interests yet" body="The planner falls back to its built-in list until one is added here." />
      ) : (
        <div className={`${CARD} overflow-x-auto`}>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-sneat-line text-[13px] text-sneat-muted">
                <th className="py-2.5 pe-4 text-start font-medium">Order</th>
                <th className="py-2.5 pe-4 text-start font-medium">Key</th>
                <th className="py-2.5 pe-4 text-start font-medium">English</th>
                <th className="py-2.5 pe-4 text-start font-medium">العربية</th>
                <th className="py-2.5 pe-4 text-start font-medium">Icon</th>
                <th className="py-2.5 pe-4 text-start font-medium">Shown</th>
                <th className="py-2.5 text-end font-medium">Edit</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key} className="border-b border-sneat-lineSoft last:border-0">
                  <td className="py-3 pe-4 tabular-nums text-sneat-muted">{row.sortOrder}</td>
                  <td className="py-3 pe-4 font-mono text-xs text-sneat-muted">{row.key}</td>
                  <td className="py-3 pe-4 font-medium text-sneat-ink">{row.labelEn}</td>
                  <td className="py-3 pe-4" dir="rtl">{row.labelAr || '—'}</td>
                  <td className="py-3 pe-4 text-sneat-muted">
                    <span className="flex items-center gap-2">
                      <RowIcon name={row.icon} />
                      <span className="font-mono text-xs">{row.icon}</span>
                    </span>
                  </td>
                  <td className="py-3 pe-4">{row.active ? 'Yes' : 'No'}</td>
                  <td className="py-3 text-end">
                    <button type="button" className="rounded p-1.5 text-sneat-muted hover:text-sneat-ink" aria-label={`Edit ${row.labelEn}`} onClick={() => edit(row)}>
                      <Pencil className="h-4 w-4" aria-hidden />
                    </button>
                    <button type="button" className="rounded p-1.5 text-sneat-muted hover:text-sneat-danger" aria-label={`Delete ${row.labelEn}`} onClick={() => void remove(row)}>
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <AdminModal open={draft !== null} onClose={() => setDraft(null)} title={draft?.id ? 'Edit interest' : 'New interest'} subtitle="The key never changes once saved: services and plans store it. Only the wording changes.">
        {draft && (
          <div className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label>
                <span className={LABEL}>Key</span>
                <input className={INPUT} value={draft.key} disabled={Boolean(draft.id)} onChange={(event) => setDraft({ ...draft, key: event.target.value })} placeholder="e.g. gastronomy" />
              </label>
              <label>
                <span className={LABEL}>Order</span>
                <input className={INPUT} type="number" min={0} max={999} value={draft.sortOrder} onChange={(event) => setDraft({ ...draft, sortOrder: Number(event.target.value) })} />
              </label>
            </div>
            <div>
              <span className={LABEL}>Icon</span>
              <div className="mt-1 grid grid-cols-4 gap-1 rounded-lg border border-sneat-line p-2 sm:grid-cols-6">
                {INTEREST_ICONS.map((name) => {
                  const Icon = INTEREST_ICON_BY_NAME[name] ?? ANY_ICON
                  const on = draft.icon === name
                  return (
                    <button
                      key={name}
                      type="button"
                      aria-pressed={on}
                      aria-label={INTEREST_ICON_LABELS[name] ?? name}
                      title={INTEREST_ICON_LABELS[name] ?? name}
                      onClick={() => setDraft({ ...draft, icon: name })}
                      className={`flex flex-col items-center gap-1 rounded-md px-1 py-1.5 text-[10px] leading-tight transition-colors ${on ? 'bg-sneat-teal text-white' : 'text-sneat-muted hover:bg-sneat-hover hover:text-sneat-ink'}`}
                    >
                      <Icon className="h-5 w-5" aria-hidden />
                      <span className="w-full text-center leading-tight">{INTEREST_ICON_LABELS[name] ?? name}</span>
                    </button>
                  )
                })}
              </div>
              <p className="mt-1.5 text-xs text-sneat-muted">This is the icon the traveller sees on step 6.</p>
            </div>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={draft.active} onChange={(event) => setDraft({ ...draft, active: event.target.checked })} />
              <span className="text-sm text-sneat-ink">Shown in the planner</span>
            </label>
            {LANGS.map((lang) => {
              const key = `label${lang.code}` as keyof Draft
              const hint = `hint${lang.code}` as keyof Draft
              return (
                <div key={lang.code} className="grid gap-3 sm:grid-cols-2">
                  <label>
                    <span className={LABEL}>{lang.name} name</span>
                    <input className={INPUT} dir={lang.code === 'Ar' ? 'rtl' : undefined} value={String(draft[key] ?? '')} onChange={(event) => setDraft({ ...draft, [key]: event.target.value } as Draft)} />
                  </label>
                  <label>
                    <span className={LABEL}>{lang.name} line under it</span>
                    <input className={INPUT} dir={lang.code === 'Ar' ? 'rtl' : undefined} value={String(draft[hint] ?? '')} onChange={(event) => setDraft({ ...draft, [hint]: event.target.value } as Draft)} />
                  </label>
                </div>
              )
            })}
            <div className="flex items-center justify-end gap-2 pt-2">
              <button type="button" className={BTN_OUTLINE} onClick={() => setDraft(null)}>Cancel</button>
              <button type="button" className={BTN_TEAL} disabled={saving || !draft.key.trim() || !draft.labelEn.trim()} onClick={() => void save()}>
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        )}
      </AdminModal>
    </div>
  )
}

/** The icon a row stores, drawn in the list; an unknown name still shows the fallback compass. */
function RowIcon({ name }: { name: string }) {
  const Icon = INTEREST_ICON_BY_NAME[name] ?? ANY_ICON
  return <Icon className="h-4 w-4" aria-hidden />
}
