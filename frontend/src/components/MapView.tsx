import mapboxgl, { type GeoJSONSource } from 'mapbox-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { MAPBOX_TOKEN } from '../lib/api'
import { formatDayTime } from '../lib/format'
import { reverseGeocode } from '../lib/places'
import { RISK_COLOR_EXPR, ROUTE_COLORS, riskColor, riskLabel } from '../lib/risk'
import { boundsOf, positionAt } from '../lib/route'
import type { Checkpoint, HeatMetric, Heatmap, Plan, PlaceInput, RiskLevel } from '../lib/types'
import { heatColorExpr } from './heatScales'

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
const FIT_PADDING = { top: 60, bottom: 190, left: 60, right: 230 }

export function MapView(props: Props) {
  const { plan, heatmap, hour, sliderStart, metric, selectedId, focused, origin, destination } = props
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<mapboxgl.Map | null>(null)
  const popupRef = useRef<mapboxgl.Popup | null>(null)
  const markersRef = useRef<mapboxgl.Marker[]>([])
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
      ;['routes', 'segments', 'checkpoints', 'trucks'].forEach((id) => src(id).setData(EMPTY))
      return
    }
    src('routes').setData({
      type: 'FeatureCollection',
      features: plan.routes.map((r) => ({
        type: 'Feature',
        properties: { route: r.id, color: ROUTE_COLORS[r.id], rank: r.rank },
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
      const anchor = kind === 'destination' ? 'bottom' : 'center'
      markersRef.current.push(
        new mapboxgl.Marker({ element: el, anchor }).setLngLat([place.lon, place.lat]).addTo(map),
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
    map.setPaintProperty('route-casing', 'line-width', ['case', isSel, 11, 7] as any)
    map.setPaintProperty('checkpoints', 'circle-radius', [
      'interpolate', ['linear'], ['zoom'],
      4, ['case', isSel, 4, 2.5],
      9, ['case', isSel, 8, 5],
    ] as any)
    map.setPaintProperty('checkpoints', 'circle-opacity', ['case', isSel, 1, 0.75] as any)
    map.setLayoutProperty('checkpoints', 'circle-sort-key', ['case', isSel, 1, 0] as any)
  }, [selectedId, ready, plan])

  // --- heatmap data ---------------------------------------------------------
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const src = map.getSource('heat') as GeoJSONSource
    if (!heatmap) {
      src.setData(EMPTY)
      return
    }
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
    // Size each blurred dot to the grid spacing so neighbours blend into a continuous field.
    const midLat = heatmap.points.reduce((a, p) => a + p.lat, 0) / Math.max(1, heatmap.points.length)
    const metersPerPxZ0 = 156543.03 * Math.cos((midLat * Math.PI) / 180)
    const r0 = (heatmap.spacing_mi * 1609.34 * 1.6) / metersPerPxZ0
    map.setPaintProperty('heat', 'circle-radius', ['interpolate', ['exponential', 2], ['zoom'], 0, r0, 12, r0 * 4096])
  }, [heatmap, ready])

  // --- heatmap frame: just swap the paint expression (no data upload) -------
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    map.setPaintProperty('heat', 'circle-color', heatColorExpr(metric, hour))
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
          properties: { route: r.id, label: r.name.slice(-1), color: ROUTE_COLORS[r.id] },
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

function addLayers(map: mapboxgl.Map) {
  const firstSymbol = map.getStyle().layers?.find((l) => l.type === 'symbol')?.id
  for (const id of ['heat', 'routes', 'segments', 'checkpoints', 'trucks']) {
    map.addSource(id, { type: 'geojson', data: EMPTY })
  }
  map.addLayer(
    {
      id: 'heat',
      type: 'circle',
      source: 'heat',
      paint: {
        'circle-radius': 20,
        'circle-blur': 1,
        'circle-opacity': 0.5,
        'circle-color': 'rgba(0,0,0,0)',
        'circle-color-transition': { duration: 0 },
      },
    },
    firstSymbol,
  )
  map.addLayer(
    {
      id: 'route-casing',
      type: 'line',
      source: 'routes',
      layout: { 'line-join': 'round', 'line-cap': 'round', 'line-sort-key': ['-', 10, ['get', 'rank']] },
      paint: { 'line-color': '#ffffff', 'line-width': 7, 'line-opacity': 0.95 },
    },
    firstSymbol,
  )
  map.addLayer(
    {
      id: 'route-base',
      type: 'line',
      source: 'routes',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': ['get', 'color'], 'line-width': 4, 'line-opacity': 0.6, 'line-dasharray': [2, 1.2] },
    },
    firstSymbol,
  )
  map.addLayer(
    {
      id: 'route-risk',
      type: 'line',
      source: 'segments',
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': RISK_COLOR_EXPR, 'line-width': 6 },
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
      'circle-stroke-color': '#fff',
      'circle-stroke-width': 1.5,
    },
  })
  map.addLayer({
    id: 'trucks',
    type: 'circle',
    source: 'trucks',
    paint: {
      'circle-radius': 11,
      'circle-color': ['get', 'color'],
      'circle-stroke-color': '#fff',
      'circle-stroke-width': 2.5,
    },
  })
  map.addLayer({
    id: 'truck-labels',
    type: 'symbol',
    source: 'trucks',
    layout: {
      'text-field': ['get', 'label'],
      'text-size': 12,
      'text-font': ['DIN Pro Bold', 'Arial Unicode MS Bold'],
      'text-allow-overlap': true,
    },
    paint: { 'text-color': '#fff' },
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
             <div><span class="risk-pill" style="background:${riskColor(risk)}">${riskLabel(risk)}</span></div>`,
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
    <div class="pop-risk"><span class="risk-pill" style="background:${riskColor(cp.risk)}">${cp.risk_label}</span>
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
