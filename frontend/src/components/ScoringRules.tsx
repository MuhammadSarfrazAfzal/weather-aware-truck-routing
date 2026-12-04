import { memo } from 'react'
import { RISK_LEVELS, RISK_TABLE } from '../lib/risk'

/** The brief's risk table, load rules and ranking order, exactly as the backend applies them. */
export const ScoringRules = memo(function ScoringRules({ open = false }: { open?: boolean }) {
  return (
    <details className="rules" open={open}>
      <summary>
        <span>How risk is scored</span>
        <span className="rules-hint">thresholds · load rules · ranking</span>
      </summary>
      <table className="rules-table">
        <thead>
          <tr>
            <th />
            {RISK_TABLE.columns.map((c, i) => (
              <th key={c}>
                <span className="rt-dot" style={{ background: RISK_LEVELS[i].color }} />
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {RISK_TABLE.rows.map((r) => (
            <tr key={r.label}>
              <th>
                {r.label}
                <small>{r.unit}</small>
              </th>
              {r.cells.map((c, i) => (
                <td key={i}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="rules-note">A checkpoint takes the worst of its wind, rain and snow levels. A value on a shared boundary counts as the higher band.</p>

      <h4>Heavy loads raise wind risk</h4>
      <ul className="load-rules">
        {RISK_TABLE.loadRules.map(([wind, load, result]) => (
          <li key={wind}>
            <span>{wind}</span>
            <span>{load}</span>
            <b>→ {result}</b>
          </li>
        ))}
      </ul>

      <h4>Route ranking</h4>
      <ol className="ranking-rules">
        {RISK_TABLE.ranking.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ol>
      <p className="rules-note">
        A stretch between two checkpoints counts at the worse of its two ends. No Travel miles are ranked first: a
        route through No Travel weather should never win.
      </p>
    </details>
  )
})
