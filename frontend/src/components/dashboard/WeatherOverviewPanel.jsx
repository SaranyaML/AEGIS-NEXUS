import { CloudSun } from 'lucide-react';
import Panel from '../ui/Panel.jsx';
import DataBadge from '../ui/DataBadge.jsx';
import { useWorkspace } from '../../context/WorkspaceContext.jsx';

/**
 * Current conditions for watched locations.
 * Until the weather service is connected (Phase 4), shows each location as awaiting data —
 * never placeholder temperatures.
 */
export default function WeatherOverviewPanel() {
  const { watchlist } = useWorkspace();

  return (
    <Panel icon={CloudSun} title="Weather Overview" badge={<DataBadge kind="awaiting" />} to="/earth" linkLabel="Map" className="span-4">
      {watchlist.length === 0 ? (
        <p className="panel-empty">Add locations to your watchlist to see their current conditions here.</p>
      ) : (
        <ul className="row-list">
          {watchlist.slice(0, 5).map((w) => (
            <li key={w.id} className="row-item">
              <span className="row-title">{w.name}</span>
              <span className="row-value subtle">No reading yet</span>
            </li>
          ))}
        </ul>
      )}
      <p className="panel-foot subtle">Source: Open-Meteo, via the AEGIS backend (connects in Phase 4).</p>
    </Panel>
  );
}
