import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { TreePine } from 'lucide-react';
import Panel from '../ui/Panel.jsx';
import DataBadge from '../ui/DataBadge.jsx';
import RiskBadge from '../ui/RiskBadge.jsx';
import { SkeletonRows } from '../ui/Skeleton.jsx';
import { api, isApiConfigured } from '../../services/api.js';
import { fmtTemp } from '../../utils/weather.js';

/** Three sample Christmas destinations with the lowest winter risk right now (live weather). */
export default function ChristmasOverviewPanel() {
  const [state, setState] = useState({ status: 'loading' });

  useEffect(() => {
    if (!isApiConfigured()) {
      setState({ status: 'no-backend' });
      return undefined;
    }
    const ctrl = new AbortController();
    api
      .christmas({ signal: ctrl.signal })
      .then((d) => setState({ status: 'ready', items: d.destinations.filter((x) => x.risk).sort((a, b) => a.risk.score - b.risk.score).slice(0, 3) }))
      .catch((err) => !ctrl.signal.aborted && setState({ status: 'error', error: err.message }));
    return () => ctrl.abort();
  }, []);

  return (
    <Panel icon={TreePine} title="Christmas Explorer" badge={<DataBadge kind="sample" />} to="/christmas" linkLabel="Explore" className="span-4">
      {state.status === 'loading' && <SkeletonRows rows={3} />}
      {state.status === 'no-backend' && <p className="panel-empty">Backend not configured.</p>}
      {state.status === 'error' && <p className="panel-empty">{state.error}</p>}
      {state.status === 'ready' && (
        <>
          <p className="muted panel-intro">Lowest winter risk among sample destinations right now:</p>
          <ul className="row-list">
            {state.items.map((d) => (
              <li key={d.id} className="row-item">
                <Link to={`/earth?q=${encodeURIComponent(d.name)}`} className="row-main">
                  <span className="row-title">{d.name}</span>
                </Link>
                <span className="row-value mono">{fmtTemp(d.weather?.temperature)}</span>
                <RiskBadge level={d.risk.level} score={d.risk.score} />
              </li>
            ))}
          </ul>
          <p className="panel-foot subtle">Curated examples, not verified event listings. Weather is live.</p>
        </>
      )}
    </Panel>
  );
}
