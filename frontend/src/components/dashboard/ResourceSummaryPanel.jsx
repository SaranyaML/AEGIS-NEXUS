import { useMemo } from 'react';
import { Package } from 'lucide-react';
import Panel from '../ui/Panel.jsx';
import DataBadge from '../ui/DataBadge.jsx';
import RiskBadge from '../ui/RiskBadge.jsx';
import { useIntelligence } from '../../context/IntelligenceContext.jsx';
import { buildOutlook } from '../../utils/outlook.js';

/** Same assumption table as Resource Forecasting: share of the vulnerable population needing support. */
const SUPPORT_BY_LEVEL = { low: 0, moderate: 25, high: 60, severe: 100 };

/** Where relief resources may be needed this week — the planning inputs, not fabricated quantities. */
export default function ResourceSummaryPanel() {
  const { items } = useIntelligence();
  const outlook = useMemo(() => buildOutlook(items), [items]);
  const needing = outlook.locations.filter((l) => l.peak.score >= 25);

  return (
    <Panel icon={Package} title="Resource Forecasting" badge={<DataBadge kind="estimate" />} to="/resources" linkLabel="Estimate" className="span-4">
      {outlook.locations.length === 0 ? (
        <p className="panel-empty">Add locations to your watchlist to see where support may be needed.</p>
      ) : needing.length === 0 ? (
        <div className="panel-empty panel-empty-ok">
          <strong>No relief demand indicated.</strong>
          <span>No watched location reaches Moderate risk this week, so the support rate is 0%.</span>
        </div>
      ) : (
        <ul className="row-list">
          {needing.slice(0, 4).map((l) => {
            const level = outlook.levelOf(l.peak.score);
            const days = l.daily.filter((d) => d.score >= 25).length;
            return (
              <li key={l.id} className="row-item">
                <span className="row-title">{l.name}</span>
                <span className="row-value subtle">
                  <span className="mono">{SUPPORT_BY_LEVEL[level.id]}%</span> support · <span className="mono">{days}</span> day{days === 1 ? '' : 's'}
                </span>
                <RiskBadge level={level} score={l.peak.score} />
              </li>
            );
          })}
        </ul>
      )}
      <p className="panel-foot subtle">Support rate = assumed share of the vulnerable population. Enter a population to estimate quantities.</p>
    </Panel>
  );
}
