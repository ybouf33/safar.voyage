'use client'

import { useState, type FormEvent } from 'react'
import { MessageSquareText, Pencil, Star } from 'lucide-react'
import type { ReviewDto } from '@safar/shared'
import { apiFetch, apiPath } from '@/lib/api'
import { useDash } from './i18n'
import { Empty, Head } from './me/parts'
import { useW } from './me/words'
import { Tabs } from './pro/parts'
import { usePro } from './pro/store'
import { Stars } from './trip-care'

/** /partner/reviews — what travellers thought, and his replies. */
export function PartnerReviews() {
  const w = useW()
  const { t } = useDash()
  const { reviews } = usePro()
  const [tab, setTab] = useState<'all' | 'open'>('all')
  const all = reviews ?? []
  const open = all.filter((one) => !one.reply)
  const list = tab === 'open' ? open : all
  const average = all.length ? all.reduce((sum, one) => sum + one.rating, 0) / all.length : 0

  if (reviews === null) {
    return (
      <>
        <Head title={t('nav.reviews')} />
        <div className="sd-wait" aria-hidden="true"><span /><span /><span /></div>
      </>
    )
  }
  return (
    <>
      <Head title={t('nav.reviews')} body={w('Travellers can rate a confirmed service once their trip has started.')} />
      {all.length === 0 ? (
        <Empty Icon={Star} title={w('No reviews yet.')} />
      ) : (
        <div className="pro-reviews">
          <section className="sd-card pro-score">
            <b>{average.toFixed(1)}</b>
            <Stars value={Math.round(average)} />
            <small>{w('{a} out of 5 from {n} reviews', { a: average.toFixed(1), n: all.length })}</small>
            <ul>
              {[5, 4, 3, 2, 1].map((stars) => {
                const count = all.filter((one) => one.rating === stars).length
                return <li key={stars}><span>{stars}</span><Star size={13} aria-hidden="true" /><i><em style={{ width: `${(count / all.length) * 100}%` }} /></i><b>{count}</b></li>
              })}
            </ul>
          </section>
          <div>
            <Tabs
              label={t('nav.reviews')}
              value={tab}
              onPick={setTab}
              options={[
                { id: 'all', label: t('inbox.filter.all'), count: all.length },
                { id: 'open', label: w('Without a reply'), count: open.length },
              ]}
            />
            {list.length === 0 ? <Empty Icon={MessageSquareText} title={w('Every review has your reply.')} /> : <ul className="sd-rows">{list.map((one) => <ReviewCard key={one.id} review={one} />)}</ul>}
          </div>
        </div>
      )}
    </>
  )
}

function ReviewCard({ review }: { review: ReviewDto }) {
  const w = useW()
  const { t, date } = useDash()
  const { setReviews, say, cityName } = usePro()
  const [writing, setWriting] = useState(false)
  const [text, setText] = useState(review.reply ?? '')
  const [busy, setBusy] = useState(false)

  async function send(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      setReviews(await apiFetch<ReviewDto[]>(apiPath(`/partner/reviews/${review.id}/reply`), { method: 'POST', body: JSON.stringify({ reply: text.trim() }) }))
      setWriting(false)
      say(w('Your reply is online'))
    } catch (caught) {
      say(caught instanceof Error && !(caught instanceof TypeError) ? w(caught.message) : w('Something went wrong.'), { bad: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="sd-card pro-review">
      <header>
        <span className="sd-face">{(review.travellerName.trim()[0] || 'S').toUpperCase()}</span>
        <span className="sd-two"><b>{review.travellerName}</b><small>{[review.serviceTitle, cityName(review.city), date(review.createdAt)].join(' · ')}</small></span>
        <Stars value={review.rating} />
      </header>
      {review.comment && <p>{review.comment}</p>}
      {writing ? (
        <form onSubmit={send}>
          <textarea className="pro-input" aria-label={w('Your answer')} placeholder={w('Your answer')} rows={3} maxLength={1000} autoFocus value={text} onChange={(event) => setText(event.target.value)} />
          <div className="sd-buttons">
            <button type="submit" className="sd-main" disabled={busy || !text.trim()}>{w('Send')}</button>
            <button type="button" className="sd-soft" disabled={busy} onClick={() => setWriting(false)}>{t('common.cancel')}</button>
          </div>
        </form>
      ) : (
        <>
          {review.reply && <blockquote><b>{review.partnerName}</b>{review.reply}</blockquote>}
          <button type="button" className="sd-soft" onClick={() => setWriting(true)}>{review.reply ? <Pencil size={16} aria-hidden="true" /> : <MessageSquareText size={16} aria-hidden="true" />}{review.reply ? t('common.edit') : w('Reply')}</button>
        </>
      )}
    </li>
  )
}
