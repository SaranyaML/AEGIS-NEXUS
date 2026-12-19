import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import Sidebar from '../components/layout/Sidebar.jsx';
import TopBar from '../components/layout/TopBar.jsx';
import IntroLoader from '../components/ui/IntroLoader.jsx';
import { useBackendHealth } from '../hooks/useBackendHealth.js';
import { JarvisProvider } from '../context/JarvisContext.jsx';
import JarvisPanel from '../components/jarvis/JarvisPanel.jsx';

const COLLAPSE_KEY = 'aegis.sidebarCollapsed';

/** Application frame: sidebar + top bar + routed page content. */
export default function AppLayout() {
  const location = useLocation();
  const { status: health, refresh: refreshHealth } = useBackendHealth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === 'true');

  useEffect(() => localStorage.setItem(COLLAPSE_KEY, String(collapsed)), [collapsed]);

  // Close the mobile drawer whenever the route changes.
  useEffect(() => setMobileOpen(false), [location.pathname]);

  // Escape closes the mobile drawer.
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e) => e.key === 'Escape' && setMobileOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  return (
    <JarvisProvider>
    <div className={`app ${collapsed ? 'sidebar-collapsed' : ''}`}>
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <IntroLoader />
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
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              <Outlet context={{ health, refreshHealth }} />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      <JarvisPanel />
    </div>
    </JarvisProvider>
  );
}
