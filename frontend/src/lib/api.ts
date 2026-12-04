import type { Heatmap, LonLat, Plan, PlanRequest } from './types'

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
