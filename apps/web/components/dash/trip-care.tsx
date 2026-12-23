'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Star } from 'lucide-react'
import { cleanServiceTitle, type PlanItemDto, type ReviewDto, type TripMessageDto } from '@safar/shared'
import { BTN_OUTLINE, BTN_TEAL, CARD, INPUT } from '@/components/admin/styles'
import { AdminError } from '@/components/admin/ui'
import { useTx } from '@/components/admin/wa-i18n'
import { apiFetch, apiPath } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useDash } from './i18n'

export function Stars({ value, onChange }: { value: number; onChange?: (value: number) => void }) {
  const tx = useTx()
  if (!onChange) {
    return (
      <span role="img" aria-label={tx('{n} out of 5', { n: value })} className="inline-flex gap-0.5">
        {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={cn('h-4 w-4', n <= value ? 'fill-sneat-gold text-sneat-gold' : 'text-sneat-faint')} aria-hidden="true" />)}
      </span>
    )
  }
  return (
    <span className="inline-flex">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" aria-label={tx('{n} out of 5', { n })} aria-pressed={n === value} onClick={() => onChange(n)} className="flex h-10 w-10 items-center justify-center rounded-md transition-transform hover:scale-110">
          <Star className={cn('h-6 w-6', n <= value ? 'fill-sneat-gold text-sneat-gold' : 'text-sneat-faint')} aria-hidden="true" />
        </button>
      ))}
    </span>
  )
}

/** Conversation about one trip between the traveller and the Safar team. */
export function TripChat({ planId, as, onSent }: { planId: string; as: 'traveller' | 'admin'; onSent?: () => void }) {
  const tx = useTx()
  const { dateTime } = useDash()
  const path = apiPath(as === 'admin' ? `/admin/plans/${planId}/messages` : `/me/plans/${planId}/messages`)
  const [messages, setMessages] = useState<TripMessageDto[] | null>(null)
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => apiFetch<TripMessageDto[]>(path).then(setMessages).catch(() => undefined), [path])
  useEffect(() => {
    setMessages(null)
    void load()
    const timer = window.setInterval(() => document.visibilityState === 'visible' && void load(), 15_000)
    return () => window.clearInterval(timer)
  }, [load])

  async function send(event: FormEvent) {
    event.preventDefault()
    if (!body.trim()) return
    setBusy(true)
    setError(null)
    try {
      setMessages(await apiFetch<TripMessageDto[]>(path, { method: 'POST', body: JSON.stringify({ body }) }))
      setBody('')
      onSent?.()
    } catch {
      setError(tx('The message was not sent. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={`${CARD} p-5`}>
      <h3 className="text-lg font-semibold text-sneat-ink">{as === 'admin' ? tx('Messages with the traveller') : tx('Ask the Safar team')}</h3>
      <div aria-live="polite" className="mt-4 flex max-h-80 flex-col gap-2.5 overflow-y-auto">
        {messages?.length === 0 ? <p className="text-sm text-sneat-muted">{tx('No messages yet.')}</p> : null}
        {messages?.map((message) => {
          const mine = message.author === as
          return (
            <div key={message.id} className={cn('max-w-[85%] rounded-lg px-3.5 py-2.5', mine ? 'self-end bg-sneat-teal text-white' : 'self-start bg-sneat-tint text-sneat-ink')}>
              <p className="whitespace-pre-line break-words text-sm">{message.body}</p>
              <p className={cn('mt-1 text-[11px]', mine ? 'text-white' : 'text-sneat-muted')}>{message.author === 'admin' ? 'Safar' : message.authorName} · {dateTime(message.createdAt)}</p>
            </div>
          )
        })}
      </div>
      {error ? <AdminError message={error} className="mt-3" /> : null}
      <form onSubmit={send} className="mt-4 flex items-end gap-2">
        <textarea aria-label={tx('Your message')} placeholder={tx('Your message')} rows={2} maxLength={2000} value={body} onChange={(event) => setBody(event.target.value)} className={`${INPUT} h-auto flex-1 resize-none py-2`} />
        <button type="submit" disabled={busy || !body.trim()} className={BTN_TEAL}>{tx('Send')}</button>
      </form>
    </section>
  )
}

export function ReviewRow({ item, review, onSaved }: { item: PlanItemDto; review?: ReviewDto; onSaved: (rows: ReviewDto[]) => void }) {
  const tx = useTx()
  const [editing, setEditing] = useState(!review)
  const [rating, setRating] = useState(review?.rating ?? 0)
  const [comment, setComment] = useState(review?.comment ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    setBusy(true)
    setError(null)
    try {
      onSaved(await apiFetch<ReviewDto[]>(apiPath(`/me/items/${item.id}/review`), { method: 'POST', body: JSON.stringify({ rating, comment }) }))
      setEditing(false)
    } catch (caught) {
      setError(caught instanceof Error ? tx(caught.message) : tx('Something went wrong.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="py-4">
      <p className="font-medium text-sneat-ink">{cleanServiceTitle(item.service?.title)}</p>
      {editing ? (
        <div className="mt-1 space-y-2">
          <Stars value={rating} onChange={setRating} />
          <textarea aria-label={tx('Your review')} placeholder={tx('Your review')} rows={2} maxLength={1000} value={comment} onChange={(event) => setComment(event.target.value)} className={`${INPUT} h-auto resize-none py-2`} />
          {error ? <AdminError message={error} /> : null}
          <button type="button" disabled={busy || rating === 0} onClick={() => void save()} className={BTN_TEAL}>{tx('Save review')}</button>
        </div>
      ) : (
        <div className="mt-1.5 space-y-1.5">
          <Stars value={rating} />
          {comment ? <p className="text-sm text-sneat-muted">{comment}</p> : null}
          {review?.reply ? <p className="rounded-md bg-sneat-tint px-3 py-2 text-sm text-sneat-ink"><b className="font-semibold">{review.partnerName}</b>: {review.reply}</p> : null}
          <button type="button" onClick={() => setEditing(true)} className={BTN_OUTLINE}>{tx('Edit')}</button>
        </div>
      )}
    </li>
  )
}

/** Lets the traveller rate each confirmed service once the trip has started. */
export function TripReviews({ items, startDate, cancelled }: { items: PlanItemDto[]; startDate: string; cancelled: boolean }) {
  const tx = useTx()
  const [reviews, setReviews] = useState<ReviewDto[] | null>(null)
  const accepted = items.filter((item) => item.status === 'accepted')
  const open = !cancelled && accepted.length > 0 && startDate <= new Date().toISOString().slice(0, 10)
  useEffect(() => {
    if (open) apiFetch<ReviewDto[]>(apiPath('/me/reviews')).then(setReviews).catch(() => undefined)
  }, [open])
  if (!open || !reviews) return null
  return (
    <section className={`${CARD} p-5`}>
      <h3 className="text-lg font-semibold text-sneat-ink">{tx('Rate your trip')}</h3>
      <ul className="divide-y divide-sneat-line">
        {accepted.map((item) => <ReviewRow key={item.id} item={item} review={reviews.find((review) => review.planItemId === item.id)} onSaved={setReviews} />)}
      </ul>
    </section>
  )
}

/** Reviews list: partners answer, admins can remove. */
export function ReviewsPage({ as }: { as: 'partner' | 'admin' }) {
  const tx = useTx()
  const { date } = useDash()
  const base = as === 'admin' ? '/admin/reviews' : '/partner/reviews'
  const [rows, setRows] = useState<ReviewDto[] | null>(null)
  const [answering, setAnswering] = useState<string | null>(null)
  const [reply, setReply] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const call = useCallback(
    async (path: string, init?: RequestInit) => {
      setBusy(true)
      setError(null)
      try {
        setRows(await apiFetch<ReviewDto[]>(apiPath(path), init))
        setAnswering(null)
      } catch (caught) {
        setError(caught instanceof Error ? tx(caught.message) : tx('Something went wrong.'))
      } finally {
        setBusy(false)
      }
    },
    [tx],
  )
  useEffect(() => void call(base), [call, base])

  const average = rows?.length ? rows.reduce((sum, row) => sum + row.rating, 0) / rows.length : 0
  return (
    <div>
      <div className="mb-5">
        <h1 className="text-xl font-semibold text-sneat-ink sm:text-2xl">{tx('Reviews')}</h1>
        <p className="mt-1 text-sm text-sneat-muted">
          {rows?.length ? tx('{a} out of 5 from {n} reviews', { a: average.toFixed(1), n: rows.length }) : tx('Travellers can rate a confirmed service once their trip has started.')}
        </p>
      </div>
      {error ? <AdminError message={error} className="mb-5" /> : null}
      <section className={`${CARD} px-5 sm:px-6`}>
        {rows?.length === 0 ? <p className="py-10 text-center text-sm text-sneat-muted">{tx('No reviews yet.')}</p> : null}
        <ul className="divide-y divide-sneat-line">
          {rows?.map((row) => (
            <li key={row.id} className="py-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-sneat-ink">{row.serviceTitle}</p>
                  <p className="mt-0.5 text-[13px] text-sneat-muted">{row.travellerName} · {as === 'admin' ? `${row.partnerName} · ` : ''}{row.city} · {date(row.createdAt)}</p>
                </div>
                <Stars value={row.rating} />
              </div>
              {row.comment ? <p className="mt-2 max-w-[75ch] text-sm text-sneat-ink">{row.comment}</p> : null}
              {row.reply && answering !== row.id ? <p className="mt-3 max-w-[75ch] rounded-md bg-sneat-tint px-3 py-2 text-sm text-sneat-ink"><b className="font-semibold">{row.partnerName}</b>: {row.reply}</p> : null}
              {as === 'admin' ? (
                <button type="button" disabled={busy} onClick={() => window.confirm(tx('Delete this review for good?')) && void call(`/admin/reviews/${row.id}`, { method: 'DELETE' })} className={`${BTN_OUTLINE} mt-3 hover:!border-sneat-red hover:!text-sneat-red`}>{tx('Delete')}</button>
              ) : answering === row.id ? (
                <div className="mt-3 space-y-2">
                  <textarea aria-label={tx('Your answer')} placeholder={tx('Your answer')} rows={2} maxLength={1000} value={reply} onChange={(event) => setReply(event.target.value)} className={`${INPUT} h-auto resize-none py-2`} />
                  <button type="button" disabled={busy || !reply.trim()} onClick={() => void call(`/partner/reviews/${row.id}/reply`, { method: 'POST', body: JSON.stringify({ reply }) })} className={BTN_TEAL}>{tx('Save')}</button>
                </div>
              ) : (
                <button type="button" onClick={() => { setAnswering(row.id); setReply(row.reply ?? '') }} className={`${BTN_OUTLINE} mt-3`}>{row.reply ? tx('Edit') : tx('Answer')}</button>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
