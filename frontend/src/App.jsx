import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { LoaderCircle } from 'lucide-react';
import { MotionConfig } from 'framer-motion';
import { PreferencesProvider, usePreferences } from './context/PreferencesContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { WorkspaceProvider } from './context/WorkspaceContext.jsx';
import { IntelligenceProvider } from './context/IntelligenceContext.jsx';
import AppLayout from './layouts/AppLayout.jsx';
import CommandCentre from './pages/CommandCentre.jsx';
// CesiumJS is large, so the Earth page is loaded only when visited.
const EarthPage = lazy(() => import('./pages/EarthPage.jsx'));

const PageLoading = () => (
  <div className="page-loading" role="status">
    <LoaderCircle size={28} className="spin" aria-hidden="true" />
    <span>Loading 3D engine…</span>
  </div>
);
import JarvisPage from './pages/JarvisPage.jsx';
import RiskPage from './pages/RiskPage.jsx';
const TravelPage = lazy(() => import('./pages/TravelPage.jsx'));
import ChristmasPage from './pages/ChristmasPage.jsx';
import ResourcesPage from './pages/ResourcesPage.jsx';
import AlertsPage from './pages/AlertsPage.jsx';
import SystemPage from './pages/SystemPage.jsx';
import NotFound from './pages/NotFound.jsx';

/** Applies the user's motion preference to every Framer Motion animation. */
function MotionPreference({ children }) {
  const { reduceMotion } = usePreferences();
  return <MotionConfig reducedMotion={reduceMotion ? 'always' : 'never'}>{children}</MotionConfig>;
}

export default function App() {
  return (
    <PreferencesProvider>
      <MotionPreference>
        <ToastProvider>
          <WorkspaceProvider>
            <IntelligenceProvider>
            <BrowserRouter>
              <Routes>
                <Route element={<AppLayout />}>
                  <Route index element={<CommandCentre />} />
                  <Route
                    path="earth"
                    element={
                      <Suspense fallback={<PageLoading />}>
                        <EarthPage />
                      </Suspense>
                    }
                  />
                  <Route path="jarvis" element={<JarvisPage />} />
                  <Route path="risk" element={<RiskPage />} />
                  <Route
                    path="travel"
                    element={
                      <Suspense fallback={<PageLoading />}>
                        <TravelPage />
                      </Suspense>
                    }
                  />
                  <Route path="christmas" element={<ChristmasPage />} />
                  <Route path="resources" element={<ResourcesPage />} />
                  <Route path="alerts" element={<AlertsPage />} />
                  <Route path="system" element={<SystemPage />} />
                  <Route path="*" element={<NotFound />} />
                </Route>
              </Routes>
            </BrowserRouter>
            </IntelligenceProvider>
          </WorkspaceProvider>
        </ToastProvider>
      </MotionPreference>
    </PreferencesProvider>
  );
}
