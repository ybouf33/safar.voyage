import type { ExpressionSpecification, GeoJSONSource, Map as MlMap } from 'maplibre-gl'

export type LonLat = [lon: number, lat: number]
/** The drive drawn on the map. `line` is null when no road was found: then only the distance is known. */
export type Road = { id: string; from: LonLat; to: LonLat; line: LonLat[] | null; label: string; /** Drawn at once: it moves along with him. */ live?: boolean; /** Where a car badge stands: midway on each leg of the route. */ badges?: LonLat[] }

const BLUE = { light: { fill: '#1e90ff', edge: '#0b62c9' }, dark: { fill: '#4fb3ff', edge: '#0a4a94' } }
const LAYERS = ['sf-road-dots', 'sf-road-glow', 'sf-road-rim', 'sf-road-edge', 'sf-road-fill']
const DRAW_MS = 1200

const feature = (coordinates: LonLat[]) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates } })
const width = (small: number, large: number): ExpressionSpecification => ['interpolate', ['linear'], ['zoom'], 6, small, 14, large]
/** The line painted from its start as far as `share`, and nothing after it. */
const upTo = (color: string, share: number): ExpressionSpecification => ['step', ['line-progress'], color, Math.max(0.001, share), 'rgba(0,0,0,0)']

/** Where the label stands: half way by distance, not by number of points. */
export function middleOf({ from, to, line }: Road, share = 0.5): LonLat {
  const points = line ?? [from, to]
  const steps = points.slice(1).map((point, i) => Math.hypot((point[0] - points[i]![0]) * 0.85, point[1] - points[i]![1]))
  let left = steps.reduce((sum, step) => sum + step, 0) * share
  for (const [i, step] of steps.entries()) {
    if (left <= step) {
      const [a, b] = [points[i]!, points[i + 1]!]
      const share = step > 0 ? left / step : 0
      return [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share]
    }
    left -= step
  }
  return points[points.length - 1]!
}

export function clearRoad(map: MlMap) {
  for (const id of LAYERS) if (map.getLayer(id)) map.removeLayer(id)
  for (const id of ['sf-road', 'sf-road-ends']) if (map.getSource(id)) map.removeSource(id)
}

/** Draws the road under the street names. Returns what stops it half way. */
export function drawRoad(map: MlMap, road: Road, dark: boolean, animate: boolean): () => void {
  const { fill, edge } = dark ? BLUE.dark : BLUE.light
  const rim = dark ? 'rgba(8,14,28,0.55)' : '#ffffff'
  const line = road.line
  // The road starts and ends on a street; dots cover the last steps to the door itself.
  const ends = { type: 'FeatureCollection' as const, features: line ? [feature([road.from, line[0]!]), feature([line[line.length - 1]!, road.to])] : [feature([road.from, road.to])] }
  const under = map.getStyle().layers.find((layer) => layer.type === 'symbol')?.id

  const old = map.getSource('sf-road-ends') as GeoJSONSource | undefined
  if (old) old.setData(ends)
  else {
    map.addSource('sf-road-ends', { type: 'geojson', data: ends })
    map.addLayer({ id: 'sf-road-dots', type: 'line', source: 'sf-road-ends', layout: { 'line-cap': 'round' }, paint: { 'line-color': fill, 'line-width': width(3.5, 5.5), 'line-dasharray': [0, 1.9] } }, under)
  }
  map.setPaintProperty('sf-road-dots', 'line-color', fill)
  if (!line) {
    for (const id of LAYERS.slice(1)) if (map.getLayer(id)) map.removeLayer(id)
    if (map.getSource('sf-road')) map.removeSource('sf-road')
    return () => undefined
  }

  const start = animate ? 0 : 1
  const coats: [string, string, ExpressionSpecification, number?][] = [
    ['sf-road-glow', dark ? 'rgba(79,179,255,0.4)' : 'rgba(30,144,255,0.38)', width(15, 26), 7],
    ['sf-road-rim', rim, width(8, 15)],
    ['sf-road-edge', edge, width(6, 11)],
    ['sf-road-fill', fill, width(4, 7.5)],
  ]
  const data = feature(line)
  const main = map.getSource('sf-road') as GeoJSONSource | undefined
  if (main) main.setData(data)
  else {
    map.addSource('sf-road', { type: 'geojson', data, lineMetrics: true })
    for (const [id, color, size, blur] of coats) map.addLayer({ id, type: 'line', source: 'sf-road', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-width': size, 'line-color': color, ...(blur ? { 'line-blur': blur } : {}) } }, under)
  }
  const paint = (share: number) => {
    for (const [id, color] of coats) {
      if (!map.getLayer(id)) continue
      // Once whole it is a plain line: a gradient is redrawn for every zoom, and may stop short.
      map.setPaintProperty(id, 'line-color', color)
      map.setPaintProperty(id, 'line-gradient', share < 1 ? upTo(color, share) : undefined)
    }
  }
  paint(start)
  if (!animate) return () => undefined

  let request = 0
  let begun = 0
  const tick = (now: number) => {
    begun ||= now
    const t = Math.min(1, (now - begun) / DRAW_MS)
    paint(t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2)
    if (t < 1) request = requestAnimationFrame(tick)
  }
  request = requestAnimationFrame(tick)
  return () => cancelAnimationFrame(request)
}
