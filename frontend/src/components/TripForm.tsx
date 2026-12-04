import { useState, memo } from 'react'
import { defaultDeparture } from '../lib/format'
import type { Interval, PlaceInput, PlanRequest } from '../lib/types'
import { PlaceSearch } from './PlaceSearch'

export interface PlaceState {
  text: string
  place: PlaceInput | null
}

interface Props {
  loading: boolean
  origin: PlaceState
  destination: PlaceState
  onOrigin: (p: PlaceState) => void
  onDestination: (p: PlaceState) => void
  onSubmit: (req: PlanRequest) => void
}

const EXAMPLES: [string, string][] = [
  ['Denver, CO', 'Salt Lake City, UT'],
  ['Dallas, TX', 'Denver, CO'],
  ['Chicago, IL', 'Minneapolis, MN'],
  ['Lahore, Pakistan', 'Islamabad, Pakistan'],
]

const INTERVALS: Interval[] = [10, 25, 50]

/** What the load rules mean for the weight entered. */
function loadNote(lb: number): string {
  if (!Number.isFinite(lb)) return ''
  if (lb > 40_000) return 'Over 40,000 lb: 35–44 mph wind is Severe, 45–54 mph is No Travel.'
  if (lb > 30_000) return 'Over 30,000 lb: 45–54 mph wind is No Travel.'
  return 'Up to 30,000 lb: standard wind thresholds.'
}

export const TripForm = memo(function TripForm({ loading, origin, destination, onOrigin, onDestination, onSubmit }: Props) {
  const [departure, setDeparture] = useState(defaultDeparture)
  const [load, setLoad] = useState('42000')
  const [interval, setSpacing] = useState<Interval>(25)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    // Close any open suggestion list so it doesn't cover the results.
    ;(document.activeElement as HTMLElement | null)?.blur()
    onSubmit({
      origin: origin.place ?? origin.text,
      destination: destination.place ?? destination.text,
      departure: new Date(departure).toISOString(),
      load_lb: Number(load),
      interval_mi: interval,
    })
  }

  const swap = () => {
    onOrigin(destination)
    onDestination(origin)
  }

  return (
    <form className="trip-form" onSubmit={submit}>
      <div className="od">
        <PlaceSearch
          label="Origin"
          marker="origin"
          value={origin.text}
          placeholder="City, address or place"
          onChange={(text, place) => onOrigin({ text, place })}
        />
        <PlaceSearch
          label="Destination"
          marker="destination"
          value={destination.text}
          placeholder="City, address or place"
          onChange={(text, place) => onDestination({ text, place })}
        />
        <button type="button" className="swap" onClick={swap} title="Swap origin and destination" aria-label="Swap origin and destination">
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden>
            <path d="M5 2v11M5 13l-3-3M5 13l3-3M11 14V3M11 3 8 6M11 3l3 3" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      <div className="row">
        <div className="field">
          <label htmlFor="departure">Departure</label>
          <input id="departure" type="datetime-local" value={departure} onChange={(e) => setDeparture(e.target.value)} required />
        </div>
        <div className="field">
          <label htmlFor="load">Load weight</label>
          <div className="with-unit">
            <input
              id="load"
              type="number"
              inputMode="numeric"
              min={0}
              max={200000}
              step={500}
              value={load}
              onChange={(e) => setLoad(e.target.value)}
              required
            />
            <span>lb</span>
          </div>
        </div>
      </div>
      <p className="field-note">{loadNote(Number(load))}</p>

      <div className="field inline">
        <span className="label" id="interval-label">
          Weather checkpoint every
        </span>
        <div className="segmented" role="radiogroup" aria-labelledby="interval-label">
          {INTERVALS.map((v) => (
            <button key={v} type="button" role="radio" aria-checked={interval === v} className={interval === v ? 'on' : ''} onClick={() => setSpacing(v)}>
              {v} mi
            </button>
          ))}
        </div>
      </div>

      <button className="cta" type="submit" disabled={loading}>
        {loading ? 'Checking routes and forecasts…' : 'Plan safest route'}
      </button>

      <div className="examples">
        <span>Try</span>
        {EXAMPLES.map(([o, d]) => (
          <button
            key={o + d}
            type="button"
            className="chip"
            onClick={() => {
              onOrigin({ text: o, place: null })
              onDestination({ text: d, place: null })
            }}
          >
            {o.split(',')[0]} → {d.split(',')[0]}
          </button>
        ))}
      </div>
    </form>
  )
})
