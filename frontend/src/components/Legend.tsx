import { RISK_LEVELS } from '../lib/risk'
import type { HeatMetric } from '../lib/types'
import { HEAT_SCALES } from './heatScales'

export function Legend({ metric }: { metric: HeatMetric }) {
  const scale = HEAT_SCALES[metric]
  return (
    <div className="legend">
      <div className="legend-title">Checkpoint risk</div>
      {RISK_LEVELS.map((r) => (
        <div key={r.key} className="legend-row">
          <span className="dot" style={{ background: r.color }} />
          {r.label}
        </div>
      ))}
      <div className="legend-title heat">Heatmap: {scale.title}</div>
      <div className="heat-ramp" style={{ background: `linear-gradient(90deg, ${scale.stops.map((s) => s[1]).join(',')})` }} />
      <div className="heat-ends">
        <span>{scale.minLabel}</span>
        <span>{scale.maxLabel}</span>
      </div>
    </div>
  )
}
