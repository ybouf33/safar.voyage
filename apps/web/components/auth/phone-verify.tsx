'use client'

import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent, type ReactNode } from 'react'
import { ArrowRight, ClipboardPaste, MessageCircle, Pencil, RotateCcw } from 'lucide-react'
import { ApiError, apiFetch, apiPath } from '@/lib/api'
import { cn } from '@/lib/utils'

type Translate = (text: string, vars?: Record<string, string | number>) => string
const same: Translate = (text, vars) => {
  let out = text
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v))
  return out
}

/** Sign-up step 1: asks the API to send a 6-digit code to the number on WhatsApp. */
export async function requestPhoneCode(input: { phone: string; email?: string; locale?: string }) {
  try {
    return await apiFetch<{ whatsappAvailable: boolean; expiresInSeconds: number; resendInSeconds: number }>(apiPath('/auth/phone/code'), {
      method: 'POST',
      body: JSON.stringify(input),
    })
  } catch (error) {
    // A code went to this number less than a minute ago: it is still valid, so go on to the code step.
    if (error instanceof ApiError && error.status === 429 && /wait a minute/i.test(error.message)) return null
    throw error
  }
}

/** True when the value looks like "+<country code><number>". */
export const isIntlPhone = (value: string) => /^\+[1-9]\d{7,14}$/.test(value.replace(/[^\d+]/g, ''))

const LENGTH = 6

/** The code in what was copied, also when that is the whole WhatsApp message. */
const codeIn = (text: string) => /(?<!\d)\d{6}(?!\d)/.exec(text)?.[0] ?? text.replace(/\D/g, '').slice(0, LENGTH)

/**
 * Six boxes for the WhatsApp code, a button to paste it, a resend timer and a way back. Calls
 * onComplete with the code once all six digits are in. Used at the sign-up and for a new password.
 */
export function CodeStep({
  phone,
  said,
  go = 'Verify and create my account',
  back = 'Change number',
  help,
  busy,
  error,
  onComplete,
  onResend,
  onBack,
  t = same,
}: {
  phone?: string
  /** Where the code went, when the number is not to be shown. */
  said?: string
  /** The words of the two buttons, before translation. */
  go?: string
  back?: string
  help?: ReactNode
  busy: boolean
  error: string | null
  onComplete: (code: string) => void
  onResend: () => Promise<void>
  onBack: () => void
  t?: Translate
}) {
  const [digits, setDigits] = useState<string[]>(Array(LENGTH).fill(''))
  const [left, setLeft] = useState(60)
  const [resending, setResending] = useState(false)
  const boxes = useRef<(HTMLInputElement | null)[]>([])
  // Browsers only let a page read the clipboard over https, or on this computer itself.
  const [canPaste, setCanPaste] = useState(false)
  useEffect(() => setCanPaste(typeof navigator.clipboard?.readText === 'function'), [])

  useEffect(() => {
    boxes.current[0]?.focus()
  }, [])
  useEffect(() => {
    if (left <= 0) return
    const timer = window.setTimeout(() => setLeft((value) => value - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [left])
  // A wrong code empties the boxes so the next try starts clean.
  useEffect(() => {
    if (!error) return
    setDigits(Array(LENGTH).fill(''))
    boxes.current[0]?.focus()
  }, [error])

  const fill = (next: string[]) => {
    setDigits(next)
    if (next.every(Boolean)) onComplete(next.join(''))
  }
  const type = (index: number, raw: string) => {
    const value = raw.length > LENGTH ? codeIn(raw) : raw.replace(/\D/g, '')
    if (!value) return
    const next = [...digits]
    for (let i = 0; i < value.length && index + i < LENGTH; i++) next[index + i] = value[i]!
    boxes.current[Math.min(index + value.length, LENGTH - 1)]?.focus()
    fill(next)
  }
  const key = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace') {
      event.preventDefault()
      const next = [...digits]
      if (next[index]) next[index] = ''
      else if (index > 0) {
        next[index - 1] = ''
        boxes.current[index - 1]?.focus()
      }
      setDigits(next)
    } else if (event.key === 'ArrowLeft' && index > 0) boxes.current[index - 1]?.focus()
    else if (event.key === 'ArrowRight' && index < LENGTH - 1) boxes.current[index + 1]?.focus()
  }
  const paste = (event: ClipboardEvent<HTMLInputElement>) => {
    const value = codeIn(event.clipboardData.getData('text'))
    if (!value) return
    event.preventDefault()
    type(0, value)
  }
  const pasteCopied = async () => {
    try {
      const value = codeIn(await navigator.clipboard.readText())
      if (value) return type(0, value)
    } catch {
      // He said no to the browser: the boxes take the code by hand.
    }
    boxes.current[0]?.focus()
  }

  return (
    <div className="cs tw-step">
      <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-[18px] bg-gradient-to-b from-[#34d399] to-[#16a34a] text-white shadow-[0_14px_28px_-14px_rgba(22,163,74,0.9)]">
        <MessageCircle className="h-7 w-7" aria-hidden="true" />
      </span>
      <h2 className="cs-title mt-3 text-center font-serif text-[24px] font-bold leading-tight text-[#1e2139]">{t('Check your WhatsApp')}</h2>
      <p className="cs-text mx-auto mt-1 max-w-xs text-center text-[13px] leading-relaxed text-[#6b7280]">
        {said ?? (
          <>
            {t('We sent a 6-digit code to')}{' '}
            <b dir="ltr" className="whitespace-nowrap font-bold text-[#1e2139]">{phone}</b>
          </>
        )}
      </p>

      <div dir="ltr" className="mt-5 flex justify-center gap-2" role="group" aria-label={t('Verification code')}>
        {digits.map((digit, index) => (
          <input
            key={index}
            ref={(el) => {
              boxes.current[index] = el
            }}
            value={digit}
            onChange={(event) => type(index, event.target.value)}
            onKeyDown={(event) => key(index, event)}
            onPaste={paste}
            onFocus={(event) => event.target.select()}
            inputMode="numeric"
            autoComplete={index === 0 ? 'one-time-code' : 'off'}
            disabled={busy}
            aria-label={t('Digit {n}', { n: index + 1 })}
            className={cn(
              'cs-box h-14 w-11 rounded-[18px] border bg-[#fffdfb] text-center text-[22px] font-extrabold tabular-nums text-[#1e2139] outline-none transition-all focus:border-safar-orange focus:bg-white focus:ring-4 focus:ring-safar-orange sm:w-12',
              error ? 'border-red-300' : digit ? 'border-[#f7c7a4]' : 'border-[#f0e4da]',
            )}
          />
        ))}
      </div>

      {canPaste && (
        <button type="button" className="cs-paste" disabled={busy} onClick={() => void pasteCopied()}>
          <ClipboardPaste size={17} aria-hidden="true" />
          {t('Paste the code')}
        </button>
      )}

      {error ? (
        <p role="alert" className="mt-3 text-center text-[12.5px] font-semibold text-red-600">{error}</p>
      ) : (
        <p className="mt-3 text-center text-[12px] text-[#9ca3af]">{busy ? t('Checking the code…') : t('The code expires in 10 minutes.')}</p>
      )}

      <button
        type="button"
        disabled={busy || digits.some((d) => !d)}
        onClick={() => onComplete(digits.join(''))}
        className="cs-go group mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full text-[14px] font-bold text-white shadow-[0_14px_28px_-12px_rgba(168,67,26,0.95)] transition-all active:scale-[0.98] disabled:opacity-50 bg-safar-orange"
      >
        {busy ? t('Checking the code…') : t(go)}
        <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
      </button>

      <div className="cs-foot mt-3 flex items-center justify-between text-[12.5px] font-bold">
        <button type="button" onClick={onBack} disabled={busy} className="inline-flex items-center gap-1.5 text-[#6b7280] hover:text-[#1e2139]">
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          {t(back)}
        </button>
        <button
          type="button"
          disabled={busy || resending || left > 0}
          onClick={async () => {
            setResending(true)
            try {
              await onResend()
              setLeft(60)
              setDigits(Array(LENGTH).fill(''))
              boxes.current[0]?.focus()
            } finally {
              setResending(false)
            }
          }}
          className="inline-flex items-center gap-1.5 text-safar-orangeInk disabled:text-[#c3c6d0]"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          {left > 0 ? t('Resend in {s}s', { s: left }) : resending ? t('Sending…') : t('Resend code')}
        </button>
      </div>
      {help}
    </div>
  )
}
