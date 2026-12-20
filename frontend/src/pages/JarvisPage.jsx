import { useOutletContext } from 'react-router-dom';
import { History, Trash2 } from 'lucide-react';
import JarvisOrb from '../components/jarvis/JarvisOrb.jsx';
import JarvisChat from '../components/jarvis/JarvisChat.jsx';
import StatusPill from '../components/ui/StatusPill.jsx';
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx';
import { useJarvis, VOICE_INPUT_SUPPORTED, VOICE_OUTPUT_SUPPORTED } from '../context/JarvisContext.jsx';
import { useState } from 'react';

const CAPABILITIES = [
  ['Fly the globe', '“Show India”, “Zoom into Andhra Pradesh”'],
  ['Analyse winter risk', '“Analyse Guntur”, “What about Srinagar?”'],
  ['Weather & comparison', '“Weather in New Delhi”, “Compare Guntur and Hyderabad”'],
  ['Watchlist intelligence', '“Show locations with elevated winter risk”, “Summarise the report”'],
  ['Travel', '“Plan a Christmas trip from Guntur to Hyderabad”, “Prepare a travel checklist”'],
  ['App control', '“Open settings”, “Switch to light mode”, “Add Shimla to my watchlist”'],
];

/** Full-page NEXUS JARVIS: core, status, capabilities, command history and the conversation. */
export default function JarvisPage() {
  const { health } = useOutletContext();
  const { status, history, send, clear, messages } = useJarvis();
  const [confirmClear, setConfirmClear] = useState(false);
  const provider = health.state === 'online' ? health.detail.ai_provider : null;

  return (
    <div className="jarvis-page">
      <aside className="jarvis-side glass">
        <div className="jarvis-identity">
          <JarvisOrb status={status} size={132} />
          <h1 className="jarvis-name">
            NEXUS <span className="logo-accent">JARVIS</span>
          </h1>
          <p className="subtle small">Winter intelligence assistant</p>
        </div>

        <dl className="jarvis-facts">
          <div>
            <dt>Backend</dt>
            <dd>
              <StatusPill state={health.state} />
            </dd>
          </div>
          <div>
            <dt>Mode</dt>
            <dd className="small">
              {!provider
                ? '—'
                : provider.llm
                  ? `${provider.name} · ${provider.model} (LLM, verified)`
                  : provider.configured
                    ? `${provider.name} · ${provider.model} configured, not yet verified; local parser as fallback`
                    : 'Local rule-based command parser (no LLM configured)'}
            </dd>
          </div>
          <div>
            <dt>Voice input</dt>
            <dd className="small">{VOICE_INPUT_SUPPORTED ? 'Available (browser speech)' : 'Not supported in this browser'}</dd>
          </div>
          <div>
            <dt>Spoken replies</dt>
            <dd className="small">{VOICE_OUTPUT_SUPPORTED ? 'Available (browser speech)' : 'Not supported'}</dd>
          </div>
        </dl>
        <p className="subtle small">
          {provider?.configured
            ? 'A language model chooses which live data tools to call and writes the reply; if it fails, the local command parser answers instead.'
            : 'Local mode understands fixed command patterns — no large language model is used.'}{' '}
          Every number comes from live data tools. Shortcut: <kbd>Ctrl</kbd> + <kbd>J</kbd> opens JARVIS anywhere.
        </p>

        <section aria-labelledby="cap-title">
          <h2 id="cap-title" className="earth-section-title">
            What I can do
          </h2>
          <ul className="jarvis-caps">
            {CAPABILITIES.map(([t, ex]) => (
              <li key={t}>
                <strong>{t}</strong>
                <span className="subtle small">{ex}</span>
              </li>
            ))}
          </ul>
        </section>

        {history.length > 0 && (
          <section aria-labelledby="hist-title">
            <div className="place-head">
              <h2 id="hist-title" className="earth-section-title">
                <History size={12} aria-hidden="true" /> Command history
              </h2>
            </div>
            <ul className="jarvis-history">
              {history.slice(0, 8).map((h) => (
                <li key={h}>
                  <button className="link-btn small" onClick={() => send(h)} disabled={status === 'thinking'}>
                    {h}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <button className="btn btn-small" onClick={() => setConfirmClear(true)} disabled={messages.length === 0}>
          <Trash2 size={14} aria-hidden="true" /> Clear conversation
        </button>
      </aside>

      <section className="jarvis-main glass" aria-label="Conversation">
        <JarvisChat />
      </section>

      <ConfirmDialog
        open={confirmClear}
        title="Clear conversation?"
        message="This removes the JARVIS conversation and command history from this device."
        confirmLabel="Clear"
        tone="danger"
        onConfirm={() => {
          clear();
          setConfirmClear(false);
        }}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
}
