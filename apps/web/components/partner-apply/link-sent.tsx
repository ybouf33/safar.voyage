'use client'

import { useEffect, useRef, useState } from 'react'
import { Check, Copy, MessageCircle, Pencil, RotateCcw } from 'lucide-react'
import type { ApplicationDto } from '@safar/shared'
import type { Locale } from '@/components/landing/dictionary'
import { moduleSay } from '@/lib/module-words'
import { askLinkAgain } from './business'
import './steps.css'

const PAUSE_S = 60

/** After an application: the link to his account. Honest about whether WhatsApp took it, with the link itself to copy. */
export function LinkSent({ sent, locale, titleAs: Title = 'h3', onChange }: { sent: ApplicationDto; locale: Locale; titleAs?: 'h1' | 'h3'; /** Back to the last question, with everything he wrote. */ onChange: () => void }) {
  const say = moduleSay(locale)
  const head = useRef<HTMLHeadingElement>(null)
  const [left, setLeft] = useState(PAUSE_S)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  // What really happened to the message, not what we hoped: `sent` comes from the API.
  const [state, setState] = useState<{ sent: boolean; link?: string; reason?: string }>({ sent: sent.sent !== false, link: sent.link, reason: sent.reason })
  const [news, setNews] = useState<{ text: string; bad?: boolean } | null>(null)
  useEffect(() => head.current?.focus({ preventScroll: true }), [])
  useEffect(() => {
    if (left <= 0) return
    const timer = window.setTimeout(() => setLeft(left - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [left])

  const again = async () => {
    setBusy(true)
    setNews(null)
    try {
      const answer = await askLinkAgain(sent.ticket, locale)
      const took = answer.sent !== false
      setState({ sent: took, link: answer.link ?? state.link, reason: answer.reason })
      setNews(took
        ? { text: say('The link is on its way again.') }
        : { text: say('It still did not go out. Copy the link below and send it yourself.') })
      setLeft(PAUSE_S)
    } catch (caught) {
      setNews({ text: (caught as Error).message || say('The link could not be sent. Please try again.'), bad: true })
    } finally {
      setBusy(false)
    }
  }

  const copy = async () => {
    if (!state.link) return
    try {
      await navigator.clipboard.writeText(state.link)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2500)
    } catch {
      setCopied(false)
    }
  }

  const [before, after] = say('We are sending the link to your account to {phone}. Open it, choose your password, and you are in.').split('{phone}')
  return (
    <div className="pa pa-sent">
      <span className="pa-sent-mark">
        <MessageCircle aria-hidden="true" />
      </span>
      <Title ref={head} tabIndex={-1}>{say('Open the link on your WhatsApp')}</Title>
      {state.sent ? (
        <p>
          {before}
          <b dir="ltr">{sent.phone}</b>
          {after}
        </p>
      ) : (
        <>
          <p data-bad="">
            {say('WhatsApp did not take the message, so nothing has reached {phone} yet.', { phone: sent.phone })}
          </p>
          {state.link && (
            <>
              <p>{say('Copy this link and send it to him yourself. It opens his account and works once.')}</p>
              <p className="pa-link" dir="ltr">
                <code>{state.link}</code>
                <button type="button" className="pa-back" onClick={() => void copy()}>
                  {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                  {copied ? say('Copied') : say('Copy the link')}
                </button>
              </p>
            </>
          )}
        </>
      )}
      <p>{say('Our team checks your business before travellers can book it.')}</p>
      <p className="pa-sent-news" role="status" data-bad={news?.bad || undefined}>{news?.text}</p>
      <div>
        <button type="button" className="pa-back" disabled={busy} onClick={onChange}>
          <Pencil aria-hidden="true" />
          {say('Change the number')}
        </button>
        <button type="button" className="pa-back" disabled={busy || left > 0} onClick={() => void again()}>
          <RotateCcw aria-hidden="true" />
          {left > 0 ? say('Send again in {s} s', { s: left }) : say('Send the link again')}
        </button>
      </div>
    </div>
  )
}
