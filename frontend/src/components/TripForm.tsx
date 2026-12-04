import { useState } from 'react'
import { defaultDeparture } from '../lib/format'
import type { Interval, PlaceInput, PlanRequest } from '../lib/types'
import { PlaceSearch } from './PlaceSearch'

interface Props {
  loading: boolean
  onSubmit: (req: PlanRequest) => void
}

interface PlaceState {
  text: string
  place: PlaceInput | null
}

const EXAMPLES: [string, string][] = [
  ['Denver, CO', 'Salt Lake City, UT'],
  ['Dallas, TX', 'Denver, CO'],
  ['Chicago, IL', 'Minneapolis, MN'],
]

const INTERVALS: Interval[] = [10, 25, 50]

export function TripForm({ loading, onSubmit }: Props) {
  const [origin, setOrigin] = useState<PlaceState>({ text: '', place: null })
  const [destination, setDestination] = useState<PlaceState>({ text: '', place: null })
  const [departure, setDeparture] = useState(defaultDeparture)
  const [load, setLoad] = useState('42000')
  const [interval, setSpacing] = useState<Interval>(25)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    onSubmit({
      origin: origin.place ?? origin.text,
      destination: destination.place ?? destination.text,
      departure: new Date(departure).toISOString(),
      load_lb: Number(load),
      interval_mi: interval,
    })
  }

  const swap = () => {
    setOrigin(destination)
    setDestination(origin)
  }

  return (
    <form className="trip-form" onSubmit={submit}>
      <div className="od">
        <PlaceSearch
          label="Origin"
          value={origin.text}
          placeholder="City, address or ZIP"
          onChange={(text, place) => setOrigin({ text, place })}
        />
        <button type="button" className="swap" onClick={swap} title="Swap origin and destination" aria-label="Swap">
          ⇅
        </button>
        <PlaceSearch
          label="Destination"
          value={destination.text}
          placeholder="City, address or ZIP"
          onChange={(text, place) => setDestination({ text, place })}
        />
      </div>

      <div className="row">
        <div className="field">
          <label htmlFor="departure">Departure</label>
          <input
            id="departure"
            type="datetime-local"
            value={departure}
            onChange={(e) => setDeparture(e.target.value)}
            required
          />
        </div>
        <div className="field load">
          <label htmlFor="load">Load weight (lb)</label>
          <input
            id="load"
            type="number"
            min={0}
            max={200000}
            step={500}
            value={load}
            onChange={(e) => setLoad(e.target.value)}
            required
          />
        </div>
      </div>

      <div className="field">
        <span className="label">Weather checkpoint every</span>
        <div className="segmented" role="radiogroup" aria-label="Checkpoint spacing">
          {INTERVALS.map((v) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={interval === v}
              className={interval === v ? 'on' : ''}
              onClick={() => setSpacing(v)}
            >
              {v} mi
            </button>
          ))}
        </div>
      </div>

      <button className="primary" type="submit" disabled={loading}>
        {loading ? 'Checking routes & weather…' : 'Find safest route'}
      </button>

      <div className="examples">
        Try:{' '}
        {EXAMPLES.map(([o, d]) => (
          <button
            key={o + d}
            type="button"
            className="link"
            onClick={() => {
              setOrigin({ text: o, place: null })
              setDestination({ text: d, place: null })
            }}
          >
            {o.split(',')[0]} → {d.split(',')[0]}
          </button>
        ))}
      </div>
    </form>
  )
}
