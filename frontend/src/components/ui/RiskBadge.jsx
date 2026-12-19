import { CircleAlert, CircleCheck, Info, OctagonAlert } from 'lucide-react';

/** Risk level shown with icon + text (+ score) — never colour alone. */
const STYLE = {
  low: { cls: 'badge-success', icon: CircleCheck },
  moderate: { cls: '', icon: Info },
  high: { cls: 'badge-warning', icon: CircleAlert },
  severe: { cls: 'badge-critical', icon: OctagonAlert },
};

export default function RiskBadge({ level, score, size = 'md' }) {
  if (!level) return null;
  const s = STYLE[level.id] || STYLE.moderate;
  const Icon = s.icon;
  return (
    <span className={`badge ${s.cls} risk-badge risk-badge-${size}`}>
      <Icon size={size === 'lg' ? 16 : 12} aria-hidden="true" />
      {level.label}
      {score !== undefined && <span className="risk-badge-score">{score}</span>}
    </span>
  );
}
