import type { HeatMetric } from '../lib/types'

/**
 * Colour scales for the corridor heatmap.
 *
 * Stops sit on the brief's thresholds, so a colour on the heatmap means the
 * same thing as on a checkpoint. Calm values get a faint tint rather than
 * nothing, so the corridor reads as one continuous band and weather stands out
 * inside it. Each scale fades from a transparent copy of its own first colour;
 * fading from `transparent` (black) would muddy the low end into grey.
 */
export interface HeatScale {
  title: string
  unit: string
  prefix: string // feature property prefix: r0..r48, w0.., p0.., s0..
  stepped: boolean
  stops: [number, string][]
  /** Discrete legend blocks, low to high. */
  legend: { label: string; color: string }[]
}

export const HEAT_SCALES: Record<HeatMetric, HeatScale> = {
  risk: {
    title: 'Weather risk',
    unit: 'with load rules',
    prefix: 'r',
    stepped: true,
    stops: [
      [0, 'rgba(63,191,134,0.13)'],
      [1, 'rgba(233,192,70,0.62)'],
      [2, 'rgba(240,140,60,0.74)'],
      [3, 'rgba(229,72,77,0.82)'],
      [4, 'rgba(194,100,232,0.88)'],
    ],
    legend: [
      { label: 'Low', color: '#3fbf86' },
      { label: 'Mod', color: '#e9c046' },
      { label: 'High', color: '#f08c3c' },
      { label: 'Sev', color: '#e5484d' },
      { label: 'No trv', color: '#c264e8' },
    ],
  },
  wind: {
    title: 'Sustained wind',
    unit: 'mph',
    prefix: 'w',
    stepped: false,
    stops: [
      [0, 'rgba(110,175,190,0.04)'],
      [15, 'rgba(110,175,190,0.32)'],
      [25, 'rgba(233,192,70,0.7)'],
      [35, 'rgba(240,140,60,0.78)'],
      [45, 'rgba(229,72,77,0.84)'],
      [55, 'rgba(194,100,232,0.9)'],
    ],
    legend: [
      { label: '<25', color: '#4f8f9c' },
      { label: '25', color: '#e9c046' },
      { label: '35', color: '#f08c3c' },
      { label: '45', color: '#e5484d' },
      { label: '55+', color: '#c264e8' },
    ],
  },
  rain: {
    title: 'Rain',
    unit: 'in/hr',
    prefix: 'p',
    stepped: false,
    stops: [
      [0, 'rgba(90,169,240,0)'],
      [0.01, 'rgba(90,169,240,0.22)'],
      [0.1, 'rgba(90,169,240,0.75)'],
      [0.25, 'rgba(59,123,224,0.88)'],
      [0.5, 'rgba(76,80,220,0.92)'],
      [1.0, 'rgba(194,100,232,0.95)'],
    ],
    legend: [
      { label: '<0.1', color: '#2f5f86' },
      { label: '0.1', color: '#5aa9f0' },
      { label: '0.25', color: '#3b7be0' },
      { label: '0.5', color: '#4c50dc' },
      { label: '1.0+', color: '#c264e8' },
    ],
  },
  snow: {
    title: 'Snowfall',
    unit: 'in/hr',
    prefix: 's',
    stepped: false,
    stops: [
      [0, 'rgba(214,226,255,0)'],
      [0.05, 'rgba(214,226,255,0.25)'],
      [0.5, 'rgba(214,226,255,0.8)'],
      [1.0, 'rgba(150,176,255,0.88)'],
      [2.0, 'rgba(130,112,255,0.92)'],
      [3.0, 'rgba(194,100,232,0.95)'],
    ],
    legend: [
      { label: '<0.5', color: '#5d6a86' },
      { label: '0.5', color: '#d6e2ff' },
      { label: '1.0', color: '#96b0ff' },
      { label: '2.0', color: '#8270ff' },
      { label: '3.0+', color: '#c264e8' },
    ],
  },
}
