import { useMemo } from 'react';
import { CloudSnow } from 'lucide-react';
import Panel from '../ui/Panel.jsx';
import DataBadge from '../ui/DataBadge.jsx';
import { useIntelligence } from '../../context/IntelligenceContext.jsx';
import { buildOutlook, summarise } from '../../utils/outlook.js';
import { shortDay } from '../../utils/weather.js';

const LEVEL_LABEL = { low: 'Low', moderate: 'Moderate', high: 'High', severe: 'Severe' };

/** 7-day peak-risk sparkline (CSS bars, no chart library on the dashboard) + summary. */
export default function PredictiveOutlookPanel() {
  const { items } = useIntelligence();
  const outlook = useMemo(() => buildOutlook(items), [items]);
  const summary = summarise(outlook, shortDay);

  return (
    <Panel icon={CloudSnow} title="7-Day Winter Outlook" badge={<DataBadge kind="rule-based" />} to="/predictive" className="span-4">
      {outlook.locations.length === 0 ? (
        <p className="panel-empty">Add locations to your watchlist to see the week ahead.</p>
      ) : (
        <>
          <ol className="spark" aria-label="Peak winter risk across watched locations, next 7 days">
            {outlook.byDay.map((d) => (
              <li key={d.date} className="spark-day">
                <span className="spark-value">{d.max ?? '—'}</span>
                <span className="spark-track" aria-hidden="true">
                  <span className={`spark-bar lvl-${d.level || 'none'}`} style={{ height: `${Math.max(4, d.max ?? 0)}%` }} />
                </span>
                <span className="spark-label">{shortDay(d.date).split(' ')[0]}</span>
                <span className="sr-only">
                  {shortDay(d.date)}: peak {d.max ?? 'no data'} ({LEVEL_LABEL[d.level] || 'no data'})
                </span>
              </li>
            ))}
          </ol>
          <p className="panel-foot small">{summary}</p>
        </>
      )}
    </Panel>
  );
}
