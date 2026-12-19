import { ShieldAlert } from 'lucide-react';
import Panel from '../ui/Panel.jsx';
import DataBadge from '../ui/DataBadge.jsx';
import { RISK_LEVELS } from '../../config/risk.js';

/**
 * Risk distribution across watched locations.
 * Shows the real scoring scale now; counts appear once assessments exist.
 */
export default function RiskOverviewPanel() {
  const assessed = []; // filled from the risk engine in Phase 4

  return (
    <Panel icon={ShieldAlert} title="Risk Overview" badge={<DataBadge kind="rule-based" />} to="/risk" className="span-4">
      <ul className="risk-scale" aria-label="Winter-risk scale">
        {RISK_LEVELS.map((l) => (
          <li key={l.id}>
            <span className="risk-swatch" style={{ background: l.color }} aria-hidden="true" />
            <span className="risk-name">{l.label}</span>
            <span className="risk-range subtle">
              {l.min}–{l.max}
            </span>
            <span className="risk-count">{assessed.filter((a) => a.level === l.id).length}</span>
          </li>
        ))}
      </ul>
      <p className="panel-foot subtle">
        {assessed.length === 0
          ? 'No locations assessed yet. Scores are planning estimates, not official warnings.'
          : `${assessed.length} locations assessed.`}
      </p>
    </Panel>
  );
}
