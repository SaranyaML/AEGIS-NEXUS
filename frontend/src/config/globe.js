/**
 * 3D Earth configuration: imagery sources, terrain and layer defaults.
 *
 * Every source here is REAL imagery. None is live video: satellite basemaps are
 * cloud-free composites from a stated year, and labels in the UI say so.
 *
 * The Cesium ion token (VITE_CESIUM_ION_ACCESS_TOKEN) is a public browser token — restrict it to
 * your domains in the Cesium ion dashboard. It is optional: without it the globe still shows
 * real satellite imagery (Sentinel-2 / NASA) and real terrain (Terrain Tiles, AWS Open Data).
 */
// VITE_CESIUM_ION_ACCESS_TOKEN (preferred); VITE_CESIUM_ION_TOKEN is still accepted from earlier setups.
export const CESIUM_ION_TOKEN = (import.meta.env.VITE_CESIUM_ION_ACCESS_TOKEN || import.meta.env.VITE_CESIUM_ION_TOKEN || '').trim();
export const HAS_ION = CESIUM_ION_TOKEN.length > 0;

export const BASE_LAYERS = [
  {
    id: 'sentinel',
    label: 'Satellite — Sentinel-2',
    requiresIon: false,
    url: 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg',
    maximumLevel: 15,
    credit: 'Sentinel-2 cloudless 2024 by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2024)',
    note: 'Cloud-free satellite mosaic (2024), ~10 m resolution. Not live imagery.',
    dark: true,
  },
  {
    id: 'ion',
    label: 'Satellite — Cesium ion (Bing)',
    requiresIon: true,
    credit: 'Bing Maps aerial imagery via Cesium ion',
    note: 'High-resolution aerial/satellite imagery with labels. Not live imagery.',
    dark: true,
  },
  {
    id: 'bluemarble',
    label: 'Satellite — NASA Blue Marble',
    requiresIon: false,
    url: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_NextGeneration/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg',
    maximumLevel: 8,
    credit: 'NASA Blue Marble: Next Generation (NASA Earth Observatory / GIBS)',
    note: 'Natural-colour global composite (~500 m). Best for the whole-Earth view.',
    dark: true,
  },
  {
    id: 'osm',
    label: 'Street map — OpenStreetMap',
    requiresIon: false,
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    maximumLevel: 19,
    credit: '© OpenStreetMap contributors',
    note: 'Street map with roads and place names.',
    dark: false,
  },
];

export const NIGHT_LIGHTS = {
  url: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png',
  maximumLevel: 8,
  credit: 'NASA Black Marble 2016 (VIIRS night lights, NASA GIBS)',
};

export const RADAR = {
  metadataUrl: 'https://api.rainviewer.com/public/weather-maps.json',
  maximumLevel: 7,
  credit: 'Precipitation radar: RainViewer',
};

export const DEFAULT_LAYERS = {
  base: 'sentinel',
  terrain: true, // Cesium World Terrain with a token, otherwise open Terrain Tiles (AWS Open Data)
  relief: true, // hillshade computed from terrain normals
  lighting: true, // real-time sun position: day/night terminator
  nightLights: true,
  boundaries: true,
  risk: false,
  temperature: false,
  radar: false,
  spin: false,
};

export const getBaseLayer = (id) => BASE_LAYERS.find((b) => b.id === id) || BASE_LAYERS[0];

/** Opening view: the whole Earth, centred on India. */
export const HOME_VIEW = { lon: 79.5, lat: 21, height: 16_000_000 };
