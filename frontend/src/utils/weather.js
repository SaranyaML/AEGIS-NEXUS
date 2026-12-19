/** Formatting helpers for weather values. Missing values show as "—", never as zero. */
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

export const fmtTemp = (v) => (isNum(v) ? `${Math.round(v)}°C` : '—');
export const fmtTemp1 = (v) => (isNum(v) ? `${v.toFixed(1)}°C` : '—');
export const fmtMm = (v) => (isNum(v) ? `${v.toFixed(1)} mm` : '—');
export const fmtWind = (v) => (isNum(v) ? `${Math.round(v)} km/h` : '—');
export const fmtPct = (v) => (isNum(v) ? `${Math.round(v)}%` : '—');
export const fmtVis = (v) => {
  if (!isNum(v)) return '—';
  return v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)} km` : `${Math.round(v)} m`;
};

export const shortDay = (iso) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });

export const shortHour = (iso) => {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

export const fmtDateTime = (iso) =>
  iso ? new Date(iso).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
