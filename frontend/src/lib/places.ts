import { MAPBOX_TOKEN } from './api'
import type { PlaceInput } from './types'

/**
 * Worldwide place search for the origin/destination boxes.
 *
 * Two Mapbox sources are merged, because each is good at something different:
 *  - Geocoding v6: cities, towns, regions, postcodes and street addresses, and
 *    strong at partial names ("Isla" -> Islamabad).
 *  - Search Box: points of interest such as airports, ports, warehouses and
 *    landmarks ("Dubai airport", "Eiffel Tower").
 * Results are in English and biased toward the user's area (proximity=ip).
 */

export type PlaceKind = 'city' | 'region' | 'address' | 'poi' | 'airport' | 'postcode' | 'location'

export interface Suggestion extends PlaceInput {
  name: string // bold first line
  detail: string // grey second line (region, country)
  kind: PlaceKind
}

const GEOCODE = 'https://api.mapbox.com/search/geocode/v6'
const SEARCHBOX = 'https://api.mapbox.com/search/searchbox/v1/forward'

function geocodeKind(featureType: string): PlaceKind {
  if (featureType === 'address' || featureType === 'street') return 'address'
  if (featureType === 'postcode') return 'postcode'
  if (featureType === 'region' || featureType === 'country' || featureType === 'district') return 'region'
  return 'city'
}

function fromGeocode(f: any): Suggestion {
  const p = f.properties
  return {
    name: p.name_preferred ?? p.name,
    detail: p.place_formatted ?? '',
    label: p.full_address ?? p.name,
    kind: geocodeKind(p.feature_type),
    lon: f.geometry.coordinates[0],
    lat: f.geometry.coordinates[1],
  }
}

function fromSearchBox(f: any): Suggestion {
  const p = f.properties
  const categories: string[] = p.poi_category_ids ?? []
  const detail = p.place_formatted ?? p.full_address ?? ''
  return {
    name: p.name,
    detail,
    label: detail ? `${p.name}, ${detail}` : p.name,
    kind: categories.some((c) => c.includes('airport')) || /airport/i.test(p.name) ? 'airport' : 'poi',
    lon: f.geometry.coordinates[0],
    lat: f.geometry.coordinates[1],
  }
}

async function getJson(url: string, signal?: AbortSignal): Promise<any> {
  try {
    const res = await fetch(url, { signal })
    return res.ok ? await res.json() : {}
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err
    return {}
  }
}

/** Two suggestions closer than ~1 km with the same name are the same place. */
function isDuplicate(a: Suggestion, b: Suggestion): boolean {
  return (
    a.name.toLowerCase() === b.name.toLowerCase() && Math.abs(a.lat - b.lat) < 0.01 && Math.abs(a.lon - b.lon) < 0.01
  )
}

export async function searchPlaces(query: string, signal?: AbortSignal): Promise<Suggestion[]> {
  const q = query.trim()
  if (!MAPBOX_TOKEN || q.length < 2) return []

  const common = { q, language: 'en', proximity: 'ip', access_token: MAPBOX_TOKEN }
  const geocodeUrl = `${GEOCODE}/forward?${new URLSearchParams({
    ...common,
    autocomplete: 'true',
    limit: '6',
    types: 'region,district,place,locality,postcode,address',
  })}`
  const poiUrl = `${SEARCHBOX}?${new URLSearchParams({ ...common, limit: '5', types: 'poi' })}`

  const [geo, poi] = await Promise.all([getJson(geocodeUrl, signal), getJson(poiUrl, signal)])
  const places: Suggestion[] = (geo.features ?? []).map(fromGeocode)
  const pois: Suggestion[] = (poi.features ?? []).map(fromSearchBox)

  // Places first (what most trips start/end at), but let a few POIs through,
  // and put POIs first when the query names one ("airport", "port", ...).
  const poiFirst = /\b(airport|port|terminal|station|warehouse|depot|mall|tower|hotel)\b/i.test(q)
  const ordered = poiFirst ? [...pois, ...places] : [...places.slice(0, 5), ...pois.slice(0, 3), ...places.slice(5)]
  const out: Suggestion[] = []
  for (const s of ordered) {
    if (!out.some((o) => isDuplicate(o, s))) out.push(s)
    if (out.length === 8) break
  }
  return out
}

/** Name for a point picked on the map (or the user's GPS position). */
export async function reverseGeocode(lon: number, lat: number, signal?: AbortSignal): Promise<Suggestion> {
  const fallback: Suggestion = {
    name: `${lat.toFixed(4)}, ${lon.toFixed(4)}`,
    detail: 'Dropped pin',
    label: `${lat.toFixed(4)}, ${lon.toFixed(4)}`,
    kind: 'location',
    lon,
    lat,
  }
  if (!MAPBOX_TOKEN) return fallback
  const url = `${GEOCODE}/reverse?${new URLSearchParams({
    longitude: String(lon),
    latitude: String(lat),
    language: 'en',
    limit: '1',
    types: 'address,street,locality,place,region',
    access_token: MAPBOX_TOKEN,
  })}`
  const data = await getJson(url, signal)
  const f = data.features?.[0]
  if (!f) return fallback
  // Keep the exact clicked point; the name is only a label.
  return { ...fromGeocode(f), lon, lat }
}

export function currentPosition(): Promise<{ lon: number; lat: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Location is not available in this browser.'))
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lon: p.coords.longitude, lat: p.coords.latitude }),
      () => reject(new Error('Could not get your location (permission denied?).')),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    )
  })
}
