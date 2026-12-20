/**
 * Cesium ion authentication check — a real request to the Cesium ion REST API with the configured token.
 *
 * Asks ion for the streaming endpoints of asset 1 (Cesium World Terrain) and asset 2 (Bing Maps Aerial,
 * the default ion imagery). Both are in every ion account by default. The result is cached for the page
 * session, so the 3D Earth and the System Monitor share one check.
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
  if (!res.ok) {
    try {
      message = (await res.json()).message || '';
    } catch {
      /* not JSON */
    }
  }
  return { status: res.status, ok: res.ok, message };
}

export function verifyIon({ force = false } = {}) {
  if (!HAS_ION) {
    return Promise.resolve({
      state: 'not-configured',
      terrain: false,
      imagery: false,
      detail: 'No VITE_CESIUM_ION_ACCESS_TOKEN in frontend/.env.local',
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
      const missing = [!terrain.ok && `World Terrain (HTTP ${terrain.status})`, !imagery.ok && `Bing imagery (HTTP ${imagery.status})`].filter(Boolean);
      return {
        state: 'online',
        terrain: terrain.ok,
        imagery: imagery.ok,
        detail: `Token accepted in ${ms} ms${missing.length ? ` · not available to this token: ${missing.join(', ')}` : ''}`,
      };
    })
    .catch(() => ({ state: 'offline', terrain: false, imagery: false, detail: 'Cesium ion API not reachable' }));
  return pending;
}
