/**
 * Derives a 7-day winter outlook from watchlist assessments (rule-based daily scores).
 * Pure functions: no fetching, no invented values.
 */
import { RISK_LEVELS } from '../config/risk.js';

export const FACTOR_LABELS = {
  cold: 'Cold stress',
  fog: 'Fog / low visibility',
  rain: 'Rainfall',
  snow_ice: 'Snow / ice',
  wind: 'Strong wind',
};

const levelOf = (score) => RISK_LEVELS.find((l) => score >= l.min && score <= l.max) || RISK_LEVELS[3];

export function buildOutlook(items) {
  const locations = items
    .filter((i) => i.result?.ok)
    .map((i) => {
      const a = i.result.assessment;
      const peak = a.daily.reduce((m, d) => (d.score > m.score ? d : m), { score: -1 });
      return { id: i.id, name: i.name, lat: i.result.lat, lon: i.result.lon, daily: a.daily, now: a, peak };
    })
    .sort((x, y) => y.peak.score - x.peak.score);

  // Calendar days present in the forecasts (aligned by date).
  const dates = [...new Set(locations.flatMap((l) => l.daily.map((d) => d.date)))].sort().slice(0, 7);

  const byDay = dates.map((date) => {
    const scores = locations.map((l) => l.daily.find((d) => d.date === date)?.score).filter((s) => typeof s === 'number');
    const max = scores.length ? Math.max(...scores) : null;
    return {
      date,
      max,
      level: max === null ? null : levelOf(max).id,
      elevated: scores.filter((s) => s >= 25).length,
      assessed: scores.length,
    };
  });

  const factorTotals = Object.keys(FACTOR_LABELS).map((id) => ({
    id,
    label: FACTOR_LABELS[id],
    points: locations.reduce((s, l) => s + l.daily.reduce((t, d) => t + (d.factor_points?.[id] || 0), 0), 0),
    days: locations.reduce((s, l) => s + l.daily.filter((d) => (d.factor_points?.[id] || 0) > 0).length, 0),
  }));

  const elevatedLocationDays = locations.reduce((s, l) => s + l.daily.filter((d) => d.score >= 25).length, 0);
  const topFactor = [...factorTotals].sort((a, b) => b.points - a.points)[0];
  const worst = locations[0] || null;

  return { locations, dates, byDay, factorTotals, elevatedLocationDays, topFactor, worst, levelOf };
}

/** Plain-language summary built only from the computed numbers. */
export function summarise(outlook, fmtDay) {
  const { locations, worst, byDay, elevatedLocationDays, topFactor } = outlook;
  if (!locations.length) return null;
  if (!worst || worst.peak.score < 25) {
    return `No watched location reaches Moderate winter risk in the next ${byDay.length} days. All ${locations.length} stay Low.`;
  }
  const worstDay = [...byDay].sort((a, b) => (b.max ?? -1) - (a.max ?? -1))[0];
  const parts = [
    `${worst.name} carries the highest risk, peaking at ${worst.peak.score} (${outlook.levelOf(worst.peak.score).label}) on ${fmtDay(worst.peak.date)}.`,
    `Across ${locations.length} watched locations there are ${elevatedLocationDays} location-days at Moderate or above.`,
  ];
  if (worstDay?.max !== null) parts.push(`The most demanding day overall is ${fmtDay(worstDay.date)}.`);
  if (topFactor?.points > 0) parts.push(`${topFactor.label} is the main driver this week.`);
  return parts.join(' ');
}
