/**
 * Shared frame cache for the global ice-cave background (Alpha Project assets).
 *
 * A frame = colour JPEG (1920×1080) + depth map WebP (960×540), loaded together with
 * crossOrigin="anonymous" (they become WebGL textures). This module is a singleton: frames are
 * loaded once per page load, kept for the life of the page, and shared by every route — navigation
 * never re-downloads them. The CDN sends `immutable` cache headers, so reloads hit the HTTP cache.
 */
export const FRAME_COUNT = 120;
const BASE = 'https://assets.uberdesigner.ai/alpha-project';
const pad = (n) => String(n).padStart(3, '0');
export const frameUrl = (i) => `${BASE}/cave-${pad(i)}.jpg`;
export const depthUrl = (i) => `${BASE}/depth-${pad(i)}.webp`;

const frames = Array.from({ length: FRAME_COUNT }, () => ({ state: 'idle', color: null, depth: null, promise: null }));
const queue = []; // pending indices, highest priority first
let active = 0;
const MAX_PARALLEL = 4;
const listeners = new Set();

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`failed: ${src}`));
    img.src = src;
  });

function start(i) {
  const f = frames[i];
  f.state = 'loading';
  active += 1;
  f.promise = Promise.all([loadImage(frameUrl(i)), loadImage(depthUrl(i))])
    .then(([color, depth]) => {
      f.color = color;
      f.depth = depth;
      f.state = 'ready';
      listeners.forEach((fn) => fn(i));
      return f;
    })
    .catch((err) => {
      f.state = 'failed'; // logged once, never retried — a neighbour stands in
      console.warn('[ice-cave]', err.message);
      return f;
    })
    .finally(() => {
      active -= 1;
      pump();
    });
  return f.promise;
}

function pump() {
  while (active < MAX_PARALLEL && queue.length) {
    const i = queue.shift();
    if (frames[i].state === 'idle') start(i);
  }
}

/** Request a frame. urgent=true jumps the queue and starts immediately. Returns a promise. */
export function request(i, urgent = false) {
  const idx = Math.max(0, Math.min(FRAME_COUNT - 1, Math.round(i)));
  const f = frames[idx];
  if (f.state !== 'idle') return f.promise || Promise.resolve(f);
  if (urgent) return start(idx);
  if (!queue.includes(idx)) queue.push(idx);
  pump();
  return new Promise((resolve) => {
    const check = () => (frames[idx].promise ? frames[idx].promise.then(resolve) : setTimeout(check, 50));
    check();
  });
}

/** Queue a list of frames in order (lower priority than urgent requests). */
export function prefetch(indices) {
  indices.forEach((i) => {
    const idx = Math.max(0, Math.min(FRAME_COUNT - 1, Math.round(i)));
    if (frames[idx].state === 'idle' && !queue.includes(idx)) queue.push(idx);
  });
  pump();
}

export const isReady = (i) => frames[i]?.state === 'ready';
export const getFrame = (i) => frames[i];

/** The nearest loaded frame to i (searches i, i−1, i+1, i−2, … as in the Alpha spec). */
export function nearestReady(i) {
  const idx = Math.round(i);
  for (let d = 0; d < FRAME_COUNT; d++) {
    if (isReady(idx - d)) return idx - d;
    if (isReady(idx + d)) return idx + d;
  }
  return -1;
}

export function onFrameReady(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export const loadedCount = () => frames.filter((f) => f.state === 'ready').length;
