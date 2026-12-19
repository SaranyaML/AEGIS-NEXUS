/** Original AEGIS NEXUS mark: a shield containing a six-point frost star. */
export default function Logo({ size = 32, showText = true }) {
  return (
    <span className="logo">
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="logo-g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#B9E8F5" />
            <stop offset="1" stopColor="#6CA6D9" />
          </linearGradient>
        </defs>
        <path
          d="M16 3 27 8.5v7.5c0 6.4-4.6 11.1-11 12.9C9.6 27.1 5 22.4 5 16V8.5z"
          fill="none"
          stroke="url(#logo-g)"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M16 9.5v13M10.4 12.75l11.2 6.5M21.6 12.75l-11.2 6.5"
          stroke="url(#logo-g)"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
      {showText && (
        <span className="logo-text">
          AEGIS <span className="logo-accent">NEXUS</span>
        </span>
      )}
    </span>
  );
}
