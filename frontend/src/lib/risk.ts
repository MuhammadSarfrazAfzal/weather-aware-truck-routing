import type { RiskKey, RiskLevel } from './types'

/** Risk levels and their colours. Tuned to read on the dark basemap and panels. */
export const RISK_LEVELS: { level: RiskLevel; key: RiskKey; label: string; short: string; color: string }[] = [
  { level: 0, key: 'low', label: 'Low', short: 'Low', color: '#3fbf86' },
  { level: 1, key: 'moderate', label: 'Moderate', short: 'Mod', color: '#e9c046' },
  { level: 2, key: 'high', label: 'High', short: 'High', color: '#f08c3c' },
  { level: 3, key: 'severe', label: 'Severe', short: 'Sev', color: '#e5484d' },
  { level: 4, key: 'no_travel', label: 'No Travel', short: 'No Trv', color: '#c264e8' },
]

export const riskColor = (r: RiskLevel) => RISK_LEVELS[r].color
export const riskLabel = (r: RiskLevel) => RISK_LEVELS[r].label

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
