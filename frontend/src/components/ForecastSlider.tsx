import { useEffect } from 'react'
import { formatDayTime } from '../lib/format'
import type { HeatMetric } from '../lib/types'

interface Props {
  start: Date
  hours: number // number of hourly frames (49 = 0..48)
  hour: number
  onHour: (h: number) => void
  playing: boolean
  onPlaying: (p: boolean) => void
  metric: HeatMetric
  onMetric: (m: HeatMetric) => void
  loading: boolean
}

const METRICS: { key: HeatMetric; label: string }[] = [
  { key: 'risk', label: 'Risk' },
  { key: 'wind', label: 'Wind' },
  { key: 'rain', label: 'Rain' },
  { key: 'snow', label: 'Snow' },
]

const FRAME_MS = 350

export function ForecastSlider({ start, hours, hour, onHour, playing, onPlaying, metric, onMetric, loading }: Props) {
  useEffect(() => {
    if (!playing) return
    const id = window.setInterval(() => onHour((hour + 1) % hours), FRAME_MS)
    return () => window.clearInterval(id)
  }, [playing, hour, hours, onHour])

  const at = new Date(start.getTime() + hour * 3600_000)
  return (
    <div className="forecast-slider">
      <div className="fs-top">
        <button
          type="button"
          className="play"
          onClick={() => onPlaying(!playing)}
          aria-label={playing ? 'Pause' : 'Play forecast'}
          disabled={loading}
        >
          {playing ? '❚❚' : '▶'}
        </button>
        <div className="fs-time">
          <strong>{formatDayTime(at)}</strong>
          <span>+{hour}h after departure</span>
        </div>
        <div className="segmented small" role="radiogroup" aria-label="Heatmap layer">
          {METRICS.map((m) => (
            <button
              key={m.key}
              type="button"
              role="radio"
              aria-checked={metric === m.key}
              className={metric === m.key ? 'on' : ''}
              onClick={() => onMetric(m.key)}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <input
        type="range"
        min={0}
        max={hours - 1}
        step={1}
        value={hour}
        onChange={(e) => {
          onPlaying(false)
          onHour(Number(e.target.value))
        }}
        aria-label="Forecast hour"
        disabled={loading}
      />
      <div className="fs-ticks">
        {[0, 12, 24, 36, 48].map((t) => (
          <span key={t}>{t}h</span>
        ))}
      </div>
      {loading && <div className="fs-loading">Loading corridor forecast…</div>}
    </div>
  )
}
