import { useEffect, useState, type ReactNode } from 'react'
import { Link } from '../lib/Link'
import { usePath } from '../lib/nav'
import { Logo, LogoMark } from './Logo'

const YEAR = new Date().getFullYear()
const REPO = 'https://github.com/MuhammadSarfrazAfzal/weather-aware-truck-routing'

const NAV = [
  { to: '/#product', label: 'Product' },
  { to: '/method', label: 'Method' },
  { to: '/pricing', label: 'Pricing' },
]

export function SiteHeader() {
  const path = usePath()
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header className={`site-header${scrolled ? ' scrolled' : ''}`}>
      <div className="wrap nav-row">
        <Logo />
        <nav className="site-nav" aria-label="Main">
          {NAV.map((n) => (
            <Link key={n.to} to={n.to} className={path === n.to ? 'active' : undefined}>
              {n.label}
            </Link>
          ))}
          <a href={REPO} target="_blank" rel="noreferrer">
            GitHub
          </a>
        </nav>
        <div className="nav-cta">
          <Link to="/app" className="btn btn-dark">
            Open planner
          </Link>
        </div>
        <button type="button" className="menu-btn" aria-expanded={open} aria-label="Menu" onClick={() => setOpen((o) => !o)}>
          <span />
          <span />
        </button>
      </div>
      {open && (
        <nav className="mobile-nav" aria-label="Main" onClick={() => setOpen(false)}>
          {NAV.map((n) => (
            <Link key={n.to} to={n.to}>
              {n.label}
            </Link>
          ))}
          <a href={REPO} target="_blank" rel="noreferrer">
            GitHub
          </a>
          <Link to="/app" className="btn btn-dark">
            Open planner
          </Link>
        </nav>
      )}
    </header>
  )
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="footer-top">
          <p className="footer-line display">
            Drive the forecast,
            <br />
            not the guess.
          </p>
          <Link to="/app" className="btn btn-light">
            Plan a route
          </Link>
        </div>
        <div className="footer-cols">
          <div className="footer-brand">
            <span className="logo invert">
              <LogoMark size={28} />
              <span className="logo-word">Corridor</span>
            </span>
            <p>Weather-aware truck routing. Three routes, the forecast at every checkpoint, one clear recommendation.</p>
          </div>
          <div>
            <h4>Product</h4>
            <Link to="/app">Planner</Link>
            <Link to="/method">Method</Link>
            <Link to="/pricing">Pricing</Link>
          </div>
          <div>
            <h4>Data</h4>
            <a href="https://www.mapbox.com/" target="_blank" rel="noreferrer">
              Mapbox routing
            </a>
            <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
              Open-Meteo forecasts
            </a>
          </div>
          <div>
            <h4>Project</h4>
            <a href={REPO} target="_blank" rel="noreferrer">
              Source on GitHub
            </a>
            <a href={`${REPO}#readme`} target="_blank" rel="noreferrer">
              Documentation
            </a>
          </div>
        </div>
        <div className="footer-base">
          <span>© {YEAR} Corridor</span>
          <span>React · Django · Mapbox · Open-Meteo</span>
        </div>
      </div>
    </footer>
  )
}

/** A browser window around a product screenshot. */
export function BrowserFrame({ src, alt, url = 'corridor.app/app', className = '' }: { src: string; alt: string; url?: string; className?: string }) {
  return (
    <figure className={`browser ${className}`}>
      <div className="browser-bar" aria-hidden>
        <span className="lights">
          <i />
          <i />
          <i />
        </span>
        <span className="browser-url">
          <svg viewBox="0 0 12 12" width="10" height="10">
            <path d="M3.5 5V3.8a2.5 2.5 0 0 1 5 0V5M2.5 5h7v5h-7z" fill="none" stroke="currentColor" strokeWidth="1.2" />
          </svg>
          {url}
        </span>
      </div>
      <img src={src} alt={alt} loading="lazy" decoding="async" />
    </figure>
  )
}

export function SitePage({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`site ${className}`}>
      <SiteHeader />
      <main>{children}</main>
      <SiteFooter />
    </div>
  )
}
