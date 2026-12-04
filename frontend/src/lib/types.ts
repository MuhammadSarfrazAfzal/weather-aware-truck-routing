export type LonLat = [number, number]

/** 0 Low, 1 Moderate, 2 High, 3 Severe, 4 No Travel */
export type RiskLevel = 0 | 1 | 2 | 3 | 4
export type RiskKey = 'low' | 'moderate' | 'high' | 'severe' | 'no_travel'
export type Interval = 10 | 25 | 50

export interface PlaceInput {
  label: string
  lon: number
  lat: number
}

export interface PlanRequest {
  origin: PlaceInput | string
  destination: PlaceInput | string
  departure: string
  load_lb: number
  interval_mi: Interval
}

export interface Checkpoint {
  index: number
  mile: number
  lon: number
  lat: number
  eta: string
  hours_from_departure: number
  weather: {
    wind_mph: number
    gust_mph: number
    rain_in_hr: number
    snow_in_hr: number
    temp_f: number
  }
  risk: RiskLevel
  risk_label: string
  factors: { wind: RiskLevel; rain: RiskLevel; snow: RiskLevel }
  drivers: ('wind' | 'rain' | 'snow')[]
  load_adjusted: boolean
}

export interface RouteOption {
  id: string
  name: string
  via: string
  generated: boolean
  rank: number
  recommended: boolean
  reason: string
  distance_mi: number
  duration_s: number
  arrival: string
  geometry: LonLat[]
  segments: { risk: RiskLevel; coordinates: LonLat[] }[]
  checkpoints: Checkpoint[]
  summary: {
    miles_by_risk: Record<RiskKey, number>
    avg_risk: number
    max_risk: RiskLevel
    max_risk_label: string
  }
}

export interface Plan {
  origin: PlaceInput
  destination: PlaceInput
  departure: string
  load_lb: number
  interval_mi: Interval
  recommended_route_id: string
  /** Set when the safest route is not the fastest: what the extra time buys. */
  tradeoff: string | null
  routes: RouteOption[] // sorted best first
  corridor: LonLat[][]
  notes: string[]
}

export interface HeatPoint {
  row: number
  col: number
  lon: number
  lat: number
  risk: RiskLevel[]
  wind: number[]
  rain: number[]
  snow: number[]
}

export interface Heatmap {
  start: string
  hours: number
  spacing_mi: number
  /** The regular lat/lon lattice the points sit on (row = lat step, col = lon step). */
  grid: { lat0: number; lon0: number; dlat: number; dlon: number; rows: number; cols: number }
  points: HeatPoint[]
}

export type HeatMetric = 'risk' | 'wind' | 'rain' | 'snow'
