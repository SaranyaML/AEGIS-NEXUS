import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown } from 'lucide-react';
import WordReveal from '../alpha/WordReveal.jsx';
import JarvisOrb from '../jarvis/JarvisOrb.jsx';
import { useIntelligence } from '../../context/IntelligenceContext.jsx';
import { useJarvis } from '../../context/JarvisContext.jsx';
import { usePreferences } from '../../context/PreferencesContext.jsx';
import { useIntro } from '../../context/IntroContext.jsx';
import { RISK_LEVELS } from '../../config/risk.js';
import { buildOutlook } from '../../utils/outlook.js';
import { fmtTemp, fmtVis, shortDay } from '../../utils/weather.js';

const GlobeViewer = lazy(() => import('../globe/GlobeViewer.jsx'));

/* ---- Alpha Project scroll-story numbers (config.ts in the spec) ---- */
const SCROLL_SMOOTHING = 0.09; // per 60 fps frame
const TIMING = {
  hero: { exit: [0.16, 0.28] },
  mid: { enter: [0.38, 0.46], exit: [0.58, 0.68] },
  cards: { enter: [0.76, 0.84] },
  final: { enter: [0.82, 0.9] },
};
const ENTER_RISE = 24;
const EXIT_LIFT = -16;

/* ---- The journey: orbit → India → Andhra Pradesh → Guntur (real coordinates) ---- */
const WAYPOINTS = [
  { at: 0.0, lon: 80.0, lat: 17.0, height: 17_000_000, heading: 0, pitch: -90, name: 'Orbit' },
  { at: 0.3, lon: 79.2, lat: 21.8, height: 4_300_000, heading: 0, pitch: -90, name: 'India' },
  { at: 0.58, lon: 80.2, lat: 16.1, height: 900_000, heading: 0, pitch: -80, name: 'Andhra Pradesh' },
  { at: 0.86, lon: 80.42, lat: 15.72, height: 42_000, heading: 4, pitch: -36, name: 'Guntur' },
  { at: 1.0, lon: 80.42, lat: 15.72, height: 42_000, heading: 4, pitch: -36, name: 'Guntur' },
];

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (t) => t * t * (3 - 2 * t);
const invLerp = (a, b, v) => clamp((v - a) / (b - a || 1));

function poseAt(p) {
  let i = 0;
  while (i < WAYPOINTS.length - 2 && p > WAYPOINTS[i + 1].at) i++;
  const a = WAYPOINTS[i];
  const b = WAYPOINTS[i + 1];
  const t = smoothstep(invLerp(a.at, b.at, p));
  return {
    lon: lerp(a.lon, b.lon, t),
    lat: lerp(a.lat, b.lat, t),
    height: Math.exp(lerp(Math.log(a.height), Math.log(b.height), t)), // log space: constant-feeling zoom
    heading: lerp(a.heading, b.heading, t),
    pitch: lerp(a.pitch, b.pitch, t),
    name: t < 0.5 ? a.name : b.name,
  };
}

function stateStyle(progress, { enter, exit }) {
  let opacity = 1;
  let y = 0;
  if (enter && progress < enter[1]) {
    const t = smoothstep(invLerp(enter[0], enter[1], progress));
    opacity = t;
    y = lerp(ENTER_RISE, 0, t);
  } else if (exit && progress > exit[0]) {
    const t = smoothstep(invLerp(exit[0], exit[1], progress));
    opacity = 1 - t;
    y = lerp(0, EXIT_LIFT, t);
  }
  return { opacity, y, visible: opacity > 0.002 };
}

/**
 * Command Centre opening — the Alpha Project's pinned, scroll-scrubbed journey, adapted:
 * instead of an ice cave, scrolling flies the real CesiumJS Earth (Sentinel-2 imagery, real
 * terrain) from orbit down to Guntur. Three copy blocks and two glass cards follow the spec's
 * timing; the cards and final block carry live data from the watchlist.
 */
export default function EarthStory() {
  const { items } = useIntelligence();
  const { send, setOpen } = useJarvis();
  const { reduceMotion } = usePreferences();
  const { started } = useIntro();
  const [command, setCommand] = useState('');
  const [globeReady, setGlobeReady] = useState(false);

  const mainRef = useRef(null);
  const stageRef = useRef(null);
  const globeRef = useRef(null);
  const probeRef = useRef(null);
  const blocks = { hero: useRef(null), mid: useRef(null), final: useRef(null), cards: useRef(null) };
  const hudRef = useRef(null);
  const hintRef = useRef(null);

  const outlook = useMemo(() => buildOutlook(items), [items]);
  const live = items.filter((i) => i.result?.ok);
  const guntur = live.find((i) => /guntur/i.test(i.name)) || live[0];
  const worst = outlook.worst;

  const markers = useMemo(() => {
    const css = getComputedStyle(document.documentElement);
    return live.map((i) => {
      const level = RISK_LEVELS.find((l) => l.id === i.result.assessment.level.id);
      return {
        id: i.id,
        lat: i.result.lat,
        lon: i.result.lon,
        label: i.name,
        color: css.getPropertyValue(level.color.replace(/var\((.*)\)/, '$1')).trim() || '#6CA6D9',
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  /* ---- The scroll story: one requestAnimationFrame loop (Alpha M4) ---- */
  useEffect(() => {
    let alive = true;
    let raf = 0;
    let target = 0;
    let progress = 0;
    let last = performance.now();
    let unit = 1;
    let lastPoseKey = '';

    const measure = () => {
      const main = mainRef.current;
      if (!main) return;
      const r = main.getBoundingClientRect();
      const stageH = stageRef.current?.offsetHeight || innerHeight;
      target = clamp(-r.top / Math.max(1, main.offsetHeight - stageH));
      unit = (probeRef.current?.getBoundingClientRect().width || 100) / 100;
    };
    measure();
    window.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);

    const apply = (el, s) => {
      if (!el) return;
      el.style.opacity = String(s.opacity);
      el.style.transform = `translate3d(0, ${s.y * unit}px, 0)`;
      el.style.visibility = s.visible ? 'visible' : 'hidden';
    };
    const wordReveal = (el, enter) => {
      if (!el) return;
      const local = invLerp(enter[0], enter[1], progress);
      const words = el.querySelectorAll('[data-word]');
      const n = words.length || 1;
      words.forEach((w, i) => w.style.setProperty('--reveal', String(clamp((local - (i / n) * 0.58) / 0.34))));
      el.querySelector('[data-detail]')?.style.setProperty('--detail', String(clamp((local - 0.62) / 0.38)));
    };

    const loop = (now) => {
      if (!alive) return;
      const dt = Math.min(100, Math.max(0, now - last));
      last = now;
      const k = reduceMotion ? 1 : 1 - (1 - SCROLL_SMOOTHING) ** (dt / 16.67);
      progress = lerp(progress, target, k);
      if (Math.abs(progress - target) < 0.0001) progress = target;

      apply(blocks.hero.current, stateStyle(progress, TIMING.hero));
      apply(blocks.mid.current, stateStyle(progress, TIMING.mid));
      apply(blocks.cards.current, stateStyle(progress, TIMING.cards));
      apply(blocks.final.current, stateStyle(progress, TIMING.final));
      wordReveal(blocks.mid.current, TIMING.mid.enter);
      wordReveal(blocks.final.current, TIMING.final.enter);
      if (hintRef.current) hintRef.current.style.opacity = String(clamp(1 - progress / 0.08));

      const pose = poseAt(progress);
      const key = `${pose.lon.toFixed(5)}|${pose.lat.toFixed(5)}|${Math.round(pose.height)}|${pose.pitch.toFixed(2)}`;
      if (key !== lastPoseKey && globeRef.current?.setPose) {
        globeRef.current.setPose(pose);
        lastPoseKey = key;
        if (hudRef.current) {
          const km = pose.height / 1000;
          hudRef.current.querySelector('[data-hud="alt"]').textContent =
            km >= 100 ? `${Math.round(km).toLocaleString()} km` : `${km.toFixed(1)} km`;
          hudRef.current.querySelector('[data-hud="pos"]').textContent =
            `${pose.lat.toFixed(2)}° N · ${pose.lon.toFixed(2)}° E`;
          hudRef.current.querySelector('[data-hud="stage"]').textContent = pose.name;
          hudRef.current.style.setProperty('--story', String(progress));
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduceMotion, globeReady]);

  const ask = (text) => {
    const t = (text ?? command).trim();
    if (!t) return;
    setOpen(true);
    send(t);
    setCommand('');
  };

  return (
    <section className="story" ref={mainRef} aria-label="AEGIS NEXUS — from orbit to Guntur">
      <div className="story-stage" ref={stageRef}>
        <div className="story-unit-probe" ref={probeRef} aria-hidden="true" />
        <div className="story-globe" aria-hidden="true">
          <Suspense fallback={<div className="story-globe-loading" />}>
            <GlobeViewer
              ref={globeRef}
              interactive={false}
              lighting={false}
              nightLights={false}
              reduceMotion={reduceMotion}
              markers={markers}
              homeHeight={17_000_000}
              onReady={() => setGlobeReady(true)}
            />
          </Suspense>
        </div>
        <div className="story-shade" aria-hidden="true" />

        {/* HUD: where the camera is on the journey */}
        <div className="story-hud" ref={hudRef} aria-hidden="true">
          <span className="hud-label">Descent</span>
          <span className="story-hud-stage" data-hud="stage">Orbit</span>
          <span className="story-hud-row mono">
            ALT <b data-hud="alt">17,000 km</b>
          </span>
          <span className="story-hud-row mono" data-hud="pos">
            17.00° N · 80.00° E
          </span>
          <span className="story-hud-track">
            <span className="story-hud-fill" />
          </span>
        </div>

        <div className="story-content">
          {/* Glass cards (final screen) — live data */}
          <div className="story-cards" ref={blocks.cards}>
            <article className="alpha-card alpha-card-left">
              <h3>{guntur ? `${guntur.name}, right now` : 'Live conditions'}</h3>
              <p>
                {guntur
                  ? `${fmtTemp(guntur.result.assessment.current.temperature)} · ${guntur.result.assessment.current.description.toLowerCase()} · visibility ${fmtVis(
                      guntur.result.assessment.current.visibility
                    )}. Winter risk ${guntur.result.assessment.level.label} (${guntur.result.assessment.score}/100).`
                  : 'Add places to your watchlist to see live conditions from Open-Meteo.'}
              </p>
            </article>
            <article className="alpha-card alpha-card-right">
              <h3>The week ahead</h3>
              <p>
                {worst && worst.peak.score >= 0
                  ? `${worst.name} peaks at ${worst.peak.score} (${outlook.levelOf(worst.peak.score).label}) on ${shortDay(worst.peak.date)}. ${
                      outlook.topFactor?.points > 0 ? `${outlook.topFactor.label} drives the week.` : 'No factor meets a threshold.'
                    }`
                  : 'Your 7-day outlook appears once the watchlist has been assessed.'}
              </p>
            </article>
          </div>

          {/* Hero block — revealed by the intro (M3) */}
          <div className="alpha-copy alpha-copy-hero" ref={blocks.hero}>
            <WordReveal as="h1" line1="See winter coming." line2="Act before it arrives." mode="intro" delay={started ? 0.8 : 0.8} />
            <div className={`alpha-copy-detail alpha-detail ${started ? '' : ''}`} style={{ '--detail-delay': '1.65s' }}>
              <p>
                AEGIS NEXUS turns live forecasts, real terrain and satellite imagery into explained winter-risk intelligence —
                for every place you care about.
              </p>
              <Link to="/earth?layer=risk" className="alpha-cta" data-cursor-label="Enter">
                Enter 3D Earth <ArrowRight size={18} aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Mid block — scroll reveal */}
          <div className="alpha-copy alpha-copy-mid" ref={blocks.mid}>
            <WordReveal as="h2" line1="From orbit" line2="to your street." mode="scroll" />
            <div className="alpha-copy-detail" data-detail>
              <p>Fog, cold, rain, snow and wind — scored 0–100 for every place you watch, and every point explained.</p>
            </div>
          </div>

          {/* Final block — scroll reveal + JARVIS */}
          <div className="alpha-copy alpha-copy-final" ref={blocks.final}>
            <WordReveal as="h2" line1="Built around" line2="what matters." mode="scroll" />
            <div className="alpha-copy-detail" data-detail>
              <form
                className="alpha-ask"
                onSubmit={(e) => {
                  e.preventDefault();
                  ask();
                }}
              >
                <JarvisOrb status="idle" size={30} showLabel={false} />
                <label htmlFor="story-ask" className="sr-only">
                  Ask NEXUS JARVIS
                </label>
                <input
                  id="story-ask"
                  placeholder="Ask JARVIS — “Analyse Guntur”"
                  value={command}
                  maxLength={500}
                  onChange={(e) => setCommand(e.target.value)}
                  autoComplete="off"
                />
                <button type="submit" className="alpha-ask-go" aria-label="Run command" disabled={!command.trim()} data-cursor-label="Run">
                  <ArrowRight size={18} />
                </button>
              </form>
              <div className="alpha-ask-chips">
                {['Show the geographical risk map', 'Plan a Christmas trip from Guntur to Hyderabad'].map((c) => (
                  <button key={c} type="button" className="hud-chip" onClick={() => ask(c)}>
                    {c}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="story-hint" ref={hintRef} aria-hidden="true">
          <span className="mono">Scroll to descend</span>
          <ChevronDown size={16} />
        </div>
        <p className="story-credit">Sentinel-2 cloudless 2024 (EOX) · terrain: AWS Open Data · satellite composite, not live imagery</p>
      </div>
    </section>
  );
}
