'use client'

import { useEffect, useRef, useState } from 'react'
import { Rotate3d } from 'lucide-react'
import { useStill } from '../home/motion'
import type { TradeId } from './copy'
import type { Stage } from './scene/stage'
import { TRADES, World } from './world'

/** The quarter in real 3D: turn it with a drag, press a marker or the place under it to go there. */
export function Quarter3d({ at, names, hint, label, onPick }: { at: TradeId | null; names: Record<TradeId, string>; hint: string; label: string; onPick: (id: TradeId | null) => void }) {
  const still = useStill()
  const canvas = useRef<HTMLCanvasElement>(null)
  const pins = useRef<Record<TradeId, HTMLElement | null>>({ stay: null, driver: null, rental: null, activity: null, chef: null })
  const stage = useRef<Stage | null>(null)
  const now = useRef({ at, onPick })
  now.current = { at, onPick }
  const [state, setState] = useState<'wait' | 'on' | 'flat'>('wait')
  const [turned, setTurned] = useState(false)

  useEffect(() => {
    let gone = false
    // The engine is only fetched here, after the words are on screen.
    import('./scene/stage')
      .then(({ openStage }) => {
        if (gone || !canvas.current) return
        stage.current = openStage({ canvas: canvas.current, pins: pins.current, still, start: now.current.at, onPick: (id) => now.current.onPick(id), onTurned: () => setTurned(true) })
        setState('on')
      })
      .catch(() => !gone && setState('flat'))
    return () => {
      gone = true
      stage.current?.stop()
      stage.current = null
    }
  }, [still])
  useEffect(() => stage.current?.look(at), [at, state])

  if (state === 'flat') return <World at={at} />
  return (
    <div className="pt-view" data-on={state === 'on' || undefined}>
      <canvas
        ref={canvas}
        role="img"
        tabIndex={0}
        aria-label={`${label}. ${hint}`}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
          event.preventDefault()
          stage.current?.turn(event.key === 'ArrowLeft' ? -15 : 15)
          setTurned(true)
        }}
      />
      {TRADES.map(({ id, Icon }) => (
        <div key={id} ref={(node) => void (pins.current[id] = node)} className="pt-spot">
          <button type="button" data-on={at === id || undefined} aria-label={names[id]} title={names[id]} onClick={() => onPick(id)}>
            <Icon aria-hidden="true" />
          </button>
        </div>
      ))}
      <p className="pt-hint" data-off={turned || at !== null || undefined} aria-hidden="true">
        <Rotate3d />
        {hint}
      </p>
    </div>
  )
}
