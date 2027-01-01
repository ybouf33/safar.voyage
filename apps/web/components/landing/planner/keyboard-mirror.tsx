'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { Check } from 'lucide-react'
import { useSt } from '../start-i18n'

type Field = HTMLInputElement | HTMLTextAreaElement
type Source = { el: Field; label: string; placeholder: string; dir: string; type: string; inputMode?: string; autoComplete?: string }
const TYPES = ['', 'text', 'search', 'tel', 'email', 'number', 'password', 'url']

function eligible(node: EventTarget | null): Field | null {
  if (!(node instanceof HTMLElement) || node.closest('[data-kb-mirror]') || !node.closest('.pl')) return null
  const field = node instanceof HTMLTextAreaElement ? node : node instanceof HTMLInputElement && TYPES.includes(node.type) ? node : null
  return field && !field.disabled && !field.readOnly ? field : null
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
  const sourceRef = useRef<Field | null>(null)
  const floatRef = useRef<HTMLInputElement | null>(null)
  const baseline = useRef(0)
  const kbSeen = useRef(false)
  const scrollLock = useRef<{ y: number; html: string; body: string } | null>(null)

  const place = useCallback(() => {
    const vv = window.visualViewport
    const height = vv ? vv.height : window.innerHeight
    const offset = vv ? vv.offsetTop : 0
    // Float in the middle of the visible area above the keyboard. Sit on the keyboard's top edge. Two browser behaviours:
    // overlay keyboards shrink the visual viewport (its bottom is the keys'
    // top), layout-shrinking browsers (Samsung) shrink innerHeight instead
    // while the visual viewport still reports the strip behind the keys.
    // The smaller of the two bottoms is the keys' top in both worlds.
    const keysTop = Math.min(offset + height, window.innerHeight)
    setTop(Math.max(8, Math.round(offset + (keysTop - offset) / 2 - 33)))
    return Math.max(0, Math.round(baseline.current - height - offset))
  }, [])

  const close = useCallback(() => {
    const original = sourceRef.current
    if (!original) return
    original.closest('.pl')?.removeAttribute('data-kb-typing')
    sourceRef.current = null
    kbSeen.current = false
    floatRef.current?.blur()
    setSource(null)
    const lock = scrollLock.current
    scrollLock.current = null
    if (lock) {
      document.documentElement.style.overflow = lock.html
      document.body.style.overflow = lock.body
      window.scrollTo(0, lock.y)
    }
    // The map skipped resizes while typing; let it catch up now.
    window.dispatchEvent(new Event('pl-kb-done'))
  }, [])

  const open = useCallback((field: Field) => {
    if (sourceRef.current === field) return
    baseline.current = Math.max(baseline.current, window.innerHeight, window.visualViewport ? window.visualViewport.height + window.visualViewport.offsetTop : 0)
    sourceRef.current = field
    kbSeen.current = false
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
    const track = () => {
      if (!sourceRef.current) baseline.current = Math.max(baseline.current, window.innerHeight)
    }
    track()
    window.addEventListener('resize', track)
    return () => window.removeEventListener('resize', track)
  }, [])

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

  useEffect(() => {
    if (!source) return
    const vv = window.visualViewport
    let hideTimer = 0
    const watch = () => {
      if (!document.contains(source.el)) { close(); return }
      const covered = place()
      if (covered > 120) {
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
    <div className="pl-kb-mirror" data-kb-mirror data-shown style={{ top: `${top}px` }} role="group" aria-label={source.label || undefined}>
      {source.label && <span className="pl-kb-mirror-label">{source.label}</span>}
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
    </div>,
    document.body,
  )
}
