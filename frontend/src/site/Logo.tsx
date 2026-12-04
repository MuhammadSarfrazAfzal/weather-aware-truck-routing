import { Link } from '../lib/Link'

/**
 * The Corridor mark: three routes between one origin and one destination.
 * The middle one, the recommended route, is drawn in violet.
 */
export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="8" fill="#0f0f0f" />
      <g fill="none" strokeLinecap="round">
        <path d="M8.5 23.5C8.5 14.5 13.5 8.5 23.5 8.5" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="2" />
        <path d="M8.5 23.5C17.5 23.5 23.5 18.5 23.5 8.5" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="2" />
        <path d="M8.5 23.5 23.5 8.5" stroke="#b77ccc" strokeWidth="2.6" />
      </g>
      <circle cx="8.5" cy="23.5" r="2.8" fill="#ffffff" />
      <circle cx="23.5" cy="8.5" r="2.8" fill="#ffffff" />
    </svg>
  )
}

export function Logo({ to = '/', size = 30, invert = false }: { to?: string; size?: number; invert?: boolean }) {
  return (
    <Link to={to} className={`logo${invert ? ' invert' : ''}`} aria-label="Corridor home">
      <LogoMark size={size} />
      <span className="logo-word">Corridor</span>
    </Link>
  )
}
