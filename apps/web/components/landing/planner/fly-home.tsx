'use client'

import { Plane } from 'lucide-react'
import type { Airport } from '@safar/shared'
import { placeName } from '../home/names'
import { useLanguage } from '../language'
import { useSt } from '../start-i18n'
import { Opt } from './parts'

/** Where he flies home from: the airport he lands at, until he says otherwise. */
export function FlyHome({ airports, code, home, onPick }: { airports: Airport[]; code: string | null; home: string | null; onPick: (code: string) => void }) {
  const st = useSt()
  const { locale } = useLanguage()
  const landing = airports.find((one) => one.code === code)
  if (!landing || airports.length < 2) return null
  return (
    <>
      <p className="pl-swap-label">{st('Which city do you fly home from?')}</p>
      <div className="pl-kinds" role="group" aria-label={st('Which city do you fly home from?')}>
        {[landing, ...airports.filter((one) => one !== landing)].map((one) => (
          <Opt key={one.code} on={one.code === (home ?? code)} className="pl-kind" onPick={() => onPick(one.code)}>
            <Plane size={16} aria-hidden="true" />
            <span>{one === landing ? st('{city} (same as arrival)', { city: placeName(one.city, locale) }) : `${placeName(one.city, locale)} · ${one.code}`}</span>
          </Opt>
        ))}
      </div>
    </>
  )
}
