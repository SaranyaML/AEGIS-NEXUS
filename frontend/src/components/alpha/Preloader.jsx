import { useEffect, useRef, useState } from 'react';
import { BurnRenderer } from './burnRenderer.js';

// Alpha Project motion numbers (M1/M2)
const MIN_LOADER_MS = 1500;
const LOADER_TIMEOUT_MS = 8000;
const BURN_MS = 1150;
const INTRO_AT_MS = 760;
const SEEN_KEY = 'aegis.introSeen';

const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * Frost preloader (adapted from Alpha Project M1/M2): a Frost Blue WebGL screen with a large
 * counter bottom-left and a thin progress line. It counts for at least 1.5 s, waits at 99 until the
 * fonts and the first backend check are in (8 s timeout), then melts away from the centre with a
 * white rim. Shown once per browser session.
 *
 * onPhase(phase): "loading" | "burning" | "ready" | "done"
 */
export default function Preloader({ reduceMotion, backendChecked, onPhase }) {
  const [seen] = useState(() => {
    try {
      return sessionStorage.getItem(SEEN_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [phase, setPhase] = useState(seen ? 'done' : 'loading');
  const hostRef = useRef(null);
  const numberRef = useRef(null);
  const barRef = useRef(null);
  const backendRef = useRef(backendChecked);
  backendRef.current = backendChecked;
  const onPhaseRef = useRef(onPhase);
  onPhaseRef.current = onPhase;

  useEffect(() => {
    if (seen) {
      onPhaseRef.current?.('done');
      return undefined;
    }
    let alive = true;
    let raf = 0;
    const timers = [];
    const go = (p) => {
      if (!alive) return;
      setPhase(p);
      onPhaseRef.current?.(p);
    };

    // Canvas is created inside the effect (StrictMode-safe), as the spec requires.
    const canvas = document.createElement('canvas');
    canvas.className = 'pre-burn-canvas';
    hostRef.current.appendChild(canvas);
    const burn = new BurnRenderer(canvas);
    burn.draw(0);
    const onResize = () => burn.draw(0);
    window.addEventListener('resize', onResize);

    // Readiness: the three typefaces + first backend health result (or timeout).
    let fontsReady = false;
    Promise.allSettled([
      document.fonts.load('700 1em "Space Grotesk"'),
      document.fonts.load('400 1em "Inter"'),
      document.fonts.load('500 1em "IBM Plex Mono"'),
    ]).then(() => {
      fontsReady = true;
    });

    const start = performance.now();
    const tick = (now) => {
      if (!alive) return;
      const elapsed = Math.max(0, now - start);
      const ready = (fontsReady && backendRef.current) || elapsed > LOADER_TIMEOUT_MS;
      const value = Math.floor(Math.min(elapsed / MIN_LOADER_MS, 1, ready ? 1 : 0.99) * 100);
      if (numberRef.current) numberRef.current.textContent = String(value);
      if (barRef.current) barRef.current.style.transform = `scaleX(${value / 100})`;
      if (elapsed >= MIN_LOADER_MS && ready) {
        startBurn();
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    const startBurn = () => {
      window.removeEventListener('resize', onResize);
      try {
        sessionStorage.setItem(SEEN_KEY, '1');
      } catch {
        /* private mode */
      }
      if (reduceMotion || !burn.ok) {
        go('ready');
        timers.push(setTimeout(() => go('done'), 200));
        return;
      }
      go('burning');
      timers.push(setTimeout(() => go('ready'), INTRO_AT_MS));
      const burnStart = performance.now();
      const step = (now) => {
        if (!alive) return;
        const t = Math.min(Math.max(0, now - burnStart) / BURN_MS, 1);
        burn.draw(easeInOutCubic(t));
        if (t < 1) raf = requestAnimationFrame(step);
        else go('done');
      };
      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      timers.forEach(clearTimeout);
      window.removeEventListener('resize', onResize);
      burn.dispose();
      canvas.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (seen) return null;

  return (
    <div className={`preloader phase-${phase} ${reduceMotion ? 'is-reduced' : ''}`} aria-hidden={phase === 'done'}>
      <div className="pre-burn" ref={hostRef} />
      <div className="pre-ui">
        <p className="pre-brand mono">AEGIS NEXUS <span>// winter intelligence</span></p>
        <p className="pre-counter" role="status" aria-label="Loading">
          <span ref={numberRef}>0</span>%
        </p>
        <div className="pre-track" aria-hidden="true">
          <span ref={barRef} className="pre-bar" />
        </div>
      </div>
    </div>
  );
}
