import { useEffect, useMemo, useState } from 'react'
import { distanceKm, fareCityKey, type GeoRouteDto } from '@safar/shared'
import type { LonLat } from '../planner/road'
import { useRoutes } from './trip-map'

/** One way of a trip: from one place to the next, by road or by train. The cities name the stations of a train. */
export type WayEnds = { from: LonLat; to: LonLat; fromCity: string; toCity: string; train: boolean }
/** The track between two stations as OpenStreetMap has it (© OpenStreetMap contributors). */
type Track = { a: string; b: string; km: number; line: number[][] }

let tracks: Track[] | null = null
/** The tracks are only loaded for someone who takes a train. */
function useTracks(wanted: boolean): Track[] | null {
  const [now, setNow] = useState(tracks)
  useEffect(() => {
    if (!wanted || tracks) return
    let gone = false
    import('./rail-lines.json').then(
      (file) => {
        tracks = file.default as Track[]
        if (!gone) setNow(tracks)
      },
      () => undefined,
    )
    return () => {
      gone = true
    }
  }, [wanted])
  return now ?? tracks
}

/** The shortest way over the tracks, through the stations between the two. */
function railBetween(all: Track[], fromCity: string, toCity: string): { line: LonLat[]; meters: number } | null {
  const [start, goal] = [fareCityKey(fromCity), fareCityKey(toCity)]
  const open = [{ at: start, km: 0, line: [] as LonLat[] }]
  const done = new Set<string>()
  while (open.length > 0) {
    const now = open.sort((x, y) => x.km - y.km).shift()!
    if (now.at === goal) return now.line.length > 1 ? { line: now.line, meters: now.km * 1000 } : null
    if (done.has(now.at)) continue
    done.add(now.at)
    for (const { a, b, km, line } of all) {
      if (a !== now.at && b !== now.at) continue
      const points = (a === now.at ? line : [...line].reverse()) as LonLat[]
      open.push({ at: a === now.at ? b : a, km: now.km + km, line: [...now.line, ...points] })
    }
  }
  return null
}

/** What each way looks like on the map: undefined while it is looked up, null when nothing was found. A train has no time here: that is on its ticket. */
export function useWayLines(ways: WayEnds[]): (GeoRouteDto | null | undefined)[] {
  const rails = useTracks(ways.some((way) => way.train))
  const key = JSON.stringify(ways)
  const byRail = useMemo(
    () => (JSON.parse(key) as WayEnds[]).map((way) => (way.train && rails ? railBetween(rails, way.fromCity, way.toCity) : null)),
    [key, rails],
  )
  // Only what is not drawn over the tracks is looked up as a road.
  const roads = useRoutes(ways.map((way, i) => (byRail[i] || (way.train && !rails) || distanceKm(way.from[1], way.from[0], way.to[1], way.to[0]) < 0.1 ? null : [way.from, way.to])))
  return ways.map((way, i) => {
    const rail = byRail[i]
    return rail ? { ...rail, seconds: 0 } : way.train && !rails ? undefined : roads[i]
  })
}
