/**
 * Client for the AEGIS NEXUS backend.
 * The base URL comes from VITE_API_URL; nothing secret ever lives in the frontend.
 */

/**
 * Normalises the configured base URL so common copy-paste mistakes don't silently break every request:
 * surrounding whitespace, a doubled scheme ("https://https://host"), a missing scheme and trailing slashes.
 */
export function normalizeApiUrl(raw) {
  let url = (raw || '').trim();
  if (!url) return '';
  url = url.replace(/^(https?:\/\/)+(https?:\/\/)/i, '$2'); // keep the last scheme of a repeated one
  if (!/^https?:\/\//i.test(url)) url = `${/^(localhost|127\.0\.0\.1)(:|$)/.test(url) ? 'http' : 'https'}://${url}`;
  return url.replace(/\/+$/, '');
}

export const API_URL = normalizeApiUrl(import.meta.env.VITE_API_URL);

export const isApiConfigured = () => API_URL.length > 0;

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function request(path, { method = 'GET', body, signal, timeoutMs = 20000 } = {}) {
  if (!isApiConfigured()) throw new ApiError('Backend is not configured (VITE_API_URL is not set).', 0);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);

  try {
    const res = await fetch(`${API_URL}${path}`, {
      method,
      signal: controller.signal,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const detail = typeof data.detail === 'string' ? data.detail : `Request failed (HTTP ${res.status}).`;
      throw new ApiError(detail, res.status);
    }
    return data;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (signal?.aborted) throw err; // caller cancelled — let them ignore it
    if (err.name === 'AbortError') throw new ApiError('The backend took too long to respond.', 0);
    throw new ApiError('Backend not reachable. Is the API server running?', 0);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}

const q = (params) => new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null)).toString();

export const api = {
  // Generous enough for a serverless cold start (Vercel), still short enough to report a dead backend.
  health: (opts) => request('/health', { timeoutMs: 12000, ...opts }),
  statusCheck: (opts) => request('/api/status/check', { method: 'POST', timeoutMs: 30000, ...opts }),
  geocode: (query, opts) => request(`/api/geocode?${q({ q: query, limit: 5 })}`, opts),
  elevation: (lat, lon, opts) => request(`/api/elevation?${q({ lat, lon })}`, opts),
  weather: (lat, lon, opts) => request(`/api/weather?${q({ lat, lon })}`, opts),
  history: (lat, lon, opts) => request(`/api/history?${q({ lat, lon })}`, opts),
  risk: (lat, lon, name, opts) => request(`/api/risk?${q({ lat, lon, name })}`, opts),
  riskBatch: (locations, opts) => request('/api/risk/batch', { method: 'POST', body: { locations }, timeoutMs: 45000, ...opts }),
  methodology: (opts) => request('/api/risk/methodology', opts),
  travelPlan: (body, opts) => request('/api/travel/plan', { method: 'POST', body, timeoutMs: 60000, ...opts }),
  christmas: (opts) => request('/api/christmas/destinations', { timeoutMs: 45000, ...opts }),
  jarvis: (message, context, opts) => request('/api/jarvis', { method: 'POST', body: { message, context }, timeoutMs: 60000, ...opts }),
};

/**
 * Checks the backend /health endpoint.
 * Returns { state: 'not-configured' | 'online' | 'offline', latencyMs?, detail?, checkedAt }.
 * Never pretends to be online: a failed request is reported as offline.
 */
export async function checkBackendHealth() {
  const checkedAt = new Date();
  if (!isApiConfigured()) return { state: 'not-configured', detail: 'VITE_API_URL is not set', checkedAt };
  const started = performance.now();
  try {
    const body = await api.health();
    return { state: 'online', latencyMs: Math.round(performance.now() - started), detail: body, checkedAt };
  } catch (err) {
    return { state: 'offline', detail: err.message, checkedAt };
  }
}
