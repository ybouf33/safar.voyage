import type { CSSProperties, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

/** Blocks drawn with CSS 3D. x runs right, y towards the viewer, z up; the camera sits on `.pt-solid`. */
type BoxProps = {
  x?: number
  y?: number
  z?: number
  w: number
  d: number
  h: number
  c: string
  /** Draws the two far sides too, for a block that turns. */
  all?: boolean
  top?: ReactNode
  south?: ReactNode
  east?: ReactNode
  className?: string
}

export function Box({ x = 0, y = 0, z = 0, w, d, h, c, all, top, south, east, className = '' }: BoxProps) {
  const style = { left: x, top: y, width: w, height: d, '--z': `${z}px`, '--h': `${h}px`, '--d': `${d}px`, '--c': c } as CSSProperties
  return (
    <div className={`pt-box ${className}`} style={style}>
      {all && <i className="n" />}
      {all && <i className="w" />}
      <i className="s">{south}</i>
      <i className="e">{east}</i>
      <i className="t">{top}</i>
    </div>
  )
}

/** Stands upright and always faces the viewer, wherever the camera turns. */
export function Facing({ x, y, z = 0, className = '', children }: { x: number; y: number; z?: number; className?: string; children: ReactNode }) {
  return (
    <div className={`pt-face ${className}`} style={{ left: x, top: y, '--z': `${z}px` } as CSSProperties}>
      {children}
    </div>
  )
}

export function Pin({ x, y, z, on, Icon }: { x: number; y: number; z: number; on: boolean; Icon: LucideIcon }) {
  return (
    <Facing x={x} y={y} z={z}>
      <span className="pt-pin" data-on={on || undefined}>
        <Icon />
      </span>
    </Facing>
  )
}
