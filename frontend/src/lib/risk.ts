import type { RiskKey, RiskLevel } from './types'

export const RISK_LEVELS: { level: RiskLevel; key: RiskKey; label: string; color: string }[] = [
  { level: 0, key: 'low', label: 'Low', color: '#22a06b' },
  { level: 1, key: 'moderate', label: 'Moderate', color: '#e2b203' },
  { level: 2, key: 'high', label: 'High', color: '#f38a3f' },
  { level: 3, key: 'severe', label: 'Severe', color: '#d63a3a' },
  { level: 4, key: 'no_travel', label: 'No Travel', color: '#6e2a8c' },
]

export const riskColor = (r: RiskLevel) => RISK_LEVELS[r].color
export const riskLabel = (r: RiskLevel) => RISK_LEVELS[r].label

/** Mapbox expression mapping a numeric `risk` property to its color. */
export const RISK_COLOR_EXPR = [
  'match',
  ['get', 'risk'],
  ...RISK_LEVELS.flatMap((r) => [r.level, r.color]),
  '#888',
] as any

/** Line colors that tell the three routes apart where risk colors are not shown. */
export const ROUTE_COLORS: Record<string, string> = { a: '#1d4ed8', b: '#0e7490', c: '#7c3aed' }
