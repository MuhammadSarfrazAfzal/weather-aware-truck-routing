import { useEffect, useState } from 'react'
import { Link } from '../lib/Link'
import { useTitle } from '../lib/nav'
import { RISK_LEVELS, RISK_TABLE } from '../lib/risk'
import { SitePage } from '../site/SiteChrome'

const SECTIONS = [
  ['inputs', 'Inputs'],
  ['routes', 'Three routes'],
  ['checkpoints', 'Checkpoints and ETAs'],
  ['forecast', 'Forecast at each checkpoint'],
  ['risk', 'Risk levels'],
  ['load', 'Load rules'],
  ['miles', 'Miles by risk'],
  ['ranking', 'Recommendation'],
  ['heatmap', 'Corridor heatmap'],
  ['sources', 'Data sources'],
] as const

/** Highlights the section currently in view in the table of contents. */
function useActiveSection(ids: readonly string[]) {
  const [active, setActive] = useState(ids[0])
  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        if (visible[0]) setActive(visible[0].target.id)
      },
      { rootMargin: '-20% 0px -70% 0px' },
    )
    ids.forEach((id) => {
      const el = document.getElementById(id)
      if (el) obs.observe(el)
    })
    return () => obs.disconnect()
  }, [ids])
  return active
}

const IDS = SECTIONS.map(([id]) => id)

export function Method() {
  useTitle('Method · Corridor')
  const active = useActiveSection(IDS)

  return (
    <SitePage className="method">
      <header className="page-hero wrap">
        <span className="kicker">Method</span>
        <h1 className="display">How Corridor scores a route.</h1>
        <p>
          Every rule the planner applies, in the order it applies them. Nothing here is a model or a guess: the same
          trip, at the same forecast, always gets the same answer.
        </p>
      </header>

      <div className="wrap doc">
        <nav className="toc" aria-label="On this page">
          <span>On this page</span>
          {SECTIONS.map(([id, label], i) => (
            <a key={id} href={`#${id}`} className={active === id ? 'active' : undefined}>
              <em>{String(i + 1).padStart(2, '0')}</em> {label}
            </a>
          ))}
        </nav>

        <article className="doc-body">
          <section id="inputs">
            <h2>Inputs</h2>
            <p>A trip is four things:</p>
            <ul>
              <li>
                <b>Origin and destination</b>: any city, address, airport or point on the map, worldwide.
              </li>
              <li>
                <b>Departure</b>: date and time, from now up to 7 days ahead.
              </li>
              <li>
                <b>Load weight</b>: in pounds, up to 200,000 lb. It only matters for wind (see <a href="#load">load rules</a>).
              </li>
              <li>
                <b>Checkpoint spacing</b>: every 10, 25 or 50 miles.
              </li>
            </ul>
          </section>

          <section id="routes">
            <h2>Three routes</h2>
            <p>
              Routes come from the Mapbox Directions API (driving profile) with alternatives switched on. Mapbox returns
              at most three and often only one or two on long-haul trips. When it does, Corridor asks for more routes
              forced through a <i>via point</i> to either side of the main route, at a third, a half and two thirds of
              the way along.
            </p>
            <p>A forced route is kept only if it is a genuinely different option:</p>
            <ul>
              <li>it shares at most 80% of its length with a route already chosen, and</li>
              <li>it takes no more than 1.75× the fastest route's drive time.</li>
            </ul>
            <p>
              Such routes are labelled <span className="code">Alt</span> in the planner, so it is always clear which
              options the routing engine suggested on its own.
            </p>
          </section>

          <section id="checkpoints">
            <h2>Checkpoints and ETAs</h2>
            <p>
              Each route gets a checkpoint at mile 0 and every 10, 25 or 50 miles after, plus one at the destination. A
              final stub shorter than 15% of the spacing is merged into the destination checkpoint.
            </p>
            <p>
              The ETA at a checkpoint uses the routing engine's own per-segment travel times, so a checkpoint after a
              slow mountain grade is reached later than an even split of the trip would suggest. Segment times are
              scaled to add up exactly to the route's total drive time.
            </p>
          </section>

          <section id="forecast">
            <h2>Forecast at each checkpoint</h2>
            <p>
              Corridor fetches the hourly forecast for every checkpoint on every route in one batched request, then
              reads it at that checkpoint's ETA:
            </p>
            <ul>
              <li>
                <b>Wind</b> (sustained, at 10 m, mph): interpolated between the two hours around the ETA.
              </li>
              <li>
                <b>Rain</b> (rain plus showers, in/hr) and <b>snowfall</b> (in/hr): the hour that contains the ETA,
                which is the rate the truck is driving through.
              </li>
            </ul>
            <p>Gusts and temperature are shown for context. They are not part of the score.</p>
          </section>

          <section id="risk">
            <h2>Risk levels</h2>
            <p>Each factor gets a level from the table. The checkpoint takes the worst of the three.</p>
            <div className="table-scroll">
              <table className="doc-table">
                <thead>
                  <tr>
                    <th>Condition</th>
                    {RISK_TABLE.columns.map((c, i) => (
                      <th key={c}>
                        <i style={{ background: RISK_LEVELS[i].color }} />
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {RISK_TABLE.rows.map((r) => (
                    <tr key={r.label}>
                      <th>
                        {r.label} <small>{r.unit}</small>
                      </th>
                      {r.cells.map((c, i) => (
                        <td key={i}>{c}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="callout">
              <b>On a boundary.</b> Where two bands share an edge (rain 0.25 is the top of Moderate and the bottom of
              High), the value counts in the higher, more dangerous band. The one exception is the No Travel edge, which
              the table states strictly: exactly 1.00 in/hr of rain or 3.0 in/hr of snow is Severe. Wind is the
              opposite case: No Travel starts at 55 mph inclusive.
            </p>
          </section>

          <section id="load">
            <h2>Load rules</h2>
            <p>Heavy trucks are more exposed to crosswind, so the wind level is raised for heavy loads:</p>
            <div className="table-scroll">
              <table className="doc-table">
                <thead>
                  <tr>
                    <th>Wind</th>
                    <th>Load</th>
                    <th>Result</th>
                  </tr>
                </thead>
                <tbody>
                  {RISK_TABLE.loadRules.map(([w, l, r]) => (
                    <tr key={w}>
                      <td>{w}</td>
                      <td>{l}</td>
                      <td>
                        <b>{r}</b>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              Rain and snow are not affected by load. When a load rule raises a checkpoint's risk, the planner marks it
              with <span className="code">LOAD</span>.
            </p>
          </section>

          <section id="miles">
            <h2>Miles by risk</h2>
            <p>
              The stretch between two neighbouring checkpoints counts at the <b>worse</b> of its two ends. If either end
              is Severe, the whole stretch is Severe miles. This is deliberately conservative: weather does not stop at
              a checkpoint.
            </p>
            <p>
              <b>Average risk</b> is the distance-weighted mean of those stretch levels, scoring Low as 0 up to No Travel
              as 4.
            </p>
          </section>

          <section id="ranking">
            <h2>Recommendation</h2>
            <p>Routes are compared on these criteria in order. The first one that differs decides:</p>
            <ol className="rank-list">
              {RISK_TABLE.ranking.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ol>
            <p>
              The brief's order starts at Severe miles. Corridor puts <b>No Travel miles</b> first, so a route through
              No Travel weather can never beat one without it. Miles are compared to 0.1 mi and average risk to 0.01, so
              rounding noise never decides a ranking.
            </p>
            <p>
              Every route carries a one-line reason: why the winner beat its closest rival, and why each other route
              lost. When the winner is not the fastest route, the planner also states the trade-off, for example{' '}
              <i>"35m slower than Route B, for 42 mi fewer Severe miles."</i> If every route crosses No Travel weather,
              it suggests delaying departure and using the forecast slider to find a window.
            </p>
          </section>

          <section id="heatmap">
            <h2>Corridor heatmap</h2>
            <p>
              Around the routes, Corridor lays a regular grid of points inside a band 25 to 60 miles either side of
              every route, wider for longer trips. Each point gets 49 hourly forecasts, from departure to 48 hours
              after, scored with the same risk table and load rules.
            </p>
            <p>
              The planner draws the grid as one smooth image: every grid point keeps its exact value, the colour is
              interpolated in between, and the band fades out at its edge. Moving the slider repaints a small image
              rather than re-sending data, so playback stays smooth.
            </p>
          </section>

          <section id="sources">
            <h2>Data sources</h2>
            <ul>
              <li>
                <b>Mapbox</b>: Directions API for routes and per-segment travel times; Geocoding and Search Box APIs for
                place search.
              </li>
              <li>
                <b>Open-Meteo</b>: hourly forecast of wind speed, gusts, rain, showers, snowfall and temperature.
                Forecasts are cached for 15 minutes.
              </li>
            </ul>
            <div className="doc-cta">
              <Link to="/app" className="btn btn-dark">
                Try it in the planner
              </Link>
            </div>
          </section>
        </article>
      </div>
    </SitePage>
  )
}
