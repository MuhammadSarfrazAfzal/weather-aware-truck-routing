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
      [0, 'rgba(110,143,61,0.16)'],
      [1, 'rgba(217,165,32,0.58)'],
      [2, 'rgba(216,112,63,0.7)'],
      [3, 'rgba(200,50,60,0.78)'],
      [4, 'rgba(15,15,15,0.82)'],
    ],
    legend: [
      { label: 'Low', color: '#6e8f3d' },
      { label: 'Mod', color: '#d9a520' },
      { label: 'High', color: '#d8703f' },
      { label: 'Sev', color: '#c8323c' },
      { label: 'No trv', color: '#0f0f0f' },
    ],
  },
  wind: {
    title: 'Sustained wind',
    unit: 'mph',
    prefix: 'w',
    stepped: false,
    stops: [
      [0, 'rgba(79,108,152,0.03)'],
      [15, 'rgba(79,108,152,0.28)'],
      [25, 'rgba(217,165,32,0.62)'],
      [35, 'rgba(216,112,63,0.72)'],
      [45, 'rgba(200,50,60,0.8)'],
      [55, 'rgba(15,15,15,0.85)'],
    ],
    legend: [
      { label: '<25', color: '#93a6c4' },
      { label: '25', color: '#d9a520' },
      { label: '35', color: '#d8703f' },
      { label: '45', color: '#c8323c' },
      { label: '55+', color: '#0f0f0f' },
    ],
  },
  rain: {
    title: 'Rain',
    unit: 'in/hr',
    prefix: 'p',
    stepped: false,
    stops: [
      [0, 'rgba(79,108,152,0)'],
      [0.01, 'rgba(79,108,152,0.16)'],
      [0.1, 'rgba(98,142,205,0.62)'],
      [0.25, 'rgba(79,108,152,0.74)'],
      [0.5, 'rgba(128,64,152,0.8)'],
      [1.0, 'rgba(15,15,15,0.85)'],
    ],
    legend: [
      { label: '<0.1', color: '#b9c7dc' },
      { label: '0.1', color: '#628ecd' },
      { label: '0.25', color: '#4f6c98' },
      { label: '0.5', color: '#804098' },
      { label: '1.0+', color: '#0f0f0f' },
    ],
  },
  snow: {
    title: 'Snowfall',
    unit: 'in/hr',
    prefix: 's',
    stepped: false,
    stops: [
      [0, 'rgba(120,150,200,0)'],
      [0.05, 'rgba(120,150,200,0.2)'],
      [0.5, 'rgba(120,150,200,0.62)'],
      [1.0, 'rgba(79,108,152,0.74)'],
      [2.0, 'rgba(128,64,152,0.8)'],
      [3.0, 'rgba(15,15,15,0.85)'],
    ],
    legend: [
      { label: '<0.5', color: '#c6d2e6' },
      { label: '0.5', color: '#7896c8' },
      { label: '1.0', color: '#4f6c98' },
      { label: '2.0', color: '#804098' },
      { label: '3.0+', color: '#0f0f0f' },
    ],
  },
}
