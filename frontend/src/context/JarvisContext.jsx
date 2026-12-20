import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, isApiConfigured } from '../services/api.js';
import { useLocalStorage } from '../hooks/useLocalStorage.js';
import { useWorkspace } from './WorkspaceContext.jsx';
import { usePreferences } from './PreferencesContext.jsx';
import { useToast } from './ToastContext.jsx';

/**
 * NEXUS JARVIS client state: conversation, status, voice, and execution of the
 * actions the backend returns (navigate, add to watchlist, switch theme).
 * Must be rendered inside the router (it navigates).
 */
const JarvisContext = createContext(null);
const MAX_MESSAGES = 60;

const SpeechRecognitionImpl =
  typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : undefined;
export const VOICE_INPUT_SUPPORTED = !!SpeechRecognitionImpl;
export const VOICE_OUTPUT_SUPPORTED = typeof window !== 'undefined' && 'speechSynthesis' in window;

const makeId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function JarvisProvider({ children }) {
  const navigate = useNavigate();
  const { watchlist, addToWatchlist } = useWorkspace();
  const { setPref } = usePreferences();
  const toast = useToast();

  const [messages, setMessages] = useLocalStorage('aegis.jarvis.messages', []);
  const [convo, setConvo] = useLocalStorage('aegis.jarvis.context', { last_location: null, last_intent: null, last_trip: null });
  const [voiceReplies, setVoiceReplies] = useLocalStorage('aegis.jarvis.voice', false);
  const [status, setStatus] = useState('idle'); // idle | thinking | listening | speaking | error
  const [open, setOpen] = useState(false);
  const recognitionRef = useRef(null);
  const busyRef = useRef(false);

  const push = useCallback((m) => setMessages((list) => [...list, m].slice(-MAX_MESSAGES)), [setMessages]);

  const speak = useCallback(
    (text) => {
      if (!voiceReplies || !VOICE_OUTPUT_SUPPORTED || !text) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-IN';
      u.rate = 1.02;
      u.onstart = () => setStatus('speaking');
      u.onend = () => setStatus('idle');
      u.onerror = () => setStatus('idle');
      window.speechSynthesis.speak(u);
    },
    [voiceReplies]
  );

  const runAction = useCallback(
    (action) => {
      if (action.type === 'navigate') navigate(action.path);
      if (action.type === 'set_theme') setPref('theme', action.theme);
      if (action.type === 'add_watchlist') {
        const r = addToWatchlist(action.name, { lat: action.lat, lon: action.lon });
        if (!r.ok) toast.show(r.reason, 'info');
        else toast.show(`${action.name} added to your watchlist.`, 'success');
      }
    },
    [navigate, setPref, addToWatchlist, toast]
  );

  const send = useCallback(
    async (rawText, { source = 'text' } = {}) => {
      const text = String(rawText || '').trim().slice(0, 500);
      if (!text || busyRef.current) return;
      busyRef.current = true;
      if (VOICE_OUTPUT_SUPPORTED) window.speechSynthesis.cancel();
      push({ id: makeId(), role: 'user', text, at: new Date().toISOString(), source });
      setStatus('thinking');

      if (!isApiConfigured()) {
        push({
          id: makeId(),
          role: 'assistant',
          error: true,
          text: 'JARVIS needs the AEGIS backend. Set VITE_API_URL (frontend/.env.local locally, or the hosting environment variables) and start the API server.',
          at: new Date().toISOString(),
        });
        setStatus('error');
        busyRef.current = false;
        return;
      }

      try {
        const context = {
          last_location: convo.last_location,
          last_intent: convo.last_intent,
          last_trip: convo.last_trip || null,
          watchlist: watchlist.slice(0, 12).map((w) => ({ name: w.name, ...(w.lat !== undefined ? { lat: w.lat, lon: w.lon } : {}) })),
          // Recent turns for conversation context (used only when a language model is configured).
          history: messages
            .filter((m) => !m.error && m.text)
            .slice(-8)
            .map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', text: String(m.text).slice(0, 1000) })),
        };
        const res = await api.jarvis(text, context);
        setConvo(res.context);
        push({
          id: res.id,
          role: 'assistant',
          text: res.reply,
          intent: res.intent,
          data: res.data,
          actions: res.actions.filter((a) => !a.auto),
          executed: res.actions.filter((a) => a.auto).map((a) => a.label),
          provider: res.provider,
          llm: !!res.llm,
          fallback: res.fallback_reason || null,
          tools: res.tools_used || [],
          at: res.generated_at,
        });
        res.actions.filter((a) => a.auto).forEach(runAction);
        setStatus('idle');
        speak(res.reply);
      } catch (err) {
        push({ id: makeId(), role: 'assistant', error: true, text: `I couldn't process that: ${err.message}`, at: new Date().toISOString() });
        setStatus('error');
      } finally {
        busyRef.current = false;
      }
    },
    [push, convo, watchlist, messages, setConvo, runAction, speak]
  );

  // ---- Voice input (Web Speech API, where the browser supports it) ----
  const startListening = useCallback(() => {
    if (!VOICE_INPUT_SUPPORTED) {
      toast.show('Voice input is not supported in this browser. Try Chrome or Edge.', 'error');
      return;
    }
    if (recognitionRef.current) return;
    const rec = new SpeechRecognitionImpl();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    recognitionRef.current = rec;
    rec.onstart = () => setStatus('listening');
    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript;
      if (transcript) send(transcript, { source: 'voice' });
    };
    rec.onerror = (e) => {
      const msg =
        e.error === 'not-allowed' || e.error === 'service-not-allowed'
          ? 'Microphone permission was denied.'
          : e.error === 'no-speech'
            ? 'I didn’t hear anything. Try again.'
            : `Voice input error: ${e.error}`;
      toast.show(msg, 'error');
      setStatus('idle');
    };
    rec.onend = () => {
      recognitionRef.current = null;
      setStatus((s) => (s === 'listening' ? 'idle' : s));
    };
    rec.start();
  }, [send, toast]);

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
  }, []);

  const clear = useCallback(() => {
    setMessages([]);
    setConvo({ last_location: null, last_intent: null, last_trip: null });
    setStatus('idle');
  }, [setMessages, setConvo]);

  // Ctrl/Cmd + J toggles the JARVIS panel anywhere in the app.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => () => VOICE_OUTPUT_SUPPORTED && window.speechSynthesis.cancel(), []);

  const history = useMemo(
    () => [...new Set(messages.filter((m) => m.role === 'user').map((m) => m.text).reverse())].slice(0, 15),
    [messages]
  );

  const value = useMemo(
    () => ({
      messages,
      history,
      status,
      send,
      runAction,
      clear,
      open,
      setOpen,
      voiceReplies,
      setVoiceReplies,
      startListening,
      stopListening,
      lastLocation: convo.last_location,
    }),
    [messages, history, status, send, runAction, clear, open, voiceReplies, setVoiceReplies, startListening, stopListening, convo.last_location]
  );

  return <JarvisContext.Provider value={value}>{children}</JarvisContext.Provider>;
}

export function useJarvis() {
  const ctx = useContext(JarvisContext);
  if (!ctx) throw new Error('useJarvis must be used inside <JarvisProvider>');
  return ctx;
}
