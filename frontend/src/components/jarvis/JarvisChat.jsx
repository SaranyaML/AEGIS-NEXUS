import { useEffect, useRef, useState } from 'react';
import { ArrowUp, CircleCheck, Mic, MicOff, Volume2, VolumeX } from 'lucide-react';
import RiskBadge from '../ui/RiskBadge.jsx';
import { useJarvis, VOICE_INPUT_SUPPORTED, VOICE_OUTPUT_SUPPORTED } from '../../context/JarvisContext.jsx';
import { fmtTemp, fmtVis } from '../../utils/weather.js';

export const SUGGESTED = [
  'Show India',
  'Zoom into Andhra Pradesh',
  'Analyse Guntur',
  'Compare weather between Guntur and Hyderabad',
  'Show locations with elevated winter risk',
  'Summarise the current intelligence report',
];

const time = (iso) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** Structured data returned with a reply (always from real tool calls). */
function DataBlock({ data, onSuggest }) {
  if (!data) return null;
  if (data.type === 'suggestions')
    return (
      <div className="jv-suggest">
        {data.items.map((s) => (
          <button key={s} className="chip" onClick={() => onSuggest(s)}>
            {s}
          </button>
        ))}
      </div>
    );
  if (data.type === 'checklist')
    return (
      <div className="jv-card">
        <strong className="small">{data.title}</strong>
        <ul className="jv-checklist">
          {data.items.map((i) => (
            <li key={i}>
              <CircleCheck size={14} aria-hidden="true" /> {i}
            </li>
          ))}
        </ul>
      </div>
    );
  if (data.type === 'trip')
    return (
      <div className="jv-card">
        <div className="jv-card-head">
          <strong>
            {data.distance_km} km · {Math.floor(data.duration_min / 60)} h {data.duration_min % 60} min
          </strong>
          {data.risk.score !== null && <RiskBadge level={data.risk.level} score={data.risk.score} />}
        </div>
        <div className="jv-card-meta">Estimated cost ₹{data.budget_total.toLocaleString('en-IN')} one way (assumptions on the Travel page)</div>
      </div>
    );
  if (data.type === 'risk' || data.type === 'comparison')
    return (
      <div className="jv-cards">
        {data.items.map((r) => (
          <div key={`${r.name}-${r.lat}`} className="jv-card">
            <div className="jv-card-head">
              <strong>{r.name}</strong>
              <RiskBadge level={r.level} score={r.score} />
            </div>
            <div className="jv-card-meta">
              {fmtTemp(r.temperature)} · feels {fmtTemp(r.apparent)} · {fmtVis(r.visibility)} · {r.description}
            </div>
            {r.main_factors.length > 0 && <div className="subtle small">Factors: {r.main_factors.join(', ')}</div>}
          </div>
        ))}
        <span className="subtle small">Rule-based estimate from Open-Meteo forecast data · not an official warning</span>
      </div>
    );
  return null;
}

/** Conversation + composer. Used by the slide-over panel and the full JARVIS page. */
export default function JarvisChat({ compact = false, autoFocus = false }) {
  const { messages, send, status, runAction, voiceReplies, setVoiceReplies, startListening, stopListening, history } = useJarvis();
  const [text, setText] = useState('');
  const [historyIdx, setHistoryIdx] = useState(-1);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const busy = status === 'thinking';

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages.length, status]);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  const submit = (e) => {
    e?.preventDefault();
    if (!text.trim() || busy) return;
    send(text);
    setText('');
    setHistoryIdx(-1);
  };

  // Up / Down arrows recall previous commands.
  const onKeyDown = (e) => {
    if (e.key === 'ArrowUp' && history.length) {
      e.preventDefault();
      const next = Math.min(historyIdx + 1, history.length - 1);
      setHistoryIdx(next);
      setText(history[next]);
    } else if (e.key === 'ArrowDown' && historyIdx >= 0) {
      e.preventDefault();
      const next = historyIdx - 1;
      setHistoryIdx(next);
      setText(next >= 0 ? history[next] : '');
    }
  };

  return (
    <div className={`jv-chat ${compact ? 'is-compact' : ''}`}>
      <div className="jv-messages" ref={listRef} role="log" aria-live="polite" aria-label="Conversation with JARVIS">
        {messages.length === 0 && (
          <div className="jv-empty">
            <p>
              Good to see you. I can fly the globe, analyse winter risk, compare weather and summarise your watchlist. Try:
            </p>
            <div className="jv-suggest">
              {SUGGESTED.map((s) => (
                <button key={s} className="chip" onClick={() => send(s)} disabled={busy}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className={`jv-msg is-${m.role} ${m.error ? 'is-error' : ''}`}>
            <div className="jv-bubble">
              <p>{m.text}</p>
              {m.role === 'assistant' && <DataBlock data={m.data} onSuggest={(s) => send(s)} />}
              {m.executed?.length > 0 && <p className="jv-executed">✓ {m.executed.join(' · ')}</p>}
              {m.actions?.length > 0 && (
                <div className="jv-actions">
                  {m.actions.map((a) => (
                    <button key={a.label + a.path} className="btn btn-small" onClick={() => runAction(a)}>
                      {a.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {m.fallback && <p className="jv-fallback small">{m.fallback}</p>}
            <span className="jv-meta">
              {m.role === 'user'
                ? m.source === 'voice'
                  ? 'You (voice)'
                  : 'You'
                : `JARVIS${m.llm ? ` · ${m.provider} (LLM)${m.tools?.length ? ` · tools: ${m.tools.join(', ')}` : ''}` : m.provider ? ' · local mode' : ''}`}{' '}
              ·{' '}
              <time dateTime={m.at}>{time(m.at)}</time>
            </span>
          </div>
        ))}
        {busy && (
          <div className="jv-msg is-assistant">
            <div className="jv-bubble jv-typing" aria-label="JARVIS is processing">
              <span />
              <span />
              <span />
            </div>
          </div>
        )}
      </div>

      <form className="jv-composer" onSubmit={submit}>
        <label htmlFor={compact ? 'jv-input-panel' : 'jv-input-page'} className="sr-only">
          Message JARVIS
        </label>
        <input
          id={compact ? 'jv-input-panel' : 'jv-input-page'}
          ref={inputRef}
          className="field"
          placeholder={status === 'listening' ? 'Listening…' : 'Ask JARVIS — e.g. “Analyse Guntur”'}
          value={text}
          maxLength={500}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          autoComplete="off"
        />
        <button
          type="button"
          className={`icon-btn ${status === 'listening' ? 'is-on' : ''}`}
          onClick={status === 'listening' ? stopListening : startListening}
          disabled={!VOICE_INPUT_SUPPORTED || busy}
          aria-label={status === 'listening' ? 'Stop listening' : 'Speak a command'}
          title={VOICE_INPUT_SUPPORTED ? 'Voice input' : 'Voice input is not supported in this browser'}
        >
          {status === 'listening' ? <MicOff size={18} /> : <Mic size={18} />}
        </button>
        <button
          type="button"
          className={`icon-btn ${voiceReplies ? 'is-on' : ''}`}
          onClick={() => {
            if (voiceReplies && VOICE_OUTPUT_SUPPORTED) window.speechSynthesis.cancel();
            setVoiceReplies(!voiceReplies);
          }}
          disabled={!VOICE_OUTPUT_SUPPORTED}
          aria-pressed={voiceReplies}
          aria-label={voiceReplies ? 'Turn spoken replies off' : 'Turn spoken replies on'}
          title="Spoken replies"
        >
          {voiceReplies ? <Volume2 size={18} /> : <VolumeX size={18} />}
        </button>
        <button type="submit" className="btn btn-primary jv-send" disabled={!text.trim() || busy} aria-label="Send">
          <ArrowUp size={18} />
        </button>
      </form>
    </div>
  );
}
