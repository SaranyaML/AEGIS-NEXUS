import { useEffect, useMemo, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import Sidebar from '../components/layout/Sidebar.jsx';
import TopBar from '../components/layout/TopBar.jsx';
import Preloader from '../components/alpha/Preloader.jsx';
import Cursor from '../components/alpha/Cursor.jsx';
import IceCaveBackground from '../components/cave/IceCaveBackground.jsx';
import { useBackendHealth } from '../hooks/useBackendHealth.js';
import { JarvisProvider } from '../context/JarvisContext.jsx';
import { IntroContext } from '../context/IntroContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';
import JarvisPanel from '../components/jarvis/JarvisPanel.jsx';

const COLLAPSE_KEY = 'aegis.sidebarCollapsed';
const EASE = [0.22, 1, 0.36, 1]; // Alpha Project ease

/** Application frame: preloader, sidebar, top bar, routed pages with Alpha-style transitions, cursor. */
export default function AppLayout() {
  const location = useLocation();
  const { status: health, refresh: refreshHealth } = useBackendHealth();
  const { reduceMotion, cursor } = usePreferences();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === 'true');
  const [phase, setPhase] = useState('loading');
  const intro = useMemo(() => ({ phase, started: phase === 'ready' || phase === 'done' }), [phase]);

  useEffect(() => localStorage.setItem(COLLAPSE_KEY, String(collapsed)), [collapsed]);

  // Close the mobile drawer whenever the route changes.
  useEffect(() => setMobileOpen(false), [location.pathname]);

  // Escape closes the mobile drawer.
  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && setMobileOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  return (
    <IntroContext.Provider value={intro}>
      <JarvisProvider>
        <div className={`app ${collapsed ? 'sidebar-collapsed' : ''} ${intro.started ? 'intro-started' : 'intro-pending'}`}>
          <a href="#main-content" className="skip-link">
            Skip to content
          </a>
          {/* Global backdrop: mounted once here, so it persists across every route. */}
          <IceCaveBackground reduceMotion={reduceMotion} />
          <Preloader reduceMotion={reduceMotion} backendChecked={health.state !== 'checking'} onPhase={setPhase} />
          <Sidebar
            collapsed={collapsed}
            onToggleCollapsed={() => setCollapsed((c) => !c)}
            mobileOpen={mobileOpen}
            onCloseMobile={() => setMobileOpen(false)}
          />
          <div className="app-main">
            <TopBar onOpenMobileNav={() => setMobileOpen(true)} health={health} />
            <main id="main-content" className="app-content" tabIndex={-1}>
              <AnimatePresence mode="wait">
                <motion.div
                  key={location.pathname}
                  initial={{ opacity: 0, y: 18, filter: 'blur(8px)' }}
                  // Clear filter/transform after the entrance: they would otherwise create a containing
                  // block for fixed/sticky descendants (the pinned Earth story).
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)', transitionEnd: { filter: 'none', transform: 'none' } }}
                  exit={{ opacity: 0, y: -12, filter: 'blur(6px)' }}
                  transition={{ duration: 0.45, ease: EASE }}
                  className="page-transition"
                >
                  <Outlet context={{ health, refreshHealth }} />
                </motion.div>
              </AnimatePresence>
            </main>
          </div>
          <JarvisPanel />
          {cursor === 'on' && <Cursor active={intro.started} />}
        </div>
      </JarvisProvider>
    </IntroContext.Provider>
  );
}
