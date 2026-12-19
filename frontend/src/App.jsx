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
import NotFound from './pages/NotFound.jsx';

// Every module except the landing dashboard is code-split: CesiumJS (3D) and Recharts (charts)
// load only when a page that needs them is opened.
const EarthPage = lazy(() => import('./pages/EarthPage.jsx'));
const JarvisPage = lazy(() => import('./pages/JarvisPage.jsx'));
const PredictivePage = lazy(() => import('./pages/PredictivePage.jsx'));
const GeospatialPage = lazy(() => import('./pages/GeospatialPage.jsx'));
const RiskPage = lazy(() => import('./pages/RiskPage.jsx'));
const ResourcesPage = lazy(() => import('./pages/ResourcesPage.jsx'));
const AlertsPage = lazy(() => import('./pages/AlertsPage.jsx'));
const TravelPage = lazy(() => import('./pages/TravelPage.jsx'));
const ChristmasPage = lazy(() => import('./pages/ChristmasPage.jsx'));
const SystemPage = lazy(() => import('./pages/SystemPage.jsx'));
const SettingsPage = lazy(() => import('./pages/SettingsPage.jsx'));

const PageLoading = () => (
  <div className="page-loading" role="status">
    <LoaderCircle size={28} className="spin" aria-hidden="true" />
    <span>Loading…</span>
  </div>
);

const page = (Component) => (
  <Suspense fallback={<PageLoading />}>
    <Component />
  </Suspense>
);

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
                    <Route path="earth" element={page(EarthPage)} />
                    <Route path="jarvis" element={page(JarvisPage)} />
                    <Route path="predictive" element={page(PredictivePage)} />
                    <Route path="geospatial" element={page(GeospatialPage)} />
                    <Route path="risk" element={page(RiskPage)} />
                    <Route path="resources" element={page(ResourcesPage)} />
                    <Route path="alerts" element={page(AlertsPage)} />
                    <Route path="travel" element={page(TravelPage)} />
                    <Route path="christmas" element={page(ChristmasPage)} />
                    <Route path="system" element={page(SystemPage)} />
                    <Route path="settings" element={page(SettingsPage)} />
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
