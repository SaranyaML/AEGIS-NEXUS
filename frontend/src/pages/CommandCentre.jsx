import { Link, useOutletContext } from 'react-router-dom';
import { Bot, Globe } from 'lucide-react';
import ModuleCard from '../components/ui/ModuleCard.jsx';
import StatusPill from '../components/ui/StatusPill.jsx';
import { MODULES } from '../config/modules.js';

/**
 * Command Centre — the landing dashboard.
 * Phase 1: navigation hub with real backend status. Live widgets arrive in Phase 2+.
 */
export default function CommandCentre() {
  const { health } = useOutletContext();
  const modules = MODULES.filter((m) => m.id !== 'command');

  return (
    <div className="page">
      <section className="hero glass">
        <div className="hero-text">
          <p className="page-eyebrow">Winter Intelligence Platform</p>
          <h1 className="hero-title">
            Command <span className="logo-accent">Centre</span>
          </h1>
          <p className="hero-tagline">Predict. Explore. Travel. Protect.</p>
          <p className="muted hero-copy">
            AEGIS NEXUS brings together weather data, transparent winter-risk scoring, a real-world 3D globe and
            travel planning, all driven by the NEXUS JARVIS assistant.
          </p>
          <div className="hero-actions">
            <Link to="/earth" className="btn btn-primary">
              <Globe size={18} aria-hidden="true" /> Explore 3D Earth
            </Link>
            <Link to="/jarvis" className="btn">
              <Bot size={18} aria-hidden="true" /> Ask JARVIS
            </Link>
          </div>
        </div>

        <dl className="hero-status" aria-label="System status">
          <div>
            <dt>Backend API</dt>
            <dd>
              <StatusPill state={health.state} />
            </dd>
          </div>
          <div>
            <dt>Weather data</dt>
            <dd>
              <StatusPill state="planned" />
            </dd>
          </div>
          <div>
            <dt>AI provider</dt>
            <dd>
              <StatusPill state="planned" />
            </dd>
          </div>
          <Link to="/system" className="hero-status-link">
            View system details
          </Link>
        </dl>
      </section>

      <section aria-labelledby="modules-heading">
        <h2 id="modules-heading" className="section-title">
          Modules
        </h2>
        <div className="grid">
          {modules.map((m) => (
            <ModuleCard key={m.id} module={m} />
          ))}
        </div>
      </section>
    </div>
  );
}
