'use client'

import { useEffect, useRef, useState } from 'react'
import { MessageCircle, Pencil, RotateCcw } from 'lucide-react'
import type { ApplicationDto } from '@safar/shared'
import type { Locale } from '@/components/landing/dictionary'
import { moduleSay } from '@/lib/module-words'
import { askLinkAgain } from './business'
import './steps.css'

const PAUSE_S = 60

/** After an application: the link to his account is on its way to his WhatsApp. The same on both forms. */
export function LinkSent({ sent, locale, titleAs: Title = 'h3', onChange }: { sent: ApplicationDto; locale: Locale; titleAs?: 'h1' | 'h3'; /** Back to the last question, with everything he wrote. */ onChange: () => void }) {
  const say = moduleSay(locale)
  const head = useRef<HTMLHeadingElement>(null)
  const [left, setLeft] = useState(PAUSE_S)
  const [busy, setBusy] = useState(false)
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
      await askLinkAgain(sent.ticket, locale)
      setNews({ text: say('The link is on its way again.') })
      setLeft(PAUSE_S)
    } catch (caught) {
      setNews({ text: (caught as Error).message || say('The link could not be sent. Please try again.'), bad: true })
    } finally {
      setBusy(false)
    }
  }

  const [before, after] = say('We are sending the link to your account to {phone}. Open it, choose your password, and you are in.').split('{phone}')
  return (
    <div className="pa pa-sent">
      <span className="pa-sent-mark">
        <MessageCircle aria-hidden="true" />
      </span>
      <Title ref={head} tabIndex={-1}>{say('Open the link on your WhatsApp')}</Title>
      <p>
        {before}
        <b dir="ltr">{sent.phone}</b>
        {after}
      </p>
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
