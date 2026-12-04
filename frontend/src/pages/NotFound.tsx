import { Link } from '../lib/Link'
import { useTitle } from '../lib/nav'
import { SitePage } from '../site/SiteChrome'

export function NotFound() {
  useTitle('Not found · Corridor')
  return (
    <SitePage className="not-found">
      <section className="page-hero wrap center">
        <span className="kicker">404</span>
        <h1 className="display">This road doesn't go anywhere.</h1>
        <p>The page you were looking for isn't here.</p>
        <div className="hero-ctas">
          <Link to="/" className="btn btn-outline btn-lg">
            Home
          </Link>
          <Link to="/app" className="btn btn-dark btn-lg">
            Open the planner
          </Link>
        </div>
      </section>
    </SitePage>
  )
}
