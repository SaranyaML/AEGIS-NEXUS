import { Link } from 'react-router-dom';
import { ArrowRight, Globe } from 'lucide-react';
import DataBadge from '../ui/DataBadge.jsx';
import { useWorkspace } from '../../context/WorkspaceContext.jsx';

const R = 92;
const MERIDIANS = 6;

/**
 * Animated globe illustration linking to the real CesiumJS globe.
 * Deliberately labelled "Illustration": it shows no geographic data.
 */
export default function EarthPreview() {
  const { watchlist } = useWorkspace();

  return (
    <Link to="/earth" className="earth-preview glass" aria-label="Open the 3D Earth">
      <div className="earth-preview-text">
        <div className="panel-card-title">
          <span className="panel-card-icon" aria-hidden="true">
            <Globe size={18} />
          </span>
          <h2>3D Earth Intelligence</h2>
        </div>
        <p className="muted">
          Explore real places on a 3D globe with terrain, weather and risk overlays, and travel routes.
        </p>
        <dl className="earth-preview-stats">
          <div>
            <dt>Watched locations</dt>
            <dd>{watchlist.length}</dd>
          </div>
          <div>
            <dt>Globe engine</dt>
            <dd>CesiumJS</dd>
          </div>
        </dl>
        <span className="module-card-cta">
          Open 3D Earth <ArrowRight size={16} aria-hidden="true" />
        </span>
      </div>

      <div className="earth-preview-art">
        <svg viewBox="-120 -120 240 240" role="img" aria-label="Illustration of a rotating globe">
          <defs>
            <radialGradient id="globe-fill" cx="35%" cy="30%" r="75%">
              <stop offset="0" stopColor="#B9E8F5" stopOpacity="0.55" />
              <stop offset="0.45" stopColor="#6CA6D9" stopOpacity="0.28" />
              <stop offset="1" stopColor="#1D3552" stopOpacity="0.15" />
            </radialGradient>
            <clipPath id="globe-clip">
              <circle r={R} />
            </clipPath>
          </defs>
          <circle r={R + 16} className="globe-halo" />
          <circle r={R} fill="url(#globe-fill)" className="globe-body" />
          <g clipPath="url(#globe-clip)" className="globe-lines">
            {[-60, -30, 0, 30, 60].map((lat) => {
              const y = R * Math.sin((lat * Math.PI) / 180);
              const rx = R * Math.cos((lat * Math.PI) / 180);
              return <ellipse key={lat} cx="0" cy={y} rx={rx} ry={rx * 0.12} />;
            })}
            {Array.from({ length: MERIDIANS }, (_, i) => (
              <ellipse
                key={i}
                rx={R}
                ry={R}
                className="globe-meridian"
                style={{ animationDelay: `${(-i * 12) / MERIDIANS}s` }}
              />
            ))}
          </g>
          <ellipse rx={R + 26} ry={22} className="globe-orbit" transform="rotate(-18)" />
        </svg>
        <span className="earth-preview-badge">
          <DataBadge kind="illustration" title="Decorative preview — the real globe is on the 3D Earth page" />
        </span>
      </div>
    </Link>
  );
}
