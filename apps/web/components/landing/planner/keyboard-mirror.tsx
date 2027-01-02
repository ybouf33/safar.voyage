'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { Check } from 'lucide-react'
import { useSt } from '../start-i18n'

/** Where a search shows its answers while the sheet is away: right over the floating field. */
let slot: HTMLElement | null = null
const slotHeard = new Set<() => void>()
const setSlot = (node: HTMLElement | null) => {
  slot = node
  slotHeard.forEach((tell) => tell())
}
export const useKeyboardSlot = () =>
  useSyncExternalStore(
    (tell) => {
      slotHeard.add(tell)
      return () => slotHeard.delete(tell)
    },
    () => slot,
    () => null,
  )
/** He has his answer: the keyboard and the field over it go. */
export const closeKeyboard = () => window.dispatchEvent(new Event('pl-kb-close'))

type Field = HTMLInputElement | HTMLTextAreaElement
type Source = { el: Field; label: string; placeholder: string; dir: string; type: string; inputMode?: string; autoComplete?: string }
/** The keyboard covers at least this much; anything less is the browser's own bar coming and going. */
const KEYS_MIN = 120
/** Between the field and the keys. */
const GAP = 8
/** A touch screen gets this long to bring its keys up before the field goes to the top. */
const KEYS_WAIT = 900
const TYPES = ['', 'text', 'search', 'tel', 'email', 'number', 'password', 'url']

/** A field of the planner he types in. */
function typed(node: EventTarget | null): Field | null {
  if (!(node instanceof HTMLElement) || node.closest('[data-kb-mirror]') || !node.closest('.pl')) return null
  const field = node instanceof HTMLTextAreaElement ? node : node instanceof HTMLInputElement && TYPES.includes(node.type) ? node : null
  return field && !field.disabled && !field.readOnly ? field : null
}
/** A search floats over the map with its answers; everything else is typed where it stands. */
const eligible = (node: EventTarget | null) => {
  const field = typed(node)
  return field?.matches('[data-kb-float]') ? field : null
}
const inPlace = (node: EventTarget | null) => {
  const field = typed(node)
  return field && !field.matches('[data-kb-float]') ? field : null
}
function labelOf(field: Field): string {
  const head = field.closest('label')?.querySelector('small, .pl-label')?.textContent?.trim()
  if (head) return head
  const aria = field.getAttribute('aria-label')?.trim()
  if (aria) return aria
  if (field.id) {
    const text = document.querySelector(`label[for="${CSS.escape(field.id)}"]`)?.querySelector('small, .pl-label')?.textContent?.trim()
    if (text) return text
  }
  return field.placeholder || ''
}
function setNativeValue(field: Field, value: string) {
  const proto = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
  if (setter) setter.call(field, value)
  else field.value = value
  field.dispatchEvent(new Event('input', { bubbles: true }))
  field.dispatchEvent(new Event('change', { bubbles: true }))
}

/**
 * Typing in the field itself. On a phone the planner and its map keep their size, and the sheet
 * the field is in stands on the keys (--kb) in the room they leave (--kb-room), scrolled so the
 * field is in sight. When the keys go, the sheet comes back to where it was.
 */
function useTypingInPlace() {
  useEffect(() => {
    let field: Field | null = null
    let pl: HTMLElement | null = null
    let pageY = 0
    /** What already lay under the fold before the keys came. */
    let under = 0
    let timer = 0
    const hidden = () => {
      const vv = window.visualViewport
      const bottom = vv ? vv.offsetTop + vv.height : window.innerHeight
      return pl ? Math.round(pl.getBoundingClientRect().bottom - bottom) : 0
    }
    const lift = () => {
      if (!pl || !field) return
      if (!field.isConnected) return release()
      const covered = hidden()
      if (covered - under <= KEYS_MIN) return void pl.removeAttribute('data-keys-up')
      const vv = window.visualViewport
      const top = vv?.offsetTop ?? 0
      const bar = pl.querySelector('.pl-top')?.getBoundingClientRect().bottom ?? 0
      pl.style.setProperty('--kb', `${covered}px`)
      pl.style.setProperty('--kb-room', `${Math.round(top + (vv?.height ?? window.innerHeight) - Math.max(top, bar) - 2 * GAP)}px`)
      pl.setAttribute('data-keys-up', '')
      const list = field.closest<HTMLElement>('.pl-scroll, .pl-pop-body')
      if (!list) return
      const box = list.getBoundingClientRect()
      const own = (field.closest('label, .pl-field') ?? field).getBoundingClientRect()
      if (own.bottom > box.bottom - 2 * GAP) list.scrollTop += own.bottom - box.bottom + 2 * GAP
      else if (own.top < box.top) list.scrollTop -= box.top - own.top + GAP
    }
    const release = (leaving = false) => {
      window.clearInterval(timer)
      timer = 0
      field = null
      if (!pl) return
      pl.removeAttribute('data-keys-up')
      pl.removeAttribute('data-kb-held')
      pl = null
      // A browser that moved the page to show the field gives it back.
      if (!leaving) window.scrollTo(0, pageY)
      window.dispatchEvent(new Event('pl-kb-done'))
    }
    const onIn = (event: FocusEvent) => {
      const next = inPlace(event.target)
      if (!next || !window.matchMedia('(pointer: coarse)').matches) return
      field = next
      if (next instanceof HTMLInputElement && !next.enterKeyHint) next.enterKeyHint = 'done'
      if (!pl) {
        pl = next.closest<HTMLElement>('.pl')!
        pageY = window.scrollY
        under = Math.max(0, hidden())
        pl.style.setProperty('--pl-fixed-h', `${pl.offsetHeight}px`)
        pl.setAttribute('data-kb-held', '')
        // Some phones report their keys late, or only by making the window smaller.
        timer = window.setInterval(lift, 150)
      }
      lift()
    }
    const onOut = (event: FocusEvent) => {
      if (event.target === field && !inPlace(event.relatedTarget)) release()
    }
    // "Done" on the keyboard puts the keys away; it does not send the step.
    const onKey = (event: KeyboardEvent) => {
      const one = inPlace(event.target)
      if (event.key !== 'Enter' || event.defaultPrevented || !(one instanceof HTMLInputElement)) return
      if (!window.matchMedia('(pointer: coarse)').matches && window.innerWidth >= 1000) return
      event.preventDefault()
      one.blur()
    }
    const vv = window.visualViewport
    document.addEventListener('focusin', onIn)
    document.addEventListener('focusout', onOut)
    document.addEventListener('keydown', onKey)
    vv?.addEventListener('resize', lift)
    vv?.addEventListener('scroll', lift)
    return () => {
      release(true)
      document.removeEventListener('focusin', onIn)
      document.removeEventListener('focusout', onOut)
      document.removeEventListener('keydown', onKey)
      vv?.removeEventListener('resize', lift)
      vv?.removeEventListener('scroll', lift)
    }
  }, [])
}

/**
 * Floating REAL input above the keyboard (fourth mechanism, after three
 * display-only mirrors failed on a real Samsung phone).
 *
 * The tap on the original field is intercepted BEFORE it takes focus, so the
 * browser never scrolls the page to reveal it — that scroll was what moved
 * the map and left the white strip. A real input, portalled to <body> and
 * fixed on the visual-viewport bottom edge (the top of the keys), takes
 * focus synchronously inside the same user gesture, so the keyboard opens
 * for it and typing is visible in it directly. Its value syncs back into
 * the original field on every keystroke. The sheet hides while typing and
 * returns on Done / keyboard close, with the text kept.
 */
export function KeyboardMirror() {
  const st = useSt()
  const [source, setSource] = useState<Source | null>(null)
  const [value, setValue] = useState('')
  const [top, setTop] = useState(0)
  /** No keys on the screen: the field stands at the top, its answers under it. */
  const [high, setHigh] = useState(false)
  const openedAt = useRef(0)
  const sourceRef = useRef<Field | null>(null)
  const floatRef = useRef<HTMLInputElement | null>(null)
  const boxRef = useRef<HTMLDivElement | null>(null)
  const baseline = useRef(0)
  const kbSeen = useRef(false)
  const scrollLock = useRef<{ y: number; html: string; body: string } | null>(null)

  /** Puts the field on top of the keys, or at the top of the screen when there are none, and says how much of the screen they cover. */
  const place = useCallback(() => {
    const vv = window.visualViewport
    const offset = vv ? vv.offsetTop : 0
    // Most browsers shrink the visual viewport for the keyboard, some (Samsung) the window itself:
    // the smaller of the two ends where the keys start.
    const height = Math.min(vv ? vv.height : window.innerHeight, window.innerHeight)
    const covered = Math.max(0, Math.round(baseline.current - height * (vv?.scale ?? 1)))
    const box = boxRef.current?.offsetHeight ?? 56
    const keys = covered > KEYS_MIN
    // The keys are going down and the field goes with them: it does not jump on its way out.
    if (!keys && kbSeen.current) return covered
    const waits = !keys && window.matchMedia('(pointer: coarse)').matches && Date.now() - openedAt.current < KEYS_WAIT
    setHigh(!keys && !waits)
    if (!keys && !waits) {
      // Under the bar with the steps, which stays in reach.
      const bar = sourceRef.current?.closest('.pl')?.querySelector('.pl-top')?.getBoundingClientRect().bottom ?? 0
      setTop(Math.round(Math.max(offset, bar) + GAP))
      return covered
    }
    // Until the keys are reported it waits where they will not reach, so the browser has no reason to scroll to it.
    const bottom = keys ? offset + height - GAP : offset + height * 0.48
    setTop(Math.max(offset + GAP, Math.round(bottom - box)))
    return covered
  }, [])

  /** The page under the field scrolls again; says where it was. */
  const unlock = useCallback(() => {
    const lock = scrollLock.current
    scrollLock.current = null
    if (!lock) return null
    document.documentElement.style.overflow = lock.html
    document.body.style.overflow = lock.body
    return lock.y
  }, [])
  // He can leave for another page with the field still open (his trip, once it is made): that page must scroll.
  useEffect(() => () => void unlock(), [unlock])

  const close = useCallback(() => {
    const original = sourceRef.current
    if (!original) return
    original.closest('.pl')?.removeAttribute('data-kb-typing')
    sourceRef.current = null
    kbSeen.current = false
    floatRef.current?.blur()
    setSource(null)
    const y = unlock()
    if (y !== null) window.scrollTo(0, y)
    // The map skipped resizes while typing; let it catch up now.
    window.dispatchEvent(new Event('pl-kb-done'))
  }, [unlock])

  const open = useCallback((field: Field) => {
    if (sourceRef.current === field) return
    baseline.current = Math.max(baseline.current, window.innerHeight, window.visualViewport ? window.visualViewport.height + window.visualViewport.offsetTop : 0)
    sourceRef.current = field
    kbSeen.current = false
    openedAt.current = Date.now()
    const pl = field.closest<HTMLElement>('.pl')
    if (pl) {
      // Freeze the planner (and the map inside it) at its current pixel
      // height so the keyboard shrinking the viewport cannot resize them.
      pl.style.setProperty('--pl-fixed-h', `${pl.offsetHeight}px`)
      pl.setAttribute('data-kb-typing', '')
    }
    if (!scrollLock.current) {
      scrollLock.current = { y: window.scrollY, html: document.documentElement.style.overflow, body: document.body.style.overflow }
      document.documentElement.style.overflow = 'hidden'
      document.body.style.overflow = 'hidden'
    }
    // Render now and focus inside the same gesture: the keyboard opens for
    // the floating field and never gets a chance to dismiss itself.
    flushSync(() => {
      setValue(field.value)
      setSource({
        el: field,
        label: labelOf(field),
        placeholder: field.placeholder || '',
        dir: field.dir || '',
        type: field instanceof HTMLTextAreaElement ? 'text' : field.type,
        inputMode: field.getAttribute('inputmode') || undefined,
        autoComplete: field.getAttribute('autocomplete') || undefined,
      })
    })
    place()
    floatRef.current?.focus({ preventScroll: true })
  }, [place])

  useEffect(() => {
    window.addEventListener('pl-kb-close', close)
    return () => window.removeEventListener('pl-kb-close', close)
  }, [close])

  useEffect(() => {
    let width = window.innerWidth
    const track = () => {
      // Turned around, the phone has another height to compare with.
      if (window.innerWidth !== width) {
        width = window.innerWidth
        baseline.current = 0
        close()
      }
      if (!sourceRef.current) baseline.current = Math.max(baseline.current, window.innerHeight)
    }
    track()
    window.addEventListener('resize', track)
    return () => window.removeEventListener('resize', track)
  }, [close])

  useEffect(() => {
    const phone = () => window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 1000
    // Intercept the tap before the original field takes focus: no browser
    // scroll-into-view, no page jump, no map movement.
    const onPointerDown = (event: PointerEvent) => {
      const field = eligible(event.target)
      if (!field || !phone()) return
      event.preventDefault()
      open(field)
    }
    // Fallback for focus that arrives without a tap (keyboard navigation,
    // programmatic focus): switch to the floating field right away.
    const onFocusIn = (event: FocusEvent) => {
      const field = eligible(event.target)
      if (!field || !phone() || sourceRef.current === field) return
      open(field)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('focusin', onFocusIn)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('focusin', onFocusIn)
    }
  }, [open])

  useTypingInPlace()

  useEffect(() => {
    if (!source) return
    const vv = window.visualViewport
    let hideTimer = 0
    const watch = () => {
      if (!document.contains(source.el)) { close(); return }
      const covered = place()
      if (covered > KEYS_MIN) {
        kbSeen.current = true
        window.clearTimeout(hideTimer)
        hideTimer = 0
      } else if (kbSeen.current && covered < 60 && !hideTimer) {
        hideTimer = window.setTimeout(() => { hideTimer = 0; close() }, 300)
      }
    }
    watch()
    vv?.addEventListener('resize', watch)
    vv?.addEventListener('scroll', watch)
    window.addEventListener('resize', watch)
    const timer = window.setInterval(watch, 150)
    return () => {
      vv?.removeEventListener('resize', watch)
      vv?.removeEventListener('scroll', watch)
      window.removeEventListener('resize', watch)
      window.clearInterval(timer)
      window.clearTimeout(hideTimer)
    }
  }, [source, place, close])

  if (!source) return null
  return createPortal(
    <>
    {/* A press here must not take the focus: the keyboard would fall before the tap counts. */}
    <div ref={setSlot} className="pl-kb-found" data-kb-mirror data-under={high || undefined} style={{ top: `${high ? top + (boxRef.current?.offsetHeight ?? 56) + GAP : top - GAP}px`, '--room': high ? '50vh' : `${top - 3 * GAP}px` } as CSSProperties} onMouseDown={(event) => event.preventDefault()} />
    <div ref={boxRef} className="pl-kb-mirror pl-liquid" data-kb-mirror data-shown style={{ top: `${top}px` }} role="group" aria-label={source.label || undefined}>
      {source.label && source.label !== source.placeholder && <span className="pl-kb-mirror-label">{source.label}</span>}
      <input
        ref={floatRef}
        type={source.type}
        inputMode={source.inputMode as never}
        autoComplete={source.autoComplete}
        dir={source.dir || undefined}
        placeholder={source.placeholder}
        value={value}
        aria-label={source.label || undefined}
        onChange={(event) => {
          setValue(event.target.value)
          if (sourceRef.current) setNativeValue(sourceRef.current, event.target.value)
        }}
        onKeyDown={(event) => { if (event.key === 'Enter') close() }}
      />
      <button type="button" className="pl-kb-mirror-done" onPointerDown={(event) => event.preventDefault()} onClick={close}>
        <Check size={17} strokeWidth={2.6} aria-hidden="true" />
        {st('Done')}
      </button>
    </div>
    </>,
    document.body,
  )
}
