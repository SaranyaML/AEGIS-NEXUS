import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowRightLeft, CircleCheck, LoaderCircle, Route as RouteIcon, ShieldAlert, Star, Wallet } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import DataBadge from '../components/ui/DataBadge.jsx';
import RiskBadge from '../components/ui/RiskBadge.jsx';
import { SkeletonRows } from '../components/ui/Skeleton.jsx';
import GlobeViewer from '../components/globe/GlobeViewer.jsx';
import ChartCard, { ChartTooltip } from '../components/charts/ChartCard.jsx';
import { api, isApiConfigured } from '../services/api.js';
import { useChartTheme } from '../hooks/useChartTheme.js';
import { usePreferences } from '../context/PreferencesContext.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { fmtTemp, fmtVis } from '../utils/weather.js';
import { estimateBudget, inr } from '../utils/budget.js';

const MODES = [
  { id: 'road', label: 'Road', note: 'Routed with OSRM (OpenStreetMap)' },
  { id: 'train', label: 'Train', note: 'Planning estimate — no live rail data' },
  { id: 'flight', label: 'Flight', note: 'Planning estimate — no live flight data' },
];

const pad = (n) => String(n).padStart(2, '0');
/** Value for <input type="datetime-local"> in the user's local time. */
const toLocalInput = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const fmtWhen = (iso) =>
  new Date(iso).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const fmtDuration = (min) => `${Math.floor(min / 60)} h ${min % 60} min`;

function DepartureChart({ options, chosen }) {
  const t = useChartTheme();
  const data = options.map((o) => ({
    ...o,
    when: new Date(o.depart).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  }));
  return (
    <ChartCard
      title="Route risk by departure time"
      subtitle="Highest point risk along the route for departures within ±6 h of your chosen time."
      source="rule-based"
      height={200}
      table={{
        columns: [
          { key: 'when', label: 'Depart' },
          { key: 'score', label: 'Route risk' },
          { key: 'fog_points', label: 'Points with fog' },
        ],
        rows: data,
      }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid stroke={t.grid} vertical={false} />
          <XAxis dataKey="when" stroke={t.grid} tick={{ fill: t.axis, fontSize: 11 }} tickLine={false} />
          <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} stroke={t.grid} tick={{ fill: t.axis, fontSize: 11 }} tickLine={false} />
          <Tooltip cursor={{ fill: t.grid }} content={<ChartTooltip valueFormat={(v) => `${v} / 100`} />} />
          {[25, 50, 75].map((y) => (
            <ReferenceLine key={y} y={y} stroke={t.ref} strokeWidth={1.5} strokeDasharray="6 4" />
          ))}
          <Bar dataKey="score" name="Route risk" maxBarSize={24} radius={[4, 4, 0, 0]} minPointSize={2}>
            {data.map((d) => (
              <Cell key={d.depart} fill={t.levels[d.level]} fillOpacity={d.offset_hours === chosen ? 1 : 0.55} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

function BudgetPanel({ plan }) {
  const [travellers, setTravellers] = useState(1);
  const [a, setA] = useState(plan.budget.assumptions);
  useEffect(() => setA(plan.budget.assumptions), [plan]);
  const b = useMemo(
    () => estimateBudget(plan.distance_km, plan.duration_min, plan.mode, travellers, a),
    [plan, travellers, a]
  );
  const num = (key, label, step = 1) => (
    <label className="assump">
      <span>{label}</span>
      <input
        className="field"
        type="number"
        min="0"
        step={step}
        value={a[key]}
        onChange={(e) => setA({ ...a, [key]: Math.max(0, Number(e.target.value) || 0) })}
      />
    </label>
  );
  return (
    <section className="glass panel" aria-labelledby="budget-title">
      <div className="panel-head">
        <h2 id="budget-title" className="section-title">
          <Wallet size={18} aria-hidden="true" /> Estimated budget (one way)
        </h2>
        <DataBadge kind="estimate" />
      </div>
      <div className="budget-grid">
        <table className="status-table">
          <tbody>
            {b.items.map((i) => (
              <tr key={i.label}>
                <th scope="row">{i.label}</th>
                <td className="muted small">{i.basis}</td>
                <td className="num">{inr(i.amount)}</td>
              </tr>
            ))}
            <tr className="total-row">
              <th scope="row">Total</th>
              <td className="muted small">{travellers > 1 ? `${inr(b.perPerson)} per person` : ''}</td>
              <td className="num">{inr(b.total)}</td>
            </tr>
          </tbody>
        </table>
        <div className="assumptions">
          <label className="assump">
            <span>Travellers</span>
            <input className="field" type="number" min="1" max="20" value={travellers} onChange={(e) => setTravellers(Math.min(20, Math.max(1, Number(e.target.value) || 1)))} />
          </label>
          {plan.mode === 'road' && (
            <>
              {num('car_km_per_litre', 'Car mileage (km/L)')}
              {num('fuel_price_per_litre', 'Fuel price (₹/L)')}
              {num('toll_per_km', 'Tolls (₹/km)', 0.1)}
            </>
          )}
          {plan.mode === 'train' && num('train_fare_per_km', 'Fare (₹/km)', 0.1)}
          {plan.mode === 'flight' && num('flight_fare_per_km', 'Fare (₹/km)', 0.5)}
          {num('food_per_traveller_per_4h', 'Food per stop (₹)')}
        </div>
      </div>
      <p className="subtle small">{plan.budget.label} Edit the assumptions to match your trip.</p>
    </section>
  );
}

/** NEXUS Travel — route planning with weather and winter risk along the way. */
export default function TravelPage() {
  const [params, setParams] = useSearchParams();
  const { reduceMotion } = usePreferences();
  const { addToWatchlist, logActivity } = useWorkspace();
  const toast = useToast();
  const t = useChartTheme();

  const [form, setForm] = useState(() => ({
    from: params.get('from') || '',
    to: params.get('to') || '',
    mode: MODES.some((m) => m.id === params.get('mode')) ? params.get('mode') : 'road',
    depart: toLocalInput(new Date()),
  }));
  const [state, setState] = useState({ status: 'idle' });

  const plan = state.plan;

  const run = async (f) => {
    if (!f.from.trim() || !f.to.trim()) return;
    setState({ status: 'loading' });
    try {
      const result = await api.travelPlan({
        origin: { name: f.from.trim() },
        destination: { name: f.to.trim() },
        mode: f.mode,
        depart: new Date(f.depart).toISOString(),
      });
      setState({ status: 'ready', plan: result });
      logActivity('route', `Route ${f.from.trim()} → ${f.to.trim()} (${f.mode})`, `/travel?from=${encodeURIComponent(f.from.trim())}&to=${encodeURIComponent(f.to.trim())}&mode=${f.mode}`);
    } catch (err) {
      setState({ status: 'error', error: err.message });
    }
  };

  // Plan automatically when opened with ?from=&to= (dashboard, JARVIS, Christmas Explorer).
  useEffect(() => {
    const from = params.get('from');
    const to = params.get('to');
    if (from && to && isApiConfigured()) {
      const f = { ...form, from, to, mode: MODES.some((m) => m.id === params.get('mode')) ? params.get('mode') : form.mode };
      setForm(f);
      run(f);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.get('from'), params.get('to'), params.get('mode')]);

  const onSubmit = (e) => {
    e.preventDefault();
    setParams({ from: form.from.trim(), to: form.to.trim(), mode: form.mode });
    // If the URL didn't change (same route, new time), plan directly.
    if (params.get('from') === form.from.trim() && params.get('to') === form.to.trim() && params.get('mode') === form.mode) run(form);
  };

  const markers = useMemo(
    () =>
      (plan?.points || [])
        .filter((p) => p.available)
        .map((p, i, arr) => ({
          id: `${i}`,
          lat: p.lat,
          lon: p.lon,
          label: i === 0 || i === arr.length - 1 ? `${p.label} · ${p.score}` : `${p.score}`,
          color: t.levels[p.level.id],
        })),
    [plan, t]
  );

  if (!isApiConfigured()) {
    return (
      <div className="page">
        <PageHeader icon={RouteIcon} title="NEXUS Travel" />
        <section className="glass panel">
          <EmptyState icon={RouteIcon} title="Backend not configured">
            <p>Set VITE_API_URL (frontend/.env.local locally, or the hosting environment) and start the backend to plan routes.</p>
          </EmptyState>
        </section>
      </div>
    );
  }

  return (
    <div className="page">
      <PageHeader
        icon={RouteIcon}
        eyebrow="Smart winter travel"
        title="NEXUS Travel"
        description="Plan a journey and see the weather and winter risk you'll meet along the way. Planning only — no live traffic, schedules, prices or bookings."
      />

      <form className="glass panel travel-form" onSubmit={onSubmit}>
        <label className="tf-field">
          <span>From</span>
          <input className="field" value={form.from} maxLength={80} placeholder="e.g. Guntur" onChange={(e) => setForm({ ...form, from: e.target.value })} required />
        </label>
        <button
          type="button"
          className="icon-btn tf-swap"
          aria-label="Swap start and destination"
          onClick={() => setForm({ ...form, from: form.to, to: form.from })}
        >
          <ArrowRightLeft size={18} />
        </button>
        <label className="tf-field">
          <span>To</span>
          <input className="field" value={form.to} maxLength={80} placeholder="e.g. Hyderabad" onChange={(e) => setForm({ ...form, to: e.target.value })} required />
        </label>
        <label className="tf-field">
          <span>Departure (your local time)</span>
          <input className="field" type="datetime-local" value={form.depart} onChange={(e) => setForm({ ...form, depart: e.target.value })} required />
        </label>
        <fieldset className="tf-field tf-modes">
          <legend>Mode</legend>
          <div className="segmented" role="radiogroup">
            {MODES.map((m) => (
              <label key={m.id} className={`segmented-option ${form.mode === m.id ? 'is-selected' : ''}`} title={m.note}>
                <input type="radio" name="mode" checked={form.mode === m.id} onChange={() => setForm({ ...form, mode: m.id })} />
                {m.label}
              </label>
            ))}
          </div>
        </fieldset>
        <button className="btn btn-primary tf-submit" type="submit" disabled={state.status === 'loading'}>
          {state.status === 'loading' ? <LoaderCircle size={16} className="spin" /> : <RouteIcon size={16} />} Plan route
        </button>
        <p className="subtle small tf-note">{MODES.find((m) => m.id === form.mode).note}.</p>
      </form>

      {state.status === 'idle' && (
        <section className="glass panel">
          <EmptyState
            icon={RouteIcon}
            title="Plan a journey"
            action={
              <Link className="btn" to="/travel?from=Guntur&to=Hyderabad&mode=road">
                Try Guntur → Hyderabad
              </Link>
            }
          >
            <p>Enter a start and destination. AEGIS samples the forecast at the time you would reach each point on the route.</p>
          </EmptyState>
        </section>
      )}
      {state.status === 'loading' && (
        <section className="glass panel">
          <SkeletonRows rows={5} />
        </section>
      )}
      {state.status === 'error' && (
        <section className="glass panel">
          <EmptyState icon={ShieldAlert} title="Could not plan this route">
            <p>{state.error}</p>
          </EmptyState>
        </section>
      )}

      {state.status === 'ready' && plan && (
        <>
          <div className="travel-top">
            <section className="glass panel travel-summary" aria-labelledby="trip-title">
              <h2 id="trip-title" className="section-title">
                {plan.origin.name} → {plan.destination.name}
              </h2>
              <dl className="kv-grid">
                <div>
                  <dt>Distance</dt>
                  <dd>
                    {plan.distance_km} km{plan.route_kind === 'estimate' && ' (est.)'}
                  </dd>
                </div>
                <div>
                  <dt>Duration</dt>
                  <dd>
                    {fmtDuration(plan.duration_min)}
                    {plan.mode === 'road' ? ', no traffic' : ' (est.)'}
                  </dd>
                </div>
                <div>
                  <dt>Depart</dt>
                  <dd>{fmtWhen(plan.depart)}</dd>
                </div>
                <div>
                  <dt>Arrive (approx.)</dt>
                  <dd>{fmtWhen(plan.arrive)}</dd>
                </div>
              </dl>
              <div className="route-risk">
                <span className="muted small">Route winter risk</span>
                {plan.route_risk.score !== null ? (
                  <RiskBadge level={plan.route_risk.level} score={plan.route_risk.score} size="lg" />
                ) : (
                  <span className="badge badge-muted">No forecast for this time</span>
                )}
                {plan.route_risk.main_factors.length > 0 && <span className="small">Main factors: {plan.route_risk.main_factors.join(', ')}</span>}
              </div>
              {plan.advice && (
                <p className="advice">
                  <strong>Departure advice:</strong> {plan.advice}
                </p>
              )}
              {plan.notes.map((n) => (
                <p key={n} className="disclaimer">
                  {n}
                </p>
              ))}
              <p className="subtle small">
                Route: {plan.route_source}. Weather: {plan.weather_source}. {plan.disclaimer}
              </p>
              <div className="place-actions">
                <Link
                  className="btn btn-small"
                  to={`/risk?lat=${plan.destination.lat.toFixed(4)}&lon=${plan.destination.lon.toFixed(4)}&name=${encodeURIComponent(plan.destination.name)}`}
                >
                  Destination risk analysis
                </Link>
                <button
                  className="btn btn-small"
                  onClick={() => {
                    const r = addToWatchlist(plan.destination.name, { lat: plan.destination.lat, lon: plan.destination.lon });
                    toast.show(r.ok ? `${plan.destination.name} added to your watchlist.` : r.reason, r.ok ? 'success' : 'info');
                  }}
                >
                  <Star size={14} aria-hidden="true" /> Watch destination
                </button>
              </div>
            </section>

            <div className="travel-globe">
              <GlobeViewer route={plan.geometry} markers={markers} reduceMotion={reduceMotion} />
              <div className="globe-legend">
                <strong>Risk at arrival time</strong>
                <span className="small">Markers show the score where you'd be at that time.</span>
              </div>
            </div>
          </div>

          <div className="chart-grid">
            {plan.departure_options.length > 1 && <DepartureChart options={plan.departure_options} chosen={0} />}
            <section className="glass panel" aria-labelledby="along-title">
              <h2 id="along-title" className="section-title">
                Conditions along the route
              </h2>
              <div className="table-wrap">
                <table className="status-table">
                  <thead>
                    <tr>
                      <th scope="col">Point</th>
                      <th scope="col">You arrive</th>
                      <th scope="col">Temp</th>
                      <th scope="col">Visibility</th>
                      <th scope="col">Risk</th>
                    </tr>
                  </thead>
                  <tbody>
                    {plan.points.map((p) => (
                      <tr key={`${p.km}-${p.label}`}>
                        <th scope="row">{p.label}</th>
                        <td>{new Date(p.eta).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
                        <td>{p.available ? fmtTemp(p.temperature) : '—'}</td>
                        <td>{p.available ? fmtVis(p.visibility) : '—'}</td>
                        <td>{p.available ? <RiskBadge level={p.level} score={p.score} /> : <span className="subtle small">No forecast</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          <div className="chart-grid">
            <section className="glass panel" aria-labelledby="check-title">
              <h2 id="check-title" className="section-title">
                Journey checklist
              </h2>
              <ul className="jv-checklist travel-checklist">
                {plan.checklist.map((c) => (
                  <li key={c}>
                    <CircleCheck size={16} aria-hidden="true" /> {c}
                  </li>
                ))}
              </ul>
            </section>
            <BudgetPanel plan={plan} />
          </div>
        </>
      )}
    </div>
  );
}
