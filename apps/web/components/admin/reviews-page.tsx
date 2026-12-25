'use client'

import { Star, Trash2 } from 'lucide-react'
import type { ReviewDto } from '@safar/shared'
import { useDash } from '@/components/dash/i18n'
import { Empty } from '@/components/dash/me/parts'
import { Tabs } from '@/components/dash/pro/parts'
import { Stars } from '@/components/dash/trip-care'
import { FindBox, fits, Listed, PageHead, Refresh, useAct, useFilters, useHub, useLoad, useMore, useTyped } from './kit'
import { useA } from './words'

export function ReviewItem({ review, onDelete }: { review: ReviewDto; onDelete?: () => void }) {
  const a = useA()
  const { date } = useDash()
  return (
    <li className="adm-item">
      <div>
        <p className="sd-two"><b>{review.serviceTitle}</b><small>{review.travellerName} · {review.partnerName} · {review.city} · {date(review.createdAt)}</small></p>
        <Stars value={review.rating} />
        {onDelete && <button type="button" className="sd-icon" aria-label={a('Delete this review')} title={a('Delete this review')} onClick={onDelete}><Trash2 size={18} aria-hidden="true" /></button>}
      </div>
      {review.comment && <p>{review.comment}</p>}
      {review.reply && <p className="ad-said"><b>{review.partnerName}:</b> {review.reply}</p>}
    </li>
  )
}

/** /admin/reviews: what travellers wrote, lowest marks one tap away. */
export function AdminReviewsPage() {
  const a = useA()
  const { ask } = useHub()
  const { act } = useAct()
  const list = useLoad<ReviewDto[]>('/admin/reviews')
  const { get, set } = useFilters()
  const [typed, setTyped] = useTyped()
  const rows = list.data ?? []
  const stars = get('stars')
  const found = rows.filter((one) => fits(typed, one.serviceTitle, one.partnerName, one.travellerName, one.city, one.comment))
  const kept = found.filter((one) => !stars || (stars === 'low' ? one.rating <= 2 : one.rating === Number(stars)))
  const { shown, more } = useMore(kept, `${stars}|${typed}`, 20)
  const average = rows.length > 0 ? rows.reduce((sum, one) => sum + one.rating, 0) / rows.length : 0
  const remove = async (review: ReviewDto) => {
    if (!(await ask({ title: a('Delete this review?'), body: a('It disappears from the page of the partner too. This cannot be undone.'), yes: a('Delete for good'), bad: true }))) return
    const next = await act<ReviewDto[]>(review.id, `/admin/reviews/${review.id}`, { method: 'DELETE' }, a('Review deleted.'))
    if (next) list.setData(next)
  }
  return (
    <>
      <PageHead title={a('Reviews')} body={rows.length > 0 ? a('{a} out of 5 from {n} reviews', { a: average.toFixed(1), n: rows.length }) : a('What travellers say after the trip')}><Refresh busy={list.busy} onClick={() => void list.load()} /></PageHead>
      <Listed from={list} Icon={Star} empty={a('No reviews yet.')} body={a('Travellers can rate a confirmed service once their trip has started.')}>
        {() => (
          <>
            <div className="ad-bar-row">
              <Tabs value={stars || 'all'} label={a('Rating')} onPick={(id) => set({ stars: id === 'all' ? '' : id })} options={[{ id: 'all', label: a('All'), count: found.length }, ...[5, 4, 3].map((n) => ({ id: String(n), label: `${n} ★`, count: found.filter((one) => one.rating === n).length })), { id: 'low', label: a('2 ★ or less'), count: found.filter((one) => one.rating <= 2).length }]} />
              <FindBox value={typed} label={a('Service, partner or traveller')} onChange={setTyped} />
            </div>
            {kept.length === 0 ? <Empty Icon={Star} title={a('Nothing matches.')} /> : <section className="sd-card"><ul>{shown.map((one) => <ReviewItem key={one.id} review={one} onDelete={() => void remove(one)} />)}</ul></section>}
            {more}
          </>
        )}
      </Listed>
    </>
  )
}
