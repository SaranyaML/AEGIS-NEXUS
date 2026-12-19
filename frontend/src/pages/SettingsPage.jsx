import { useState } from 'react';
import { Settings, Trash2 } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import Segmented from '../components/ui/Segmented.jsx';
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';
import { useIntelligence } from '../context/IntelligenceContext.jsx';
import { useJarvis, VOICE_OUTPUT_SUPPORTED } from '../context/JarvisContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

/** Everything AEGIS NEXUS stores in this browser (no account, nothing sent to a server). */
const LOCAL_DATA = [
  { key: 'aegis.watchlist', label: 'Watchlist' },
  { key: 'aegis.activity', label: 'Recent activity' },
  { key: 'aegis.jarvis.messages', label: 'JARVIS conversation' },
  { key: 'aegis.jarvis.context', label: 'JARVIS context (last place / trip)' },
  { key: 'aegis.alerts.read', label: 'Alert read states' },
  { key: 'aegis.geo.places', label: 'Geospatial comparison' },
  { key: 'aegis.globe.layers', label: 'Globe layer choices' },
];

/** Settings — display, accessibility, notifications, assistant and local data. */
export default function SettingsPage() {
  const { theme, textScale, motion, cursor, setPref } = usePreferences();
  const { alertPrefs, setAlertPrefs } = useIntelligence();
  const { voiceReplies, setVoiceReplies } = useJarvis();
  const toast = useToast();
  const [confirm, setConfirm] = useState(false);

  const stored = LOCAL_DATA.filter((d) => localStorage.getItem(d.key) !== null);

  const clearAll = () => {
    LOCAL_DATA.forEach((d) => localStorage.removeItem(d.key));
    setConfirm(false);
    toast.show('Local data cleared. Reloading…', 'success');
    setTimeout(() => window.location.reload(), 600);
  };

  return (
    <div className="page">
      <PageHeader
        icon={Settings}
        eyebrow="Settings"
        title="Settings"
        description="Preferences are saved on this device and applied immediately. AEGIS NEXUS has no user accounts and does not track your location."
      />

      <section className="glass panel" aria-labelledby="display-heading">
        <h2 id="display-heading" className="section-title">
          Display and accessibility
        </h2>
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
            name="cursor"
            legend="Ring cursor (desktop)"
            value={cursor}
            onChange={(v) => setPref('cursor', v)}
            options={[
              { value: 'on', label: 'On' },
              { value: 'off', label: 'System cursor' },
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

      <section className="glass panel" aria-labelledby="notif-heading">
        <h2 id="notif-heading" className="section-title">
          Notifications
        </h2>
        <div className="settings-grid">
          <Segmented
            name="alertsEnabled"
            legend="In-app alerts"
            value={alertPrefs.enabled ? 'on' : 'off'}
            onChange={(v) => setAlertPrefs({ ...alertPrefs, enabled: v === 'on' })}
            options={[
              { value: 'on', label: 'On' },
              { value: 'off', label: 'Off' },
            ]}
          />
          <Segmented
            name="alertLevel"
            legend="Alert me from"
            value={alertPrefs.minLevel}
            onChange={(v) => setAlertPrefs({ ...alertPrefs, minLevel: v })}
            options={[
              { value: 'high', label: 'High and above' },
              { value: 'severe', label: 'Severe only' },
            ]}
          />
        </div>
        <p className="subtle small settings-note">Email/SMS delivery (Amazon SNS) is not connected, so alerts appear only inside the app.</p>
      </section>

      <section className="glass panel" aria-labelledby="jarvis-heading">
        <h2 id="jarvis-heading" className="section-title">
          NEXUS JARVIS
        </h2>
        <div className="settings-grid">
          <Segmented
            name="voiceReplies"
            legend={VOICE_OUTPUT_SUPPORTED ? 'Spoken replies' : 'Spoken replies (not supported in this browser)'}
            value={voiceReplies ? 'on' : 'off'}
            onChange={(v) => VOICE_OUTPUT_SUPPORTED && setVoiceReplies(v === 'on')}
            options={[
              { value: 'on', label: 'On' },
              { value: 'off', label: 'Off' },
            ]}
          />
        </div>
      </section>

      <section className="glass panel" aria-labelledby="data-heading">
        <h2 id="data-heading" className="section-title">
          Data on this device
        </h2>
        <p className="muted small settings-note">
          {stored.length ? `Stored: ${stored.map((d) => d.label).join(', ')}.` : 'Nothing is stored yet besides your preferences.'}
        </p>
        <button className="btn" onClick={() => setConfirm(true)} disabled={!stored.length}>
          <Trash2 size={16} aria-hidden="true" /> Clear local data
        </button>
      </section>

      <ConfirmDialog
        open={confirm}
        title="Clear local data?"
        message={`This removes ${stored.map((d) => d.label.toLowerCase()).join(', ')} from this browser. Display preferences are kept. This cannot be undone.`}
        confirmLabel="Clear data"
        tone="danger"
        onConfirm={clearAll}
        onCancel={() => setConfirm(false)}
      />
    </div>
  );
}
