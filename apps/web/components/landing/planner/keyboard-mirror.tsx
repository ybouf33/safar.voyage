'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { useSt } from '../start-i18n'

type Field = HTMLInputElement | HTMLTextAreaElement
type Source = { el: Field; label: string; placeholder: string; dir: string }
const TYPES = ['', 'text', 'search', 'tel', 'email', 'number', 'password', 'url']

function eligible(node: EventTarget | null): Field | null {
  if (!(node instanceof HTMLElement) || node.closest('[data-kb-mirror]') || !node.closest('.pl')) return null
  const field = node instanceof HTMLTextAreaElement ? node : node instanceof HTMLInputElement && TYPES.includes(node.type) ? node : null
  return field && !field.disabled && !field.readOnly ? field : null
}
function labelOf(field: Field): string {
  const head = field.closest('label')?.querySelector('.pl-time-head small, small, .pl-label')?.textContent?.trim()
  if (head) return head
  const aria = field.getAttribute('aria-label')?.trim()
  if (aria) return aria
  if (field.id) {
    const text = document.querySelector(`label[for="${CSS.escape(field.id)}"]`)?.querySelector('small, .pl-label')?.textContent?.trim()
    if (text) return text
  }
  return field.placeholder || ''
}

/**
 * Display-only copy of the field being typed in, floating above the keyboard.
 * The ORIGINAL field keeps focus the whole time, so the keyboard can never be
 * dismissed by a focus transfer; this bar only mirrors its text. It appears
 * only while the keyboard is actually open and goes away with it.
 */
export function KeyboardMirror() {
  const st = useSt()
  const [source, setSource] = useState<Source | null>(null)
  const [value, setValue] = useState('')
  const [bottom, setBottom] = useState(0)
  const sourceRef = useRef<Field | null>(null)
  const kbRef = useRef(0)
  const kbSeen = useRef(false)

  const close = useCallback((blurOriginal: boolean) => {
    const original = sourceRef.current
    sourceRef.current = null
    kbSeen.current = false
    setSource(null)
    setBottom(0)
    if (blurOriginal) original?.blur()
  }, [])

  useEffect(() => {
    const onFocusIn = (event: FocusEvent) => {
      const field = eligible(event.target)
      if (!field || sourceRef.current === field) return
      if (!(window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 1000)) return
      sourceRef.current = field
      kbSeen.current = false
      setValue(field.value)
      setSource({ el: field, label: labelOf(field), placeholder: field.placeholder || '', dir: field.dir || '' })
    }
    const onFocusOut = (event: FocusEvent) => {
      if (sourceRef.current && event.target === sourceRef.current && !eligible(event.relatedTarget)) {
        // Original lost focus for real (tap elsewhere, step change): copy goes.
        window.setTimeout(() => {
          if (sourceRef.current && document.activeElement !== sourceRef.current) close(false)
        }, 60)
      }
    }
    document.addEventListener('focusin', onFocusIn)
    document.addEventListener('focusout', onFocusOut)
    return () => {
      document.removeEventListener('focusin', onFocusIn)
      document.removeEventListener('focusout', onFocusOut)
    }
  }, [close])

  useEffect(() => {
    if (!source) return
    const original = source.el
    const viewport = window.visualViewport
    let hideTimer = 0
    const place = () => {
      const height = viewport ? viewport.height : window.innerHeight
      const top = viewport ? viewport.offsetTop : 0
      const covered = Math.max(0, Math.round(window.innerHeight - height - top))
      kbRef.current = covered
      setBottom(covered)
      if (covered > 120) {
        kbSeen.current = true
        window.clearTimeout(hideTimer)
      } else if (kbSeen.current && covered < 60) {
        window.clearTimeout(hideTimer)
        hideTimer = window.setTimeout(() => {
          if (kbRef.current < 60) close(true)
        }, 250)
      }
    }
    place()
    viewport?.addEventListener('resize', place)
    viewport?.addEventListener('scroll', place)
    const sync = () => setValue(original.value)
    original.addEventListener('input', sync)
    original.addEventListener('change', sync)
    const watch = window.setInterval(() => {
      if (!document.contains(original)) close(false)
    }, 400)
    return () => {
      viewport?.removeEventListener('resize', place)
      viewport?.removeEventListener('scroll', place)
      original.removeEventListener('input', sync)
      original.removeEventListener('change', sync)
      window.clearInterval(watch)
      window.clearTimeout(hideTimer)
    }
  }, [source, close])

  if (!source) return null
  return (
    <div className="pl-kb-mirror" data-kb-mirror data-shown={bottom > 120 || undefined} style={{ bottom: `${bottom}px` }} role="group" aria-label={source.label || undefined}>
      {source.label && <span className="pl-kb-mirror-label">{source.label}</span>}
      <span className="pl-kb-mirror-text" dir={source.dir || undefined} data-empty={!value || undefined}>
        {value || source.placeholder}
        <i aria-hidden="true" />
      </span>
      <button type="button" className="pl-kb-mirror-done" onPointerDown={(event) => event.preventDefault()} onClick={() => close(true)}>
        <Check size={17} strokeWidth={2.6} aria-hidden="true" />
        {st('Done')}
      </button>
    </div>
  )
}
