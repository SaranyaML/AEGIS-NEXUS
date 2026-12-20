import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { CaveRenderer } from './caveRenderer.js';
import {
  FRAME_COUNT,
  frameUrl,
  getFrame,
  isReady,
  onFrameReady,
  prefetch,
  request,
} from './caveSequence.js';

/**
 * IceCaveBackground — the global AEGIS NEXUS backdrop: the Alpha Project frozen-blue ice cave
 * (original 120-frame sequence + matching depth maps), drawn by ONE WebGL renderer that is mounted
 * once in the app shell and lives across every route.
 *
 * - Each route has a "station" along the cave; navigating glides the camera through the frames
 *   between stations (cross-fading neighbouring frames), so the cave never reloads or disappears.
 * - Depth-map parallax follows the pointer, heavily damped so it stays subtle while reading.
 * - Renders only while something moves (glide, parallax settling); idle = zero GPU work.
 * - Reduced motion: no glide, no parallax — the station frame is shown still.
 * - No WebGL / context lost / frame failure: a static original cave frame (CSS image) stands in.
 * - Phones, coarse pointers and Save-Data load only the 12 station frames (≈2.4 MB);
 *   desktops add every 4th frame in idle time for the glide (≈6 MB total, HTTP-cached, immutable).
 */

// Route → frame along the cave (order follows the sidebar).
const STATIONS = [
  ['/', 0],
  ['/earth', 10],
  ['/jarvis', 21],
  ['/predictive', 32],
  ['/geospatial', 43],
  ['/risk', 54],
  ['/resources', 65],
  ['/alerts', 76],
  ['/travel', 87],
  ['/christmas', 98],
  ['/system', 108],
  ['/settings', 119],
];
const stationFor = (path) => {
  if (path === '/') return 0;
  const hit = STATIONS.find(([p]) => p !== '/' && (path === p || path.startsWith(`${p}/`)));
  return hit ? hit[1] : 60;
};

const GLIDE_MS = 1400;
const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

function lightMode() {
  const nav = navigator.connection;
  return (
    window.matchMedia('(pointer: coarse)').matches ||
    window.innerWidth < 900 ||
    !!nav?.saveData
  );
}

/** Nearest loaded frame at or below / at or above position p. */
function bracket(p) {
  const lo0 = Math.floor(p);
  let lo = -1;
  let hi = -1;
  for (let i = lo0; i >= 0; i--) if (isReady(i)) { lo = i; break; }
  for (let i = Math.ceil(p); i < FRAME_COUNT; i++) if (isReady(i)) { hi = i; break; }
  if (lo < 0) lo = hi;
  if (hi < 0) hi = lo;
  return [lo, hi];
}

export default function IceCaveBackground({ reduceMotion = false }) {
  const { pathname } = useLocation();
  const hostRef = useRef(null);
  const engine = useRef(null); // mutable state shared by the render loop
  const [mode, setMode] = useState('loading'); // loading | webgl | static
  const station = stationFor(pathname);
  const [staticFrame, setStaticFrame] = useState(station);

  // ---- One-time setup: renderer, loading order, pointer, context loss ----
  useEffect(() => {
    // The canvas is created here (not in JSX): React StrictMode mounts effects twice in development,
    // and a canvas whose context was lost on the first cleanup could never give a working one again.
    const canvas = document.createElement('canvas');
    canvas.className = 'ice-cave-canvas';
    hostRef.current.appendChild(canvas);
    const light = lightMode();
    const e = {
      renderer: null,
      pos: stationFor(window.location.pathname),
      glide: null, // {from, to, start}
      pointer: [0, 0],
      target: [0, 0],
      raf: 0,
      parallax: !light,
      reduce: false,
      drawn: false,
    };
    engine.current = e;

    let renderer = null;
    try {
      renderer = new CaveRenderer(canvas, { maxDpr: light ? 1 : 1.5 });
    } catch {
      renderer = null;
    }
    if (!renderer?.ok) {
      setMode('static');
    } else {
      e.renderer = renderer;
    }

    const frame = (now) => {
      e.raf = 0;
      let moving = false;
      if (e.glide) {
        const t = Math.min(1, (now - e.glide.start) / GLIDE_MS);
        e.pos = e.glide.from + (e.glide.to - e.glide.from) * easeInOutCubic(t);
        if (t >= 1) e.glide = null;
        else moving = true;
      }
      // Damped pointer parallax (frame-rate independent).
      const k = 0.06;
      e.pointer[0] += (e.target[0] - e.pointer[0]) * k;
      e.pointer[1] += (e.target[1] - e.pointer[1]) * k;
      if (Math.abs(e.target[0] - e.pointer[0]) + Math.abs(e.target[1] - e.pointer[1]) > 0.002) moving = true;

      const r = e.renderer;
      if (r?.ok) {
        const [lo, hi] = bracket(e.pos);
        if (lo >= 0) {
          r.setSlot(0, { index: lo, ...pick(lo) });
          r.setSlot(1, { index: hi, ...pick(hi) });
          const mix = hi === lo ? 0 : Math.min(1, Math.max(0, (e.pos - lo) / (hi - lo)));
          r.draw({ mix, pointer: e.reduce ? [0, 0] : e.pointer, zoom: 1.04 });
          if (!e.drawn) {
            e.drawn = true;
            setMode('webgl');
          }
        }
      }
      if (moving) e.raf = requestAnimationFrame(frame);
    };
    const pick = (i) => {
      const f = getFrame(i);
      return { color: f.color, depth: f.depth };
    };
    e.kick = () => {
      if (!e.raf && !document.hidden) e.raf = requestAnimationFrame(frame);
    };

    // Loading order: current station (urgent), the other stations, then (desktop) every 4th frame.
    const first = Math.round(e.pos);
    request(first, true).then(() => {
      if (!isReady(first)) setMode((m) => (m === 'webgl' ? m : 'static'));
    });
    const stations = STATIONS.map(([, f]) => f).filter((f) => f !== first);
    prefetch(stations);
    let idleId = 0;
    if (!light) {
      const rest = [];
      for (let i = 0; i < FRAME_COUNT; i += 4) rest.push(i);
      const schedule = window.requestIdleCallback || ((fn) => setTimeout(fn, 1500));
      idleId = schedule(() => prefetch(rest));
    }
    const offReady = onFrameReady(() => e.kick());

    const onMove = (ev) => {
      if (!e.parallax || e.reduce) return;
      e.target = [(ev.clientX / window.innerWidth) * 2 - 1, -((ev.clientY / window.innerHeight) * 2 - 1)];
      e.kick();
    };
    const onLeave = () => {
      e.target = [0, 0];
      e.kick();
    };
    const onResize = () => e.kick();
    const onVisible = () => e.kick();
    const onLost = (ev) => {
      ev.preventDefault();
      cancelAnimationFrame(e.raf);
      e.raf = 0;
      setMode('static');
    };
    const onRestored = () => {
      e.renderer?.init();
      e.drawn = false;
      e.kick();
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisible);
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);

    return () => {
      cancelAnimationFrame(e.raf);
      if (window.cancelIdleCallback && idleId) window.cancelIdleCallback(idleId);
      offReady();
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisible);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      e.renderer?.dispose();
      canvas.remove();
      engine.current = null;
    };
  }, []);

  // ---- Reduced motion ----
  useEffect(() => {
    const e = engine.current;
    if (!e) return;
    e.reduce = reduceMotion;
    if (reduceMotion) {
      e.target = [0, 0];
      e.pointer = [0, 0];
    }
    e.kick?.();
  }, [reduceMotion]);

  // ---- Route change: glide to the new station ----
  useEffect(() => {
    const e = engine.current;
    setStaticFrame(station);
    if (!e) return;
    request(station, true);
    if (Math.abs(e.pos - station) < 0.01) return;
    if (reduceMotion) {
      e.glide = null;
      e.pos = station;
    } else {
      e.glide = { from: e.pos, to: station, start: performance.now() };
    }
    e.kick?.();
  }, [station, reduceMotion]);

  return (
    <div className={`ice-cave is-${mode}`} aria-hidden="true">
      {/* Original cave frame shown while WebGL starts, and as the fallback when it can't be used. */}
      <div
        className="ice-cave-static"
        style={mode !== 'webgl' ? { backgroundImage: `url("${frameUrl(staticFrame)}")` } : undefined}
      />
      <div ref={hostRef} className="ice-cave-host" />
      <div className="ice-cave-veil" />
    </div>
  );
}
