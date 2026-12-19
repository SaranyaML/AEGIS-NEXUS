/**
 * Winter-risk scale used across the app (0–100).
 * The backend rule-based engine (Phase 4) returns scores on this same scale.
 * These are estimates for planning, never official warnings.
 */
export const RISK_LEVELS = [
  { id: 'low', label: 'Low', min: 0, max: 24, color: 'var(--success)', advice: 'Normal precautions.' },
  { id: 'moderate', label: 'Moderate', min: 25, max: 49, color: 'var(--info)', advice: 'Check conditions before travelling.' },
  { id: 'high', label: 'High', min: 50, max: 74, color: 'var(--warning)', advice: 'Consider changing timing or route.' },
  { id: 'severe', label: 'Severe', min: 75, max: 100, color: 'var(--critical)', advice: 'Avoid non-essential travel.' },
];

export const riskLevelFor = (score) =>
  RISK_LEVELS.find((l) => score >= l.min && score <= l.max) || RISK_LEVELS[RISK_LEVELS.length - 1];
