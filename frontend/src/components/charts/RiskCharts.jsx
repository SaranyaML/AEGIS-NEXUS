import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import ChartCard, { ChartTooltip } from './ChartCard.jsx';
import { useChartTheme } from '../../hooks/useChartTheme.js';
import { fmtMm, fmtTemp1, fmtVis, shortDay, shortHour } from '../../utils/weather.js';

/* Shared axis/grid props — recessive, hairline, solid. */
const axisProps = (t) => ({
  stroke: t.grid,
  tick: { fill: t.axis, fontSize: 11 },
  tickLine: false,
  axisLine: { stroke: t.grid },
});
const gridProps = (t) => ({ stroke: t.grid, strokeDasharray: '0', vertical: false });
const refLabel = (t, value) => ({ value, position: 'insideTopRight', fill: t.ref, fontSize: 11 });
const activeDot = (t, color) => ({ r: 4, fill: color, stroke: t.surface, strokeWidth: 2 });

const LEVEL_LABEL = { low: 'Low', moderate: 'Moderate', high: 'High', severe: 'Severe' };

/** Daily risk score (0–100) for the coming week; bars coloured by risk level (status colours + labels). */
export function DailyRiskChart({ daily }) {
  const t = useChartTheme();
  const data = daily.map((d) => ({ ...d, day: shortDay(d.date) }));
  return (
    <ChartCard
      title="Risk forecast — next 7 days"
      subtitle="Rule-based daily score (0–100). Dashed lines mark the Moderate / High / Severe thresholds."
      source="rule-based"
      table={{
        columns: [
          { key: 'day', label: 'Day' },
          { key: 'score', label: 'Score' },
          { key: 'level', label: 'Level', format: (v) => LEVEL_LABEL[v] },
          { key: 'main_factors', label: 'Main factors', format: (v) => (v.length ? v.join(', ') : 'None') },
        ],
        rows: data,
      }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid {...gridProps(t)} />
          <XAxis dataKey="day" {...axisProps(t)} />
          <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} {...axisProps(t)} />
          <Tooltip
            cursor={{ fill: t.grid }}
            content={
              <ChartTooltip
                valueFormat={(v, p) => `${v} · ${LEVEL_LABEL[p.payload.level]}`}
              />
            }
          />
          {[25, 50, 75].map((y) => (
            <ReferenceLine key={y} y={y} stroke={t.ref} strokeWidth={1.5} strokeDasharray="6 4" ifOverflow="extendDomain" />
          ))}
          <Bar dataKey="score" name="Risk score" maxBarSize={24} radius={[4, 4, 0, 0]} minPointSize={2}>
            {data.map((d) => (
              <Cell key={d.date} fill={t.levels[d.level]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

/** Daily max/min temperature for the past week and the coming week, with "today" marked. */
export function TemperatureChart({ daily }) {
  const t = useChartTheme();
  const data = daily.map((d) => ({ ...d, day: shortDay(d.date) }));
  const today = data.find((d) => d.kind === 'today');
  return (
    <ChartCard
      title="Temperature — past and next 7 days"
      subtitle="Daily maximum and minimum (°C). Values left of “Today” are modelled recent days."
      source="forecast"
      legend={[
        { label: 'Daily maximum', color: t.series2 },
        { label: 'Daily minimum', color: t.series1 },
      ]}
      table={{
        columns: [
          { key: 'day', label: 'Day' },
          { key: 'temp_max', label: 'Max', format: fmtTemp1 },
          { key: 'temp_min', label: 'Min', format: fmtTemp1 },
          { key: 'description', label: 'Conditions' },
        ],
        rows: data,
      }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
          <CartesianGrid {...gridProps(t)} />
          <XAxis dataKey="day" {...axisProps(t)} interval="preserveStartEnd" minTickGap={24} />
          <YAxis {...axisProps(t)} unit="°" />
          <Tooltip content={<ChartTooltip valueFormat={fmtTemp1} />} cursor={{ stroke: t.ref, strokeWidth: 1 }} />
          {today && <ReferenceLine x={today.day} stroke={t.ref} strokeWidth={1.5} strokeDasharray="6 4" label={refLabel(t, 'Today')} />}
          <Line type="monotone" dataKey="temp_max" name="Max" stroke={t.series2} strokeWidth={2} dot={false} activeDot={activeDot(t, t.series2)} />
          <Line type="monotone" dataKey="temp_min" name="Min" stroke={t.series1} strokeWidth={2} dot={false} activeDot={activeDot(t, t.series1)} />
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

/** Daily minimum temperature this year vs the same dates last year (ERA5 archive). */
export function HistoryChart({ history }) {
  const t = useChartTheme();
  const data = history.days.map((d) => ({ ...d, day: shortDay(d.date) }));
  const valid = data.filter((d) => typeof d.temp_min === 'number' && typeof d.last_year_temp_min === 'number');
  const avgDiff = valid.length
    ? valid.reduce((s, d) => s + (d.temp_min - d.last_year_temp_min), 0) / valid.length
    : null;
  return (
    <ChartCard
      title="Historical comparison — nights vs last year"
      subtitle={
        avgDiff === null
          ? 'Daily minimum temperature, this year vs the same dates last year.'
          : `Nights average ${Math.abs(avgDiff).toFixed(1)} °C ${avgDiff < 0 ? 'colder' : 'warmer'} than the same dates last year.`
      }
      source="historical"
      legend={[
        { label: 'This year (forecast/modelled)', color: t.series1 },
        { label: 'Last year (ERA5 archive)', color: t.series3 },
      ]}
      table={{
        columns: [
          { key: 'day', label: 'Day' },
          { key: 'temp_min', label: 'Min this year', format: fmtTemp1 },
          { key: 'last_year_temp_min', label: 'Min last year', format: fmtTemp1 },
          { key: 'last_year_date', label: 'Last-year date' },
        ],
        rows: data,
      }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
          <CartesianGrid {...gridProps(t)} />
          <XAxis dataKey="day" {...axisProps(t)} interval="preserveStartEnd" minTickGap={24} />
          <YAxis {...axisProps(t)} unit="°" />
          <Tooltip content={<ChartTooltip valueFormat={fmtTemp1} />} cursor={{ stroke: t.ref, strokeWidth: 1 }} />
          <Line type="monotone" dataKey="temp_min" name="This year" stroke={t.series1} strokeWidth={2} dot={false} activeDot={activeDot(t, t.series1)} />
          <Line type="monotone" dataKey="last_year_temp_min" name="Last year" stroke={t.series3} strokeWidth={2} dot={false} activeDot={activeDot(t, t.series3)} />
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

/** Daily precipitation totals with the IMD "moderate" band threshold. */
export function PrecipitationChart({ daily }) {
  const t = useChartTheme();
  const data = daily.filter((d) => d.kind !== 'past').map((d) => ({ ...d, day: shortDay(d.date) }));
  const max = Math.max(0, ...data.map((d) => d.precipitation || 0));
  return (
    <ChartCard
      title="Precipitation — next 7 days"
      subtitle={max === 0 ? 'No precipitation forecast this week.' : 'Daily total (mm).'}
      source="forecast"
      height={200}
      table={{
        columns: [
          { key: 'day', label: 'Day' },
          { key: 'precipitation', label: 'Rain / melt', format: fmtMm },
          { key: 'snowfall', label: 'Snowfall', format: (v) => (typeof v === 'number' ? `${v.toFixed(1)} cm` : '—') },
        ],
        rows: data,
      }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid {...gridProps(t)} />
          <XAxis dataKey="day" {...axisProps(t)} />
          <YAxis {...axisProps(t)} domain={[0, Math.max(20, Math.ceil(max * 1.2))]} unit=" mm" width={60} />
          <Tooltip cursor={{ fill: t.grid }} content={<ChartTooltip valueFormat={fmtMm} />} />
          <ReferenceLine y={15.6} stroke={t.ref} strokeWidth={1.5} strokeDasharray="6 4" label={refLabel(t, 'Moderate 15.6 mm')} />
          <Bar dataKey="precipitation" name="Precipitation" fill={t.series1} maxBarSize={24} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

/** Hourly visibility for the next 48 hours with fog thresholds. */
export function VisibilityChart({ hourly }) {
  const t = useChartTheme();
  const data = hourly.map((h) => ({ ...h, hour: shortHour(h.time), visibilityKm: h.visibility == null ? null : h.visibility / 1000 }));
  const hasData = data.some((d) => d.visibilityKm !== null);
  return (
    <ChartCard
      title="Visibility — next 48 hours"
      subtitle={hasData ? 'Kilometres, local time. Below 1 km is fog; below 0.2 km is dense fog.' : 'Visibility data is not available for this location.'}
      source="forecast"
      height={200}
      table={{
        columns: [
          { key: 'time', label: 'Time', format: (v) => new Date(v).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' }) },
          { key: 'visibility', label: 'Visibility', format: fmtVis },
          { key: 'humidity', label: 'Humidity', format: (v) => (v == null ? '—' : `${v}%`) },
        ],
        rows: data,
      }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
          <CartesianGrid {...gridProps(t)} />
          <XAxis dataKey="hour" {...axisProps(t)} interval="preserveStartEnd" minTickGap={32} />
          <YAxis {...axisProps(t)} domain={[0, 'auto']} unit=" km" width={56} />
          <Tooltip content={<ChartTooltip valueFormat={(v) => fmtVis(v * 1000)} />} cursor={{ stroke: t.ref, strokeWidth: 1 }} />
          <ReferenceLine y={1} stroke={t.ref} strokeWidth={1.5} strokeDasharray="6 4" label={refLabel(t, 'Fog 1 km')} />
          <Line type="monotone" dataKey="visibilityKm" name="Visibility" stroke={t.series1} strokeWidth={2} dot={false} connectNulls activeDot={activeDot(t, t.series1)} />
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
