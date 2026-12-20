/**
 * Location search using OpenStreetMap Nominatim (real geographic data, no key).
 *
 * Usage policy (https://operations.osmfoundation.org/policies/nominatim/):
 *  - max 1 request per second → enforced below
 *  - no search-as-you-type → we only search on submit
 *  - results are cached for the session
 *  - attribution "© OpenStreetMap contributors" is shown on the Earth page
 *
 * Searches go through the AEGIS backend (cached server-side) when it is configured; this direct
 * browser call is the fallback when it is not.
 */

import { api, isApiConfigured } from './api.js';

const ENDPOINT = 'https://nominatim.openstreetmap.org/search';
const MIN_INTERVAL_MS = 1100;
const cache = new Map();
let lastRequestAt = 0;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Human label for the kind of place Nominatim returned. */
function kindOf(r) {
  const t = r.addresstype || r.type;
  const map = {
    country: 'Country',
    state: 'State / Province',
    state_district: 'District',
    region: 'Region',
    province: 'Province',
    county: 'District',
    district: 'District',
    city: 'City',
    town: 'Town',
    village: 'Village',
    suburb: 'Suburb',
    municipality: 'Municipality',
    local_authority: 'Local authority',
  };
  return map[t] || (t ? t.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) : 'Place');
}

function normalise(r) {
  const [south, north, west, east] = (r.boundingbox || []).map(Number);
  const hasArea = r.geojson && /Polygon/.test(r.geojson.type);
  return {
    id: `${r.osm_type}-${r.osm_id}`,
    name: r.name || r.display_name.split(',')[0],
    fullName: r.display_name,
    kind: kindOf(r),
    lat: Number(r.lat),
    lon: Number(r.lon),
    bbox: Number.isFinite(south) ? { south, north, west, east } : null,
    boundary: hasArea ? r.geojson : null,
    source: 'OpenStreetMap (Nominatim)',
    retrievedAt: new Date().toISOString(),
  };
}

/** Backend results use snake_case; convert to the shape the UI uses. */
const fromBackend = (r) => ({
  id: r.id,
  name: r.name,
  fullName: r.full_name,
  kind: r.kind,
  lat: r.lat,
  lon: r.lon,
  bbox: r.bbox,
  boundary: r.boundary,
  source: r.source,
  retrievedAt: r.retrieved_at,
});

/**
 * Search for places. Returns up to `limit` normalised results.
 * Uses the AEGIS backend (cached, policy-compliant) when configured; otherwise calls Nominatim directly.
 * Throws an Error with a user-friendly message on failure.
 */
export async function searchPlaces(query, { limit = 5, signal } = {}) {
  const q = String(query || '').trim().slice(0, 120);
  if (!q) return [];
  const key = `${q.toLowerCase()}|${limit}`;
  if (cache.has(key)) return cache.get(key);

  if (isApiConfigured()) {
    const data = await api.geocode(q, { signal });
    const results = data.results.map(fromBackend);
    cache.set(key, results);
    return results;
  }

  const wait = lastRequestAt + MIN_INTERVAL_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastRequestAt = Date.now();

  const params = new URLSearchParams({
    q,
    format: 'jsonv2',
    limit: String(limit),
    polygon_geojson: '1',
    polygon_threshold: '0.005', // simplify outlines to keep payloads small
    'accept-language': 'en',
  });

  let res;
  try {
    res = await fetch(`${ENDPOINT}?${params}`, { signal, headers: { Accept: 'application/json' } });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new Error('Location service is not reachable. Check your internet connection.');
  }
  if (res.status === 429) throw new Error('Location service is busy. Please wait a moment and try again.');
  if (!res.ok) throw new Error(`Location service error (HTTP ${res.status}).`);

  const results = (await res.json()).map(normalise);
  cache.set(key, results);
  return results;
}
