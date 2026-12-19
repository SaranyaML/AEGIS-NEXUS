/**
 * Globe configuration. The Cesium ion token is a public, browser-side token
 * (restrict it to your domains in the Cesium ion dashboard). It is optional:
 * without it the globe uses OpenStreetMap imagery and a smooth ellipsoid (no 3D terrain).
 */
export const CESIUM_ION_TOKEN = (import.meta.env.VITE_CESIUM_ION_TOKEN || '').trim();
export const HAS_ION = CESIUM_ION_TOKEN.length > 0;

export const IMAGERY_OPTIONS = [
  { id: 'satellite', label: 'Satellite', requiresIon: true, credit: 'Bing Maps via Cesium ion' },
  { id: 'osm', label: 'OpenStreetMap', requiresIon: false, credit: '© OpenStreetMap contributors' },
];

export const DEFAULT_IMAGERY = HAS_ION ? 'satellite' : 'osm';

/** Opening view: the whole Earth, centred on India. */
export const HOME_VIEW = { lon: 79.5, lat: 21, height: 16_000_000 };
