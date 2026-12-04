import { useEffect } from 'react'
import { formatDayTime } from '../lib/format'
import type { HeatMetric } from '../lib/types'
import { HEAT_SCALES } from './heatScales'

interface Props {
  start: Date // hour 0
  hours: number // number of hourly frames (49 = 0..48)
  hour: number
  onHour: (h: number) => void
  playing: boolean
  onPlaying: (p: boolean) => void
  metric: HeatMetric
  onMetric: (m: HeatMetric) => void
  loading: boolean
  /** The selected route's time on the road, in hours after `start`. */
  trip: { label: string; from: number; to: number } | null
}

const METRICS: { key: HeatMetric; label: string }[] = [
  { key: 'risk', label: 'Risk' },
  { key: 'wind', label: 'Wind' },
  { key: 'rain', label: 'Rain' },
  { key: 'snow', label: 'Snow' },
]
const FRAME_MS = 320
const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short' })

export function ForecastDock(props: Props) {
  const { start, hours, hour, onHour, playing, onPlaying, metric, onMetric, loading, trip } = props
  const last = hours - 1

  useEffect(() => {
    if (!playing) return
    const id = window.setInterval(() => onHour(hour >= last ? 0 : hour + 1), FRAME_MS)
    return () => window.clearInterval(id)
  }, [playing, hour, last, onHour])

  // Space toggles playback, arrow keys step, when focus is not in a text field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (loading || t.closest('input, textarea, select, [contenteditable]')) return
      if (e.key === ' ' && !t.closest('button')) {
        e.preventDefault()
        onPlaying(!playing)
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        onPlaying(false)
        onHour(Math.max(0, Math.min(last, hour + (e.key === 'ArrowRight' ? 1 : -1))))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [hour, last, loading, onHour, onPlaying, playing])

  const at = new Date(start.getTime() + hour * 3600_000)
  const pct = (h: number) => `${(Math.max(0, Math.min(last, h)) / last) * 100}%`
  // Local midnights inside the window, for day labels on the track.
  const midnights: number[] = []
  for (let h = 1; h <= last; h++) {
    if (new Date(start.getTime() + h * 3600_000).getHours() === 0) midnights.push(h)
  }
  const scale = HEAT_SCALES[metric]
  const onRoad = trip && hour >= trip.from && hour <= trip.to

  return (
    <div className={`dock${loading ? ' is-loading' : ''}`}>
      <div className="dock-top">
        <button
          type="button"
          className="play"
          onClick={() => onPlaying(!playing)}
          aria-label={playing ? 'Pause forecast' : 'Play forecast'}
          title="Play / pause (space)"
          disabled={loading}
        >
          {playing ? (
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden>
              <rect x="3.5" y="3" width="3" height="10" rx="0.8" fill="currentColor" />
              <rect x="9.5" y="3" width="3" height="10" rx="0.8" fill="currentColor" />
            </svg>
          ) : (
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden>
              <path d="M4.5 2.8v10.4c0 .6.7 1 1.2.6l8-5.2c.5-.3.5-1 0-1.3l-8-5.1c-.5-.4-1.2 0-1.2.6Z" fill="currentColor" />
            </svg>
          )}
        </button>
        <div className="dock-time" aria-live="polite">
          <strong>{formatDayTime(at)}</strong>
          <span>
            +{hour}h{onRoad ? ` · ${trip.label} on the road` : ''}
          </span>
        </div>

        <div className="segmented small" role="radiogroup" aria-label="Heatmap layer">
          {METRICS.map((m) => (
            <button key={m.key} type="button" role="radio" aria-checked={metric === m.key} className={metric === m.key ? 'on' : ''} onClick={() => onMetric(m.key)}>
              {m.label}
            </button>
          ))}
        </div>

        <div className="legend" aria-label={`${scale.title} legend`}>
          <span className="legend-title">
            {scale.title} <small>{scale.unit}</small>
          </span>
          <span className="legend-blocks">
            {scale.legend.map((b) => (
              <span key={b.label}>
                <i style={{ background: b.color }} />
                {b.label}
              </span>
            ))}
          </span>
        </div>
      </div>

      <div className="timeline">
        <div className="tl-track" aria-hidden>
          {trip && (
            <span className="tl-trip" style={{ left: pct(trip.from), width: `calc(${pct(trip.to)} - ${pct(trip.from)})` }} title={`${trip.label} on the road`} />
          )}
          <span className="tl-fill" style={{ width: pct(hour) }} />
          {midnights.map((h) => (
            <span key={h} className="tl-day" style={{ left: pct(h) }}>
              <em>{dayFmt.format(new Date(start.getTime() + h * 3600_000))}</em>
            </span>
          ))}
        </div>
        <input
          type="range"
          min={0}
          max={last}
          step={1}
          value={hour}
          onChange={(e) => {
            onPlaying(false)
            onHour(Number(e.target.value))
          }}
          aria-label="Forecast hour after departure"
          aria-valuetext={`${formatDayTime(at)}, ${hour} hours after departure`}
          disabled={loading}
        />
        <div className="tl-ticks" aria-hidden>
          {[0, 12, 24, 36, 48].map((t) => (
            <span key={t} style={{ left: pct(t) }}>
              {t}h
            </span>
          ))}
        </div>
      </div>
      {loading && <div className="dock-loading">Loading corridor forecast…</div>}
    </div>
  )
}
