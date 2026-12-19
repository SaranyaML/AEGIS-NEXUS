import {
  Activity,
  Bell,
  Bot,
  CloudSnow,
  Globe,
  LayoutDashboard,
  MapPinned,
  Package,
  Route,
  Settings,
  ShieldAlert,
  TreePine,
} from 'lucide-react';

/**
 * Single source of truth for the app's 12 modules (order = sidebar order).
 * Used by the sidebar, the router and the Command Centre cards.
 * `phase` = the build phase in which the module became functional.
 */
export const MODULES = [
  { id: 'command', path: '/', label: 'Command Centre', icon: LayoutDashboard, phase: 2, summary: 'Overview of weather, risk, alerts, travel and festive intelligence in one place.' },
  { id: 'earth', path: '/earth', label: '3D Earth', icon: Globe, phase: 3, summary: 'Satellite 3D globe with real sun lighting, search, boundaries, risk and radar overlays.' },
  { id: 'jarvis', path: '/jarvis', label: 'NEXUS JARVIS', icon: Bot, phase: 5, summary: 'Text and voice assistant that drives the globe, analysis and travel planning.' },
  { id: 'predictive', path: '/predictive', label: 'Predictive Winter Intel', icon: CloudSnow, phase: 7, summary: '7-day winter-risk outlook across your watchlist: when, where and why risk rises.' },
  { id: 'geospatial', path: '/geospatial', label: 'Geospatial Intelligence', icon: MapPinned, phase: 7, summary: 'Compare places side by side: coordinates, elevation, distance, weather and risk.' },
  { id: 'risk', path: '/risk', label: 'Risk Analytics', icon: ShieldAlert, phase: 4, summary: 'Transparent winter-risk scores with contributing factors and precautions.' },
  { id: 'resources', path: '/resources', label: 'Resource Forecasting', icon: Package, phase: 6, summary: 'Estimated needs for shelters, blankets and supplies from documented assumptions.' },
  { id: 'alerts', path: '/alerts', label: 'Alert Centre', icon: Bell, phase: 4, summary: 'Risk-based notifications with priority levels and read/unread history.' },
  { id: 'travel', path: '/travel', label: 'NEXUS Travel', icon: Route, phase: 6, summary: 'Route planning with weather and risk along the way. Planning only — no bookings.' },
  { id: 'christmas', path: '/christmas', label: 'Christmas Explorer', icon: TreePine, phase: 6, summary: 'Discover festive destinations on the globe with sample itineraries and budgets.' },
  { id: 'monitor', path: '/system', label: 'System Monitor', icon: Activity, phase: 1, summary: 'Real health of the backend, AI provider and every data source.' },
  { id: 'settings', path: '/settings', label: 'Settings', icon: Settings, phase: 1, summary: 'Theme, accessibility, notifications, assistant voice and local data.' },
];

/** Phase the app has currently completed. Update as phases ship. */
export const CURRENT_PHASE = 7;

export const getModule = (id) => MODULES.find((m) => m.id === id);
