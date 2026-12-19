import { Link } from 'react-router-dom';
import { BellRing } from 'lucide-react';
import Panel from '../ui/Panel.jsx';
import RiskBadge from '../ui/RiskBadge.jsx';
import { useIntelligence } from '../../context/IntelligenceContext.jsx';

/** Highest-priority alerts, derived from watchlist risk assessments. */
export default function AlertsPanel() {
  const { alerts, items } = useIntelligence();
  const assessedCount = items.filter((i) => i.result?.ok).length;

  return (
    <Panel icon={BellRing} title="Priority Alerts" to="/alerts" linkLabel="All alerts" className="span-4">
      {alerts.length === 0 ? (
        <div className="panel-empty panel-empty-ok">
          <strong>No active alerts.</strong>
          <span>
            {assessedCount === 0
              ? 'Alerts are raised when a watched location reaches High or Severe risk. No assessments have run yet.'
              : `None of your ${assessedCount} watched locations is at High or Severe risk in the next 24 h.`}
          </span>
        </div>
      ) : (
        <ul className="row-list">
          {alerts.slice(0, 4).map((a) => (
            <li key={a.id} className="row-item">
              <Link
                to={`/risk?lat=${a.lat}&lon=${a.lon}&name=${encodeURIComponent(a.location)}`}
                className="row-main"
              >
                {!a.read && <span className="unread-dot" aria-label="Unread" style={{ marginTop: 0 }} />}
                <span className="row-title">{a.location}</span>
              </Link>
              <RiskBadge level={a.level} score={a.score} />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
