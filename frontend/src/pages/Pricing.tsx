import { Link } from '../lib/Link'
import { useTitle } from '../lib/nav'
import { SitePage } from '../site/SiteChrome'

const PLANS = [
  {
    name: 'Driver',
    price: '$0',
    per: 'forever',
    blurb: 'For owner-operators checking their next run.',
    cta: { label: 'Open the planner', to: '/app' },
    live: true,
    features: [
      'Unlimited route plans',
      'Three scored routes per trip',
      'Checkpoints every 10, 25 or 50 mi',
      '0–48 h corridor heatmap',
      'Worldwide place search',
    ],
  },
  {
    name: 'Fleet',
    price: '$24',
    per: 'per truck / month',
    blurb: 'For dispatch teams planning lanes every day.',
    cta: null,
    live: false,
    featured: true,
    features: [
      'Everything in Driver',
      'Saved lanes and trucks',
      'Departure-window suggestions',
      'Weather alerts on planned trips',
      'Shared plans for the whole team',
    ],
  },
  {
    name: 'Enterprise',
    price: 'Custom',
    per: 'annual',
    blurb: 'For carriers with their own safety policy.',
    cta: null,
    live: false,
    features: [
      'Everything in Fleet',
      'Custom thresholds and load rules',
      'API and TMS integration',
      'Audit log of every recommendation',
      'SSO and priority support',
    ],
  },
]

export function Pricing() {
  useTitle('Pricing · Corridor')
  return (
    <SitePage className="pricing">
      <header className="page-hero wrap center">
        <span className="kicker">Pricing</span>
        <h1 className="display">Free for every driver.</h1>
        <p>The full planner costs nothing. Team features for fleets are on the way.</p>
      </header>

      <section className="wrap plans">
        {PLANS.map((p) => (
          <article key={p.name} className={`plan${p.featured ? ' featured' : ''}`}>
            <div className="plan-head">
              <h2>{p.name}</h2>
              {p.live ? <span className="badge live">Available now</span> : <span className="badge">Coming soon</span>}
            </div>
            <p className="plan-blurb">{p.blurb}</p>
            <p className="plan-price">
              <span className="display">{p.price}</span>
              <small>{p.per}</small>
            </p>
            {p.cta ? (
              <Link to={p.cta.to} className="btn btn-dark btn-block">
                {p.cta.label}
              </Link>
            ) : (
              <button type="button" className={`btn btn-block ${p.featured ? 'btn-light' : 'btn-outline'}`} disabled>
                Coming soon
              </button>
            )}
            <ul>
              {p.features.map((f) => (
                <li key={f}>
                  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden>
                    <path d="m3.5 8.5 3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  {f}
                </li>
              ))}
            </ul>
          </article>
        ))}
      </section>

      <section className="wrap pricing-faq">
        <div className="faq-list">
          <details>
            <summary>Do I need an account?</summary>
            <p>No. The Driver plan works straight from the planner, with nothing to sign up for.</p>
          </details>
          <details>
            <summary>Is the free planner limited?</summary>
            <p>
              No. It uses the same routing, forecasts and scoring that Fleet will. Paid plans add team workflow on top,
              not better answers.
            </p>
          </details>
          <details>
            <summary>When will Fleet be available?</summary>
            <p>Fleet and Enterprise are on the roadmap. Prices shown are planned, not final.</p>
          </details>
        </div>
      </section>
    </SitePage>
  )
}
