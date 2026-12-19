import { Link } from 'react-router-dom';
import { Route } from 'lucide-react';
import Panel from '../ui/Panel.jsx';

/** Latest planned journey. Route planning arrives in Phase 6. */
export default function TravelSummaryPanel() {
  return (
    <Panel icon={Route} title="Travel Intelligence" to="/travel" linkLabel="Plan" className="span-4">
      <div className="panel-empty">
        <strong>No journey planned.</strong>
        <span>Plan a route to see distance, weather along the way and departure advice.</span>
      </div>
      <Link to="/travel?from=Guntur&to=Hyderabad" className="btn travel-demo-btn">
        Try Guntur → Hyderabad
      </Link>
    </Panel>
  );
}
