import { useCallback, useMemo, useRef, useState } from 'react'
import { CheckpointTable } from './components/CheckpointTable'
import { ForecastSlider } from './components/ForecastSlider'
import { Legend } from './components/Legend'
import { MapView } from './components/MapView'
import { RouteCards } from './components/RouteCards'
import { TripForm } from './components/TripForm'
import { fetchHeatmap, planTrip } from './lib/api'
import { formatDayTime, formatLoad } from './lib/format'
import type { Checkpoint, HeatMetric, Heatmap, Plan, PlanRequest } from './lib/types'
import './App.css'

const HOURS = 49

export default function App() {
  const [plan, setPlan] = useState<Plan | null>(null)
  const [heatmap, setHeatmap] = useState<Heatmap | null>(null)
  const [loading, setLoading] = useState(false)
  const [heatLoading, setHeatLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState('')
  const [focused, setFocused] = useState<{ routeId: string; index: number } | null>(null)
  const [hour, setHour] = useState(0)
  const [metric, setMetric] = useState<HeatMetric>('risk')
  const [playing, setPlaying] = useState(false)
  const inflight = useRef<AbortController | null>(null)

  const submit = useCallback(async (req: PlanRequest) => {
    inflight.current?.abort()
    const ctrl = new AbortController()
    inflight.current = ctrl
    setLoading(true)
    setError(null)
    setPlaying(false)
    try {
      const p = await planTrip(req, ctrl.signal)
      setPlan(p)
      setSelectedId(p.recommended_route_id)
      setFocused(null)
      setHour(0)
      setHeatmap(null)
      setLoading(false)

      setHeatLoading(true)
      try {
        setHeatmap(await fetchHeatmap(p.corridor, p.departure, p.load_lb, ctrl.signal))
      } catch (err) {
        if ((err as Error).name !== 'AbortError') setError(`Heatmap: ${(err as Error).message}`)
      } finally {
        if (inflight.current === ctrl) setHeatLoading(false)
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') return
      setError((err as Error).message)
      setLoading(false)
    }
  }, [])

  const sliderStart = useMemo(() => {
    if (heatmap) return new Date(heatmap.start)
    if (!plan) return null
    const d = new Date(plan.departure)
    d.setUTCMinutes(0, 0, 0)
    return d
  }, [heatmap, plan])

  const selected = plan?.routes.find((r) => r.id === selectedId) ?? null
  const best = plan?.routes.find((r) => r.recommended) ?? null

  const onFocus = useCallback((routeId: string, cp: Checkpoint) => {
    setSelectedId(routeId)
    setFocused({ routeId, index: cp.index })
  }, [])

  return (
    <div className="app">
      <aside className="sidebar">
        <header className="brand">
          <div className="logo" aria-hidden>
            ⛟
          </div>
          <div>
            <h1>Weather-Aware Truck Routing</h1>
            <p>Pick the safest route for the forecast, your load and your schedule.</p>
          </div>
        </header>

        <TripForm loading={loading} onSubmit={submit} />

        {error && (
          <div className="alert error" role="alert">
            {error}
          </div>
        )}

        {plan && best && (
          <section className="results">
            <div className="summary">
              <div className="summary-title">
                <span className="badge best">Recommended</span> {best.name}
              </div>
              <div className="summary-trip">
                {plan.origin.label.split(',')[0]} → {plan.destination.label.split(',')[0]} · departs{' '}
                {formatDayTime(plan.departure)} · {formatLoad(plan.load_lb)} · checkpoints every {plan.interval_mi} mi
              </div>
            </div>
            {plan.notes.map((n) => (
              <div key={n} className="alert note">
                {n}
              </div>
            ))}

            <RouteCards routes={plan.routes} selectedId={selectedId} onSelect={setSelectedId} />

            {selected && (
              <details className="cp-section" open>
                <summary>
                  {selected.name} checkpoints <span className="muted">({selected.checkpoints.length})</span>
                </summary>
                <CheckpointTable
                  route={selected}
                  focused={focused?.routeId === selected.id ? focused.index : null}
                  onFocus={(cp) => onFocus(selected.id, cp)}
                />
              </details>
            )}
          </section>
        )}

        {!plan && !loading && (
          <section className="intro">
            <h2>How it works</h2>
            <ol>
              <li>Gets up to 3 route options for the trip.</li>
              <li>Places a checkpoint every 10, 25 or 50 miles and estimates when the truck reaches it.</li>
              <li>Checks the hourly forecast at that place and time, then rates wind, rain and snow risk (heavy loads raise wind risk).</li>
              <li>Recommends the route with the fewest Severe miles, then High miles, then lowest average risk, then shortest time.</li>
            </ol>
          </section>
        )}
        <footer className="credits">Routing &amp; geocoding: Mapbox · Forecasts: Open-Meteo</footer>
      </aside>

      <main className="map-area">
        <MapView
          plan={plan}
          heatmap={heatmap}
          hour={hour}
          sliderStart={sliderStart}
          metric={metric}
          selectedId={selectedId}
          onSelect={setSelectedId}
          focused={focused}
          onFocus={onFocus}
        />
        {plan && <Legend metric={metric} />}
        {plan && sliderStart && (
          <ForecastSlider
            start={sliderStart}
            hours={HOURS}
            hour={hour}
            onHour={setHour}
            playing={playing}
            onPlaying={setPlaying}
            metric={metric}
            onMetric={setMetric}
            loading={heatLoading}
          />
        )}
        {loading && <div className="map-loading">Fetching routes and forecasts…</div>}
      </main>
    </div>
  )
}
