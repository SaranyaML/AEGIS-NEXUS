import { Suspense, lazy, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Earth } from 'lucide-react';
import StatusPill from '../ui/StatusPill.jsx';
import RiskBadge from '../ui/RiskBadge.jsx';
import JarvisOrb from '../jarvis/JarvisOrb.jsx';
import { useIntelligence } from '../../context/IntelligenceContext.jsx';
import { useJarvis } from '../../context/JarvisContext.jsx';
import { usePreferences } from '../../context/PreferencesContext.jsx';
import { useNow } from '../../hooks/useNow.js';
import { RISK_LEVELS } from '../../config/risk.js';
import { buildOutlook } from '../../utils/outlook.js';
import { timeZoneName } from '../../utils/format.js';
import { fmtTemp, fmtVis, shortDay } from '../../utils/weather.js';

const GlobeViewer = lazy(() => import('../globe/GlobeViewer.jsx'));

const greeting = (h) => (h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening');
const COMMANDS = ['Show the geographical risk map', 'Analyse Srinagar', 'Plan a Christmas trip from Guntur to Hyderabad'];

/**
 * Command Centre hero: the live CesiumJS Earth (Sentinel-2 satellite imagery, real terrain,
 * atmosphere) fills the stage; a frosted HUD floats over it with the briefing, live conditions
 * of watched places and a JARVIS command line.
 */
export default function CommandHero({ health }) {
  const now = useNow(30000);
  const { items, alerts } = useIntelligence();
  const { send, setOpen, status: jarvisStatus } = useJarvis();
  const { reduceMotion } = usePreferences();
  const [command, setCommand] = useState('');

  const outlook = useMemo(() => buildOutlook(items), [items]);
  const live = items.filter((i) => i.result?.ok);
  const elevated = live.filter((i) => i.result.assessment.score >= 25).length;
  const worst = outlook.worst;

  const markers = useMemo(() => {
    const css = getComputedStyle(document.documentElement);
    return live.map((i) => {
      const level = RISK_LEVELS.find((l) => l.id === i.result.assessment.level.id);
      return {
        id: i.id,
        lat: i.result.lat,
        lon: i.result.lon,
        label: '',
        color: css.getPropertyValue(level.color.replace(/var\((.*)\)/, '$1')).trim() || '#6CA6D9',
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  const ask = (text) => {
    const t = (text ?? command).trim();
    if (!t) return;
    setOpen(true);
    send(t);
    setCommand('');
  };

  const weatherState =
    health.state !== 'online' ? health.state : health.detail.data_sources?.['open-meteo']?.state || 'checking';

  return (
    <section className="cmd-hero" aria-labelledby="cmd-hero-title">
      <div className="cmd-hero-globe" aria-hidden="true">
        <Suspense fallback={<div className="cmd-hero-globe-loading" />}>
          <GlobeViewer
            interactive={false}
            lighting={false}
            nightLights={false}
            spin={!reduceMotion}
            reduceMotion={reduceMotion}
            markers={markers}
            homeHeight={14_500_000}
            frameOffset={2_600_000}
          />
        </Suspense>
      </div>
      <div className="cmd-hero-veil" aria-hidden="true" />

      <header className="cmd-hero-head">
        <p className="hud-label">AEGIS NEXUS <span className="hud-sep">//</span> Winter intelligence</p>
        <h1 id="cmd-hero-title" className="cmd-hero-title">
          {greeting(now.getHours())}.
          <span className="cmd-hero-title-accent">Stay ahead of winter.</span>
        </h1>
        <p className="cmd-hero-time mono">
          <time dateTime={now.toISOString()}>
            {now.toLocaleDateString([], { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })} ·{' '}
            {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} {timeZoneName(now)}
          </time>
        </p>
        <div className="cmd-hero-status">
          <StatusPill state={health.state} label="Backend" />
          <StatusPill state={weatherState} label="Weather" />
          <StatusPill state={health.state === 'online' ? 'online' : health.state} label="JARVIS" />
        </div>
      </header>

      <dl className="cmd-hero-stats">
        <div className="hud-stat">
          <dt className="hud-label">Watched</dt>
          <dd className="hud-value">{items.length}</dd>
        </div>
        <div className="hud-stat">
          <dt className="hud-label">Elevated now</dt>
          <dd className="hud-value">{elevated}</dd>
        </div>
        <div className="hud-stat">
          <dt className="hud-label">7-day peak</dt>
          <dd className="hud-value">
            {worst ? worst.peak.score : '—'}
            {worst && <span className="hud-unit">/100</span>}
          </dd>
          {worst && (
            <span className="hud-sub mono">
              {worst.name} · {shortDay(worst.peak.date)}
            </span>
          )}
        </div>
        <div className="hud-stat">
          <dt className="hud-label">Active alerts</dt>
          <dd className="hud-value">{alerts.length}</dd>
        </div>
      </dl>

      <aside className="cmd-hero-feed hud-panel" aria-labelledby="feed-title">
        <div className="hud-panel-head">
          <h2 id="feed-title" className="hud-label">Live conditions</h2>
          <span className="hud-live">
            <span className="hud-dot" aria-hidden="true" /> Open-Meteo
          </span>
        </div>
        {live.length === 0 ? (
          <p className="hud-empty">Add places to your watchlist below to see live conditions here.</p>
        ) : (
          <ul className="hud-feed">
            {live.slice(0, 5).map((i) => {
              const a = i.result.assessment;
              return (
                <li key={i.id}>
                  <Link to={`/risk?lat=${i.result.lat}&lon=${i.result.lon}&name=${encodeURIComponent(i.name)}`} className="hud-feed-row">
                    <span className="hud-feed-name">{i.name}</span>
                    <span className="hud-feed-temp mono">{fmtTemp(a.current.temperature)}</span>
                    <span className="hud-feed-meta">
                      {a.current.description} · {fmtVis(a.current.visibility)}
                    </span>
                    <RiskBadge level={a.level} score={a.score} />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </aside>

      <form
        className="cmd-hero-jarvis hud-panel"
        onSubmit={(e) => {
          e.preventDefault();
          ask();
        }}
      >
        <JarvisOrb status={jarvisStatus} size={38} showLabel={false} />
        <label htmlFor="hero-jarvis" className="sr-only">
          Ask NEXUS JARVIS
        </label>
        <input
          id="hero-jarvis"
          className="cmd-hero-input"
          placeholder="Ask JARVIS — “Show the geographical risk map”"
          value={command}
          maxLength={500}
          onChange={(e) => setCommand(e.target.value)}
          autoComplete="off"
        />
        <button type="submit" className="btn btn-primary" disabled={!command.trim()}>
          Run <ArrowRight size={16} aria-hidden="true" />
        </button>
        <div className="cmd-hero-chips">
          {COMMANDS.map((c) => (
            <button key={c} type="button" className="hud-chip" onClick={() => ask(c)}>
              {c}
            </button>
          ))}
        </div>
      </form>

      <Link to="/earth?layer=risk" className="cmd-hero-open">
        <Earth size={16} aria-hidden="true" /> Enter 3D Earth <ArrowUpRight size={16} aria-hidden="true" />
      </Link>
      <p className="cmd-hero-credit">Sentinel-2 cloudless 2024 · terrain: AWS Open Data · satellite composite, not live imagery</p>
    </section>
  );
}
