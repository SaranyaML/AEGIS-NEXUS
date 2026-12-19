/**
 * Ground elevation from the Copernicus GLO-90 digital elevation model (~90 m), served by Open-Meteo.
 * Uses the AEGIS backend when configured, otherwise calls Open-Meteo directly.
 */
import { api, isApiConfigured } from './api.js';

const ENDPOINT = 'https://api.open-meteo.com/v1/elevation';
const cache = new Map();

export const ELEVATION_SOURCE = 'Copernicus DEM GLO-90 via Open-Meteo';

/** Returns elevation in metres, or null if unavailable. Never invents a value. */
export async function getElevation(lat, lon, { signal } = {}) {
  const key = `${lat.toFixed(4)},${lon.toFixed(4)}`;
  if (cache.has(key)) return cache.get(key);
  try {
    let value;
    if (isApiConfigured()) {
      value = (await api.elevation(lat, lon, { signal })).elevation_m;
    } else {
      const res = await fetch(`${ENDPOINT}?latitude=${lat.toFixed(5)}&longitude=${lon.toFixed(5)}`, { signal });
      if (!res.ok) return null;
      const body = await res.json();
      value = Array.isArray(body.elevation) ? body.elevation[0] : null;
    }
    const result = Number.isFinite(value) ? value : null;
    cache.set(key, result);
    return result;
  } catch (err) {
    if (err.name === 'AbortError' || signal?.aborted) throw err;
    return null;
  }
}
