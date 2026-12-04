/** Wordmark: a road that bends around a weather cell. */
export function Brand() {
  return (
    <div className="brand">
      <svg className="brand-mark" viewBox="0 0 28 28" aria-hidden>
        <rect x="0.5" y="0.5" width="27" height="27" rx="6" fill="#142126" stroke="#2b414a" />
        <circle cx="18.5" cy="9.5" r="4.2" fill="#e5484d" opacity="0.9" />
        <circle cx="18.5" cy="9.5" r="7" fill="#e9c046" opacity="0.18" />
        <path d="M6 23c2-6 5.5-7.5 9-7.5S20 14 22 9" fill="none" stroke="#f4f1e8" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="6" cy="23" r="1.8" fill="#f4f1e8" />
      </svg>
      <div className="brand-text">
        <span className="brand-name">Corridor</span>
        <span className="brand-sub">Weather-aware truck routing</span>
      </div>
    </div>
  )
}
