import { CircleAlert, CircleCheck, CircleX, LoaderCircle, Minus } from 'lucide-react';

/**
 * Displays a real connection state. Never hard-code "online".
 * state: 'online' | 'offline' | 'checking' | 'unchecked' | 'unavailable' | 'limited' | 'configured' | 'not-configured' | 'planned'
 * 'online' must only follow a real, successful request.
 */
const VARIANTS = {
  online: { cls: 'badge-success', icon: CircleCheck, text: 'Online' },
  configured: { cls: 'badge-success', icon: CircleCheck, text: 'Configured' },
  limited: { cls: 'badge-warning', icon: CircleAlert, text: 'Limited' },
  offline: { cls: 'badge-critical', icon: CircleX, text: 'Offline' },
  checking: { cls: 'badge-muted', icon: LoaderCircle, text: 'Checking' },
  'not-configured': { cls: 'badge-warning', icon: CircleAlert, text: 'Not configured' },
  planned: { cls: 'badge-muted', icon: Minus, text: 'Not built yet' },
  unavailable: { cls: 'badge-muted', icon: Minus, text: 'Unavailable' },
  unchecked: { cls: 'badge-muted', icon: Minus, text: 'Not checked' },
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
