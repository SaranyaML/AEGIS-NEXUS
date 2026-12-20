/**
 * Cesium ion authentication check — a real request to the Cesium ion REST API with the configured token.
 *
 * Asks ion for the streaming endpoints of asset 1 (Cesium World Terrain) and asset 2 (Bing Maps Aerial,
 * the default ion imagery). Both are in every ion account by default. The result is cached for the page
 * session, so the 3D Earth and the System Monitor share one check. After authentication it also loads real
 * data from each returned streaming endpoint, so ONLINE means data actually loaded, not just a valid token.
 *
 * Returned state:
 *   'not-configured' — no VITE_CESIUM_ION_ACCESS_TOKEN at build time
 *   'online'         — token accepted and at least one asset streams
 *   'invalid'        — ion rejected the token (HTTP 401/403)
 *   'offline'        — ion could not be reached
 */
import { CESIUM_ION_TOKEN, HAS_ION } from '../../config/globe.js';

const API = 'https://api.cesium.com/v1/assets';
let pending = null;

async function assetEndpoint(id) {
  const res = await fetch(`${API}/${id}/endpoint`, {
    headers: { Authorization: `Bearer ${CESIUM_ION_TOKEN}` },
    cache: 'no-store',
  });
  let message = '';
  let endpoint = null;
  try {
    const body = await res.json();
    if (res.ok) endpoint = body;
    else message = body.message || '';
  } catch {
    /* not JSON */
  }
  return { status: res.status, ok: res.ok, message, endpoint };
}

/**
 * Loading check: fetch real data from the streaming endpoint ion returned (not just the auth answer).
 * Terrain (asset 1) → its layer.json. Imagery (asset 2, Bing via ion) → the Bing imagery metadata.
 */
async function loadCheck(endpoint) {
  if (!endpoint) return { ok: false, detail: 'no endpoint' };
  try {
    if (endpoint.url && endpoint.accessToken) {
      const base = endpoint.url.endsWith('/') ? endpoint.url : `${endpoint.url}/`;
      const res = await fetch(`${base}layer.json`, { headers: { Authorization: `Bearer ${endpoint.accessToken}` }, cache: 'no-store' });
      return { ok: res.ok, detail: res.ok ? 'terrain layer.json loaded' : `terrain layer.json HTTP ${res.status}` };
    }
    const o = endpoint.options || {};
    if (endpoint.externalType === 'BING' && o.url && o.key) {
      const style = o.mapStyle || 'Aerial';
      const res = await fetch(`${o.url.replace(/\/$/, '')}/REST/v1/Imagery/Metadata/${style}?incl=ImageryProviders&key=${encodeURIComponent(o.key)}&uriScheme=https`, { cache: 'no-store' });
      return { ok: res.ok, detail: res.ok ? 'imagery metadata loaded' : `imagery metadata HTTP ${res.status}` };
    }
    if (endpoint.externalType) {
      // Not loaded here, so not counted as verified: the globe keeps the Sentinel-2 fallback.
      return { ok: false, detail: `${endpoint.externalType} endpoint issued but not load-checked by AEGIS` };
    }
    return { ok: false, detail: 'unrecognised endpoint format' };
  } catch {
    return { ok: false, detail: 'streaming endpoint not reachable' };
  }
}

export function verifyIon({ force = false } = {}) {
  if (!HAS_ION) {
    return Promise.resolve({
      state: 'not-configured',
      terrain: false,
      imagery: false,
      detail: 'VITE_CESIUM_ION_ACCESS_TOKEN is not set for this build',
    });
  }
  if (pending && !force) return pending;
  const started = performance.now();
  pending = Promise.all([assetEndpoint(1), assetEndpoint(2)])
    .then(([terrain, imagery]) => {
      const ms = Math.round(performance.now() - started);
      if ([terrain.status, imagery.status].some((s) => s === 401 || s === 403) && !terrain.ok && !imagery.ok) {
        return {
          state: 'invalid',
          terrain: false,
          imagery: false,
          detail: `Cesium ion rejected the token (HTTP ${terrain.status}${terrain.message ? `: ${terrain.message}` : ''})`,
        };
      }
      if (!terrain.ok && !imagery.ok) {
        return { state: 'offline', terrain: false, imagery: false, detail: `Cesium ion returned HTTP ${terrain.status} / ${imagery.status}` };
      }
      return Promise.all([terrain.ok ? loadCheck(terrain.endpoint) : null, imagery.ok ? loadCheck(imagery.endpoint) : null]).then(([tl, il]) => {
        const terrainOk = terrain.ok && tl.ok;
        const imageryOk = imagery.ok && il.ok;
        const parts = [
          `World Terrain: ${terrain.ok ? tl.detail : `not available to this token (HTTP ${terrain.status})`}`,
          `Bing imagery: ${imagery.ok ? il.detail : `not available to this token (HTTP ${imagery.status})`}`,
        ];
        return {
          state: terrainOk || imageryOk ? 'online' : 'offline',
          terrain: terrainOk,
          imagery: imageryOk,
          detail: `Token accepted in ${ms} ms · ${parts.join(' · ')}`,
        };
      });
    })
    .catch(() => ({ state: 'offline', terrain: false, imagery: false, detail: 'Cesium ion API not reachable' }));
  return pending;
}
