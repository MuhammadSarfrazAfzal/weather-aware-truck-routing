import type { HeatMetric } from '../lib/types'

/**
 * Color scales for the corridor heatmap. Stops follow the brief's thresholds so
 * a color on the map means the same thing as on a checkpoint. Values below the
 * first band are transparent so calm areas don't tint the whole map.
 */
export interface HeatScale {
  title: string
  prefix: string // feature property prefix: r0..r48, w0.., p0.., s0..
  stops: [number, string][]
  stepped: boolean
  minLabel: string
  maxLabel: string
}

const CLEAR = 'rgba(0,0,0,0)'

export const HEAT_SCALES: Record<HeatMetric, HeatScale> = {
  risk: {
    title: 'weather risk (with load rules)',
    prefix: 'r',
    stepped: true,
    stops: [
      [0, CLEAR],
      [1, '#e2b203'],
      [2, '#f38a3f'],
      [3, '#d63a3a'],
      [4, '#6e2a8c'],
    ],
    minLabel: 'Low (clear)',
    maxLabel: 'No Travel',
  },
  wind: {
    title: 'sustained wind, mph',
    prefix: 'w',
    stepped: false,
    stops: [
      [10, CLEAR],
      [25, '#e2b203'],
      [35, '#f38a3f'],
      [45, '#d63a3a'],
      [55, '#6e2a8c'],
    ],
    minLabel: '≤10',
    maxLabel: '55+',
  },
  rain: {
    title: 'rain, in/hr',
    prefix: 'p',
    stepped: false,
    stops: [
      [0.005, CLEAR],
      [0.1, '#7dd3fc'],
      [0.25, '#3b82f6'],
      [0.5, '#1d4ed8'],
      [1.0, '#312e81'],
    ],
    minLabel: '0',
    maxLabel: '1.0+',
  },
  snow: {
    title: 'snow, in/hr',
    prefix: 's',
    stepped: false,
    stops: [
      [0.02, CLEAR],
      [0.5, '#c4b5fd'],
      [1.0, '#8b5cf6'],
      [2.0, '#6d28d9'],
      [3.0, '#3b0764'],
    ],
    minLabel: '0',
    maxLabel: '3.0+',
  },
}

export function heatColorExpr(metric: HeatMetric, hour: number): any {
  const s = HEAT_SCALES[metric]
  const value = ['get', `${s.prefix}${hour}`]
  if (s.stepped) {
    return ['step', value, s.stops[0][1], ...s.stops.slice(1).flat()]
  }
  return ['interpolate', ['linear'], value, ...s.stops.flat()]
}
