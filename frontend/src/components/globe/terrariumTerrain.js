/**
 * Real 3D terrain without an API key: Mapzen "Terrarium" elevation tiles on AWS Open Data
 * (https://registry.opendata.aws/terrain-tiles/), built from SRTM, GMTED2010, ETOPO1 and other
 * public elevation datasets.
 *
 * Each 256×256 PNG encodes elevation as  height = (R × 256 + G + B / 256) − 32768  metres.
 * We decode a 65×65 grid per tile into a Cesium heightmap. Oceans are clamped to 0 m so the
 * satellite imagery sits on a sea-level surface.
 */
import { Credit, CustomHeightmapTerrainProvider, UrlTemplateImageryProvider, WebMercatorTilingScheme } from 'cesium';

const URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const MAX_SOURCE_LEVEL = 14; // deeper levels re-sample their level-14 parent tile
const SIZE = 65;

export const TERRARIUM_CREDIT =
  'Terrain: Mapzen Terrain Tiles on AWS Open Data (SRTM, GMTED2010, ETOPO1 and others)';

const imageCache = new Map();

function loadPixels(z, x, y) {
  const key = `${z}/${x}/${y}`;
  if (imageCache.has(key)) return imageCache.get(key);
  const promise = new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0);
      resolve({ data: ctx.getImageData(0, 0, img.width, img.height).data, w: img.width, h: img.height });
    };
    img.onerror = () => reject(new Error(`terrain tile ${key} failed`));
    img.src = URL.replace('{z}', z).replace('{x}', x).replace('{y}', y);
  });
  imageCache.set(key, promise);
  if (imageCache.size > 600) imageCache.delete(imageCache.keys().next().value);
  promise.catch(() => imageCache.delete(key));
  return promise;
}

/**
 * Relief shading ("hillshade") from the same dataset's normal-map tiles.
 * Each pixel's RGB encodes the surface normal; we light it from the north-west at 45° —
 * the cartographic convention — and output a translucent dark/light overlay that sits on top
 * of the satellite imagery, so slopes, ridges and valleys read in 3D at any time of day.
 */
const NORMAL_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/normal/{z}/{x}/{y}.png';
const LIGHT = (() => {
  const v = [-1, 1, 1.4]; // from north-west (x east, y north, z up)
  const n = Math.hypot(...v);
  return v.map((c) => c / n);
})();

class HillshadeProvider extends UrlTemplateImageryProvider {
  requestImage(x, y, level, request) {
    const promise = super.requestImage(x, y, level, request);
    if (!promise) return promise; // throttled — Cesium retries later
    return promise.then((image) => {
      const w = image.width;
      const h = image.height;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(image, 0, 0);
      const px = ctx.getImageData(0, 0, w, h);
      const d = px.data;
      for (let i = 0; i < d.length; i += 4) {
        const nx = d[i] / 127.5 - 1;
        const ny = d[i + 1] / 127.5 - 1;
        const nz = d[i + 2] / 127.5 - 1;
        const shade = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]); // 0 = shadow, 1 = lit
        const flat = LIGHT[2]; // shade of a flat surface — no overlay there
        if (shade < flat) {
          d[i] = 4; d[i + 1] = 12; d[i + 2] = 24; // shadow (navy-black)
          d[i + 3] = Math.min(170, (flat - shade) * 330);
        } else {
          d[i] = 255; d[i + 1] = 250; d[i + 2] = 235; // sunlit slope (warm white)
          d[i + 3] = Math.min(90, (shade - flat) * 260);
        }
      }
      ctx.putImageData(px, 0, 0);
      return canvas;
    });
  }
}

export function createHillshadeProvider() {
  return new HillshadeProvider({
    url: NORMAL_URL,
    tilingScheme: new WebMercatorTilingScheme(),
    maximumLevel: 14,
    credit: new Credit('Relief shading computed from Mapzen Terrain Tiles (AWS Open Data)', false),
  });
}

export function createTerrariumTerrain() {
  return new CustomHeightmapTerrainProvider({
    width: SIZE,
    height: SIZE,
    tilingScheme: new WebMercatorTilingScheme(),
    credit: new Credit(TERRARIUM_CREDIT, true),
    callback: async (x, y, level) => {
      const srcLevel = Math.min(level, MAX_SOURCE_LEVEL);
      const scale = 2 ** (level - srcLevel); // > 1 when sampling inside a parent tile
      const sx = Math.floor(x / scale);
      const sy = Math.floor(y / scale);
      const offX = (x % scale) / scale;
      const offY = (y % scale) / scale;
      const heights = new Float32Array(SIZE * SIZE);
      try {
        const { data, w, h } = await loadPixels(srcLevel, sx, sy);
        for (let row = 0; row < SIZE; row++) {
          const py = Math.min(h - 1, Math.round((offY + row / (SIZE - 1) / scale) * (h - 1)));
          for (let col = 0; col < SIZE; col++) {
            const px = Math.min(w - 1, Math.round((offX + col / (SIZE - 1) / scale) * (w - 1)));
            const i = (py * w + px) * 4;
            const metres = data[i] * 256 + data[i + 1] + data[i + 2] / 256 - 32768;
            heights[row * SIZE + col] = metres > 0 ? metres : 0;
          }
        }
      } catch {
        // Missing tile: return a flat tile rather than a hole in the globe.
      }
      return heights;
    },
  });
}
