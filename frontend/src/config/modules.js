import {
  LayoutDashboard,
  Globe,
  Bot,
  ShieldAlert,
  Route,
  TreePine,
  Package,
  Bell,
  Settings,
} from 'lucide-react';

/**
 * Single source of truth for the app's modules.
 * Used by the sidebar, the router and the Command Centre cards.
 * `phase` = the build phase in which the module becomes functional.
 */
export const MODULES = [
  {
    id: 'command',
    path: '/',
    label: 'Command Centre',
    icon: LayoutDashboard,
    phase: 2,
    summary: 'Overview of weather, risk, alerts and travel intelligence in one place.',
  },
  {
    id: 'earth',
    path: '/earth',
    label: '3D Earth',
    icon: Globe,
    phase: 3,
    summary: 'Real-world 3D globe with terrain, location search, risk overlays and routes.',
  },
  {
    id: 'jarvis',
    path: '/jarvis',
    label: 'NEXUS JARVIS',
    icon: Bot,
    phase: 5,
    summary: 'Text and voice assistant that drives the globe, analysis and travel planning.',
  },
  {
    id: 'risk',
    path: '/risk',
    label: 'Risk Analytics',
    icon: ShieldAlert,
    phase: 4,
    summary: 'Transparent winter-risk scores with contributing factors and precautions.',
  },
  {
    id: 'travel',
    path: '/travel',
    label: 'NEXUS Travel',
    icon: Route,
    phase: 6,
    summary: 'Route planning with weather and risk along the way. Planning only — no bookings.',
  },
  {
    id: 'christmas',
    path: '/christmas',
    label: 'Christmas Explorer',
    icon: TreePine,
    phase: 6,
    summary: 'Discover festive destinations on the globe with sample itineraries and budgets.',
  },
  {
    id: 'resources',
    path: '/resources',
    label: 'Resource Forecasting',
    icon: Package,
    phase: 6,
    summary: 'Estimated needs for shelters, blankets and supplies from documented assumptions.',
  },
  {
    id: 'alerts',
    path: '/alerts',
    label: 'Alert Centre',
    icon: Bell,
    phase: 4,
    summary: 'Risk-based notifications with priority levels and read/unread history.',
  },
  {
    id: 'system',
    path: '/system',
    label: 'System & Settings',
    icon: Settings,
    phase: 1,
    summary: 'Real connection status, theme, accessibility and notification preferences.',
  },
];

/** Phase the app has currently completed. Update as phases ship. */
export const CURRENT_PHASE = 4;

export const getModule = (id) => MODULES.find((m) => m.id === id);
