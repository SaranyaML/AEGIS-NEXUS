import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Plus, Trash2 } from 'lucide-react';
import Panel from '../ui/Panel.jsx';
import DataBadge from '../ui/DataBadge.jsx';
import ConfirmDialog from '../ui/ConfirmDialog.jsx';
import { useWorkspace } from '../../context/WorkspaceContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useIntelligence } from '../../context/IntelligenceContext.jsx';
import RiskBadge from '../ui/RiskBadge.jsx';

/** Locations the user monitors. Weather and risk for these load in Phase 4. */
export default function WatchlistPanel() {
  const { watchlist, addToWatchlist, removeFromWatchlist } = useWorkspace();
  const toast = useToast();
  const { results } = useIntelligence();
  const [name, setName] = useState('');
  const [pendingRemove, setPendingRemove] = useState(null);

  const onAdd = (e) => {
    e.preventDefault();
    const result = addToWatchlist(name);
    if (result.ok) {
      toast.show(`${name.trim()} added to your watchlist.`, 'success');
      setName('');
    } else {
      toast.show(result.reason, 'error');
    }
  };

  const confirmRemove = () => {
    removeFromWatchlist(pendingRemove.id);
    toast.show(`${pendingRemove.name} removed from your watchlist.`, 'info');
    setPendingRemove(null);
  };

  return (
    <Panel icon={MapPin} title="Watchlist" badge={<DataBadge kind="local" />} className="span-5">
      <form className="inline-form" onSubmit={onAdd}>
        <label htmlFor="watch-add" className="sr-only">
          Location to watch
        </label>
        <input
          id="watch-add"
          className="field"
          placeholder="Add a location, e.g. Guntur"
          value={name}
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit" className="btn btn-primary" disabled={!name.trim()}>
          <Plus size={16} aria-hidden="true" /> Add
        </button>
      </form>

      {watchlist.length === 0 ? (
        <p className="panel-empty">
          No locations yet. Add the places you want to monitor — their weather and winter risk will appear across the
          dashboard.
        </p>
      ) : (
        <ul className="row-list">
          {watchlist.map((w) => (
            <li key={w.id} className="row-item">
              <Link
                to={
                  results[w.id]?.ok
                    ? `/risk?lat=${results[w.id].lat}&lon=${results[w.id].lon}&name=${encodeURIComponent(w.name)}`
                    : `/earth?q=${encodeURIComponent(w.name)}`
                }
                className="row-main"
              >
                <MapPin size={16} aria-hidden="true" />
                <span className="row-title">{w.name}</span>
              </Link>
              {results[w.id]?.ok && (
                <RiskBadge level={results[w.id].assessment.level} score={results[w.id].assessment.score} />
              )}
              {results[w.id] && !results[w.id].ok && <span className="row-value subtle">{results[w.id].error}</span>}
              <button
                className="icon-btn icon-btn-sm"
                onClick={() => setPendingRemove(w)}
                aria-label={`Remove ${w.name} from watchlist`}
              >
                <Trash2 size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={!!pendingRemove}
        title="Remove location?"
        message={pendingRemove ? `${pendingRemove.name} will no longer be monitored on this device.` : ''}
        confirmLabel="Remove"
        tone="danger"
        onConfirm={confirmRemove}
        onCancel={() => setPendingRemove(null)}
      />
    </Panel>
  );
}
