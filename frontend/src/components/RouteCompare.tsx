import { memo } from 'react'
import { formatDuration } from '../lib/format'
import type { RouteOption } from '../lib/types'
import { RiskStrip } from './RiskStrip'

interface Props {
  routes: RouteOption[] // best first
  selectedId: string
  onSelect: (id: string) => void
}

/** All three options side by side, on the exact criteria the ranking uses. */
export const RouteCompare = memo(function RouteCompare({ routes, selectedId, onSelect }: Props) {
  return (
    <section className="compare" aria-label="Compare routes">
      <div className="section-head">
        <h3>Compare routes</h3>
        <span className="cols" aria-hidden>
          <span>Severe</span>
          <span>High</span>
          <span>Avg</span>
        </span>
      </div>
      <ol className="compare-list">
        {routes.map((r) => {
          const m = r.summary.miles_by_risk
          const selected = r.id === selectedId
          return (
            <li key={r.id}>
              <button
                type="button"
                className={`cmp-row${selected ? ' selected' : ''}`}
                onClick={() => onSelect(r.id)}
                aria-pressed={selected}
              >
                <span className={`letter${r.recommended ? ' best' : ''}`}>{r.id.toUpperCase()}</span>
                <span className="cmp-main">
                  <span className="cmp-line">
                    <b>{formatDuration(r.duration_s)}</b>
                    <span className="muted">{Math.round(r.distance_mi)} mi</span>
                    {r.recommended && <span className="tag best">Best</span>}
                    {r.generated && (
                      <span className="tag" title="The routing API returned fewer than 3 routes; this one goes through a side waypoint.">
                        Alt
                      </span>
                    )}
                  </span>
                  <span className="cmp-via">via {r.via || 'local roads'}</span>
                </span>
                <span className="cmp-nums">
                  <span className={m.severe > 0 ? 'hot sev' : ''}>{Math.round(m.severe)}</span>
                  <span className={m.high > 0 ? 'hot high' : ''}>{Math.round(m.high)}</span>
                  <span>{r.summary.avg_risk.toFixed(2)}</span>
                </span>
                <span className="cmp-strip">
                  <RiskStrip route={r} />
                </span>
                {!r.recommended && <span className="cmp-reason">{r.reason}</span>}
              </button>
            </li>
          )
        })}
      </ol>
    </section>
  )
})
