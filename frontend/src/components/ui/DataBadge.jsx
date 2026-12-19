/**
 * Labels where a value comes from. Every data display in AEGIS NEXUS should carry one,
 * so users can tell real data apart from estimates and demo content.
 */
const KINDS = {
  live: { cls: 'badge-success', text: 'Live data' },
  forecast: { cls: 'badge-success', text: 'Forecast' },
  historical: { cls: '', text: 'Historical' },
  composite: { cls: '', text: 'Satellite composite' },
  'rule-based': { cls: '', text: 'Rule-based estimate' },
  estimate: { cls: 'badge-warning', text: 'Estimate' },
  demo: { cls: 'badge-warning', text: 'Demo data' },
  sample: { cls: 'badge-warning', text: 'Sample' },
  illustration: { cls: 'badge-muted', text: 'Illustration' },
  awaiting: { cls: 'badge-muted', text: 'Awaiting data source' },
  local: { cls: 'badge-muted', text: 'Saved on this device' },
};

export default function DataBadge({ kind, title }) {
  const k = KINDS[kind] || KINDS.awaiting;
  return (
    <span className={`badge ${k.cls}`} title={title}>
      {k.text}
    </span>
  );
}
