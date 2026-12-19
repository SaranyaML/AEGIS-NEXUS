import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, BellOff, CheckCheck, RefreshCw } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import RiskBadge from '../components/ui/RiskBadge.jsx';
import { useIntelligence } from '../context/IntelligenceContext.jsx';
import { fmtDateTime } from '../utils/weather.js';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'severe', label: 'Severe' },
  { id: 'high', label: 'High' },
];

/** Alert Centre — in-app alerts generated from watchlist risk assessments. */
export default function AlertsPage() {
  const { alerts, markRead, markAllRead, unreadCount, alertPrefs, setAlertPrefs, refresh, status, updatedAt, items } =
    useIntelligence();
  const [filter, setFilter] = useState('all');

  const shown = alerts.filter((a) =>
    filter === 'all' ? true : filter === 'unread' ? !a.read : a.level.id === filter
  );

  return (
    <div className="page">
      <PageHeader
        icon={Bell}
        eyebrow="Module · Phase 4"
        title="Alert Centre"
        description="Alerts are raised in this app when a watched location reaches the chosen risk level. They are planning estimates, not official warnings."
        actions={
          <>
            <button className="btn" onClick={refresh} disabled={status === 'loading'}>
              <RefreshCw size={16} className={status === 'loading' ? 'spin' : undefined} aria-hidden="true" /> Re-check now
            </button>
            <button className="btn" onClick={markAllRead} disabled={unreadCount === 0}>
              <CheckCheck size={16} aria-hidden="true" /> Mark all read
            </button>
          </>
        }
      />

      <section className="glass panel">
        <div className="panel-head">
          <div className="filter-row" role="group" aria-label="Filter alerts">
            {FILTERS.map((f) => (
              <button key={f.id} className={`chip ${filter === f.id ? 'is-selected' : ''}`} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                {f.label}
                {f.id === 'unread' && unreadCount > 0 ? ` (${unreadCount})` : ''}
              </button>
            ))}
          </div>
          <span className="subtle small">
            {updatedAt ? `Last checked ${fmtDateTime(updatedAt)} · ${items.length} watched` : 'Not checked yet'}
          </span>
        </div>

        {shown.length === 0 ? (
          <EmptyState icon={alertPrefs.enabled ? Bell : BellOff} title={alertPrefs.enabled ? 'No alerts' : 'Alerts are turned off'}>
            <p>
              {!alertPrefs.enabled
                ? 'Turn alerts back on in the preferences below.'
                : items.length === 0
                  ? 'Add locations to your watchlist on the Command Centre to start monitoring.'
                  : filter === 'all'
                    ? 'No watched location currently meets the alert level.'
                    : 'No alerts match this filter.'}
            </p>
          </EmptyState>
        ) : (
          <ul className="alert-list">
            {shown.map((a) => (
              <li key={a.id} className={`alert-item level-${a.level.id} ${a.read ? 'is-read' : 'is-unread'}`}>
                {a.read ? <span style={{ width: 8 }} aria-hidden="true" /> : <span className="unread-dot" aria-label="Unread" />}
                <div>
                  <div className="alert-title">
                    {a.location} <RiskBadge level={a.level} score={a.score} />
                  </div>
                  <p className="alert-body">
                    {a.factors.length ? `Main factors: ${a.factors.join(', ')}.` : ''} {a.precautions[0]}
                  </p>
                  <p className="subtle small">Assessed {fmtDateTime(a.generatedAt)} · next 24 hours</p>
                </div>
                <div className="alert-actions">
                  <Link
                    className="btn btn-small"
                    to={`/risk?lat=${a.lat}&lon=${a.lon}&name=${encodeURIComponent(a.location)}`}
                    onClick={() => markRead(a.id)}
                  >
                    View analysis
                  </Link>
                  {!a.read && (
                    <button className="link-btn small" onClick={() => markRead(a.id)}>
                      Mark read
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="glass panel" aria-labelledby="alert-prefs">
        <h2 id="alert-prefs" className="section-title">
          Notification preferences
        </h2>
        <div className="settings-grid">
          <label className="toggle">
            <input
              type="checkbox"
              checked={alertPrefs.enabled}
              onChange={(e) => setAlertPrefs({ ...alertPrefs, enabled: e.target.checked })}
            />
            <span>Show in-app alerts</span>
          </label>
          <fieldset className="setting">
            <legend className="setting-label">Alert me from</legend>
            <div className="segmented" role="radiogroup">
              {[
                { value: 'high', label: 'High and above' },
                { value: 'severe', label: 'Severe only' },
              ].map((o) => (
                <label key={o.value} className={`segmented-option ${alertPrefs.minLevel === o.value ? 'is-selected' : ''}`}>
                  <input
                    type="radio"
                    name="minLevel"
                    checked={alertPrefs.minLevel === o.value}
                    onChange={() => setAlertPrefs({ ...alertPrefs, minLevel: o.value })}
                  />
                  {o.label}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        <p className="subtle small" style={{ marginTop: 'var(--sp-4)' }}>
          Email/SMS delivery (Amazon SNS) is not connected yet, so no messages are sent outside this app.
        </p>
      </section>
    </div>
  );
}
