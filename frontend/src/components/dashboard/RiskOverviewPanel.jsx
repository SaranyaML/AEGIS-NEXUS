import { ShieldAlert } from 'lucide-react';
import Panel from '../ui/Panel.jsx';
import DataBadge from '../ui/DataBadge.jsx';
import { RISK_LEVELS } from '../../config/risk.js';
import { useIntelligence } from '../../context/IntelligenceContext.jsx';

/** Distribution of watched locations across the risk levels. */
export default function RiskOverviewPanel() {
  const { items } = useIntelligence();
  const assessed = items.filter((i) => i.result?.ok).map((i) => i.result.assessment);

  return (
    <Panel icon={ShieldAlert} title="Risk Overview" badge={<DataBadge kind="rule-based" />} to="/risk" className="span-4">
      <ul className="risk-scale" aria-label="Watched locations by winter-risk level">
        {RISK_LEVELS.map((l) => (
          <li key={l.id}>
            <span className="risk-swatch" style={{ background: l.color }} aria-hidden="true" />
            <span className="risk-name">{l.label}</span>
            <span className="risk-range subtle">
              {l.min}–{l.max}
            </span>
            <span className="risk-count">{assessed.filter((a) => a.level.id === l.id).length}</span>
          </li>
        ))}
      </ul>
      <p className="panel-foot subtle">
        {assessed.length === 0
          ? 'No locations assessed yet. Scores are planning estimates, not official warnings.'
          : `${assessed.length} location${assessed.length > 1 ? 's' : ''} assessed for the next 24 h. Planning estimates, not official warnings.`}
      </p>
    </Panel>
  );
}
