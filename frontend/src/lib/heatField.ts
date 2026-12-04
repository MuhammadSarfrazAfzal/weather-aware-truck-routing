import { HEAT_SCALES } from '../components/heatScales'
import type { HeatMetric, Heatmap, LonLat } from './types'

/**
 * Draws the corridor forecast as a smooth image.
 *
 * The server samples weather on a regular lat/lon lattice inside the corridor.
 * Each frame is painted into a small canvas: every pixel bilinearly
 * interpolates the four lattice points around it, so each lattice point keeps
 * its exact value and colour and the field is smooth in between. Pixels near
 * the corridor edge lose neighbours, and their alpha fades with the missing
 * coverage, so the band has soft edges.
 *
 * Canvas rows are evenly spaced in Web Mercator (that is how Mapbox stretches
 * an image between its corners), so each row is converted back to latitude
 * before it is looked up on the lattice.
 */

const PX_PER_CELL = 8
const METRIC_KEY: Record<HeatMetric, 'risk' | 'wind' | 'rain' | 'snow'> = {
  risk: 'risk',
  wind: 'wind',
  rain: 'rain',
  snow: 'snow',
}

const mercY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))
const latFromMercY = (y: number) => (Math.atan(Math.exp(y)) * 360) / Math.PI - 90

export interface HeatField {
  width: number
  height: number
  /** Corners for a Mapbox canvas source: top-left, top-right, bottom-right, bottom-left. */
  coordinates: [LonLat, LonLat, LonLat, LonLat]
  draw(ctx: CanvasRenderingContext2D, metric: HeatMetric, hour: number): void
}

type RGBA = [number, number, number, number]

function parseColor(c: string): RGBA {
  if (c.startsWith('#')) {
    const n = parseInt(c.slice(1), 16)
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1]
  }
  const [r, g, b, a = 1] = c.replace(/[^\d.,]/g, '').split(',').map(Number)
  return [r, g, b, a]
}

/**
 * Stepped scales (risk levels) change colour halfway between two levels, with a
 * narrow blend so the zone edges are anti-aliased rather than staircased.
 */
function steppedAsRamp(stops: [number, string][]): [number, string][] {
  const out: [number, string][] = [[0, stops[0][1]]]
  for (let i = 1; i < stops.length; i++) {
    const edge = stops[i][0] - 0.5
    out.push([edge - 0.06, stops[i - 1][1]], [edge + 0.06, stops[i][1]])
  }
  return out
}

/** Colour for a value on a scale. */
function colorAt(metric: HeatMetric, v: number): RGBA {
  const scale = HEAT_SCALES[metric]
  const stops = scale.stepped ? steppedAsRamp(scale.stops) : scale.stops
  if (v <= stops[0][0]) return parseColor(stops[0][1])
  for (let i = 1; i < stops.length; i++) {
    if (v <= stops[i][0]) {
      const [v0, c0] = stops[i - 1]
      const [v1, c1] = stops[i]
      const t = (v - v0) / (v1 - v0)
      const a = parseColor(c0)
      const b = parseColor(c1)
      return [0, 1, 2, 3].map((k) => a[k] + (b[k] - a[k]) * t) as RGBA
    }
  }
  return parseColor(stops[stops.length - 1][1])
}

/** 256-entry lookup table over [0, max] so per-pixel colouring is just an index. */
function buildLut(metric: HeatMetric, max: number): Uint8ClampedArray {
  const lut = new Uint8ClampedArray(256 * 4)
  for (let i = 0; i < 256; i++) {
    const [r, g, b, a] = colorAt(metric, (i / 255) * max)
    lut.set([r, g, b, Math.round(a * 255)], i * 4)
  }
  return lut
}

const LUT_MAX: Record<HeatMetric, number> = { risk: 4, wind: 60, rain: 1.2, snow: 3.6 }

export function buildHeatField(hm: Heatmap): HeatField {
  const { lat0, lon0, dlat, dlon, rows, cols } = hm.grid
  const hours = hm.hours

  // Values by metric: [cell * hours + hour]; cells outside the corridor stay absent.
  const present = new Uint8Array(rows * cols)
  const values = {} as Record<HeatMetric, Float32Array>
  for (const m of Object.keys(METRIC_KEY) as HeatMetric[]) values[m] = new Float32Array(rows * cols * hours)
  for (const p of hm.points) {
    const cell = p.row * cols + p.col
    present[cell] = 1
    for (const m of Object.keys(METRIC_KEY) as HeatMetric[]) {
      const series = p[METRIC_KEY[m]]
      for (let h = 0; h < hours; h++) values[m][cell * hours + h] = series[h] ?? 0
    }
  }

  // One extra cell of margin on each side lets the edge fade out.
  const lonMin = lon0 - dlon
  const lonMax = lon0 + cols * dlon
  const latMin = lat0 - dlat
  const latMax = lat0 + rows * dlat
  const width = (cols + 1) * PX_PER_CELL
  const height = (rows + 1) * PX_PER_CELL
  const yTop = mercY(latMax)
  const yBottom = mercY(latMin)

  // Precompute, per pixel, its (up to four) lattice neighbours and their weights.
  const n = width * height
  const nbIdx = new Int32Array(n * 4).fill(-1)
  const nbW = new Float32Array(n * 4)
  for (let y = 0; y < height; y++) {
    const lat = latFromMercY(yTop - ((y + 0.5) / height) * (yTop - yBottom))
    const fi = (lat - lat0) / dlat
    const i0 = Math.floor(fi)
    const ti = fi - i0
    for (let x = 0; x < width; x++) {
      const lon = lonMin + ((x + 0.5) / width) * (lonMax - lonMin)
      const fj = (lon - lon0) / dlon
      const j0 = Math.floor(fj)
      const tj = fj - j0
      const px = y * width + x
      let k = 0
      for (const [di, dj, w] of [
        [0, 0, (1 - ti) * (1 - tj)],
        [0, 1, (1 - ti) * tj],
        [1, 0, ti * (1 - tj)],
        [1, 1, ti * tj],
      ] as const) {
        const i = i0 + di
        const j = j0 + dj
        if (w <= 0 || i < 0 || j < 0 || i >= rows || j >= cols || !present[i * cols + j]) continue
        nbIdx[px * 4 + k] = i * cols + j
        nbW[px * 4 + k] = w
        k++
      }
    }
  }

  const luts = {} as Record<HeatMetric, Uint8ClampedArray>
  const image = new ImageData(width, height)
  // Frames are painted here, then blurred slightly onto the map's canvas: the
  // blur rounds off the lattice's diamond-shaped steps between risk zones.
  const scratch = document.createElement('canvas')
  scratch.width = width
  scratch.height = height
  const scratchCtx = scratch.getContext('2d')!

  return {
    width,
    height,
    coordinates: [
      [lonMin, latMax],
      [lonMax, latMax],
      [lonMax, latMin],
      [lonMin, latMin],
    ],
    draw(ctx, metric, hour) {
      const lut = (luts[metric] ??= buildLut(metric, LUT_MAX[metric]))
      const vals = values[metric]
      const max = LUT_MAX[metric]
      const out = image.data
      for (let px = 0; px < n; px++) {
        let sum = 0
        let cover = 0
        for (let k = 0; k < 4; k++) {
          const cell = nbIdx[px * 4 + k]
          if (cell < 0) break
          const w = nbW[px * 4 + k]
          sum += vals[cell * hours + hour] * w
          cover += w
        }
        const o = px * 4
        if (cover === 0) {
          out[o + 3] = 0
          continue
        }
        const li = Math.min(255, Math.max(0, Math.round(((sum / cover) / max) * 255))) * 4
        // Soft edge: fade with the share of neighbours that exist.
        const edge = Math.min(1, cover * 1.6)
        out[o] = lut[li]
        out[o + 1] = lut[li + 1]
        out[o + 2] = lut[li + 2]
        out[o + 3] = lut[li + 3] * edge * edge
      }
      scratchCtx.putImageData(image, 0, 0)
      ctx.clearRect(0, 0, width, height)
      ctx.filter = `blur(${PX_PER_CELL * 0.55}px)`
      ctx.drawImage(scratch, 0, 0)
      ctx.filter = 'none'
    },
  }
}
