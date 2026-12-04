import { useEffect, useId, useRef, useState } from 'react'
import { currentPosition, reverseGeocode, searchPlaces, type PlaceKind, type Suggestion } from '../lib/places'
import type { PlaceInput } from '../lib/types'

interface Props {
  label: string
  marker: 'origin' | 'destination'
  value: string
  placeholder?: string
  onChange: (text: string, place: PlaceInput | null) => void
}

const DEBOUNCE_MS = 150

/**
 * Google-Maps-style search box: worldwide cities, addresses, airports and
 * landmarks as you type, "Your location", keyboard navigation, clear button.
 * Free text still works (it is geocoded by the server).
 */
export function PlaceSearch({ label, marker, value, placeholder, onChange }: Props) {
  const id = useId()
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [searching, setSearching] = useState(false)
  const [resultsFor, setResultsFor] = useState('') // query the shown suggestions belong to
  const [locating, setLocating] = useState(false)
  const [locError, setLocError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const userTyped = useRef(false)

  useEffect(() => {
    // Only search for text the user typed, not for a label we filled in.
    if (!userTyped.current) return
    const ctrl = new AbortController()
    setSearching(true)
    const timer = setTimeout(() => {
      searchPlaces(value, ctrl.signal)
        .then((s) => {
          setSuggestions(s)
          setResultsFor(value)
          setActive(s.length ? 0 : -1)
          setSearching(false)
        })
        .catch(() => {})
    }, DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
      ctrl.abort()
    }
  }, [value])

  const choose = (p: PlaceInput) => {
    userTyped.current = false
    onChange(p.label, { label: p.label, lon: p.lon, lat: p.lat })
    setOpen(false)
    setSuggestions([])
    inputRef.current?.blur()
  }

  const pickMyLocation = async () => {
    setLocating(true)
    setLocError(null)
    try {
      const pos = await currentPosition()
      const place = await reverseGeocode(pos.lon, pos.lat)
      choose({ ...place, label: `Your location (${place.name})` })
    } catch (err) {
      setLocError((err as Error).message)
    } finally {
      setLocating(false)
    }
  }

  const showLocationItem = value.trim().length === 0
  const itemCount = suggestions.length + (showLocationItem ? 1 : 0)

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open || itemCount === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((a) => (a + 1) % itemCount)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => (a <= 0 ? itemCount - 1 : a - 1))
    } else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault()
      if (showLocationItem && active === 0) pickMyLocation()
      else choose(suggestions[active - (showLocationItem ? 1 : 0)])
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  const listOpen = open && (itemCount > 0 || (value.trim().length >= 2 && !searching))

  return (
    <div className="field place-search">
      <label htmlFor={id}>{label}</label>
      <div className={`search-box ${marker}`}>
        <span className="search-marker" aria-hidden />
        <input
          ref={inputRef}
          id={id}
          value={value}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          role="combobox"
          aria-expanded={listOpen}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          onChange={(e) => {
            userTyped.current = true
            onChange(e.target.value, null)
            setOpen(true)
          }}
          onFocus={(e) => {
            e.target.select()
            setOpen(true)
          }}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={onKeyDown}
          required
        />
        {value && (
          <button
            type="button"
            className="search-clear"
            aria-label={`Clear ${label.toLowerCase()}`}
            onClick={() => {
              userTyped.current = true
              onChange('', null)
              setSuggestions([])
              inputRef.current?.focus()
            }}
          >
            ×
          </button>
        )}
      </div>

      {listOpen && (
        <ul
          className={`suggestions${searching && resultsFor !== value ? ' stale' : ''}`}
          id={`${id}-list`}
          role="listbox"
          aria-busy={searching}
        >
          {showLocationItem && (
            <li
              role="option"
              aria-selected={active === 0}
              className={active === 0 ? 'active' : ''}
              onMouseDown={(e) => {
                e.preventDefault()
                pickMyLocation()
              }}
            >
              <KindIcon kind="location" />
              <div className="sg-text">
                <span className="sg-name accent">{locating ? 'Finding your location…' : 'Your location'}</span>
                {locError && <span className="sg-detail error-text">{locError}</span>}
              </div>
            </li>
          )}
          {suggestions.map((s, i) => {
            const idx = i + (showLocationItem ? 1 : 0)
            return (
              <li
                key={`${s.kind}:${s.lon},${s.lat}:${s.name}`}
                role="option"
                aria-selected={idx === active}
                className={idx === active ? 'active' : ''}
                onMouseEnter={() => setActive(idx)}
                onMouseDown={(e) => {
                  e.preventDefault()
                  choose(s)
                }}
              >
                <KindIcon kind={s.kind} />
                <div className="sg-text">
                  <span className="sg-name">
                    <Highlight text={s.name} query={value} />
                  </span>
                  {s.detail && <span className="sg-detail">{s.detail}</span>}
                </div>
              </li>
            )
          })}
          {suggestions.length === 0 && value.trim().length >= 2 && !searching && (
            <li className="sg-empty" aria-disabled>
              No places found. Try another spelling or click the map to drop a pin.
            </li>
          )}
          {showLocationItem && <li className="sg-tip">Tip: click anywhere on the map to set a point.</li>}
        </ul>
      )}
    </div>
  )
}

const strip = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Bold the part of the name that matches what was typed (accent-insensitive). */
function Highlight({ text, query }: { text: string; query: string }) {
  const q = strip(query.trim().split(',')[0])
  const i = q ? strip(text).indexOf(q) : -1
  if (i < 0) return <>{text}</>
  return (
    <>
      {text.slice(0, i)}
      <mark>{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  )
}

const ICON_PATHS: Record<PlaceKind, string> = {
  // simple 24px glyphs
  city: 'M3 21V9l6-4v4l6-4v16H3zm14 0V11h4v10h-4zM6 12h2v2H6zm0 4h2v2H6zm5-4h2v2h-2zm0 4h2v2h-2z',
  region: 'M15 5.1 9 3 3 5v16l6-2 6 2 6-2V3l-6 2.1zM15 19l-6-2.1V5l6 2.1V19z',
  address: 'M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z',
  postcode: 'M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 4-8 5-8-5V6l8 5 8-5v2z',
  poi: 'M12 17.3 18.2 21l-1.6-7L22 9.2l-7.2-.6L12 2 9.2 8.6 2 9.2 7.4 14l-1.6 7z',
  airport: 'M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z',
  location:
    'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm8.9 3A9 9 0 0 0 13 3.1V1h-2v2.1A9 9 0 0 0 3.1 11H1v2h2.1a9 9 0 0 0 7.9 7.9V23h2v-2.1a9 9 0 0 0 7.9-7.9H23v-2h-2.1zM12 19a7 7 0 1 1 0-14 7 7 0 0 1 0 14z',
}

function KindIcon({ kind }: { kind: PlaceKind }) {
  return (
    <span className={`sg-icon ${kind}`} aria-hidden>
      <svg viewBox="0 0 24 24" width="16" height="16">
        <path d={ICON_PATHS[kind]} fill="currentColor" />
      </svg>
    </span>
  )
}
