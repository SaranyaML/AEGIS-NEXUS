/**
 * NEXUS JARVIS core: concentric frost rings whose motion reflects the assistant's state.
 * Pure SVG + CSS, so it is light and respects reduced-motion settings.
 */
const STATUS_TEXT = {
  idle: 'Ready',
  thinking: 'Processing',
  listening: 'Listening',
  speaking: 'Speaking',
  error: 'Attention needed',
};

export default function JarvisOrb({ status = 'idle', size = 120, showLabel = true }) {
  return (
    <div className={`jarvis-orb is-${status}`} style={{ width: size }}>
      <svg viewBox="-60 -60 120 120" width={size} height={size} aria-hidden="true">
        <defs>
          <radialGradient id="orb-core" r="60%">
            <stop offset="0" stopColor="#F5FAFF" />
            <stop offset="0.35" stopColor="#B9E8F5" />
            <stop offset="1" stopColor="#6CA6D9" stopOpacity="0.1" />
          </radialGradient>
        </defs>
        <circle r="54" className="orb-ring orb-ring-outer" />
        <circle r="44" className="orb-ring orb-ring-dash" />
        <circle r="34" className="orb-ring orb-ring-mid" />
        <g className="orb-wave">
          {[0, 1, 2, 3, 4].map((i) => (
            <rect key={i} x={-14 + i * 6} y="-6" width="3" height="12" rx="1.5" style={{ animationDelay: `${i * 0.12}s` }} />
          ))}
        </g>
        <circle r="18" fill="url(#orb-core)" className="orb-core" />
      </svg>
      {showLabel && (
        <span className="jarvis-status" role="status" aria-live="polite">
          {STATUS_TEXT[status] || status}
        </span>
      )}
    </div>
  );
}
