import mapboxgl, { type GeoJSONSource } from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { MAPBOX_TOKEN } from '../lib/api'
import { formatDayTime, formatDuration } from '../lib/format'
import { reverseGeocode } from '../lib/places'
import { RISK_COLOR_EXPR, onRiskColor, riskColor, riskLabel } from '../lib/risk'
import { boundsOf, positionAt } from '../lib/route'
import type { Checkpoint, HeatMetric, Heatmap, Plan, PlaceInput, RiskLevel } from '../lib/types'
import { buildHeatField, type HeatField } from '../lib/heatField'

mapboxgl.accessToken = MAPBOX_TOKEN

interface Props {
  plan: Plan | null
  heatmap: Heatmap | null
  hour: number
  sliderStart: Date | null
  metric: HeatMetric
  selectedId: string
  onSelect: (id: string) => void
  focused: { routeId: string; index: number } | null
  onFocus: (routeId: string, cp: Checkpoint) => void
  /** Origin/destination picked in the search boxes (shown before any route is planned). */
  origin: PlaceInput | null
  destination: PlaceInput | null
  /** Called when the user sets a point by clicking the map. */
  onPick: (which: 'origin' | 'destination', place: PlaceInput) => void
}

type FC = GeoJSON.FeatureCollection
const EMPTY: FC = { type: 'FeatureCollection', features: [] }
const FIT_PADDING = { top: 70, bottom: 200, left: 70, right: 70 }
const INK = '#0f0f0f'
const CASING = '#ffffff'
const ROUTE_GREY = '#9a9ea6'

export function MapView(props: Props) {
  const { plan, heatmap, hour, sliderStart, metric, selectedId, focused, origin, destination } = props
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  const popupRef = useRef<mapboxgl.Popup | null>(null)
  const markersRef = useRef<mapboxgl.Marker[]>([])
  const fieldRef = useRef<{ field: HeatField; ctx: CanvasRenderingContext2D } | null>(null)
  const [ready, setReady] = useState(false)

  // Latest props for event handlers registered once.
  const live = useRef(props)
  useLayoutEffect(() => {
    live.current = props
  })

  // --- create the map once -------------------------------------------------
  useEffect(() => {
    if (!container.current || !MAPBOX_TOKEN) return
    const map = new mapboxgl.Map({
      container: container.current,
      style: 'mapbox://styles/mapbox/light-v11',
      center: [-98.5, 39.5],
      zoom: 3.6,
      attributionControl: true,
    })
    mapRef.current = map
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-left')
    map.on('load', () => {
      addLayers(map)
      bindEvents(map, live, popupRef)
      setReady(true)
    })
    return () => {
      map.remove()
      mapRef.current = null
    }
  }, [])

  // --- routes, segments, checkpoints ---------------------------------------
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    popupRef.current?.remove()
    const src = (id: string) => map.getSource(id) as GeoJSONSource
    if (!plan) {
      ;['routes', 'segments', 'checkpoints', 'labels', 'trucks'].forEach((id) => src(id).setData(EMPTY))
      return
    }
    src('routes').setData({
      type: 'FeatureCollection',
      features: plan.routes.map((r) => ({
        type: 'Feature',
        properties: { route: r.id, rank: r.rank },
        geometry: { type: 'LineString', coordinates: r.geometry },
      })),
    })
    src('segments').setData({
      type: 'FeatureCollection',
      features: plan.routes.flatMap((r) =>
        r.segments.map((s) => ({
          type: 'Feature' as const,
          properties: { route: r.id, risk: s.risk },
          geometry: { type: 'LineString' as const, coordinates: s.coordinates },
        })),
      ),
    })
    // One label per route, staggered along the line so the three don't stack up.
    src('labels').setData({
      type: 'FeatureCollection',
      features: plan.routes.map((r, i) => ({
        type: 'Feature' as const,
        properties: { route: r.id, label: `${r.id.toUpperCase()}   ${formatDuration(r.duration_s)}` },
        geometry: { type: 'Point' as const, coordinates: pointAlong(r.geometry, [0.5, 0.36, 0.64][i] ?? 0.5) },
      })),
    })
    src('checkpoints').setData({
      type: 'FeatureCollection',
      features: plan.routes.flatMap((r) =>
        r.checkpoints.map((cp) => ({
          type: 'Feature' as const,
          properties: { route: r.id, index: cp.index, risk: cp.risk },
          geometry: { type: 'Point' as const, coordinates: [cp.lon, cp.lat] },
        })),
      ),
    })
    map.fitBounds(boundsOf(plan.routes.map((r) => r.geometry)), { padding: FIT_PADDING, duration: 900 })
  }, [plan, ready])

  // --- origin/destination pins: shown as soon as a place is chosen ----------
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    markersRef.current.forEach((m) => m.remove())
    markersRef.current = []
    const pins = [
      [origin, 'origin'],
      [destination, 'destination'],
    ] as const
    for (const [place, kind] of pins) {
      if (!place) continue
      // Mapbox positions the marker element with a CSS transform, so the shape lives in a child.
      const el = document.createElement('div')
      el.className = 'pin-wrap'
      el.title = place.label
      el.innerHTML = `<div class="pin ${kind}"></div>`
      markersRef.current.push(
        new mapboxgl.Marker({ element: el, anchor: 'center' }).setLngLat([place.lon, place.lat]).addTo(map),
      )
    }
    if (live.current.plan) return // the route view already frames the trip
    if (origin && destination) {
      map.fitBounds(
        boundsOf([
          [
            [origin.lon, origin.lat],
            [destination.lon, destination.lat],
          ],
        ]),
        { padding: { top: 100, bottom: 100, left: 100, right: 100 }, maxZoom: 10, duration: 900 },
      )
    } else if (origin || destination) {
      const p = (origin ?? destination)!
      map.flyTo({ center: [p.lon, p.lat], zoom: Math.max(map.getZoom(), 8), duration: 900 })
    }
  }, [origin, destination, ready])

  // --- highlight the selected route ----------------------------------------
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const isSel = ['==', ['get', 'route'], selectedId]
    map.setFilter('route-base', ['!=', ['get', 'route'], selectedId])
    map.setFilter('route-risk', isSel as any)
    map.setPaintProperty('route-casing', 'line-width', ['case', isSel, 10, 6] as any)
    map.setLayoutProperty('route-casing', 'line-sort-key', ['case', isSel, 10, ['-', 5, ['get', 'rank']]] as any)
    map.setPaintProperty('route-labels', 'text-color', ['case', isSel, '#ffffff', INK] as any)
    map.setLayoutProperty('route-labels', 'icon-image', ['case', isSel, 'pill-on', 'pill'] as any)
    map.setLayoutProperty('route-labels', 'symbol-sort-key', ['case', isSel, 0, 1] as any)
    map.setPaintProperty('checkpoints', 'circle-radius', [
      'interpolate', ['linear'], ['zoom'],
      4, ['case', isSel, 4, 2.5],
      9, ['case', isSel, 8, 5],
    ] as any)
    map.setPaintProperty('checkpoints', 'circle-opacity', ['case', isSel, 1, 0.55] as any)
    map.setPaintProperty('checkpoints', 'circle-stroke-opacity', ['case', isSel, 1, 0.55] as any)
    map.setLayoutProperty('checkpoints', 'circle-sort-key', ['case', isSel, 1, 0] as any)
  }, [selectedId, ready, plan])

  // --- heatmap data: hover targets + the smooth field image ------------------
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    if (map.getLayer('heat-field')) map.removeLayer('heat-field')
    if (map.getSource('heat-field')) map.removeSource('heat-field')
    fieldRef.current = null
    const src = map.getSource('heat') as GeoJSONSource
    if (!heatmap) {
      src.setData(EMPTY)
      return
    }
    // Invisible points carry each lattice cell's hourly values for the hover tooltip.
    src.setData({
      type: 'FeatureCollection',
      features: heatmap.points.map((p) => {
        const props: Record<string, number> = {}
        for (let h = 0; h < p.risk.length; h++) {
          props[`r${h}`] = p.risk[h]
          props[`w${h}`] = p.wind[h]
          props[`p${h}`] = p.rain[h]
          props[`s${h}`] = p.snow[h]
        }
        return { type: 'Feature', properties: props, geometry: { type: 'Point', coordinates: [p.lon, p.lat] } }
      }),
    })
    const midLat = heatmap.grid.lat0 + (heatmap.grid.rows * heatmap.grid.dlat) / 2
    const metersPerPxZ0 = 156543.03 * Math.cos((midLat * Math.PI) / 180)
    const r0 = (heatmap.spacing_mi * 1609.34 * 0.6) / metersPerPxZ0
    map.setPaintProperty('heat', 'circle-radius', ['interpolate', ['exponential', 2], ['zoom'], 0, r0, 12, r0 * 4096])

    const field = buildHeatField(heatmap)
    const canvas = document.createElement('canvas')
    canvas.width = field.width
    canvas.height = field.height
    const ctx = canvas.getContext('2d')!
    field.draw(ctx, metric, hour)
    map.addSource('heat-field', { type: 'canvas', canvas, coordinates: field.coordinates, animate: false })
    map.addLayer(
      {
        id: 'heat-field',
        type: 'raster',
        source: 'heat-field',
        paint: {
          'raster-opacity': ['interpolate', ['linear'], ['zoom'], 8, 1, 11, 0.35],
          'raster-resampling': 'linear',
          'raster-fade-duration': 0,
        },
      },
      'route-casing',
    )
    fieldRef.current = { field, ctx }
    // The frame effect below handles later hour/metric changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heatmap, ready])

  // --- heatmap frame: repaint the small canvas, no data upload ----------------
  useEffect(() => {
    const map = mapRef.current
    const f = fieldRef.current
    if (!map || !ready || !f) return
    f.field.draw(f.ctx, metric, hour)
    const src = map.getSource('heat-field') as mapboxgl.CanvasSource | undefined
    // play() + pause() re-uploads the canvas once without starting a render loop.
    src?.play()
    src?.pause()
  }, [hour, metric, ready])

  // --- truck positions at the slider time -----------------------------------
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || !plan || !sliderStart) return
    const hoursAfterDeparture = (sliderStart.getTime() + hour * 3600_000 - new Date(plan.departure).getTime()) / 3600_000
    const features: GeoJSON.Feature[] = []
    for (const r of plan.routes) {
      const pos = positionAt(r, hoursAfterDeparture)
      if (pos)
        features.push({
          type: 'Feature',
          properties: { route: r.id, label: r.id.toUpperCase() },
          geometry: { type: 'Point', coordinates: pos },
        })
    }
    ;(map.getSource('trucks') as GeoJSONSource).setData({ type: 'FeatureCollection', features })
  }, [hour, sliderStart, plan, ready])

  // --- fly to a checkpoint chosen in the table ------------------------------
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || !plan || !focused) return
    const route = plan.routes.find((r) => r.id === focused.routeId)
    const cp = route?.checkpoints[focused.index]
    if (!route || !cp) return
    map.flyTo({ center: [cp.lon, cp.lat], zoom: Math.max(map.getZoom(), 7.5), duration: 700 })
    showCheckpointPopup(map, popupRef, route.name, cp)
  }, [focused, plan, ready])

  if (!MAPBOX_TOKEN) {
    return <div className="map map-missing">Set VITE_MAPBOX_TOKEN to show the map.</div>
  }
  return <div ref={container} className="map" />
}

/** The point a given fraction of the way along a line, by distance. */
function pointAlong(line: [number, number][], frac: number): [number, number] {
  const seg = line.slice(1).map((p, i) => Math.hypot(p[0] - line[i][0], (p[1] - line[i][1]) * 1.3))
  let target = seg.reduce((a, b) => a + b, 0) * frac
  for (let i = 0; i < seg.length; i++) {
    if (target <= seg[i]) {
      const t = seg[i] ? target / seg[i] : 0
      return [line[i][0] + (line[i + 1][0] - line[i][0]) * t, line[i][1] + (line[i + 1][1] - line[i][1]) * t]
    }
    target -= seg[i]
  }
  return line[line.length - 1]
}

/** A stretchable rounded-rectangle image for pill-shaped map labels. */
function addPill(map: mapboxgl.Map, id: string, fill: string, stroke: string) {
  const px = 2 // pixel ratio
  const size = 24 * px
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  g.fillStyle = fill
  g.strokeStyle = stroke
  g.lineWidth = px
  g.beginPath()
  g.roundRect(px / 2, px / 2, size - px, size - px, 5 * px)
  g.fill()
  g.stroke()
  map.addImage(id, g.getImageData(0, 0, size, size), {
    pixelRatio: px,
    stretchX: [[8 * px, 16 * px]],
    stretchY: [[8 * px, 16 * px]],
    content: [6 * px, 5 * px, 18 * px, 19 * px],
  })
}

function addLayers(map: mapboxgl.Map) {
  addPill(map, 'pill', '#ffffff', '#cfcfcf')
  addPill(map, 'pill-on', '#0f0f0f', '#0f0f0f')
  const firstSymbol = map.getStyle().layers?.find((l) => l.type === 'symbol')?.id
  for (const id of ['heat', 'routes', 'segments', 'checkpoints', 'labels', 'trucks']) {
    map.addSource(id, { type: 'geojson', data: EMPTY })
  }
  // Hover targets for the weather field (the field itself is a canvas raster).
  map.addLayer(
    {
      id: 'heat',
      type: 'circle',
      source: 'heat',
      paint: {
        'circle-radius': 20,
        'circle-opacity': 0,
        'circle-color': '#000',
      },
    },
    firstSymbol,
  )
  map.addLayer(
    {
      id: 'route-casing',
      type: 'line',
      source: 'routes',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': CASING, 'line-width': 6, 'line-opacity': 0.95 },
    },
    firstSymbol,
  )
  // Alternatives are drawn in one neutral grey: hue is reserved for risk.
  map.addLayer(
    {
      id: 'route-base',
      type: 'line',
      source: 'routes',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': ROUTE_GREY, 'line-width': 3 },
    },
    firstSymbol,
  )
  map.addLayer(
    {
      id: 'route-risk',
      type: 'line',
      source: 'segments',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': RISK_COLOR_EXPR, 'line-width': 5 },
    },
    firstSymbol,
  )
  map.addLayer({
    id: 'checkpoints',
    type: 'circle',
    source: 'checkpoints',
    paint: {
      'circle-color': RISK_COLOR_EXPR,
      'circle-radius': 5,
      'circle-stroke-color': CASING,
      'circle-stroke-width': 1.5,
    },
  })
  map.addLayer({
    id: 'route-labels',
    type: 'symbol',
    source: 'labels',
    layout: {
      'text-field': ['get', 'label'],
      'text-size': 12,
      'text-font': ['DIN Pro Medium', 'Arial Unicode MS Regular'],
      'text-letter-spacing': 0.03,
      'icon-image': 'pill',
      'icon-text-fit': 'both',
      'icon-text-fit-padding': [3, 8, 3, 8],
      'text-allow-overlap': true,
      'icon-allow-overlap': true,
    },
    paint: { 'text-color': INK },
  })
  map.addLayer({
    id: 'trucks',
    type: 'circle',
    source: 'trucks',
    paint: {
      'circle-radius': 10,
      'circle-color': INK,
      'circle-stroke-color': CASING,
      'circle-stroke-width': 2,
    },
  })
  map.addLayer({
    id: 'truck-labels',
    type: 'symbol',
    source: 'trucks',
    layout: {
      'text-field': ['get', 'label'],
      'text-size': 11,
      'text-font': ['DIN Pro Bold', 'Arial Unicode MS Bold'],
      'text-allow-overlap': true,
      'icon-allow-overlap': true,
    },
    paint: { 'text-color': '#ffffff' },
  })
}

function bindEvents(
  map: mapboxgl.Map,
  live: React.RefObject<Props>,
  popupRef: React.RefObject<mapboxgl.Popup | null>,
) {
  const hover = new mapboxgl.Popup({ closeButton: false, closeOnClick: false, offset: 12, className: 'hover-pop' })

  map.on('mousemove', (e) => {
    const p = live.current
    const hits = map.queryRenderedFeatures(e.point, { layers: ['checkpoints', 'route-casing', 'heat'] })
    const cpHit = hits.find((f) => f.layer?.id === 'checkpoints')
    const routeHit = hits.find((f) => f.layer?.id === 'route-casing')
    map.getCanvas().style.cursor = cpHit || routeHit ? 'pointer' : ''

    if (cpHit && p.plan) {
      const route = p.plan.routes.find((r) => r.id === cpHit.properties!.route)
      const cp = route?.checkpoints[cpHit.properties!.index]
      if (route && cp) {
        hover.setLngLat([cp.lon, cp.lat]).setHTML(checkpointHtml(route.name, cp)).addTo(map)
        return
      }
    }
    const heatHit = hits.find((f) => f.layer?.id === 'heat')
    if (heatHit && p.heatmap && p.sliderStart) {
      const h = p.hour
      const pr = heatHit.properties!
      const risk = pr[`r${h}`] as RiskLevel
      if (risk > 0 || pr[`p${h}`] > 0 || pr[`s${h}`] > 0 || pr[`w${h}`] >= 15) {
        hover
          .setLngLat(e.lngLat)
          .setHTML(
            `<div class="pop-title">Forecast ${formatDayTime(new Date(p.sliderStart.getTime() + h * 3600_000))}</div>
             <div>Wind ${pr[`w${h}`]} mph · Rain ${Number(pr[`p${h}`]).toFixed(2)} · Snow ${Number(pr[`s${h}`]).toFixed(2)} in/hr</div>
             <div><span class="risk-pill" style="background:${riskColor(risk)};color:${onRiskColor(risk)}">${riskLabel(risk)}</span></div>`,
          )
          .addTo(map)
        return
      }
    }
    hover.remove()
  })
  map.on('mouseout', () => hover.remove())

  map.on('click', (e) => {
    const p = live.current
    const hits = map.queryRenderedFeatures(e.point, { layers: ['checkpoints', 'route-casing'] })
    const cpHit = hits.find((f) => f.layer?.id === 'checkpoints')
    if (cpHit && p.plan) {
      const route = p.plan.routes.find((r) => r.id === cpHit.properties!.route)
      const cp = route?.checkpoints[cpHit.properties!.index]
      if (route && cp) {
        p.onSelect(route.id)
        p.onFocus(route.id, cp)
        return
      }
    }
    const routeHit = hits.find((f) => f.layer?.id === 'route-casing')
    if (routeHit) {
      p.onSelect(routeHit.properties!.route)
      popupRef.current?.remove()
      return
    }
    showPickPopup(map, popupRef, e.lngLat, live)
  })
}

/** Click on empty map: "Set as origin / destination", like dropping a pin in Google Maps. */
function showPickPopup(
  map: mapboxgl.Map,
  popupRef: React.RefObject<mapboxgl.Popup | null>,
  at: mapboxgl.LngLat,
  live: React.RefObject<Props>,
) {
  popupRef.current?.remove()
  const el = document.createElement('div')
  el.className = 'pick-pop'
  el.innerHTML = `
    <div class="pick-name">Dropped pin</div>
    <div class="pick-coords">${at.lat.toFixed(5)}, ${at.lng.toFixed(5)}</div>
    <div class="pick-actions">
      <button type="button" data-which="origin"><span class="dot origin"></span>Set as origin</button>
      <button type="button" data-which="destination"><span class="dot destination"></span>Set as destination</button>
    </div>`
  let place: PlaceInput = { label: `${at.lat.toFixed(4)}, ${at.lng.toFixed(4)}`, lon: at.lng, lat: at.lat }
  reverseGeocode(at.lng, at.lat)
    .then((s) => {
      place = { label: s.label, lon: at.lng, lat: at.lat }
      el.querySelector('.pick-name')!.textContent = s.name
      if (s.detail) el.querySelector('.pick-coords')!.textContent = s.detail
    })
    .catch(() => {})
  el.querySelectorAll<HTMLButtonElement>('button[data-which]').forEach((btn) =>
    btn.addEventListener('click', () => {
      live.current.onPick(btn.dataset.which as 'origin' | 'destination', place)
      popupRef.current?.remove()
    }),
  )
  popupRef.current = new mapboxgl.Popup({ offset: 6, maxWidth: '260px' }).setLngLat(at).setDOMContent(el).addTo(map)
}

function checkpointHtml(routeName: string, cp: Checkpoint): string {
  const w = cp.weather
  const drv = (k: 'wind' | 'rain' | 'snow') => (cp.drivers.includes(k) ? ' class="driver"' : '')
  return `
    <div class="pop-title">${routeName} · mile ${Math.round(cp.mile)}</div>
    <div class="pop-eta">ETA ${formatDayTime(cp.eta)} <small>(+${cp.hours_from_departure.toFixed(1)}h)</small></div>
    <table class="pop-wx">
      <tr${drv('wind')}><td>Wind</td><td>${w.wind_mph.toFixed(0)} mph <small>gust ${w.gust_mph.toFixed(0)}</small></td></tr>
      <tr${drv('rain')}><td>Rain</td><td>${w.rain_in_hr.toFixed(2)} in/hr</td></tr>
      <tr${drv('snow')}><td>Snow</td><td>${w.snow_in_hr.toFixed(2)} in/hr</td></tr>
      <tr><td>Temp</td><td>${w.temp_f.toFixed(0)}°F</td></tr>
    </table>
    <div class="pop-risk"><span class="risk-pill" style="background:${riskColor(cp.risk)};color:${onRiskColor(cp.risk)}">${cp.risk_label}</span>
    ${cp.load_adjusted ? '<small>raised by heavy-load wind rule</small>' : ''}</div>`
}

function showCheckpointPopup(
  map: mapboxgl.Map,
  popupRef: React.RefObject<mapboxgl.Popup | null>,
  routeName: string,
  cp: Checkpoint,
) {
  popupRef.current?.remove()
  popupRef.current = new mapboxgl.Popup({ offset: 12, maxWidth: '260px' })
    .setLngLat([cp.lon, cp.lat])
    .setHTML(checkpointHtml(routeName, cp))
    .addTo(map)
}
