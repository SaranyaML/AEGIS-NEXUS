import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, isApiConfigured } from '../services/api.js';
import { useWorkspace } from './WorkspaceContext.jsx';
import { useLocalStorage } from '../hooks/useLocalStorage.js';

/**
 * Live intelligence for the user's watchlist:
 *  - risk assessments from the backend (refreshed every 15 minutes)
 *  - alerts derived from those assessments (High / Severe), with read state saved on this device
 * Alerts are in-app only. Nothing is sent by email/SMS unless a delivery service is connected.
 */
const IntelligenceContext = createContext(null);
const REFRESH_MS = 15 * 60 * 1000;
const ALERT_LEVELS = new Set(['high', 'severe']);

export function IntelligenceProvider({ children }) {
  const { watchlist, setWatchCoords } = useWorkspace();
  const [state, setState] = useState({ status: 'idle', results: {}, error: null, updatedAt: null });
  const [readAlerts, setReadAlerts] = useLocalStorage('aegis.alerts.read', []);
  const [alertPrefs, setAlertPrefs] = useLocalStorage('aegis.alerts.prefs', { minLevel: 'high', enabled: true });
  const inflight = useRef(null);

  // Re-assess only when locations are added/removed (not when coordinates get cached).
  const signature = watchlist.map((w) => `${w.id}:${w.name}`).join('|');
  const watchlistRef = useRef(watchlist);
  watchlistRef.current = watchlist;

  const refresh = useCallback(async () => {
    const watchlist = watchlistRef.current;
    if (!isApiConfigured() || watchlist.length === 0) {
      setState({ status: isApiConfigured() ? 'idle' : 'no-backend', results: {}, error: null, updatedAt: null });
      return;
    }
    inflight.current?.abort();
    const ctrl = new AbortController();
    inflight.current = ctrl;
    setState((s) => ({ ...s, status: 'loading', error: null }));
    try {
      const data = await api.riskBatch(
        watchlist.map((w) => ({ name: w.name, ...(w.lat !== undefined ? { lat: w.lat, lon: w.lon } : {}) })),
        { signal: ctrl.signal }
      );
      const results = {};
      data.results.forEach((r, i) => {
        const entry = watchlist[i];
        results[entry.id] = r;
        if (r.ok && entry.lat === undefined) setWatchCoords(entry.id, r.lat, r.lon);
      });
      setState({ status: 'ready', results, error: null, updatedAt: data.generated_at });
    } catch (err) {
      if (ctrl.signal.aborted) return;
      setState((s) => ({ ...s, status: 'error', error: err.message }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, REFRESH_MS);
    return () => {
      clearInterval(id);
      inflight.current?.abort();
    };
  }, [refresh]);

  // Joined view: each watchlist entry with its latest result.
  const items = useMemo(
    () => watchlist.map((w) => ({ ...w, result: state.results[w.id] || null })),
    [watchlist, state.results]
  );

  const alerts = useMemo(() => {
    if (!alertPrefs.enabled) return [];
    const allowed = alertPrefs.minLevel === 'severe' ? new Set(['severe']) : ALERT_LEVELS;
    return items
      .filter((i) => i.result?.ok && allowed.has(i.result.assessment.level.id))
      .map((i) => {
        const a = i.result.assessment;
        const day = (a.window.start || a.generated_at).slice(0, 10);
        const id = `${i.id}:${a.level.id}:${day}`;
        return {
          id,
          locationId: i.id,
          location: i.name,
          lat: i.result.lat,
          lon: i.result.lon,
          level: a.level,
          score: a.score,
          factors: a.main_factors,
          precautions: a.precautions,
          generatedAt: a.generated_at,
          read: readAlerts.includes(id),
        };
      })
      .sort((x, y) => y.score - x.score);
  }, [items, readAlerts, alertPrefs]);

  const markRead = useCallback((id) => setReadAlerts((r) => (r.includes(id) ? r : [...r, id].slice(-200))), [setReadAlerts]);
  const markAllRead = useCallback(
    () => setReadAlerts((r) => [...new Set([...r, ...alerts.map((a) => a.id)])].slice(-200)),
    [alerts, setReadAlerts]
  );

  const value = useMemo(
    () => ({
      ...state,
      items,
      refresh,
      alerts,
      unreadCount: alerts.filter((a) => !a.read).length,
      markRead,
      markAllRead,
      alertPrefs,
      setAlertPrefs,
    }),
    [state, items, refresh, alerts, markRead, markAllRead, alertPrefs, setAlertPrefs]
  );

  return <IntelligenceContext.Provider value={value}>{children}</IntelligenceContext.Provider>;
}

export function useIntelligence() {
  const ctx = useContext(IntelligenceContext);
  if (!ctx) throw new Error('useIntelligence must be used inside <IntelligenceProvider>');
  return ctx;
}
