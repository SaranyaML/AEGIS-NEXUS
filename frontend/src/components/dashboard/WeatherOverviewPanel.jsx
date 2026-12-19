import { Link } from 'react-router-dom';
import { CloudSun } from 'lucide-react';
import Panel from '../ui/Panel.jsx';
import DataBadge from '../ui/DataBadge.jsx';
import { SkeletonRows } from '../ui/Skeleton.jsx';
import { useWorkspace } from '../../context/WorkspaceContext.jsx';
import { useIntelligence } from '../../context/IntelligenceContext.jsx';
import { fmtTemp, fmtVis } from '../../utils/weather.js';

/** Current conditions for watched locations (Open-Meteo via the backend). */
export default function WeatherOverviewPanel() {
  const { watchlist } = useWorkspace();
  const { items, status, error } = useIntelligence();
  const live = items.some((i) => i.result?.ok);

  return (
    <Panel
      icon={CloudSun}
      title="Weather Overview"
      badge={<DataBadge kind={live ? 'live' : 'awaiting'} title="Model output from Open-Meteo" />}
      to="/risk"
      linkLabel="Details"
      className="span-4"
    >
      {watchlist.length === 0 && <p className="panel-empty">Add locations to your watchlist to see their current conditions here.</p>}
      {watchlist.length > 0 && status === 'no-backend' && <p className="panel-empty">Backend not configured — weather unavailable.</p>}
      {watchlist.length > 0 && status === 'loading' && !live && <SkeletonRows rows={3} />}
      {status === 'error' && <p className="panel-empty">{error}</p>}
      {live && (
        <ul className="row-list">
          {items.slice(0, 5).map((i) => (
            <li key={i.id} className="row-item wx-row">
              <Link to={`/risk?lat=${i.result?.lat ?? ''}&lon=${i.result?.lon ?? ''}&name=${encodeURIComponent(i.name)}`} className="row-main">
                <span className="row-title">{i.name}</span>
              </Link>
              {i.result?.ok ? (
                <>
                  <span className="row-value subtle">
                    {i.result.assessment.current.description} · {fmtVis(i.result.assessment.current.visibility)}
                  </span>
                  <span className="wx-temp">{fmtTemp(i.result.assessment.current.temperature)}</span>
                </>
              ) : (
                <span className="row-value subtle">{i.result?.error || 'Loading…'}</span>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="panel-foot subtle">Source: Open-Meteo (CC BY 4.0), via the AEGIS backend.</p>
    </Panel>
  );
}
