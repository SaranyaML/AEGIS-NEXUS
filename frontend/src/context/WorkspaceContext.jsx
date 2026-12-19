import { createContext, useCallback, useContext, useMemo } from 'react';
import { useLocalStorage } from '../hooks/useLocalStorage.js';

/**
 * The user's workspace, saved on this device:
 *  - watchlist: locations the user wants to monitor
 *  - activity: recent searches and analyses (newest first, max 20)
 * Nothing here is sent anywhere.
 */
const WorkspaceContext = createContext(null);
const MAX_ACTIVITY = 20;
const MAX_WATCHLIST = 12;

const makeId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
export const cleanName = (s) => s.replace(/\s+/g, ' ').trim().slice(0, 80);

export function WorkspaceProvider({ children }) {
  const [watchlist, setWatchlist] = useLocalStorage('aegis.watchlist', []);
  const [activity, setActivity] = useLocalStorage('aegis.activity', []);

  /** Returns { ok, reason } so callers can show accurate feedback. */
  const addToWatchlist = useCallback(
    (rawName, coords) => {
      const name = cleanName(rawName);
      if (!name) return { ok: false, reason: 'Enter a location name.' };
      const existing = watchlist.find((w) => w.name.toLowerCase() === name.toLowerCase());
      if (existing) return { ok: false, reason: `${existing.name} is already on your watchlist.` };
      if (watchlist.length >= MAX_WATCHLIST) return { ok: false, reason: `Watchlist is limited to ${MAX_WATCHLIST} locations.` };
      const entry = { id: makeId(), name, addedAt: new Date().toISOString() };
      if (coords && Number.isFinite(coords.lat) && Number.isFinite(coords.lon)) {
        entry.lat = coords.lat;
        entry.lon = coords.lon;
      }
      setWatchlist((w) => [...w, entry]);
      return { ok: true };
    },
    [watchlist, setWatchlist]
  );

  /** Store coordinates resolved by the backend so a name is only geocoded once. */
  const setWatchCoords = useCallback(
    (id, lat, lon) =>
      setWatchlist((w) => w.map((x) => (x.id === id && x.lat === undefined ? { ...x, lat, lon } : x))),
    [setWatchlist]
  );

  const removeFromWatchlist = useCallback((id) => setWatchlist((w) => w.filter((x) => x.id !== id)), [setWatchlist]);

  /** type: 'search' | 'analysis' | 'route' — path: where to reopen it. */
  const logActivity = useCallback(
    (type, label, path) =>
      setActivity((a) => [{ id: makeId(), type, label, path, at: new Date().toISOString() }, ...a].slice(0, MAX_ACTIVITY)),
    [setActivity]
  );

  const clearActivity = useCallback(() => setActivity([]), [setActivity]);

  const value = useMemo(
    () => ({ watchlist, addToWatchlist, removeFromWatchlist, setWatchCoords, activity, logActivity, clearActivity }),
    [watchlist, addToWatchlist, removeFromWatchlist, setWatchCoords, activity, logActivity, clearActivity]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside <WorkspaceProvider>');
  return ctx;
}
