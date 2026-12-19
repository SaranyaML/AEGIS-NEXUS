import { BellRing } from 'lucide-react';
import Panel from '../ui/Panel.jsx';

/** Highest-priority alerts. Alerts are generated from risk assessments (Phase 4). */
export default function AlertsPanel() {
  const alerts = [];

  return (
    <Panel icon={BellRing} title="Priority Alerts" to="/alerts" linkLabel="All alerts" className="span-4">
      {alerts.length === 0 && (
        <div className="panel-empty panel-empty-ok">
          <strong>No active alerts.</strong>
          <span>Alerts are raised when a watched location reaches High or Severe risk. No assessments have run yet.</span>
        </div>
      )}
    </Panel>
  );
}
