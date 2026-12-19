import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CloudSnow, RefreshCw } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import DataBadge from '../components/ui/DataBadge.jsx';
import RiskBadge from '../components/ui/RiskBadge.jsx';
import { SkeletonRows } from '../components/ui/Skeleton.jsx';
import ChartCard, { ChartTooltip } from '../components/charts/ChartCard.jsx';
import { useIntelligence } from '../context/IntelligenceContext.jsx';
import { useChartTheme } from '../hooks/useChartTheme.js';
import { api } from '../services/api.js';
import { buildOutlook, summarise } from '../utils/outlook.js';
import { fmtDateTime, fmtTemp1, shortDay } from '../utils/weather.js';

const LEVEL_LABEL = { low: 'Low', moderate: 'Moderate', high: 'High', severe: 'Severe' };

/** Coldest nights for up to 3 locations (validated 3-slot palette + legend + table). */
function ColdNightsChart({ series }) {
  const t = useChartTheme();
  const colors = [t.series1, t.series2, t.series3];
  const dates = series[0]?.days.map((d) => d.date) || [];
  const data = dates.map((date) => {
    const row = { date, day: shortDay(date) };
    series.forEach((s, i) => {
      row[`s${i}`] = s.days.find((d) => d.date === date)?.temp_min ?? null;
    });
    return row;
  });
  return (
    <ChartCard
      title="Night-time minimum temperature"
      subtitle={`Forecast daily minimum for the ${series.length} highest-risk watched location${series.length > 1 ? 's' : ''}.`}
      source="forecast"
      legend={series.map((s, i) => ({ label: s.name, color: colors[i] }))}
      table={{
        columns: [{ key: 'day', label: 'Day' }, ...series.map((s, i) => ({ key: `s${i}`, label: s.name, format: fmtTemp1 }))],
        rows: data,
      }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
          <CartesianGrid stroke={t.grid} vertical={false} />
          <XAxis dataKey="day" stroke={t.grid} tick={{ fill: t.axis, fontSize: 11 }} tickLine={false} />
          <YAxis stroke={t.grid} tick={{ fill: t.axis, fontSize: 11 }} tickLine={false} unit="°" />
          <Tooltip content={<ChartTooltip valueFormat={fmtTemp1} />} cursor={{ stroke: t.ref, strokeWidth: 1 }} />
          <ReferenceLine y={0} stroke={t.ref} strokeWidth={1.5} strokeDasharray="6 4" label={{ value: 'Freezing 0 °C', position: 'insideTopRight', fill: t.ref, fontSize: 11 }} ifOverflow="hidden" />
          {series.map((s, i) => (
            <Line key={s.name} type="monotone" dataKey={`s${i}`} name={s.name} stroke={colors[i]} strokeWidth={2} dot={false} activeDot={{ r: 4, fill: colors[i], stroke: t.surface, strokeWidth: 2 }} connectNulls />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

/** Predictive Winter Intelligence — the coming week across the watchlist. */
export default function PredictivePage() {
  const { items, status, refresh, updatedAt } = useIntelligence();
  const t = useChartTheme();
  const outlook = useMemo(() => buildOutlook(items), [items]);
  const summary = summarise(outlook, shortDay);
  const top3 = outlook.locations.slice(0, 3);
  const top3Key = top3.map((l) => `${l.lat},${l.lon}`).join('|');
  const [temps, setTemps] = useState({ status: 'idle', series: [] });

  // Daily temperatures for the three highest-risk locations (cached by the backend).
  useEffect(() => {
    if (!top3.length) return undefined;
    const ctrl = new AbortController();
    setTemps((s) => ({ ...s, status: 'loading' }));
    Promise.all(top3.map((l) => api.weather(l.lat, l.lon, { signal: ctrl.signal })))
      .then((ws) =>
        setTemps({
          status: 'ready',
          series: ws.map((w, i) => ({ name: top3[i].name, days: w.daily.filter((d) => d.kind !== 'past') })),
        })
      )
      .catch(() => !ctrl.signal.aborted && setTemps({ status: 'error', series: [] }));
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [top3Key]);

  const peakData = outlook.byDay.map((d) => ({ ...d, day: shortDay(d.date) }));
  const factorData = outlook.factorTotals.filter((f) => f.points > 0).sort((a, b) => b.points - a.points);

  return (
    <div className="page">
      <PageHeader
        icon={CloudSnow}
        eyebrow="Predictive winter intelligence"
        title="7-day winter outlook"
        description="When and where winter risk rises across your watchlist, and what drives it. Rule-based scores applied to the Open-Meteo forecast — not a trained ML model."
        actions={
          <button className="btn" onClick={refresh} disabled={status === 'loading'}>
            <RefreshCw size={16} className={status === 'loading' ? 'spin' : undefined} aria-hidden="true" /> Refresh
          </button>
        }
      />

      {status === 'loading' && outlook.locations.length === 0 && (
        <section className="glass panel">
          <SkeletonRows rows={5} />
        </section>
      )}

      {outlook.locations.length === 0 && status !== 'loading' ? (
        <section className="glass panel">
          <EmptyState icon={CloudSnow} title="No watched locations to forecast" action={<Link className="btn" to="/">Add locations</Link>}>
            <p>Add places to your watchlist on the Command Centre (or ask JARVIS “Add Shimla to my watchlist”).</p>
          </EmptyState>
        </section>
      ) : (
        outlook.locations.length > 0 && (
          <>
            <section className="kpi-row" aria-label="Outlook summary">
              <div className="kpi glass">
                <span className="kpi-label">Highest 7-day risk</span>
                <span className="kpi-value">{outlook.worst.peak.score}</span>
                <span className="kpi-sub">
                  {outlook.worst.name} · {shortDay(outlook.worst.peak.date)}
                </span>
              </div>
              <div className="kpi glass">
                <span className="kpi-label">Location-days ≥ Moderate</span>
                <span className="kpi-value">{outlook.elevatedLocationDays}</span>
                <span className="kpi-sub">
                  of {outlook.locations.length * outlook.dates.length} forecast location-days
                </span>
              </div>
              <div className="kpi glass">
                <span className="kpi-label">Main driver</span>
                <span className="kpi-value kpi-text">{outlook.topFactor.points > 0 ? outlook.topFactor.label : 'None'}</span>
                <span className="kpi-sub">{outlook.topFactor.points > 0 ? `${outlook.topFactor.days} location-days affected` : 'No factor meets a threshold'}</span>
              </div>
              <div className="kpi glass">
                <span className="kpi-label">Locations</span>
                <span className="kpi-value">{outlook.locations.length}</span>
                <span className="kpi-sub">{updatedAt ? `Updated ${fmtDateTime(updatedAt)}` : 'Not updated yet'}</span>
              </div>
            </section>

            {summary && (
              <section className="glass panel forecast-summary" aria-label="Forecast summary">
                <div className="panel-head">
                  <h2 className="section-title">Forecast summary</h2>
                  <DataBadge kind="rule-based" />
                </div>
                <p>{summary}</p>
                <p className="subtle small">Generated from the numbers below. Planning estimate, not an official warning.</p>
              </section>
            )}

            <section className="glass panel" aria-labelledby="heat-title">
              <div className="panel-head">
                <h2 id="heat-title" className="section-title">
                  Risk by day
                </h2>
                <span className="subtle small">Score 0–100 · colour and label show the level</span>
              </div>
              <div className="table-wrap">
                <table className="status-table heat-table">
                  <thead>
                    <tr>
                      <th scope="col">Location</th>
                      {outlook.dates.map((d) => (
                        <th key={d} scope="col" className="num">
                          {shortDay(d)}
                        </th>
                      ))}
                      <th scope="col">Peak</th>
                    </tr>
                  </thead>
                  <tbody>
                    {outlook.locations.map((l) => (
                      <tr key={l.id}>
                        <th scope="row">
                          <Link to={`/risk?lat=${l.lat}&lon=${l.lon}&name=${encodeURIComponent(l.name)}`}>{l.name}</Link>
                        </th>
                        {outlook.dates.map((date) => {
                          const d = l.daily.find((x) => x.date === date);
                          return (
                            <td key={date} className={`heat-cell ${d ? `lvl-${d.level}` : ''}`} title={d ? `${LEVEL_LABEL[d.level]} · ${d.main_factors.join(', ') || 'no factors'}` : 'No data'}>
                              {d ? d.score : '—'}
                              {d && <span className="sr-only"> {LEVEL_LABEL[d.level]}</span>}
                            </td>
                          );
                        })}
                        <td>
                          <RiskBadge level={outlook.levelOf(l.peak.score)} score={l.peak.score} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <div className="chart-grid">
              <ChartCard
                title="Peak risk across the watchlist"
                subtitle="Highest score among watched locations each day. Dashed lines: Moderate / High / Severe thresholds."
                source="rule-based"
                table={{
                  columns: [
                    { key: 'day', label: 'Day' },
                    { key: 'max', label: 'Peak score' },
                    { key: 'level', label: 'Level', format: (v) => LEVEL_LABEL[v] || '—' },
                    { key: 'elevated', label: 'Locations ≥ Moderate' },
                  ],
                  rows: peakData,
                }}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={peakData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid stroke={t.grid} vertical={false} />
                    <XAxis dataKey="day" stroke={t.grid} tick={{ fill: t.axis, fontSize: 11 }} tickLine={false} />
                    <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} stroke={t.grid} tick={{ fill: t.axis, fontSize: 11 }} tickLine={false} />
                    <Tooltip cursor={{ fill: t.grid }} content={<ChartTooltip valueFormat={(v, p) => `${v} · ${LEVEL_LABEL[p.payload.level]} · ${p.payload.elevated} location(s) ≥ Moderate`} />} />
                    {[25, 50, 75].map((y) => (
                      <ReferenceLine key={y} y={y} stroke={t.ref} strokeWidth={1.5} strokeDasharray="6 4" />
                    ))}
                    <Bar dataKey="max" name="Peak risk" maxBarSize={24} radius={[4, 4, 0, 0]} minPointSize={2}>
                      {peakData.map((d) => (
                        <Cell key={d.date} fill={d.level ? t.levels[d.level] : t.grid} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>

              <ChartCard
                title="What drives the risk this week"
                subtitle="Total points each factor contributes across all watched locations and days."
                source="rule-based"
                height={220}
                table={{
                  columns: [
                    { key: 'label', label: 'Factor' },
                    { key: 'points', label: 'Points' },
                    { key: 'days', label: 'Location-days' },
                  ],
                  rows: outlook.factorTotals,
                }}
              >
                {factorData.length === 0 ? (
                  <p className="muted small">No factor meets a risk threshold this week.</p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={factorData} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
                      <CartesianGrid stroke={t.grid} horizontal={false} />
                      <XAxis type="number" stroke={t.grid} tick={{ fill: t.axis, fontSize: 11 }} tickLine={false} />
                      <YAxis type="category" dataKey="label" width={130} stroke={t.grid} tick={{ fill: t.axis, fontSize: 11 }} tickLine={false} />
                      <Tooltip cursor={{ fill: t.grid }} content={<ChartTooltip valueFormat={(v, p) => `${v} pts · ${p.payload.days} location-days`} />} />
                      <Bar dataKey="points" name="Points" fill={t.series1} maxBarSize={20} radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>

              {temps.status === 'ready' && temps.series.length > 0 && <ColdNightsChart series={temps.series} />}
              {temps.status === 'loading' && (
                <section className="glass panel">
                  <SkeletonRows rows={4} />
                </section>
              )}
              {temps.status === 'error' && (
                <section className="glass panel">
                  <p className="muted">Temperature forecast is unavailable right now.</p>
                </section>
              )}
            </div>

            <p className="subtle small source-note">
              Method: AEGIS rule-based engine v1 applied to each calendar day of the Open-Meteo forecast (CC BY 4.0). A trained
              machine-learning forecast is not used; see Risk Analytics → “How the score works”.
            </p>
          </>
        )
      )}
    </div>
  );
}
