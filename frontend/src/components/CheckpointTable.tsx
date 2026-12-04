import { formatTime } from '../lib/format'
import { riskColor } from '../lib/risk'
import type { Checkpoint, RouteOption } from '../lib/types'

interface Props {
  route: RouteOption
  focused: number | null
  onFocus: (cp: Checkpoint) => void
}

export function CheckpointTable({ route, focused, onFocus }: Props) {
  return (
    <div className="cp-table-wrap">
      <table className="cp-table">
        <thead>
          <tr>
            <th>Mile</th>
            <th>ETA</th>
            <th title="Sustained wind (gusts)">Wind</th>
            <th title="Rain, in/hr">Rain</th>
            <th title="Snow, in/hr">Snow</th>
            <th>Risk</th>
          </tr>
        </thead>
        <tbody>
          {route.checkpoints.map((cp) => (
            <tr
              key={cp.index}
              className={cp.index === focused ? 'focused' : ''}
              onClick={() => onFocus(cp)}
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && onFocus(cp)}
            >
              <td>{Math.round(cp.mile)}</td>
              <td>{formatTime(cp.eta)}</td>
              <td className={cp.drivers.includes('wind') ? 'driver' : ''}>
                {Math.round(cp.weather.wind_mph)}
                <small> ({Math.round(cp.weather.gust_mph)})</small>
              </td>
              <td className={cp.drivers.includes('rain') ? 'driver' : ''}>{cp.weather.rain_in_hr.toFixed(2)}</td>
              <td className={cp.drivers.includes('snow') ? 'driver' : ''}>{cp.weather.snow_in_hr.toFixed(2)}</td>
              <td>
                <span className="risk-pill" style={{ background: riskColor(cp.risk) }}>
                  {cp.risk_label}
                </span>
                {cp.load_adjusted && (
                  <span className="load-flag" title="Raised by the heavy-load wind rule">
                    ⚖
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
