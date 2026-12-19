import { useCallback, useEffect, useState } from 'react';
import { checkBackendHealth } from '../services/api.js';

/**
 * Polls backend health. Returns the latest status plus a manual refresh function.
 * status.state is 'checking' until the first result arrives.
 */
export function useBackendHealth({ intervalMs = 30000 } = {}) {
  const [status, setStatus] = useState({ state: 'checking' });

  const refresh = useCallback(async () => {
    setStatus((s) => ({ ...s, state: 'checking' }));
    setStatus(await checkBackendHealth());
  }, []);

  useEffect(() => {
    let alive = true;
    const run = async () => {
      const result = await checkBackendHealth();
      if (alive) setStatus(result);
    };
    run();
    const id = setInterval(run, intervalMs);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [intervalMs]);

  return { status, refresh };
}
