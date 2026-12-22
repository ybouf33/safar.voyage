'use client'

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useSt } from './start-i18n'
import { FIELD_LABEL, PinGlyph } from './start-trip-page'
import { useVisualViewport } from './use-visual-viewport'

/**
 * The arrival-city chooser: one control on every screen size.
 *
 * A button shows the current city (or the placeholder) and opens a panel with a
 * search field and the list. Cities that are not live yet stay in the list, dimmed
 * and marked, and cannot be picked.
 *
 * Accessibility: the trigger is a button with aria-haspopup="listbox" and
 * aria-expanded; the search field inside the panel is the combobox
 * (role="combobox", aria-expanded="true", aria-controls the listbox,
 * aria-activedescendant the highlighted option) because it holds focus while the
 * panel is open, which is what screen readers announce. Options are role="option"
 * with aria-selected; a coming-soon option is aria-disabled.
 */
export type CityOption = {
  key: string
  name: string
  comingSoon?: boolean
}

export function CityPicker({
  options,
  value,
  onChange,
  label,
  multiple = false,
  onPreview,
}: {
  options: CityOption[]
  /** Selected keys, in the order the traveller picked them. */
  value: string[]
  onChange: (next: string[]) => void
  label: string
  /** Several cities at once, shown as removable chips under the control. */
  multiple?: boolean
  /** A city that cannot be chosen yet: the caller may still show it (the map goes there). */
  onPreview?: (key: string) => void
}) {
  const st = useSt()
  const baseId = useId()
  const labelId = `${baseId}-label`
  const triggerId = `${baseId}-trigger`
  const listId = `${baseId}-listbox`
  const optionId = (key: string) => `${baseId}-option-${key}`

  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  // How tall the list may be, measured from the field so the panel never runs past the
  // bottom of the screen and the list scrolls inside itself instead of moving the page.
  const [listMax, setListMax] = useState(288)
  // A phone gets the sheet instead of the panel under the field.
  const [narrow, setNarrow] = useState(false)
  // Phone: the sheet has to sit above the on-screen keyboard while the list is filtered.
  useVisualViewport()

  const rootRef = useRef<HTMLDivElement>(null)
  // The sheet is portalled to the body, so it is outside rootRef: it needs its own handle
  // or the outside-tap below would close the sheet on the press that picks a city.
  const sheetRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  // A tap that turns into a scroll must not pick a city: remember where the finger went down.
  const tapRef = useRef<{ key: string; x: number; y: number } | null>(null)
  // A finger opens the panel without the keyboard: the search field is focused only when
  // something other than touch opened it, so the on-screen keyboard never covers the list.
  const openedByTouch = useRef(false)

  // Live cities first, then the ones that are not bookable yet.
  const ordered = useMemo(
    () => [...options].sort((a, b) => Number(Boolean(a.comingSoon)) - Number(Boolean(b.comingSoon))),
    [options],
  )
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return ordered.filter((option) => option.name.toLowerCase().includes(needle))
  }, [ordered, query])

  const chosen = value
    .map((key) => ordered.find((option) => option.key === key))
    .filter((option): option is CityOption => Boolean(option))
  const selected = chosen[0] ?? null
  const active = filtered[activeIndex]
  const activeId = active ? optionId(active.key) : undefined

  /**
   * How tall the list may be.
   *
   * The panel always opens under the field, on every screen size. The room between the
   * field and the bottom of the screen decides the list height, so the panel never runs
   * past the viewport; the list itself scrolls, so the page underneath never moves.
   */
  function measure() {
    // The panel is anchored to the whole field (label, control, chips), not to the button,
    // so the room it has is measured from the field's own box.
    const box = rootRef.current?.getBoundingClientRect()
    if (!box) return
    const chrome = 76 // the search field plus the panel's padding
    const below = window.innerHeight - box.bottom - 12
    setListMax(Math.max(132, Math.min(288, below - chrome)))
  }

  function openPanel() {
    const index = filtered.findIndex((option) => option.key === value[0] && !option.comingSoon)
    measure()
    setQuery('')
    setActiveIndex(index >= 0 ? index : 0)
    setOpen(true)
  }

  function closePanel(refocus = true) {
    setOpen(false)
    setQuery('')
    // preventScroll: closing on a phone must not jump the page back to the control.
    if (refocus) triggerRef.current?.focus({ preventScroll: true })
  }

  function choose(option: CityOption | undefined) {
    if (!option) return
    // A city that cannot be chosen yet still gets a reaction: the caller shows it on the
    // map, so tapping it never looks like a dead button.
    if (option.comingSoon) {
      onPreview?.(option.key)
      closePanel()
      return
    }
    if (!multiple) {
      onChange([option.key])
      closePanel()
      return
    }
    // Several cities: toggle, keep the panel open so the next one is one click away.
    onChange(value.includes(option.key) ? value.filter((key) => key !== option.key) : [...value, option.key])
  }

  // Focus the search field as soon as the panel opens, unless a finger opened it.
  useEffect(() => {
    if (open && !openedByTouch.current) searchRef.current?.focus({ preventScroll: true })
  }, [open])

  // Rotating the phone or resizing the window changes the room under the trigger.
  useEffect(() => {
    if (!open) return
    const onResize = () => measure()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [open])

  // Which shape the open list takes: a sheet on a phone, the panel under the field above it.
  useEffect(() => {
    const query = window.matchMedia('(max-width: 639px)')
    const sync = () => setNarrow(query.matches)
    sync()
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [])

  // The sheet is modal: the page under it does not scroll, and Escape closes it.
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closePanel()
    }
    document.addEventListener('keydown', onKey)
    if (!narrow) return () => document.removeEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, narrow])

  // Outside click closes the panel.
  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (rootRef.current?.contains(target) || sheetRef.current?.contains(target)) return
      setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  // Keep the highlighted option visible while walking the list with the keyboard.
  // Only the list scrolls: scrollIntoView would move the page under the panel.
  useEffect(() => {
    if (!open || !activeId) return
    const list = listRef.current
    const node = list?.querySelector<HTMLElement>(`[id="${activeId}"]`)
    if (!list || !node) return
    const row = node.getBoundingClientRect()
    const box = list.getBoundingClientRect()
    if (row.top < box.top) list.scrollTop -= box.top - row.top
    else if (row.bottom > box.bottom) list.scrollTop += row.bottom - box.bottom
  }, [open, activeId])

  /** Arrow keys skip the cities that cannot be chosen. */
  function move(delta: 1 | -1) {
    if (filtered.length === 0) return
    let next = activeIndex
    for (let step = 0; step < filtered.length; step += 1) {
      next = (next + delta + filtered.length) % filtered.length
      if (!filtered[next]?.comingSoon) break
    }
    setActiveIndex(next)
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      move(1)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      move(-1)
    } else if (event.key === 'Home') {
      event.preventDefault()
      setActiveIndex(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      setActiveIndex(Math.max(0, filtered.length - 1))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      choose(active)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      closePanel()
    } else if (event.key === 'Tab') {
      setOpen(false)
    }
  }

  const searchField = (
    <div className="flex h-11 w-full shrink-0 items-center gap-2 rounded-[16px] border border-[#f0e4da] bg-[#fffdfb] px-3 transition-colors focus-within:border-safar-orange focus-within:bg-white focus-within:ring-4 focus-within:ring-safar-orange">
      <Search className="h-4 w-4 shrink-0 text-[#9aa0ae]" aria-hidden="true" />
      <input
        ref={searchRef}
        type="text"
        role="combobox"
        aria-expanded="true"
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeId}
        aria-labelledby={labelId}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value)
          setActiveIndex(0)
        }}
        onKeyDown={onKeyDown}
        placeholder={st('Search a city...')}
        className="h-full min-w-0 flex-1 bg-transparent text-base text-[#1e2139] outline-none placeholder:text-[#9aa0ae] sm:text-sm"
        autoComplete="off"
      />
    </div>
  )

  const renderList = (style?: CSSProperties) => (
    <ul
      ref={listRef}
      id={listId}
      role="listbox"
      aria-multiselectable={multiple || undefined}
      aria-labelledby={labelId}
      className="mt-2 min-h-0 flex-auto touch-pan-y space-y-1.5 overflow-y-auto overscroll-contain"
      style={style}
    >
      {filtered.map((option, index) => {
        const isSelected = value.includes(option.key)
        const isActive = index === activeIndex
        return (
          <li
            key={option.key}
            id={optionId(option.key)}
            role="option"
            aria-selected={isSelected}
            aria-disabled={option.comingSoon || undefined}
            // Keep focus in the search field while clicking an option.
            onPointerDown={(event) => {
              // A mouse keeps the focus in the search field; a finger is left alone so
              // the list still scrolls under it.
              if (event.pointerType === 'touch') tapRef.current = { key: option.key, x: event.clientX, y: event.clientY }
              else event.preventDefault()
            }}
            onPointerUp={(event) => {
              if (event.pointerType !== 'touch') return
              const tap = tapRef.current
              tapRef.current = null
              // A finger that travelled picked nothing: that was a scroll.
              if (tap && tap.key === option.key && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) <= 8) choose(option)
            }}
            onPointerCancel={() => {
              tapRef.current = null
            }}
            onMouseEnter={() => setActiveIndex(index)}
            onClick={() => choose(option)}
            className={cn(
              'flex min-h-[2.75rem] cursor-pointer items-center gap-2.5 rounded-[20px] px-3 py-2.5 text-sm',
              isSelected && 'bg-[#fdece0]',
              isActive && !isSelected && 'bg-[#f6f7fa]',
              option.comingSoon && 'cursor-not-allowed bg-[#f7f7f8] text-[#5f6673]',
            )}
          >
            <PinGlyph className={cn('h-4 w-4 shrink-0', option.comingSoon ? 'text-[#b9bcc7]' : 'text-[#6b7280]')} />
            <span className={cn('min-w-0 flex-1 truncate', isSelected ? 'font-semibold text-[#1e2139]' : 'font-medium')}>
              {option.name}
            </span>
            {option.comingSoon ? (
              <span className="shrink-0 rounded-full bg-[#eef0f3] px-2 py-0.5 text-[12px] font-bold uppercase tracking-wide text-[#5f6673]">
                {st('Coming soon')}
              </span>
            ) : isSelected ? (
              <Check className="h-4 w-4 shrink-0 text-safar-orangeInk" strokeWidth={3} aria-hidden="true" />
            ) : null}
          </li>
        )
      })}

      {filtered.length === 0 && (
        <li className="px-3 py-6 text-center text-sm text-[#6b7280]" role="presentation">
          {st('No destinations found')}
        </li>
      )}
    </ul>
  )

  return (
    <div ref={rootRef} className="relative">
      <span id={labelId} className={FIELD_LABEL}>
        {label}
      </span>

      <button
        id={triggerId}
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-labelledby={`${labelId} ${triggerId}`}
        onPointerDown={(event) => {
          openedByTouch.current = event.pointerType === 'touch'
        }}
        onClick={() => (open ? closePanel(false) : openPanel())}
        onKeyDown={(event) => {
          if (!open && (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault()
            // A key opened it, so the search field takes the focus even after a finger did.
            openedByTouch.current = false
            openPanel()
          }
        }}
        className="flex h-12 w-full items-center gap-2.5 rounded-[20px] border border-safar-orange bg-[#fff6ef] px-3.5 text-start text-sm outline-none transition-colors focus-visible:ring-4 focus-visible:ring-safar-orange max-sm:h-11 max-sm:px-3"
      >
        <PinGlyph className="h-5 w-5 shrink-0 text-safar-orangeInk" />
        <span
          className={cn(
            'min-w-0 flex-1 truncate',
            selected ? 'font-semibold text-[#1e2139]' : 'font-normal text-[#9aa0ae]',
          )}
        >
          {selected ? selected.name : st('Choose a city...')}
        </span>
        {chosen.length > 1 && (
          <span className="shrink-0 rounded-full bg-safar-orange px-2 py-0.5 text-[12px] font-bold text-white">
            +{chosen.length - 1}
          </span>
        )}
        <ChevronDown
          className={cn('h-5 w-5 shrink-0 text-safar-orangeInk transition-transform', open && 'rotate-180')}
          aria-hidden="true"
        />
      </button>

      {multiple && chosen.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {chosen.map((option) => (
            <li key={option.key}>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#f6d3bd] bg-[#fff4ec] py-1 pe-1 ps-3 text-[12px] font-semibold text-safar-orangeInk">
                {option.name}
                <button
                  type="button"
                  onClick={() => onChange(value.filter((key) => key !== option.key))}
                  aria-label={st('Remove {city}', { city: option.name })}
                  className="relative flex h-5 w-5 items-center justify-center rounded-full text-safar-orangeInk after:absolute after:-inset-y-3 after:start-0 after:-end-3 after:content-[''] transition-colors hover:bg-safar-orangeHover hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-safar-orange"
                >
                  <X className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      {open && !narrow && (
        <div className="absolute inset-x-0 top-full z-40 mt-2 rounded-2xl border border-[#f1e4d9] bg-white p-2 shadow-[0_24px_50px_-24px_rgba(30,33,57,0.35)]">
          {searchField}
          {renderList({ maxHeight: `${listMax}px`, WebkitOverflowScrolling: 'touch' })}
        </div>
      )}

      {/* On a phone the list rises as a sheet, the way the city details already do, over a
          dimmed backdrop; the search field and the rows are the same as in the panel. */}
      {open && narrow && typeof document !== 'undefined' && createPortal(
        <div className="vv-panel fixed inset-0 z-[70] flex items-end justify-center bg-[#1e2139]/50 p-3 backdrop-blur-sm" onClick={() => closePanel()}>
          <div
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-label={label}
            onClick={(event) => event.stopPropagation()}
            className="tw-step flex max-h-[85%] w-full max-w-md flex-col overflow-hidden rounded-[28px] bg-white p-2 shadow-[0_24px_50px_-24px_rgba(30,33,57,0.45)]"
          >
            <div className="flex shrink-0 items-center justify-between gap-2 px-2 pb-2.5 pt-1.5">
              <span className={cn(FIELD_LABEL, 'mb-0')}>{label}</span>
              <button
                type="button"
                onClick={() => closePanel()}
                aria-label={st('Close')}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-[#f3f4f7] text-[#5f6673] transition-colors hover:bg-red-600 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-safar-orange"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {searchField}
            {renderList({ WebkitOverflowScrolling: 'touch' })}
            <div className="h-[env(safe-area-inset-bottom)]" aria-hidden="true" />
          </div>
        </div>,
        document.body,
      )}
    </div>
  )
}
