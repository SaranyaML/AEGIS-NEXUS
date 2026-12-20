import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Globe, LoaderCircle, Printer, RefreshCw, Search, ShieldAlert, Star } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import DataBadge from '../components/ui/DataBadge.jsx';
import RiskBadge from '../components/ui/RiskBadge.jsx';
import { SkeletonRows } from '../components/ui/Skeleton.jsx';
import {
  DailyRiskChart,
  HistoryChart,
  PrecipitationChart,
  TemperatureChart,
  VisibilityChart,
} from '../components/charts/RiskCharts.jsx';
import { api, isApiConfigured } from '../services/api.js';
import { searchPlaces } from '../services/geocoding.js';
import { useIntelligence } from '../context/IntelligenceContext.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { fmtDateTime, fmtPct, fmtTemp, fmtVis, fmtWind } from '../utils/weather.js';

const QUALITY_TEXT = {
  good: 'All five factors had forecast data.',
  partial: 'Some factors had no data; the score may be understated.',
  poor: 'Most factors had no data; treat this score with caution.',
};

/** Loads risk + weather + history for one location. */
function useLocationIntel(loc, reloadKey) {
  const [state, setState] = useState({ status: 'idle' });
  useEffect(() => {
    if (!loc) {
      setState({ status: 'idle' });
      return undefined;
    }
    const ctrl = new AbortController();
    setState({ status: 'loading' });
    Promise.all([
      api.risk(loc.lat, loc.lon, loc.name, { signal: ctrl.signal }),
      api.weather(loc.lat, loc.lon, { signal: ctrl.signal }),
      api.history(loc.lat, loc.lon, { signal: ctrl.signal }).catch(() => null), // history is optional
    ])
      .then(([risk, weather, history]) => setState({ status: 'ready', risk, weather, history }))
      .catch((err) => {
        if (!ctrl.signal.aborted) setState({ status: 'error', error: err.message });
      });
    return () => ctrl.abort();
  }, [loc?.lat, loc?.lon, loc?.name, reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}

function FactorRow({ f }) {
  const pct = f.max_points ? (f.points / f.max_points) * 100 : 0;
  return (
    <li className={`factor ${f.points > 0 ? 'is-active' : ''}`}>
      <div className="factor-head">
        <span className="factor-label">{f.label}</span>
        <span className="factor-points">
          {f.points}
          <span className="subtle"> / {f.max_points}</span>
        </span>
      </div>
      <div className="meter" role="img" aria-label={`${f.points} of ${f.max_points} points`}>
        <span style={{ width: `${pct}%` }} />
      </div>
      <p className="factor-expl">{f.explanation}</p>
      {f.notes.map((n) => (
        <p key={n} className="factor-note">
          {n}
        </p>
      ))}
    </li>
  );
}

export default function RiskPage() {
  const [params, setParams] = useSearchParams();
  const { items, refresh: refreshWatchlist, status: watchStatus } = useIntelligence();
  const { addToWatchlist, logActivity } = useWorkspace();
  const toast = useToast();
  const [method, setMethod] = useState(null);
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  // Selected location: from the URL, otherwise the first watched location with coordinates.
  const urlLoc =
    params.get('lat') && params.get('lon')
      ? { lat: Number(params.get('lat')), lon: Number(params.get('lon')), name: params.get('name') || 'Selected location' }
      : null;
  const firstWatched = items.find((i) => i.result?.ok);
  const loc = urlLoc || (firstWatched ? { lat: firstWatched.result.lat, lon: firstWatched.result.lon, name: firstWatched.name } : null);

  const intel = useLocationIntel(isApiConfigured() ? loc : null, reloadKey);

  useEffect(() => {
    if (!isApiConfigured()) return;
    api.methodology().then(setMethod).catch(() => setMethod(null));
  }, []);

  const selectLocation = (l) => {
    setParams({ lat: l.lat.toFixed(4), lon: l.lon.toFixed(4), name: l.name });
  };

  const onSearch = async (e) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setSearching(true);
    try {
      const [first] = await searchPlaces(q, { limit: 1 });
      if (!first) toast.show(`No place found for “${q}”.`, 'error');
      else {
        selectLocation({ lat: first.lat, lon: first.lon, name: first.name });
        logActivity('analysis', `Analysed ${first.name}`, `/risk?lat=${first.lat.toFixed(4)}&lon=${first.lon.toFixed(4)}&name=${encodeURIComponent(first.name)}`);
        setQuery('');
      }
    } catch (err) {
      toast.show(err.message, 'error');
    } finally {
      setSearching(false);
    }
  };

  const watch = () => {
    const r = addToWatchlist(loc.name, { lat: loc.lat, lon: loc.lon });
    toast.show(r.ok ? `${loc.name} added to your watchlist.` : r.reason, r.ok ? 'success' : 'error');
  };

  if (!isApiConfigured()) {
    return (
      <div className="page">
        <PageHeader icon={ShieldAlert} eyebrow="Winter risk intelligence" title="Risk Analytics" />
        <section className="glass panel">
          <EmptyState icon={ShieldAlert} title="Backend not configured">
            <p>Set VITE_API_URL (frontend/.env.local locally, or the hosting environment) and start the backend to see live risk analysis.</p>
          </EmptyState>
        </section>
      </div>
    );
  }

  const risk = intel.risk;
  const comparison = items.filter((i) => i.result?.ok).sort((a, b) => b.result.assessment.score - a.result.assessment.score);

  return (
    <div className="page risk-page">
      <PageHeader
        icon={ShieldAlert}
        eyebrow="Winter risk intelligence"
        title={loc ? `Risk Analytics — ${loc.name}` : 'Risk Analytics'}
        description="Transparent, rule-based winter-risk scores from live forecast data. Every point is explained."
        actions={
          <div className="risk-actions no-print">
            <form className="inline-form" role="search" onSubmit={onSearch}>
              <label htmlFor="risk-search" className="sr-only">
                Analyse a location
              </label>
              <input
                id="risk-search"
                className="field"
                placeholder="Analyse a location…"
                value={query}
                maxLength={120}
                onChange={(e) => setQuery(e.target.value)}
              />
              <button className="btn btn-primary" type="submit" disabled={!query.trim() || searching}>
                {searching ? <LoaderCircle size={16} className="spin" /> : <Search size={16} />}
                <span className="sr-only">Analyse</span>
              </button>
            </form>
          </div>
        }
      />

      {comparison.length > 0 && (
        <nav className="loc-tabs no-print" aria-label="Watched locations">
          {comparison.map((i) => {
            const active =
              !!loc &&
              (i.name.toLowerCase() === loc.name.toLowerCase() ||
                (Math.abs(i.result.lat - loc.lat) < 0.02 && Math.abs(i.result.lon - loc.lon) < 0.02));
            return (
              <button
                key={i.id}
                className={`chip ${active ? 'is-selected' : ''}`}
                aria-pressed={active}
                onClick={() => selectLocation({ lat: i.result.lat, lon: i.result.lon, name: i.name })}
              >
                {i.name} · {i.result.assessment.score}
              </button>
            );
          })}
        </nav>
      )}

      {!loc && (
        <section className="glass panel">
          <EmptyState icon={ShieldAlert} title="Choose a location to analyse">
            <p>Search above, or add locations to your watchlist on the Command Centre.</p>
          </EmptyState>
        </section>
      )}

      {loc && intel.status === 'loading' && (
        <section className="glass panel">
          <SkeletonRows rows={5} />
        </section>
      )}

      {loc && intel.status === 'error' && (
        <section className="glass panel">
          <EmptyState
            icon={ShieldAlert}
            title="Could not load risk analysis"
            action={
              <button className="btn" onClick={() => setReloadKey((k) => k + 1)}>
                <RefreshCw size={16} /> Try again
              </button>
            }
          >
            <p>{intel.error}</p>
          </EmptyState>
        </section>
      )}

      {intel.status === 'ready' && risk && (
        <>
          <div className="risk-top">
            {/* Summary */}
            <section className="glass panel risk-summary" aria-labelledby="summary-title">
              <h2 id="summary-title" className="sr-only">
                Risk summary
              </h2>
              <div className="risk-hero">
                <div className={`risk-score level-${risk.level.id}`}>
                  <span className="risk-score-num">{risk.score}</span>
                  <span className="risk-score-max">/ 100</span>
                </div>
                <div className="risk-hero-meta">
                  <RiskBadge level={risk.level} size="lg" />
                  <p className="muted">
                    {risk.main_factors.length ? `Driven by ${risk.main_factors.join(', ').toLowerCase()}.` : 'No winter-risk factor met a threshold.'}
                  </p>
                </div>
              </div>

              <dl className="kv-grid">
                <div>
                  <dt>Now</dt>
                  <dd>
                    {fmtTemp(risk.current.temperature)} · {risk.current.description}
                  </dd>
                </div>
                <div>
                  <dt>Feels like</dt>
                  <dd>{fmtTemp(risk.current.apparent)}</dd>
                </div>
                <div>
                  <dt>Humidity</dt>
                  <dd>{fmtPct(risk.current.humidity)}</dd>
                </div>
                <div>
                  <dt>Visibility</dt>
                  <dd>{fmtVis(risk.current.visibility)}</dd>
                </div>
                <div>
                  <dt>Wind / gusts</dt>
                  <dd>
                    {fmtWind(risk.current.wind)} / {fmtWind(risk.current.gust)}
                  </dd>
                </div>
                <div>
                  <dt>Window</dt>
                  <dd>
                    Next {risk.window.hours} h ({risk.window.timezone})
                  </dd>
                </div>
              </dl>

              <div className="risk-meta">
                <DataBadge kind="rule-based" />
                <span className={`badge ${risk.data_quality.rating === 'good' ? 'badge-success' : 'badge-warning'}`}>
                  Data quality: {risk.data_quality.rating}
                </span>
                <span className="subtle small">Generated {fmtDateTime(risk.generated_at)}</span>
              </div>
              <p className="subtle small">{QUALITY_TEXT[risk.data_quality.rating]}</p>
              <p className="disclaimer">
                {risk.disclaimer} Follow your national meteorological service and local authorities.
              </p>

              <div className="place-actions no-print">
                <button className="btn" onClick={() => { setReloadKey((k) => k + 1); }}>
                  <RefreshCw size={16} aria-hidden="true" /> Refresh
                </button>
                <button className="btn" onClick={watch}>
                  <Star size={16} aria-hidden="true" /> Watch
                </button>
                <Link className="btn" to={`/earth?q=${encodeURIComponent(loc.name)}`}>
                  <Globe size={16} aria-hidden="true" /> View on globe
                </Link>
                <button className="btn" onClick={() => window.print()}>
                  <Printer size={16} aria-hidden="true" /> Print report
                </button>
              </div>
            </section>

            {/* Factor breakdown */}
            <section className="glass panel" aria-labelledby="factors-title">
              <h2 id="factors-title" className="section-title">
                Contributing factors
              </h2>
              <ul className="factor-list">
                {risk.factors.map((f) => (
                  <FactorRow key={f.id} f={f} />
                ))}
              </ul>
              <h3 className="sub-title">Recommended precautions</h3>
              <ul className="precautions">
                {risk.precautions.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </section>
          </div>

          <div className="chart-grid">
            <DailyRiskChart daily={risk.daily} />
            <TemperatureChart daily={intel.weather.daily} />
            {intel.history ? (
              <HistoryChart history={intel.history} />
            ) : (
              <section className="glass panel">
                <p className="muted">Historical comparison is unavailable right now.</p>
              </section>
            )}
            <VisibilityChart hourly={intel.weather.hourly} />
            <PrecipitationChart daily={intel.weather.daily} />
          </div>
          <p className="subtle small source-note">
            Weather data: {intel.weather.source.name} ({intel.weather.source.license}), fetched {fmtDateTime(intel.weather.source.fetched_at)}.{' '}
            {intel.weather.source.note}
          </p>
        </>
      )}

      {/* Location comparison */}
      {comparison.length > 1 && (
        <section className="glass panel" aria-labelledby="compare-title">
          <div className="panel-head">
            <h2 id="compare-title" className="section-title">
              Location comparison
            </h2>
            <button className="btn no-print" onClick={refreshWatchlist} disabled={watchStatus === 'loading'}>
              <RefreshCw size={16} className={watchStatus === 'loading' ? 'spin' : undefined} aria-hidden="true" /> Refresh all
            </button>
          </div>
          <div className="table-wrap">
            <table className="status-table">
              <thead>
                <tr>
                  <th scope="col">Location</th>
                  <th scope="col">Risk</th>
                  <th scope="col">Main factors</th>
                  <th scope="col">Now</th>
                  <th scope="col">Visibility</th>
                  <th scope="col">7-day peak</th>
                </tr>
              </thead>
              <tbody>
                {comparison.map((i) => {
                  const a = i.result.assessment;
                  const peak = Math.max(...a.daily.map((d) => d.score));
                  return (
                    <tr key={i.id}>
                      <th scope="row">
                        <button className="link-btn" onClick={() => selectLocation({ lat: i.result.lat, lon: i.result.lon, name: i.name })}>
                          {i.name}
                        </button>
                      </th>
                      <td>
                        <RiskBadge level={a.level} score={a.score} />
                      </td>
                      <td className="muted">{a.main_factors.join(', ') || 'None'}</td>
                      <td>{fmtTemp(a.current.temperature)}</td>
                      <td>{fmtVis(a.current.visibility)}</td>
                      <td>{peak}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Methodology */}
      {method && (
        <details className="glass panel methodology">
          <summary>
            <strong>How the score works</strong> — {method.method.description}
          </summary>
          <p className="muted small">Window: {method.window}</p>
          <div className="table-wrap">
            <table className="status-table">
              <thead>
                <tr>
                  <th scope="col">Factor</th>
                  <th scope="col">Metric</th>
                  <th scope="col">Thresholds → points</th>
                  <th scope="col">Max</th>
                </tr>
              </thead>
              <tbody>
                {method.factors.map((f) => (
                  <tr key={f.id}>
                    <th scope="row">{f.label}</th>
                    <td className="muted">{f.metric}</td>
                    <td>
                      {f.thresholds
                        .map((t) => `${f.direction === 'below' ? '≤' : '≥'} ${t.value} ${f.unit} → ${t.points}`)
                        .join(' · ')}
                    </td>
                    <td>{f.max_points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted small">
            Extras: +{method.extras.freezing_precipitation_points} snow/ice points for precipitation at or below ~0 °C;{' '}
            {method.extras.fog_proxy_points} fog points estimated from humidity and dew point when visibility is missing.
            Total capped at 100. Levels: {method.levels.map((l) => `${l.label} ${l.min}–${l.max}`).join(', ')}.
          </p>
          <p className="disclaimer">{method.disclaimer}</p>
        </details>
      )}
    </div>
  );
}
