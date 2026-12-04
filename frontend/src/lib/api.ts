import type { Heatmap, LonLat, Plan, PlanRequest, PlaceInput } from './types'

const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')
export const MAPBOX_TOKEN: string = import.meta.env.VITE_MAPBOX_TOKEN ?? ''

export class ApiError extends Error {}

async function post<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    })
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err
    throw new ApiError('Cannot reach the server. Is the API running?')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(data.error ?? `Request failed (${res.status})`)
  return data as T
}

export const planTrip = (req: PlanRequest, signal?: AbortSignal) => post<Plan>('/api/plan', req, signal)

export const fetchHeatmap = (corridor: LonLat[][], departure: string, load_lb: number, signal?: AbortSignal) =>
  post<Heatmap>('/api/heatmap', { corridor, departure, load_lb }, signal)

/** Address suggestions straight from Mapbox (public token) for the search boxes. */
export async function suggestPlaces(query: string, signal?: AbortSignal): Promise<PlaceInput[]> {
  if (!MAPBOX_TOKEN || query.trim().length < 3) return []
  const params = new URLSearchParams({
    q: query,
    autocomplete: 'true',
    limit: '5',
    country: 'us,ca,mx',
    types: 'place,locality,postcode,address',
    access_token: MAPBOX_TOKEN,
  })
  const res = await fetch(`https://api.mapbox.com/search/geocode/v6/forward?${params}`, { signal })
  if (!res.ok) return []
  const data = await res.json()
  return (data.features ?? []).map((f: any) => ({
    label: f.properties.full_address ?? f.properties.name,
    lon: f.geometry.coordinates[0],
    lat: f.geometry.coordinates[1],
  }))
}
