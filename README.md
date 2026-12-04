# Corridor: weather-aware truck routing

![Corridor planner](frontend/public/site/planner.jpg)

**Live:** https://frontend-liart-one-99.vercel.app (API: https://backend-cvou.vercel.app/api/health)

Corridor is a React + Django app that helps a truck driver choose the safest route for a trip, based on the
**forecast along the way at the time the truck will actually be there**, the **load weight** and
**travel time**.

**Inputs (any city or address worldwide):** origin, destination, departure date/time, load weight, checkpoint spacing (10/25/50 mi).

**Output:** 3 route options on a map with weather checkpoints, ETAs and risk levels, plus a
recommendation and the reason for it, and a corridor weather heatmap with a 0–48 h forecast slider.

**Search:** the origin and destination boxes work like Google Maps. Type any city, town, address,
postcode, airport, port or landmark anywhere in the world and pick from the suggestions, use
"Your location", or click anywhere on the map and choose "Set as origin / destination". Suggestions
merge Mapbox Geocoding (cities and addresses, good at partial names) with Mapbox Search Box
(airports and points of interest), in English.

## The site

| Path | Page |
|---|---|
| `/` | Product home: what Corridor does, how it scores, who it is for |
| `/app` | The planner (lazy-loaded, so Mapbox GL only downloads when it is opened) |
| `/method` | Every scoring rule, in the order the planner applies it |
| `/pricing` | Free Driver plan (live). Fleet and Enterprise are marked "coming soon" |

Django serves `index.html` for every non-API path, and a small history router
(`frontend/src/lib/nav.ts`) picks the page.

**Brand:** light paper (#F0F0F0) and ink (#0F0F0F) surfaces with a violet accent (#804098) plus
dusk, coral and sage. Poppins italic for display type, DM Sans for UI, IBM Plex Mono for data. All
fonts are self-hosted with `@fontsource`. The logo shows three routes between two points, with the
recommended one in violet. Risk colours run green → amber → orange → red → black (No Travel is
"road closed" black).

## How it works

```
React (Vite, Mapbox GL)                       Django REST API
──────────────────────                       ───────────────
Trip form ── POST /api/plan ─────────────▶   1. Geocode origin/destination (Mapbox)
                                             2. Get 3 routes (Mapbox Directions)
                                             3. Checkpoints every N mi + ETA at each
                                             4. Hourly forecast at each checkpoint's ETA (Open-Meteo)
                                             5. Risk per checkpoint (risk table + load rules)
                                             6. Miles per risk level → rank → recommend
Map, cards, table ◀── routes + checkpoints ─┘
Heatmap ── POST /api/heatmap (corridor) ──▶  Grid around the routes × 49 hourly frames
Slider repaints a canvas ◀──────────────────┘  (no request per slider step)
```

### 1. Routes
Mapbox Directions with `alternatives=true` returns **at most** 3 routes, and often only 2 on long
trips. When it returns fewer than 3, the backend asks for routes **forced through a point offset to
each side of the main route's midpoint**. It keeps a candidate only if it is genuinely different
(≤80% overlap with an existing route) and reasonable (≤1.75× the fastest drive time). The UI labels
these routes "Alt". If no reasonable third route exists, the app says so instead of inventing
one.

### 2. Checkpoints and ETAs
Checkpoints sit at mile 0, N, 2N, … and at the destination (a final stub under 15% of N is merged).
ETAs come from Mapbox's **per-segment travel times** (`annotations=duration`), so slow mountain or
urban stretches push later checkpoints later. They are not a straight-line distance ÷ average speed.

### 3. Weather at the ETA
Open-Meteo hourly forecasts are fetched for every checkpoint of every route in batched calls
(wind in mph, precipitation in inches, requested directly from the API, so no unit conversion).
- **Wind** is linearly interpolated between the two hours around the ETA.
- **Rain/snow** are hourly totals stamped at the end of the hour, so the app uses the hour that
  contains the ETA. Rain = `rain + showers`.
- Gusts and temperature are shown but not scored: the brief's thresholds are applied to sustained
  wind.

### 4. Risk rules (`backend/routing/domain/risk.py`)

| Condition | Low | Moderate | High | Severe | No Travel |
|---|---|---|---|---|---|
| Wind | <25 mph | 25–34 | 35–44 | 45–54 | ≥55 mph |
| Rain | <0.10 in/hr | 0.10–0.25 | 0.25–0.50 | 0.50–1.00 | >1.00 |
| Snow | <0.5 in/hr | 0.5–1.0 | 1.0–2.0 | 2.0–3.0 | >3.0 |

Load rules raise **wind** risk: 45–54 mph with a load over 30,000 lb is No Travel; 35–44 mph with a
load over 40,000 lb is Severe; ≥55 mph is No Travel for any load. A checkpoint's risk is the
**worst** of wind (after the load rules), rain and snow. The UI shows which factor drove it and
whether a load rule applied (`LOAD`).

**Boundary convention:** the brief's bands share edges (rain 0.25 appears under both Moderate and
High). A value exactly on a shared edge goes to the **higher** band. The exception is the top edge,
where the brief says strictly ">1.00" / ">3.0", so 1.00 in/hr rain is Severe, not No Travel. Wind
is not rounded: 34.6 mph is Moderate, 35.0 is High.

### 5. Recommendation (`backend/routing/domain/ranking.py`)
Each stretch between two checkpoints counts as the **worse** of its two endpoints (conservative).
Routes are then ordered by:
1. Fewest **No Travel** miles. The brief doesn't list this, but a route through No Travel conditions
   must never beat one without them.
2. Fewest **Severe** miles
3. Fewest **High** miles
4. Lowest **average risk** (distance-weighted, Low=0 … No Travel=4)
5. Shortest **travel time**

Miles are compared to 0.1 mi and average risk to 0.01, so floating-point noise can't decide the
result. Every card shows the **deciding criterion**, for example "Fewest Severe miles: 0 mi vs 42 mi
on Route B". If every route crosses No Travel, the app recommends the least-bad route and tells the
driver to consider delaying.

### 6. Heatmap and slider
The backend lays a **regular lat/lon lattice** (at most 450 points) inside a corridor around all
routes (25–60 mi each side, scaled to trip length). Gaps fully enclosed between diverging routes
are filled in, and the spacing is widened rather than points dropped when the corridor is large. It
returns the lattice geometry and **all 49 hourly frames (0–48 h after departure) in one
response**, already scored with the same risk and load rules.

The frontend (`frontend/src/lib/heatField.ts`) paints each frame into a small canvas. Each pixel
bilinearly interpolates its four lattice neighbours, with rows spaced in Web Mercator so the image
lines up with the map. The corridor edge fades out with neighbour coverage. Colours come from a
256-entry lookup table per metric. The canvas is a Mapbox `canvas` source under the routes. Moving
the slider (or pressing ▶ / the arrow keys) repaints the canvas and uploads it once. That costs
about 0.4 ms per frame (measured in headless Chrome), and nothing is re-fetched. Layers: **Risk**
(load-aware), **Wind**, **Rain**, **Snow**. Truck markers show where each route's truck would be at
the slider time, and the timeline marks the trip's drive window.

Colors on the heatmap encode the actual forecast value, not point density, so a color means the
same thing as on a checkpoint.

## Tech stack
- **Backend:** Django 5.1, Django REST Framework, `requests`; no database (stateless API with an
  in-memory cache for geocodes, routes and forecasts). Pure domain logic lives in `routing/domain/`,
  API clients in `routing/services/`.
- **Frontend:** React 19 + TypeScript (Vite), Mapbox GL JS.
- **APIs:** Mapbox (geocoding, Search Box for places/POIs, directions, map tiles), Open-Meteo (forecast,
  no key needed).

## Run locally

Requirements: Python 3.12+, Node 20+, a Mapbox public token (`pk.…`).

```bash
# Backend
cd backend
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt
cp .env.example .env            # put your MAPBOX_TOKEN in .env
python manage.py runserver 8000

# Frontend (second terminal)
cd frontend
npm install
cp .env.example .env.local      # put the same token in VITE_MAPBOX_TOKEN
npm run dev                     # http://localhost:5173 (proxies /api to :8000)
```

Tests (risk thresholds, load rules, ranking and explanations, checkpoints, ETA weather sampling,
heatmap lattice, SPA routing):

```bash
cd backend && pytest
```

## Deploy
The `Dockerfile` builds the React app and serves it **and** the API from one Django/gunicorn
container (WhiteNoise serves the static build), so there is one URL and no CORS. Set:

| Variable | Value |
|---|---|
| `MAPBOX_TOKEN` | Mapbox token (runtime, backend) |
| `VITE_MAPBOX_TOKEN` | same token (build arg, frontend bundle) |
| `DJANGO_SECRET_KEY` | random string |
| `DJANGO_ALLOWED_HOSTS` | your domain, e.g. `myapp.up.railway.app` |

**Vercel (live setup):** two projects from this repo. The `backend` project (root `backend/`)
runs Django as a Python function. Set `MAPBOX_TOKEN` and `DJANGO_SECRET_KEY` there; `*.vercel.app`
hosts are accepted automatically, and production never runs with `DEBUG` on. The `frontend` project
(root `frontend/`) builds with `VITE_MAPBOX_TOKEN`. Its `vercel.json` proxies `/api/*` to the
backend, so the browser stays on one origin with no CORS, and sends every page path to
`index.html` for the client-side router.

**Render (free):** the repo includes `render.yaml`. In Render choose *New → Blueprint*, pick this
repo, and enter the Mapbox token for `MAPBOX_TOKEN` and `VITE_MAPBOX_TOKEN`. The secret key is
generated, and Render's hostname is allowed automatically (`RENDER_EXTERNAL_HOSTNAME`). Free
instances sleep when idle, so the first request after a pause takes about a minute.

## API

`POST /api/plan`
```json
{ "origin": "Dallas, TX", "destination": "Denver, CO",
  "departure": "2026-12-06T14:00:00Z", "load_lb": 42000, "interval_mi": 25 }
```
`origin`/`destination` also accept `{ "label", "lon", "lat" }` from the autocomplete. The response
contains the routes (best first) with geometry, risk-colored segments, checkpoints (ETA, weather,
risk, drivers), per-route miles by risk level, the recommendation reason, a corridor for the
heatmap, and notes.

`POST /api/heatmap` takes `{ "corridor": [[[lon, lat], …], …], "departure", "load_lb" }` and
returns grid points with 49 hourly values of risk, wind, rain and snow.

## Limitations / next steps
- Mapbox's `driving` profile is not truck-specific (no height/weight restrictions). HERE or
  Mapbox's truck routing would slot in behind `services/mapbox.py`.
- Forecasts beyond about 7 days are rejected (forecast skill drops off).
- The cache is per process (LocMem); multiple instances would use Redis.
- Possible additions: suggest the safest departure time by re-scoring routes at later start times
  (the data for this is already in the heatmap).
