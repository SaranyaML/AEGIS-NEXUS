import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

/**
 * User preferences: theme, text size and motion.
 * Persisted in localStorage under "aegis.prefs" and applied as attributes on <html>,
 * so plain CSS (tokens.css / global.css) can react to them.
 */

const STORAGE_KEY = 'aegis.prefs';

const systemPrefersLight = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: light)').matches;

const systemPrefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function loadPrefs() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  } catch {
    saved = {};
  }
  return {
    theme: saved.theme === 'light' || saved.theme === 'dark' ? saved.theme : systemPrefersLight() ? 'light' : 'dark',
    textScale: ['normal', 'large', 'xlarge'].includes(saved.textScale) ? saved.textScale : 'normal',
    motion: ['system', 'reduce', 'full'].includes(saved.motion) ? saved.motion : 'system',
    cursor: saved.cursor === 'off' ? 'off' : 'on', // Alpha ring cursor (fine pointers only)
  };
}

const PreferencesContext = createContext(null);

export function PreferencesProvider({ children }) {
  const [prefs, setPrefs] = useState(loadPrefs);
  const [systemReduced, setSystemReduced] = useState(systemPrefersReducedMotion);

  // Track OS-level reduced-motion changes.
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e) => setSystemReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const reduceMotion = prefs.motion === 'reduce' || (prefs.motion === 'system' && systemReduced);

  // Apply to <html> and persist.
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', prefs.theme);
    root.setAttribute('data-text-scale', prefs.textScale);
    root.setAttribute('data-reduce-motion', String(reduceMotion));
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', prefs.theme === 'dark' ? '#0B1726' : '#F5FAFF');
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      /* storage unavailable (private mode) — preferences last for this session only */
    }
  }, [prefs, reduceMotion]);

  const setPref = useCallback((key, value) => setPrefs((p) => ({ ...p, [key]: value })), []);
  const toggleTheme = useCallback(
    () => setPrefs((p) => ({ ...p, theme: p.theme === 'dark' ? 'light' : 'dark' })),
    []
  );

  const value = useMemo(
    () => ({ ...prefs, reduceMotion, setPref, toggleTheme }),
    [prefs, reduceMotion, setPref, toggleTheme]
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) throw new Error('usePreferences must be used inside <PreferencesProvider>');
  return ctx;
}
