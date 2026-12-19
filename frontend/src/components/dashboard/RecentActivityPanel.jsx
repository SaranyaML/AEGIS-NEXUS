import { useState } from 'react';
import { Link } from 'react-router-dom';
import { History, Search, ShieldAlert, Route } from 'lucide-react';
import Panel from '../ui/Panel.jsx';
import ConfirmDialog from '../ui/ConfirmDialog.jsx';
import { useWorkspace } from '../../context/WorkspaceContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useNow } from '../../hooks/useNow.js';
import { formatRelative } from '../../utils/format.js';

const TYPE_ICONS = { search: Search, analysis: ShieldAlert, route: Route };

/** The user's recent searches and analyses on this device. */
export default function RecentActivityPanel() {
  const { activity, clearActivity } = useWorkspace();
  const toast = useToast();
  const now = useNow(60000);
  const [confirming, setConfirming] = useState(false);

  return (
    <Panel
      icon={History}
      title="Recent Activity"
      className="span-4"
      actions={
        activity.length > 0 && (
          <button className="panel-card-link" onClick={() => setConfirming(true)}>
            Clear
          </button>
        )
      }
    >
      {activity.length === 0 ? (
        <p className="panel-empty">Nothing yet. Searches and analyses you run will be listed here.</p>
      ) : (
        <ul className="row-list">
          {activity.slice(0, 5).map((a) => {
            const Icon = TYPE_ICONS[a.type] || Search;
            return (
              <li key={a.id} className="row-item">
                <Link to={a.path} className="row-main">
                  <Icon size={16} aria-hidden="true" />
                  <span className="row-title">{a.label}</span>
                </Link>
                <time className="row-value subtle" dateTime={a.at}>
                  {formatRelative(a.at, now)}
                </time>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={confirming}
        title="Clear recent activity?"
        message="This removes your search and analysis history from this device."
        confirmLabel="Clear history"
        tone="danger"
        onConfirm={() => {
          clearActivity();
          setConfirming(false);
          toast.show('Recent activity cleared.', 'info');
        }}
        onCancel={() => setConfirming(false)}
      />
    </Panel>
  );
}
