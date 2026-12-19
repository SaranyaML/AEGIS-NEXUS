import { Link, useOutletContext } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Bot, Globe } from 'lucide-react';
import ModuleCard from '../components/ui/ModuleCard.jsx';
import StatusPill from '../components/ui/StatusPill.jsx';
import EarthPreview from '../components/dashboard/EarthPreview.jsx';
import WatchlistPanel from '../components/dashboard/WatchlistPanel.jsx';
import WeatherOverviewPanel from '../components/dashboard/WeatherOverviewPanel.jsx';
import RiskOverviewPanel from '../components/dashboard/RiskOverviewPanel.jsx';
import AlertsPanel from '../components/dashboard/AlertsPanel.jsx';
import JarvisShortcutsPanel from '../components/dashboard/JarvisShortcutsPanel.jsx';
import TravelSummaryPanel from '../components/dashboard/TravelSummaryPanel.jsx';
import RecentActivityPanel from '../components/dashboard/RecentActivityPanel.jsx';
import PredictiveOutlookPanel from '../components/dashboard/PredictiveOutlookPanel.jsx';
import ChristmasOverviewPanel from '../components/dashboard/ChristmasOverviewPanel.jsx';
import ResourceSummaryPanel from '../components/dashboard/ResourceSummaryPanel.jsx';
import { MODULES } from '../config/modules.js';
import { useNow } from '../hooks/useNow.js';
import { timeZoneName } from '../utils/format.js';

const greeting = (h) => (h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening');

// Staggered entrance for dashboard sections (disabled automatically under reduced motion).
const container = { hidden: {}, show: { transition: { staggerChildren: 0.05 } } };
const item = { hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] } } };

/** Command Centre — landing dashboard. Every panel links to the module that owns its data. */
export default function CommandCentre() {
  const { health } = useOutletContext();
  const now = useNow(30000);
  const secondary = MODULES.filter((m) => ['geospatial', 'monitor', 'settings'].includes(m.id));

  const dateText = now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const timeText = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <motion.div className="page" variants={container} initial="hidden" animate="show">
      <motion.section className="cc-hero glass" variants={item}>
        <div className="cc-hero-text">
          <p className="page-eyebrow">Command Centre</p>
          <h1 className="hero-title">
            {greeting(now.getHours())}. <span className="logo-accent">Stay ahead of winter.</span>
          </h1>
          <p className="muted">
            <time dateTime={now.toISOString()}>
              {dateText} · {timeText} {timeZoneName(now)}
            </time>
          </p>
        </div>
        <div className="cc-hero-side">
          <dl className="cc-status" aria-label="System status">
            <div>
              <dt>Backend</dt>
              <dd>
                <StatusPill state={health.state} />
              </dd>
            </div>
            <div>
              <dt>Weather</dt>
              <dd>
                <StatusPill
                  state={
                    health.state !== 'online'
                      ? health.state // checking / offline / not-configured
                      : health.detail.data_sources?.['open-meteo']?.state || 'checking'
                  }
                />
              </dd>
            </div>
            <div>
              <dt>JARVIS</dt>
              <dd>
                <StatusPill state={health.state === 'online' ? 'online' : health.state} />
              </dd>
            </div>
          </dl>
          <div className="hero-actions">
            <Link to="/earth" className="btn btn-primary">
              <Globe size={18} aria-hidden="true" /> Explore Earth
            </Link>
            <Link to="/jarvis" className="btn">
              <Bot size={18} aria-hidden="true" /> Ask JARVIS
            </Link>
          </div>
        </div>
      </motion.section>

      <div className="dash-grid">
        <motion.div className="span-7" variants={item}>
          <EarthPreview />
        </motion.div>
        <motion.div className="span-5" variants={item}>
          <WatchlistPanel />
        </motion.div>

        <motion.div className="span-4" variants={item}>
          <WeatherOverviewPanel />
        </motion.div>
        <motion.div className="span-4" variants={item}>
          <RiskOverviewPanel />
        </motion.div>
        <motion.div className="span-4" variants={item}>
          <AlertsPanel />
        </motion.div>

        <motion.div className="span-4" variants={item}>
          <PredictiveOutlookPanel />
        </motion.div>
        <motion.div className="span-4" variants={item}>
          <ChristmasOverviewPanel />
        </motion.div>
        <motion.div className="span-4" variants={item}>
          <ResourceSummaryPanel />
        </motion.div>

        <motion.div className="span-4" variants={item}>
          <JarvisShortcutsPanel />
        </motion.div>
        <motion.div className="span-4" variants={item}>
          <TravelSummaryPanel />
        </motion.div>
        <motion.div className="span-4" variants={item}>
          <RecentActivityPanel />
        </motion.div>
      </div>

      <motion.section aria-labelledby="more-heading" variants={item}>
        <h2 id="more-heading" className="section-title">
          More modules
        </h2>
        <div className="grid">
          {secondary.map((m) => (
            <ModuleCard key={m.id} module={m} />
          ))}
        </div>
      </motion.section>
    </motion.div>
  );
}
