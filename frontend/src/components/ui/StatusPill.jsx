import { CircleAlert, CircleCheck, CircleX, LoaderCircle, Minus } from 'lucide-react';

/**
 * Displays a real connection state. Never hard-code "online".
 * state: 'online' | 'offline' | 'checking' | 'not-configured' | 'planned'
 */
const VARIANTS = {
  online: { cls: 'badge-success', icon: CircleCheck, text: 'Online' },
  offline: { cls: 'badge-critical', icon: CircleX, text: 'Offline' },
  checking: { cls: 'badge-muted', icon: LoaderCircle, text: 'Checking' },
  'not-configured': { cls: 'badge-warning', icon: CircleAlert, text: 'Not configured' },
  planned: { cls: 'badge-muted', icon: Minus, text: 'Not built yet' },
};

export default function StatusPill({ state, label }) {
  const v = VARIANTS[state] || VARIANTS.checking;
  const Icon = v.icon;
  return (
    <span className={`badge ${v.cls}`} role="status">
      <Icon size={12} aria-hidden="true" className={state === 'checking' ? 'spin' : undefined} />
      {label ? `${label}: ${v.text}` : v.text}
    </span>
  );
}
