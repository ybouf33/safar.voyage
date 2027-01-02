/**
 * The line between the two phones of the story, in the phones' own pixels from the middle of the
 * traveller's phone: out of his port, a loop, and into the top of the partner's phone below.
 */
type Point = readonly [number, number]
export const PARTNER_AT = { x: 110, y: 1330 }
const CURVES: [Point, Point, Point, Point][] = [
  [[0, 432], [0, 580], [-250, 520], [-190, 655]],
  [[-190, 655], [-135, 780], [PARTNER_AT.x, 720], [PARTNER_AT.x, 898]],
]
/** Drawn in a box 600 wide that starts 300 left of the middle and 420 below it. */
export const CABLE = CURVES.map(([a, b, c, d], i) => `${i === 0 ? `M${a[0] + 300} ${a[1] - 420}` : ''}C${[b, c, d].map(([x, y]) => `${x + 300} ${y - 420}`).join(' ')}`).join('')

/** Where a message is when it has run this much of the line. */
export function onCable(t: number): { x: number; y: number } {
  const half = Math.min(1, Math.floor(t * 2))
  const [a, b, c, d] = CURVES[half]!
  const u = t * 2 - half
  const v = 1 - u
  const at = (i: 0 | 1) => v * v * v * a[i] + 3 * v * v * u * b[i] + 3 * v * u * u * c[i] + u * u * u * d[i]
  return { x: at(0), y: at(1) }
}
