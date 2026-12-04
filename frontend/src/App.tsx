import { useCallback, useMemo, useRef, useState } from 'react'
import { CheckpointTable } from './components/CheckpointTable'
import { ForecastDock } from './components/ForecastDock'
import { MapView } from './components/MapView'
import { Recommendation } from './components/Recommendation'
import { RouteCompare } from './components/RouteCompare'
import { ScoringRules } from './components/ScoringRules'
import { TripForm, type PlaceState } from './components/TripForm'
import { fetchHeatmap, planTrip } from './lib/api'
import { Link } from './lib/Link'
import { useTitle } from './lib/nav'
import { Logo } from './site/Logo'
import { formatDayTime, formatLoad } from './lib/format'
import type { Checkpoint, HeatMetric, Heatmap, Plan, PlaceInput, PlanRequest } from './lib/types'
import './App.css'

const HOURS = 49 // forecast frames: 0..48 h after departure

export default function App() {
  useTitle('Planner · Corridor')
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
  const [origin, setOrigin] = useState<PlaceState>({ text: '', place: null })
  const [destination, setDestination] = useState<PlaceState>({ text: '', place: null })
  const inflight = useRef<AbortController | null>(null)

  /** Choosing a new endpoint makes the current routes stale, so clear them. */
  const clearPlan = useCallback(() => {
    inflight.current?.abort()
    setPlan(null)
    setHeatmap(null)
    setFocused(null)
    setPlaying(false)
    setLoading(false)
    setHeatLoading(false)
  }, [])

  const changeOrigin = useCallback(
    (p: PlaceState) => {
      setOrigin(p)
      if (p.place) clearPlan()
    },
    [clearPlan],
  )
  const changeDestination = useCallback(
    (p: PlaceState) => {
      setDestination(p)
      if (p.place) clearPlan()
    },
    [clearPlan],
  )
  const pickOnMap = useCallback(
    (which: 'origin' | 'destination', place: PlaceInput) =>
      (which === 'origin' ? changeOrigin : changeDestination)({ text: place.label, place }),
    [changeOrigin, changeDestination],
  )

  const submit = useCallback(async (req: PlanRequest) => {
    inflight.current?.abort()
    const ctrl = new AbortController()
    inflight.current = ctrl
    setLoading(true)
    setError(null)
    setPlaying(false)
    try {
      const p = await planTrip(req, ctrl.signal)
      // Free-text entries were geocoded by the server: show what it resolved to.
      setOrigin((o) => (o.place ? o : { text: p.origin.label, place: p.origin }))
      setDestination((d) => (d.place ? d : { text: p.destination.label, place: p.destination }))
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

  const trip = useMemo(() => {
    if (!plan || !selected || !sliderStart) return null
    const from = (new Date(plan.departure).getTime() - sliderStart.getTime()) / 3600_000
    return { label: selected.name, from, to: from + selected.duration_s / 3600 }
  }, [plan, selected, sliderStart])

  const onFocus = useCallback((routeId: string, cp: Checkpoint) => {
    setSelectedId(routeId)
    setFocused({ routeId, index: cp.index })
  }, [])
  const onFocusSelected = useCallback((cp: Checkpoint) => onFocus(selectedId, cp), [onFocus, selectedId])

  return (
    <div className="app">
      <aside className="panel">
        <header className="panel-head">
          <Logo size={28} />
          <nav aria-label="Site">
            <Link to="/method">Method</Link>
            <Link to="/pricing">Pricing</Link>
          </nav>
        </header>

        <TripForm
          loading={loading}
          origin={origin}
          destination={destination}
          onOrigin={changeOrigin}
          onDestination={changeDestination}
          onSubmit={submit}
        />

        {error && (
          <div className="alert" role="alert">
            {error}
          </div>
        )}

        {loading && (
          <div className="skeleton" aria-busy="true" aria-label="Planning">
            <span />
            <span />
            <span />
          </div>
        )}

        {plan && best && !loading && (
          <div className="results">
            <div className="trip-line">
              {plan.origin.label.split(',')[0]} → {plan.destination.label.split(',')[0]}
              <span>
                {formatDayTime(plan.departure)} · {formatLoad(plan.load_lb)}
              </span>
            </div>
            <Recommendation plan={plan} route={best} />
            <RouteCompare routes={plan.routes} selectedId={selectedId} onSelect={setSelectedId} />
            {plan.notes.map((n) => (
              <p key={n} className="note">
                {n}
              </p>
            ))}
            {selected && (
              <CheckpointTable
                route={selected}
                intervalMi={plan.interval_mi}
                focused={focused?.routeId === selected.id ? focused.index : null}
                onFocus={onFocusSelected}
              />
            )}
          </div>
        )}

        {!plan && !loading && (
          <div className="intro">
            <p>
              Enter a trip and Corridor checks the forecast where the truck will be, when it gets there, on up to
              three routes. It recommends the one with the least dangerous weather, then the fastest.
            </p>
          </div>
        )}

        <ScoringRules key={plan ? 'plan' : 'empty'} open={!plan && !loading} />

        <footer className="credits">
          Routing &amp; geocoding: Mapbox · Forecasts: Open-Meteo
        </footer>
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
          origin={origin.place}
          destination={destination.place}
          onPick={pickOnMap}
        />
        {plan && sliderStart && (
          <ForecastDock
            start={sliderStart}
            hours={HOURS}
            hour={hour}
            onHour={setHour}
            playing={playing}
            onPlaying={setPlaying}
            metric={metric}
            onMetric={setMetric}
            loading={heatLoading}
            trip={trip}
          />
        )}
        {!plan && !loading && <div className="map-hint">Search above, or click the map to drop a pin</div>}
        {loading && (
          <div className="map-loading" role="status">
            <span className="spinner" aria-hidden /> Fetching routes and sampling forecasts…
          </div>
        )}
      </main>
    </div>
  )
}
