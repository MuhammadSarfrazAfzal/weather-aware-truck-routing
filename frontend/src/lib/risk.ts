import type { RiskKey, RiskLevel } from './types'

/** Risk levels and their colours, in the Corridor palette. No Travel is black: the road is closed. */
export const RISK_LEVELS: { level: RiskLevel; key: RiskKey; label: string; short: string; color: string }[] = [
  { level: 0, key: 'low', label: 'Low', short: 'Low', color: '#6e8f3d' },
  { level: 1, key: 'moderate', label: 'Moderate', short: 'Mod', color: '#d9a520' },
  { level: 2, key: 'high', label: 'High', short: 'High', color: '#d8703f' },
  { level: 3, key: 'severe', label: 'Severe', short: 'Sev', color: '#c8323c' },
  { level: 4, key: 'no_travel', label: 'No Travel', short: 'No Trv', color: '#0f0f0f' },
]

export const riskColor = (r: RiskLevel) => RISK_LEVELS[r].color
export const riskLabel = (r: RiskLevel) => RISK_LEVELS[r].label
/** Text colour that reads on a risk colour fill. */
export const onRiskColor = (r: RiskLevel) => (r === 1 ? '#0f0f0f' : '#ffffff')

/** Mapbox expression mapping a numeric `risk` property to its colour. */
export const RISK_COLOR_EXPR = [
  'match',
  ['get', 'risk'],
  ...RISK_LEVELS.flatMap((r) => [r.level, r.color]),
  '#888',
] as any

/** The risk table and load rules from the brief, shown in the UI exactly as scored. */
export const RISK_TABLE = {
  columns: ['Low', 'Moderate', 'High', 'Severe', 'No Travel'],
  rows: [
    { label: 'Wind', unit: 'mph', cells: ['<25', '25–34', '35–44', '45–54', '≥55'] },
    { label: 'Rain', unit: 'in/hr', cells: ['<0.10', '0.10–0.25', '0.25–0.50', '0.50–1.00', '>1.00'] },
    { label: 'Snow', unit: 'in/hr', cells: ['<0.5', '0.5–1.0', '1.0–2.0', '2.0–3.0', '>3.0'] },
  ],
  loadRules: [
    ['≥55 mph', 'any load', 'No Travel'],
    ['45–54 mph', '>30,000 lb', 'No Travel'],
    ['35–44 mph', '>40,000 lb', 'Severe'],
  ],
  ranking: ['Fewest No Travel miles', 'Fewest Severe miles', 'Fewest High miles', 'Lowest average risk', 'Shortest travel time'],
}
