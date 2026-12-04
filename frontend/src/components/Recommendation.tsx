import { memo } from 'react'
import { formatDayTime, formatDuration } from '../lib/format'
import { riskColor } from '../lib/risk'
import type { Plan, RouteOption } from '../lib/types'
import { RiskStrip } from './RiskStrip'

/** The answer first: which route to take, why, and what it costs. */
export const Recommendation = memo(function Recommendation({ plan, route }: { plan: Plan; route: RouteOption }) {
  const m = route.summary.miles_by_risk
  return (
    <section className="reco" aria-labelledby="reco-title">
      <div className="eyebrow">Recommended route</div>
      <div className="reco-head">
        <span className="letter big">{route.id.toUpperCase()}</span>
        <div className="reco-title-wrap">
          <h2 id="reco-title">Take {route.name}</h2>
          <div className="reco-via">via {route.via || 'local roads'}</div>
        </div>
      </div>
      <p className="reco-why">{route.reason}</p>
      {plan.tradeoff && <p className="reco-trade">{plan.tradeoff}</p>}

      <dl className="reco-stats">
        <div>
          <dt>Drive</dt>
          <dd>{formatDuration(route.duration_s)}</dd>
        </div>
        <div>
          <dt>Distance</dt>
          <dd>{Math.round(route.distance_mi)} mi</dd>
        </div>
        <div>
          <dt>Arrive</dt>
          <dd>{formatDayTime(route.arrival)}</dd>
        </div>
        <div>
          <dt>Worst</dt>
          <dd className="dot-label">
            <i style={{ background: riskColor(route.summary.max_risk) }} />
            {route.summary.max_risk_label}
          </dd>
        </div>
      </dl>

      <RiskStrip route={route} axis />
      <div className="reco-miles">
        <span>
          Severe <b>{Math.round(m.severe)} mi</b>
        </span>
        <span>
          High <b>{Math.round(m.high)} mi</b>
        </span>
        {m.no_travel > 0 && (
          <span className="nt">
            No Travel <b>{Math.round(m.no_travel)} mi</b>
          </span>
        )}
        <span>
          Avg risk <b>{route.summary.avg_risk.toFixed(2)}</b>
        </span>
      </div>
    </section>
  )
})
