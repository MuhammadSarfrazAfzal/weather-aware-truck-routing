import { RISK_LEVELS, riskColor } from '../lib/risk'
import type { RiskLevel, RouteOption } from '../lib/types'

/**
 * The route laid out by distance, each stretch coloured by its risk, the same
 * way the backend counts miles: a stretch takes the worse of its two
 * checkpoints.
 */
export function RiskStrip({ route, axis = false }: { route: RouteOption; axis?: boolean }) {
  const cps = route.checkpoints
  const total = cps[cps.length - 1].mile || 1
  const stretches: { from: number; to: number; risk: RiskLevel }[] = []
  for (let i = 1; i < cps.length; i++) {
    const risk = Math.max(cps[i - 1].risk, cps[i].risk) as RiskLevel
    const last = stretches[stretches.length - 1]
    if (last && last.risk === risk) last.to = cps[i].mile
    else stretches.push({ from: cps[i - 1].mile, to: cps[i].mile, risk })
  }
  const label = RISK_LEVELS.filter((l) => route.summary.miles_by_risk[l.key] > 0)
    .map((l) => `${l.label} ${Math.round(route.summary.miles_by_risk[l.key])} mi`)
    .join(', ')

  return (
    <div className={`risk-strip${axis ? ' with-axis' : ''}`}>
      <div className="rs-bar" role="img" aria-label={`Risk along ${route.name}: ${label}`}>
        {stretches.map((s) => (
          <span
            key={s.from}
            style={{ left: `${(s.from / total) * 100}%`, width: `${((s.to - s.from) / total) * 100}%`, background: riskColor(s.risk) }}
          />
        ))}
      </div>
      {axis && (
        <div className="rs-axis">
          <span>0 mi</span>
          <span>{Math.round(total / 2)}</span>
          <span>{Math.round(total)} mi</span>
        </div>
      )}
    </div>
  )
}
