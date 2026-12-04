import { Link } from '../lib/Link'
import { useTitle } from '../lib/nav'
import { RISK_LEVELS, RISK_TABLE } from '../lib/risk'
import { EtaGlyph, HeatGlyph, LoadGlyph, RoutesGlyph } from '../site/Glyphs'
import { BrowserFrame, SitePage } from '../site/SiteChrome'

const FEATURES = [
  {
    n: '01',
    tone: 'violet',
    title: 'Three routes, side by side',
    body: 'Corridor asks the routing engine for alternatives and always brings back three real options: different highways, not the same road twice.',
    Glyph: RoutesGlyph,
  },
  {
    n: '02',
    tone: 'dusk',
    title: 'The forecast at your ETA',
    body: 'Checkpoints every 10, 25 or 50 miles, each with the hour your truck actually gets there. The storm that clears by noon stops being a problem at 3 p.m.',
    Glyph: EtaGlyph,
  },
  {
    n: '03',
    tone: 'coral',
    title: 'Risk that knows your load',
    body: 'Wind, rain and snow are scored against fixed thresholds, and heavy loads raise wind risk: 45 mph is a different day at 42,000 lb.',
    Glyph: LoadGlyph,
  },
  {
    n: '04',
    tone: 'sage',
    title: 'The whole corridor, 48 hours out',
    body: 'A heatmap of risk, wind, rain or snow around every route. Scrub through the next two days and find the window that opens up.',
    Glyph: HeatGlyph,
  },
]

const STEPS = [
  ['Plan', 'Origin, destination, departure time and load weight. Any city, address or point on the map, worldwide.'],
  ['Sample', 'Each route is cut into checkpoints, each stamped with the time the truck reaches it.'],
  ['Score', 'The hourly forecast at that place and hour sets a risk level, and the load rules apply.'],
  ['Recommend', 'Routes are ranked by Severe miles, then High miles, then average risk, then drive time.'],
]

const FAQ = [
  [
    'Where does the weather come from?',
    'Hourly forecasts from Open-Meteo, which blends national weather models. Wind is read in mph, rain and snowfall in inches per hour, at the exact checkpoint location.',
  ],
  [
    'Why not just check the weather at my destination?',
    'Because you drive through the weather in between, at a later hour than when you leave. Corridor samples the forecast for the hour you will be at each checkpoint, not for now.',
  ],
  [
    'How is the best route chosen?',
    'Fewest Severe miles first, then fewest High miles, then the lowest distance-weighted average risk, then the shortest drive time. A route through No Travel conditions never wins over one without them.',
  ],
  [
    'Does it work outside the US?',
    'Yes. Search and routing work worldwide, and the forecast covers every continent. Distances are shown in miles because the risk thresholds are in mph and in/hr.',
  ],
  [
    'How far ahead can I plan?',
    'Departures up to 7 days out. The corridor heatmap always shows the 48 hours from your departure.',
  ],
]

export function Home() {
  useTitle('Corridor · Weather-aware truck routing')
  return (
    <SitePage className="home">
      {/* Hero */}
      <section className="hero">
        <div className="wrap hero-inner">
          <p className="pill-label">
            <span className="pill-dot" /> Forecast at every checkpoint, for the hour you get there
          </p>
          <h1 className="display hero-title">
            Every mile, forecast <br className="br-wide" />
            before you drive it.
          </h1>
          <p className="hero-sub">
            Corridor compares three truck routes, checks the weather where your truck will be and when it gets there, and
            recommends the safest one for the load you are carrying.
          </p>
          <div className="hero-ctas">
            <Link to="/app" className="btn btn-dark btn-lg">
              Plan a route, free
            </Link>
            <Link to="/method" className="btn btn-outline btn-lg">
              How scoring works
            </Link>
          </div>
        </div>
        <div className="hero-stage">
          <div className="wrap">
            <BrowserFrame src="/site/planner.png" alt="The Corridor planner: three routes on a map with the risk heatmap and the recommended route" className="hero-shot" />
          </div>
        </div>
      </section>

      {/* Facts band */}
      <section className="facts">
        <div className="wrap facts-row">
          <div>
            <b className="display">3</b>
            <span>route options per trip</span>
          </div>
          <div>
            <b className="display">10 · 25 · 50</b>
            <span>miles between checkpoints</span>
          </div>
          <div>
            <b className="display">0–48 h</b>
            <span>corridor forecast slider</span>
          </div>
          <div>
            <b className="display">5</b>
            <span>risk levels, Low to No Travel</span>
          </div>
        </div>
      </section>

      {/* Statement */}
      <section className="statement wrap">
        <p className="display">
          A forecast for the city you leave tells you nothing about the pass you cross at <span className="hl">3&nbsp;a.m.</span>
        </p>
      </section>

      {/* Features */}
      <section id="product" className="wrap features">
        <div className="section-intro">
          <span className="kicker">Product</span>
          <h2 className="display">Built around the hour you arrive, not the hour you leave.</h2>
        </div>
        <div className="feature-grid">
          {FEATURES.map(({ n, tone, title, body, Glyph }) => (
            <article key={n} className={`feature tone-${tone}`}>
              <div className="feature-top">
                <span className="feature-n">{n}</span>
                <Glyph />
              </div>
              <h3 className="display">{title}</h3>
              <p>{body}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Product shots */}
      <section className="wrap shots">
        <div className="shot-pair">
          <figure className="shot">
            <img src="/site/recommendation.png" alt="Recommendation card and route comparison" loading="lazy" />
            <figcaption>
              <b>The answer first.</b> One recommended route, the reason in plain words, and what the extra time buys
              when safety wins over speed.
            </figcaption>
          </figure>
          <figure className="shot">
            <img src="/site/heatmap.png" alt="Wind forecast heatmap around the routes" loading="lazy" />
            <figcaption>
              <b>Weather where you will be.</b> Risk, wind, rain or snow across the corridor, hour by hour, with every
              truck placed where it would be at that time.
            </figcaption>
          </figure>
        </div>
      </section>

      {/* How it works */}
      <section className="how">
        <div className="wrap">
          <div className="section-intro">
            <span className="kicker">How it works</span>
            <h2 className="display">Four steps, the same every time.</h2>
          </div>
          <ol className="steps">
            {STEPS.map(([t, d], i) => (
              <li key={t}>
                <span className="step-n">{String(i + 1).padStart(2, '0')}</span>
                <h3>{t}</h3>
                <p>{d}</p>
              </li>
            ))}
          </ol>

          <div className="rules-pair">
            <div className="card">
              <h3>Risk thresholds</h3>
              <table className="mini-table">
                <thead>
                  <tr>
                    <th />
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
            <div className="card dark">
              <h3>Load rules</h3>
              <ul className="load-list">
                {RISK_TABLE.loadRules.map(([w, l, r]) => (
                  <li key={w}>
                    <span>{w}</span>
                    <span>{l}</span>
                    <b>{r}</b>
                  </li>
                ))}
              </ul>
              <Link to="/method" className="text-link light">
                Read the full method →
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Who */}
      <section className="wrap who">
        <div className="section-intro">
          <span className="kicker">Who it is for</span>
          <h2 className="display">For the people who decide when the truck rolls.</h2>
        </div>
        <div className="who-grid">
          <div>
            <h3>Owner-operators</h3>
            <p>Check tonight's run before you hook up. See which highway is clear and whether waiting three hours changes the answer.</p>
          </div>
          <div>
            <h3>Dispatchers</h3>
            <p>Compare lanes for a heavy load in one view, with a reason you can pass on to the driver in a sentence.</p>
          </div>
          <div>
            <h3>Safety managers</h3>
            <p>One fixed rule set for every trip: the same thresholds, the same load rules, and a record of why each route was chosen.</p>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="wrap faq">
        <div className="section-intro">
          <span className="kicker">Questions</span>
          <h2 className="display">Good to know.</h2>
        </div>
        <div className="faq-list">
          {FAQ.map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="wrap cta-band">
        <div className="cta-card">
          <div>
            <h2 className="display">Plan your next load.</h2>
            <p>No account needed. Enter a trip and get three scored routes in seconds.</p>
          </div>
          <Link to="/app" className="btn btn-light btn-lg">
            Open the planner
          </Link>
        </div>
      </section>
    </SitePage>
  )
}
