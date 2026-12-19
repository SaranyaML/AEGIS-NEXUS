/**
 * Thin client for the AEGIS NEXUS backend.
 * The base URL comes from VITE_API_URL; nothing secret ever lives in the frontend.
 */

export const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export const isApiConfigured = () => API_URL.length > 0;

/**
 * Checks the backend /health endpoint.
 * Returns { state: 'not-configured' | 'online' | 'offline', latencyMs?, detail?, checkedAt }.
 * Never pretends to be online: a failed request is reported as offline.
 */
export async function checkBackendHealth({ timeoutMs = 4000 } = {}) {
  const checkedAt = new Date();
  if (!isApiConfigured()) {
    return { state: 'not-configured', detail: 'VITE_API_URL is not set', checkedAt };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = performance.now();
  try {
    const res = await fetch(`${API_URL}/health`, { signal: controller.signal });
    const latencyMs = Math.round(performance.now() - started);
    if (!res.ok) return { state: 'offline', detail: `HTTP ${res.status}`, latencyMs, checkedAt };
    const body = await res.json().catch(() => ({}));
    return { state: 'online', latencyMs, detail: body, checkedAt };
  } catch (err) {
    const detail = err.name === 'AbortError' ? `No response within ${timeoutMs / 1000}s` : 'Backend not reachable';
    return { state: 'offline', detail, checkedAt };
  } finally {
    clearTimeout(timer);
  }
}
