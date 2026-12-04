import { memo } from 'react'
import { formatTime } from '../lib/format'
import { riskColor } from '../lib/risk'
import type { Checkpoint, RouteOption } from '../lib/types'

interface Props {
  route: RouteOption
  intervalMi: number
  focused: number | null
  onFocus: (cp: Checkpoint) => void
}

export const CheckpointTable = memo(function CheckpointTable({ route, intervalMi, focused, onFocus }: Props) {
  const flagged = route.checkpoints.filter((c) => c.risk > 0).length
  return (
    <section className="checkpoints" aria-label={`${route.name} checkpoints`}>
      <div className="section-head">
        <h3>
          <span className="letter small">{route.id.toUpperCase()}</span> Checkpoints
        </h3>
        <span className="muted">
          {route.checkpoints.length} stops · every {intervalMi} mi · {flagged ? `${flagged} flagged` : 'all Low'}
        </span>
      </div>
      <div className="cp-scroll">
        <table className="cp-table">
          <thead>
            <tr>
              <th>Mile</th>
              <th>ETA</th>
              <th title="Sustained wind, with gusts in grey">Wind</th>
              <th title="Rain, in/hr">Rain</th>
              <th title="Snowfall, in/hr">Snow</th>
              <th>Risk</th>
            </tr>
          </thead>
          <tbody>
            {route.checkpoints.map((cp) => {
              const drv = (k: 'wind' | 'rain' | 'snow') =>
                cp.drivers.includes(k)
                  ? { color: 'var(--ink)', fontWeight: 600, boxShadow: `inset 0 -2px 0 ${riskColor(cp.risk)}` }
                  : undefined
              return (
                <tr
                  key={cp.index}
                  className={cp.index === focused ? 'focused' : ''}
                  onClick={() => onFocus(cp)}
                  tabIndex={0}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onFocus(cp))}
                >
                  <td>{Math.round(cp.mile)}</td>
                  <td>{formatTime(cp.eta)}</td>
                  <td style={drv('wind')}>
                    {Math.round(cp.weather.wind_mph)}
                    <small> {Math.round(cp.weather.gust_mph)}</small>
                  </td>
                  <td style={drv('rain')}>{cp.weather.rain_in_hr.toFixed(2)}</td>
                  <td style={drv('snow')}>{cp.weather.snow_in_hr.toFixed(2)}</td>
                  <td>
                    <span className="risk-cell">
                      <i style={{ background: riskColor(cp.risk) }} />
                      {cp.risk_label}
                    </span>
                    {cp.load_adjusted && (
                      <span className="load-flag" title="Raised by a heavy-load wind rule">
                        LOAD
                      </span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
})
