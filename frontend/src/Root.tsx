import { lazy, Suspense } from 'react'
import { usePath } from './lib/nav'
import { Home } from './pages/Home'
import { Method } from './pages/Method'
import { NotFound } from './pages/NotFound'
import { Pricing } from './pages/Pricing'

// The planner pulls in Mapbox GL, so it loads only when someone opens it.
const Planner = lazy(() => import('./App'))

/** Picks the page for the current path. */
export function Root() {
  const path = usePath().replace(/\/+$/, '') || '/'
  switch (path) {
    case '/':
      return <Home />
    case '/app':
      return (
        <Suspense fallback={<div className="planner-loading">Loading planner…</div>}>
          <Planner />
        </Suspense>
      )
    case '/method':
      return <Method />
    case '/pricing':
      return <Pricing />
    default:
      return <NotFound />
  }
}
