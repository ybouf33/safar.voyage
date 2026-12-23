'use client'

import { useEffect, useRef, type ReactNode } from 'react'
import { AlertCircle, ArrowLeft, X } from 'lucide-react'
import { useSt } from '../start-i18n'

/**
 * One layer for every edit: a sheet from the bottom on phones, a card in the middle on wide
 * screens. The native dialog keeps focus inside, closes on Escape and stills the page behind.
 */
export function Sheet({
  open,
  title,
  note,
  error,
  onBack,
  onClose,
  children,
  foot,
}: {
  open: boolean
  title: string
  note?: ReactNode
  error?: string | null
  onBack?: () => void
  onClose: () => void
  children: ReactNode
  foot?: ReactNode
}) {
  const st = useSt()
  const ref = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = ref.current
    if (!node) return
    if (open) {
      delete node.dataset.closing
      if (!node.open) node.showModal()
      return
    }
    if (!node.open) return
    node.dataset.closing = ''
    const timer = window.setTimeout(() => {
      node.close()
      delete node.dataset.closing
    }, 240)
    return () => window.clearTimeout(timer)
  }, [open])

  useEffect(() => {
    body.current?.scrollTo({ top: 0 })
  }, [title])

  return (
    <dialog
      ref={ref}
      className="tp-sheet"
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="tp-sheet-in">
        <header>
          {onBack && (
            <button type="button" className="tp-round" aria-label={st('Back')} onClick={onBack}>
              <ArrowLeft size={18} className="rtl:rotate-180" aria-hidden="true" />
            </button>
          )}
          <h2>{title}</h2>
          <button type="button" className="tp-round" aria-label={st('Close')} onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div ref={body} className="tp-sheet-body">
          {note && <p className="tp-note">{note}</p>}
          {children}
        </div>
        {(foot || error) && (
          <footer>
            {error && (
              <p role="alert" className="tp-error">
                <AlertCircle size={16} aria-hidden="true" />
                {error}
              </p>
            )}
            {foot}
          </footer>
        )}
      </div>
    </dialog>
  )
}
