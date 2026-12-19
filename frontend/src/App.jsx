import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { PreferencesProvider, usePreferences } from './context/PreferencesContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { WorkspaceProvider } from './context/WorkspaceContext.jsx';
import AppLayout from './layouts/AppLayout.jsx';
import CommandCentre from './pages/CommandCentre.jsx';
import EarthPage from './pages/EarthPage.jsx';
import JarvisPage from './pages/JarvisPage.jsx';
import RiskPage from './pages/RiskPage.jsx';
import TravelPage from './pages/TravelPage.jsx';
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
            <BrowserRouter>
              <Routes>
                <Route element={<AppLayout />}>
                  <Route index element={<CommandCentre />} />
                  <Route path="earth" element={<EarthPage />} />
                  <Route path="jarvis" element={<JarvisPage />} />
                  <Route path="risk" element={<RiskPage />} />
                  <Route path="travel" element={<TravelPage />} />
                  <Route path="christmas" element={<ChristmasPage />} />
                  <Route path="resources" element={<ResourcesPage />} />
                  <Route path="alerts" element={<AlertsPage />} />
                  <Route path="system" element={<SystemPage />} />
                  <Route path="*" element={<NotFound />} />
                </Route>
              </Routes>
            </BrowserRouter>
          </WorkspaceProvider>
        </ToastProvider>
      </MotionPreference>
    </PreferencesProvider>
  );
}
