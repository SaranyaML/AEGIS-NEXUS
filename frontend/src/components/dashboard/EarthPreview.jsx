import { Suspense, lazy, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Globe } from 'lucide-react';
import DataBadge from '../ui/DataBadge.jsx';
import { useWorkspace } from '../../context/WorkspaceContext.jsx';
import { useIntelligence } from '../../context/IntelligenceContext.jsx';
import { usePreferences } from '../../context/PreferencesContext.jsx';
import { RISK_LEVELS } from '../../config/risk.js';

// CesiumJS is large: load the live globe only after the dashboard has rendered.
const GlobeViewer = lazy(() => import('../globe/GlobeViewer.jsx'));

/** Lightweight placeholder shown while the 3D engine loads. */
function GlobePlaceholder() {
  return (
    <div className="earth-preview-placeholder" role="status" aria-label="Loading 3D Earth">
      <span className="earth-preview-orb" aria-hidden="true" />
    </div>
  );
}

/**
 * Command Centre preview: the real CesiumJS globe (Sentinel-2 satellite imagery, real-time
 * sun position, NASA night lights) with watched locations marked by winter-risk level.
 * Non-interactive here — the whole card opens the full 3D Earth.
 */
export default function EarthPreview() {
  const { watchlist } = useWorkspace();
  const { items } = useIntelligence();
  const { reduceMotion } = usePreferences();

  const markers = useMemo(() => {
    const css = getComputedStyle(document.documentElement);
    return items
      .filter((i) => i.result?.ok)
      .map((i) => {
        const level = RISK_LEVELS.find((l) => l.id === i.result.assessment.level.id);
        return {
          id: i.id,
          lat: i.result.lat,
          lon: i.result.lon,
          label: '', // points only: labels would overlap at preview size
          color: css.getPropertyValue(level.color.replace(/var\((.*)\)/, '$1')).trim() || '#6CA6D9',
        };
      });
  }, [items]);

  const elevated = items.filter((i) => i.result?.ok && i.result.assessment.score >= 25).length;

  return (
    <Link to="/earth?layer=risk" className="earth-preview glass" aria-label="Open the 3D Earth with the winter-risk layer">
      <div className="earth-preview-text">
        <div className="panel-card-title">
          <span className="panel-card-icon" aria-hidden="true">
            <Globe size={18} />
          </span>
          <h2>3D Earth Intelligence</h2>
        </div>
        <p className="muted">
          Real satellite imagery with the live day/night line. Watched locations are marked by winter-risk level.
        </p>
        <dl className="earth-preview-stats">
          <div>
            <dt>Watched</dt>
            <dd>{watchlist.length}</dd>
          </div>
          <div>
            <dt>Elevated risk</dt>
            <dd>{elevated}</dd>
          </div>
        </dl>
        <div className="earth-preview-badges">
          <DataBadge kind="composite" title="Sentinel-2 cloudless 2024 mosaic" />
          <span className="badge badge-muted">Live sun position</span>
        </div>
        <span className="module-card-cta">
          Open 3D Earth <ArrowRight size={16} aria-hidden="true" />
        </span>
      </div>

      <div className="earth-preview-globe">
        <Suspense fallback={<GlobePlaceholder />}>
          <GlobeViewer interactive={false} spin={!reduceMotion} reduceMotion={reduceMotion} markers={markers} />
        </Suspense>
      </div>
    </Link>
  );
}
