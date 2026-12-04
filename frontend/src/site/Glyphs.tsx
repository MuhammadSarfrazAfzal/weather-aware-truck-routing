/** Line illustrations for the feature blocks. Stroke uses currentColor. */

export function RoutesGlyph() {
  return (
    <svg viewBox="0 0 160 90" className="glyph" aria-hidden>
      <g fill="none" stroke="currentColor" strokeLinecap="round">
        <path d="M14 76C30 20 90 12 146 14" strokeWidth="2" opacity="0.5" />
        <path d="M14 76C70 70 120 50 146 14" strokeWidth="2" opacity="0.5" />
        <path d="M14 76C50 56 96 40 146 14" strokeWidth="4" />
      </g>
      <circle cx="14" cy="76" r="6" fill="currentColor" />
      <circle cx="146" cy="14" r="6" fill="currentColor" />
    </svg>
  )
}

export function EtaGlyph() {
  const marks = [14, 46, 78, 110, 142]
  return (
    <svg viewBox="0 0 160 90" className="glyph" aria-hidden>
      <path d="M14 60H146" stroke="currentColor" strokeWidth="2" opacity="0.5" />
      {marks.map((x, i) => (
        <g key={x}>
          <circle cx={x} cy="60" r={i === 2 ? 7 : 5} fill="currentColor" />
          <text x={x} y="84" textAnchor="middle" fontSize="10" fill="currentColor" opacity="0.8" fontFamily="IBM Plex Mono, monospace">
            +{i * 2}h
          </text>
        </g>
      ))}
      <path d="M78 46V18M68 26l10-10 10 10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function LoadGlyph() {
  return (
    <svg viewBox="0 0 160 90" className="glyph" aria-hidden>
      <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="14" y="30" width="78" height="36" rx="3" />
        <path d="M92 40h22l14 14v12H92z" />
        <circle cx="36" cy="72" r="7" />
        <circle cx="110" cy="72" r="7" />
        <path d="M132 22h18M126 32h24M138 42h12" opacity="0.6" />
      </g>
      <text x="53" y="53" textAnchor="middle" fontSize="12" fontWeight="600" fill="currentColor" fontFamily="IBM Plex Mono, monospace">
        42k lb
      </text>
    </svg>
  )
}

export function HeatGlyph() {
  const cells = [0.15, 0.3, 0.55, 0.9, 0.55, 0.3, 0.2, 0.4, 0.7, 1, 0.8, 0.45, 0.15, 0.25, 0.45, 0.6, 0.5, 0.3]
  return (
    <svg viewBox="0 0 160 90" className="glyph" aria-hidden>
      {cells.map((o, i) => (
        <rect key={i} x={14 + (i % 6) * 22.5} y={14 + Math.floor(i / 6) * 22} width="20" height="20" rx="4" fill="currentColor" opacity={o} />
      ))}
    </svg>
  )
}
