import { useOutletContext } from 'react-router-dom';
import { RefreshCw, Settings } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import StatusPill from '../components/ui/StatusPill.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';
import { API_URL } from '../services/api.js';
import { HAS_ION } from '../config/globe.js';

/** Radio-button group styled as a segmented control (keyboard accessible). */
function Segmented({ name, legend, value, options, onChange }) {
  return (
    <fieldset className="setting">
      <legend className="setting-label">{legend}</legend>
      <div className="segmented" role="radiogroup">
        {options.map((o) => (
          <label key={o.value} className={`segmented-option ${value === o.value ? 'is-selected' : ''}`}>
            <input
              type="radio"
              name={name}
              value={o.value}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const formatTime = (d) => (d ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—');

export default function SystemPage() {
  const { health, refreshHealth } = useOutletContext();
  const { theme, textScale, motion, setPref } = usePreferences();

  const rows = [
    {
      name: 'Frontend application',
      state: 'online',
      detail: `Running in this browser (${import.meta.env.MODE} build)`,
    },
    {
      name: 'Backend API',
      state: health.state,
      detail:
        health.state === 'online'
          ? `${API_URL} · ${health.latencyMs} ms`
          : health.state === 'not-configured'
            ? 'Set VITE_API_URL in frontend/.env.local'
            : health.detail || 'Waiting for first check',
      checkedAt: health.checkedAt,
    },
    { name: 'Weather data (Open-Meteo)', state: 'planned', detail: 'Connected through the backend in Phase 4' },
    {
      name: 'Globe imagery and terrain (Cesium)',
      state: HAS_ION ? 'configured' : 'limited',
      detail: HAS_ION
        ? 'Cesium ion token set: satellite imagery and 3D terrain'
        : 'OpenStreetMap imagery only. Add VITE_CESIUM_ION_TOKEN for satellite imagery and terrain',
    },
    {
      name: 'Location search (OpenStreetMap Nominatim)',
      state: 'configured',
      detail: 'Called from the browser; checked on each search',
    },
    { name: 'AI provider (JARVIS)', state: 'planned', detail: 'Connected in Phase 5' },
    { name: 'AWS services', state: 'planned', detail: 'Deployed in Phase 7' },
  ];

  return (
    <div className="page">
      <PageHeader
        icon={Settings}
        eyebrow="Module · Phase 1"
        title="System & Settings"
        description="Real connection status for every service, and your display and accessibility preferences."
      />

      <section className="glass panel" aria-labelledby="status-heading">
        <div className="panel-head">
          <h2 id="status-heading" className="section-title">
            Connection status
          </h2>
          <button className="btn" onClick={refreshHealth} disabled={health.state === 'checking'}>
            <RefreshCw size={16} aria-hidden="true" className={health.state === 'checking' ? 'spin' : undefined} />
            Check again
          </button>
        </div>
        <div className="table-wrap">
          <table className="status-table">
            <thead>
              <tr>
                <th scope="col">Service</th>
                <th scope="col">Status</th>
                <th scope="col">Detail</th>
                <th scope="col">Last checked</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.name}>
                  <th scope="row">{r.name}</th>
                  <td>
                    <StatusPill state={r.state} />
                  </td>
                  <td className="muted">{r.detail}</td>
                  <td className="subtle">{formatTime(r.checkedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="glass panel" aria-labelledby="prefs-heading">
        <h2 id="prefs-heading" className="section-title">
          Display and accessibility
        </h2>
        <p className="muted panel-copy">Saved on this device and applied immediately.</p>
        <div className="settings-grid">
          <Segmented
            name="theme"
            legend="Theme"
            value={theme}
            onChange={(v) => setPref('theme', v)}
            options={[
              { value: 'dark', label: 'Dark' },
              { value: 'light', label: 'Light' },
            ]}
          />
          <Segmented
            name="textScale"
            legend="Text size"
            value={textScale}
            onChange={(v) => setPref('textScale', v)}
            options={[
              { value: 'normal', label: 'Default' },
              { value: 'large', label: 'Large' },
              { value: 'xlarge', label: 'Extra large' },
            ]}
          />
          <Segmented
            name="motion"
            legend="Motion"
            value={motion}
            onChange={(v) => setPref('motion', v)}
            options={[
              { value: 'system', label: 'Follow system' },
              { value: 'reduce', label: 'Reduced' },
              { value: 'full', label: 'Full' },
            ]}
          />
        </div>
      </section>
    </div>
  );
}
