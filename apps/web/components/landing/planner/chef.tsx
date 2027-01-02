'use client'

import { Check, ChefHat } from 'lucide-react'
import { cleanServiceTitle, isHouseChef, type ChefEvenings, type ServiceDto } from '@safar/shared'
import { useSt } from '../start-i18n'
import { Segmented } from './parts'
import { Picture } from './plan-days'
import { usePlan } from './use-planner'

/** A private chef where he sleeps: none, for one dinner, or every evening. Nothing shows while no chef cooks in his cities. */
export function ChefChoice() {
  const plan = usePlan()
  const st = useSt()
  const { chef } = plan.draft
  if (!plan.chefsAround) return null
  const pick = (id: string | null) => chef && plan.set({ chef: { ...chef, id } })
  const row = (id: string | null, picture: React.ReactNode, title: string, by: string, price: string) => {
    const on = plan.chefId === id
    return (
      <li key={id ?? 'any'}>
        <button type="button" className="pl-item" data-on={on || undefined} aria-pressed={on} onClick={() => pick(id)}>
          {picture}
          <span className="pl-item-text">
            <b dir="auto">{title}</b>
            <i dir="auto">{by}</i>
            {price && <small>{price}</small>}
          </span>
          {on && <em><Check size={18} aria-hidden="true" /></em>}
        </button>
      </li>
    )
  }
  const dinner = (one: ServiceDto) => plan.money(one.unit === 'person' ? one.priceCents * plan.people : one.priceCents)
  return (
    <div className="pl-pace">
      <div className="pl-pace-head">
        <span className="pl-label">{st('Private chef')}</span>
        <span className="pl-hint">{st('Dinner cooked at your stay')}</span>
      </div>
      <Segmented<ChefEvenings | 'none'>
        label={st('Private chef')}
        value={chef?.evenings ?? 'none'}
        options={[
          { value: 'none', label: st('No chef') },
          { value: 'one', label: st('One dinner') },
          { value: 'all', label: st('Every evening') },
        ]}
        onChange={(evenings) => plan.set({ chef: evenings === 'none' ? null : { evenings, id: chef?.id ?? null } })}
      />
      {chef && (
        <ul className="pl-swap pl-chefs">
          {row(null, <span className="pl-item-pic" aria-hidden="true"><ChefHat size={19} /></span>, st('Choose for me'), st('The chef of your stay first, when it has one'), '')}
          {plan.chefs.map((one) =>
            row(one.id, <Picture service={one} />, cleanServiceTitle(one.title), [isHouseChef(one) ? st('The chef of your stay') : st('Comes to your stay'), cleanServiceTitle(one.terms?.name)].filter(Boolean).join(' · '), st('{price} per dinner for your group', { price: dinner(one) })),
          )}
        </ul>
      )}
    </div>
  )
}
