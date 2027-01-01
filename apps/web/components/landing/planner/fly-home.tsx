'use client'

import { Plane } from 'lucide-react'
import type { Airport } from '@safar/shared'
import { placeName } from '../home/names'
import { useLanguage } from '../language'
import { useSt } from '../start-i18n'
import { CardRow, Opt } from './parts'

/** Where he flies home from: the airport he lands at, until he says otherwise.
 *  Same cards as the arrival cities — orange circle, logo, city, airport code. */
export function FlyHome({ airports, code, home, onPick }: { airports: Airport[]; code: string | null; home: string | null; onPick: (code: string) => void }) {
  const st = useSt()
  const { locale } = useLanguage()
  const landing = airports.find((one) => one.code === code)
  if (!landing || airports.length < 2) return null
  return (
    <CardRow chosen={home ?? code} label={st('Which city do you fly home from?')} className="pl-cards--airports">
      {airports.map((one) => (
        <Opt key={one.code} on={one.code === (home ?? code)} className="pl-airport" onPick={() => onPick(one.code)}>
          <i className="pl-airport-mark">
            <Plane size={16} aria-hidden="true" />
          </i>
          <span className="pl-airport-text">
            <strong>{placeName(one.city, locale)}</strong>
            <small dir="ltr">{one.code}</small>
          </span>
        </Opt>
      ))}
    </CardRow>
  )
}
