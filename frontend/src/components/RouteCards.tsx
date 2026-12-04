import { formatDayTime, formatDuration, formatMiles } from '../lib/format'
import { RISK_LEVELS, ROUTE_COLORS, riskColor } from '../lib/risk'
import type { RouteOption } from '../lib/types'

interface Props {
  routes: RouteOption[]
  selectedId: string
  onSelect: (id: string) => void
}

export function RouteCards({ routes, selectedId, onSelect }: Props) {
  return (
    <div className="route-cards">
      {routes.map((r) => (
        <RouteCard key={r.id} route={r} selected={r.id === selectedId} onSelect={() => onSelect(r.id)} />
      ))}
    </div>
  )
}

function RouteCard({ route: r, selected, onSelect }: { route: RouteOption; selected: boolean; onSelect: () => void }) {
  const m = r.summary.miles_by_risk
  const total = Object.values(m).reduce((a, b) => a + b, 0) || 1
  return (
    <button
      type="button"
      className={`route-card${selected ? ' selected' : ''}${r.recommended ? ' recommended' : ''}`}
      onClick={onSelect}
      aria-pressed={selected}
    >
      <div className="rc-head">
        <span className="swatch" style={{ background: ROUTE_COLORS[r.id] }} />
        <strong>{r.name}</strong>
        {r.recommended ? <span className="badge best">Recommended</span> : <span className="rank">#{r.rank}</span>}
        <span className="max-risk" style={{ color: riskColor(r.summary.max_risk) }}>
          worst: {r.summary.max_risk_label}
        </span>
      </div>
      <div className="rc-via">
        via {r.via || 'local roads'}
        {r.generated && (
          <span className="hint" title="Mapbox returned fewer than 3 routes; this one was generated through a side waypoint.">
            {' '}
            · generated
          </span>
        )}
      </div>

      <div className="rc-stats">
        <div>
          <span className="v">{formatDuration(r.duration_s)}</span>
          <span className="k">drive time</span>
        </div>
        <div>
          <span className="v">{Math.round(r.distance_mi)} mi</span>
          <span className="k">distance</span>
        </div>
        <div>
          <span className="v">{formatDayTime(r.arrival)}</span>
          <span className="k">arrival</span>
        </div>
      </div>

      <div className="risk-bar" aria-label="Miles by risk level">
        {RISK_LEVELS.map((lvl) =>
          m[lvl.key] > 0 ? (
            <span
              key={lvl.key}
              style={{ width: `${(m[lvl.key] / total) * 100}%`, background: lvl.color }}
              title={`${lvl.label}: ${formatMiles(m[lvl.key])}`}
            />
          ) : null,
        )}
      </div>
      <div className="rc-risk">
        <span>
          Severe <b>{formatMiles(m.severe)}</b>
        </span>
        <span>
          High <b>{formatMiles(m.high)}</b>
        </span>
        {m.no_travel > 0 && (
          <span className="nt">
            No Travel <b>{formatMiles(m.no_travel)}</b>
          </span>
        )}
        <span>
          Avg risk <b>{r.summary.avg_risk.toFixed(2)}</b>
        </span>
      </div>
      <p className="reason">{r.reason}</p>
    </button>
  )
}
