import type { LonLat, RouteOption } from './types'

/**
 * Where the truck is `hours` after departure, interpolated between checkpoint ETAs.
 * Returns null before departure or after arrival.
 */
export function positionAt(route: RouteOption, hours: number): LonLat | null {
  const cps = route.checkpoints
  if (hours < 0 || hours > cps[cps.length - 1].hours_from_departure) return null
  for (let i = 1; i < cps.length; i++) {
    const a = cps[i - 1]
    const b = cps[i]
    if (hours <= b.hours_from_departure) {
      const span = b.hours_from_departure - a.hours_from_departure
      const t = span > 0 ? (hours - a.hours_from_departure) / span : 0
      return [a.lon + (b.lon - a.lon) * t, a.lat + (b.lat - a.lat) * t]
    }
  }
  return null
}

export function boundsOf(lines: LonLat[][]): [LonLat, LonLat] {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const line of lines)
    for (const [x, y] of line) {
      if (x < minX) minX = x
      if (y < minY) minY = y
      if (x > maxX) maxX = x
      if (y > maxY) maxY = y
    }
  return [[minX, minY], [maxX, maxY]]
}
