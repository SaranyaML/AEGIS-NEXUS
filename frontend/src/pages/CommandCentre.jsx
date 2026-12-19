import { Link, useOutletContext } from 'react-router-dom';
import { motion } from 'framer-motion';
import CommandHero from '../components/dashboard/CommandHero.jsx';
import WatchlistPanel from '../components/dashboard/WatchlistPanel.jsx';
import WeatherOverviewPanel from '../components/dashboard/WeatherOverviewPanel.jsx';
import RiskOverviewPanel from '../components/dashboard/RiskOverviewPanel.jsx';
import AlertsPanel from '../components/dashboard/AlertsPanel.jsx';
import TravelSummaryPanel from '../components/dashboard/TravelSummaryPanel.jsx';
import RecentActivityPanel from '../components/dashboard/RecentActivityPanel.jsx';
import PredictiveOutlookPanel from '../components/dashboard/PredictiveOutlookPanel.jsx';
import ChristmasOverviewPanel from '../components/dashboard/ChristmasOverviewPanel.jsx';
import ResourceSummaryPanel from '../components/dashboard/ResourceSummaryPanel.jsx';
import { MODULES } from '../config/modules.js';

// Staggered entrance (disabled automatically under reduced motion).
const container = { hidden: {}, show: { transition: { staggerChildren: 0.06 } } };
const item = { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] } } };

function SectionLabel({ index, children }) {
  return (
    <div className="section-label">
      <span className="section-index mono">{index}</span>
      <span className="section-name">{children}</span>
      <span className="section-rule" aria-hidden="true" />
    </div>
  );
}

/** Command Centre — immersive Earth + HUD, then an editorial intelligence grid. */
export default function CommandCentre() {
  const { health } = useOutletContext();
  const modules = MODULES.filter((m) => m.id !== 'command');

  return (
    <motion.div className="page page-command" variants={container} initial="hidden" animate="show">
      <motion.div variants={item}>
        <CommandHero health={health} />
      </motion.div>

      <motion.div variants={item}>
        <SectionLabel index="01">Outlook &amp; alerts</SectionLabel>
      </motion.div>
      <div className="bento">
        <motion.div className="b-8" variants={item}>
          <PredictiveOutlookPanel />
        </motion.div>
        <motion.div className="b-4" variants={item}>
          <AlertsPanel />
        </motion.div>
      </div>

      <motion.div variants={item}>
        <SectionLabel index="02">Conditions &amp; risk</SectionLabel>
      </motion.div>
      <div className="bento">
        <motion.div className="b-5" variants={item}>
          <WeatherOverviewPanel />
        </motion.div>
        <motion.div className="b-3" variants={item}>
          <RiskOverviewPanel />
        </motion.div>
        <motion.div className="b-4" variants={item}>
          <WatchlistPanel />
        </motion.div>
      </div>

      <motion.div variants={item}>
        <SectionLabel index="03">Travel, festive &amp; preparedness</SectionLabel>
      </motion.div>
      <div className="bento">
        <motion.div className="b-4" variants={item}>
          <TravelSummaryPanel />
        </motion.div>
        <motion.div className="b-4" variants={item}>
          <ChristmasOverviewPanel />
        </motion.div>
        <motion.div className="b-4" variants={item}>
          <ResourceSummaryPanel />
        </motion.div>
      </div>

      <motion.div variants={item}>
        <SectionLabel index="04">Activity &amp; modules</SectionLabel>
      </motion.div>
      <div className="bento">
        <motion.div className="b-4" variants={item}>
          <RecentActivityPanel />
        </motion.div>
        <motion.nav className="b-8 module-index glass" aria-label="All modules" variants={item}>
          {modules.map(({ id, path, label, icon: Icon, summary }) => (
            <Link key={id} to={path} className="module-link">
              <Icon size={18} aria-hidden="true" />
              <span className="module-link-text">
                <span className="module-link-name">{label}</span>
                <span className="module-link-sum">{summary}</span>
              </span>
            </Link>
          ))}
        </motion.nav>
      </div>
    </motion.div>
  );
}
