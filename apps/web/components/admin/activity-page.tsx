'use client'

import { History } from 'lucide-react'
import type { AdminActivityDto } from '@safar/shared'
import { Empty } from '@/components/dash/me/parts'
import { Tabs } from '@/components/dash/pro/parts'
import { ActivityLines, useStep } from './activity'
import { CsvButton, FindBox, fits, Listed, PageHead, Refresh, saveCsv, useFilters, useLoad, useMore, useTyped } from './kit'
import { useA } from './words'

/** /admin/activity: the last 200 things that happened, in trips and here. */
export function ActivityPage() {
  const a = useA()
  const step = useStep()
  const list = useLoad<AdminActivityDto[]>('/admin/activity')
  const { get, set } = useFilters()
  const [typed, setTyped] = useTyped()
  const show = get('show') || 'all'
  const found = (list.data ?? []).filter((one) => fits(typed, one.who, one.about, step(one).text))
  const kept = found.filter((one) => show === 'all' || one.source === show)
  const { shown, more } = useMore(kept, `${show}|${typed}`, 40)
  return (
    <>
      <PageHead title={a('Activity log')} body={a('Who did what, and when')}>
        <CsvButton disabled={kept.length === 0} onClick={() => saveCsv('activity', [[a('When'), a('What'), a('Who'), a('About')], ...kept.map((one) => [one.at, step(one).text, one.who, one.about])])} />
        <Refresh busy={list.busy} onClick={() => void list.load()} />
      </PageHead>
      <Listed from={list} Icon={History} empty={a('Nothing has happened yet.')}>
        {() => (
          <>
            <div className="ad-bar-row">
              <Tabs value={show} label={a('What to show')} onPick={(id) => set({ show: id === 'all' ? '' : id })} options={[['all', 'All'], ['trip', 'Trips'], ['admin', 'Administrators']].map(([id, label]) => ({ id: id!, label: a(label!), count: found.filter((one) => id === 'all' || one.source === id).length }))} />
              <FindBox value={typed} label={a('Person, company or action')} onChange={setTyped} />
            </div>
            {kept.length === 0 ? <Empty Icon={History} title={a('Nothing matches.')} /> : <section className="sd-card"><ActivityLines rows={shown} />{more}</section>}
          </>
        )}
      </Listed>
    </>
  )
}
