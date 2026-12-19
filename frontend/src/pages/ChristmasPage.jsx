import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Globe, ImageOff, Route, Star, TreePine } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import DataBadge from '../components/ui/DataBadge.jsx';
import RiskBadge from '../components/ui/RiskBadge.jsx';
import { SkeletonRows } from '../components/ui/Skeleton.jsx';
import { api, isApiConfigured } from '../services/api.js';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { fmtTemp } from '../utils/weather.js';
import { inr } from '../utils/budget.js';

const photoCache = new Map();

/** Wikipedia summary (photo + link), fetched by the browser. Returns null if unavailable. */
function useWikiPhoto(title) {
  const [photo, setPhoto] = useState(() => photoCache.get(title));
  useEffect(() => {
    if (photoCache.has(title)) return undefined;
    const ctrl = new AbortController();
    fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const p = d?.thumbnail?.source ? { src: d.thumbnail.source, url: d.content_urls?.desktop?.page } : null;
        photoCache.set(title, p);
        setPhoto(p);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) {
          photoCache.set(title, null);
          setPhoto(null);
        }
      });
    return () => ctrl.abort();
  }, [title]);
  return photo;
}

function DestinationCard({ d, origin }) {
  const photo = useWikiPhoto(d.wiki);
  const { addToWatchlist } = useWorkspace();
  const toast = useToast();
  return (
    <article className="xmas-card glass" aria-labelledby={`x-${d.id}`}>
      <div className="xmas-photo">
        {photo ? (
          <img src={photo.src} alt={`${d.name} — photo from Wikipedia`} loading="lazy" />
        ) : (
          <div className="xmas-photo-missing">
            <ImageOff size={22} aria-hidden="true" />
            <span className="small">{photo === null ? 'Photo unavailable' : 'Loading photo…'}</span>
          </div>
        )}
        {photo?.url && (
          <a className="xmas-credit" href={photo.url} target="_blank" rel="noreferrer">
            Photo: Wikipedia / Wikimedia Commons
          </a>
        )}
      </div>
      <div className="xmas-body">
        <div className="place-head">
          <h2 id={`x-${d.id}`} className="xmas-title">
            {d.name}
          </h2>
          {d.risk ? <RiskBadge level={d.risk.level} score={d.risk.score} /> : <span className="badge badge-muted">No data</span>}
        </div>
        <div className="xmas-tags">
          {d.tags.map((t) => (
            <span key={t} className="badge badge-muted">
              {t.replace('-', ' ')}
            </span>
          ))}
        </div>
        {d.weather && (
          <p className="small">
            Now: <strong>{fmtTemp(d.weather.temperature)}</strong>, {d.weather.description.toLowerCase()} · feels {fmtTemp(d.weather.apparent)}
            {d.risk?.main_factors.length ? ` · ${d.risk.main_factors.join(', ')}` : ''}
          </p>
        )}
        <ul className="xmas-highlights">
          {d.highlights.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>
        <p className="small">
          Typical spend: <strong>{inr(d.budget_per_day[0])}–{inr(d.budget_per_day[1])}</strong> per person per day{' '}
          <DataBadge kind="estimate" />
        </p>
        <details className="xmas-itin">
          <summary className="small">Sample 3-day itinerary</summary>
          <ol>
            {d.itinerary.map((i) => (
              <li key={i} className="small">
                {i}
              </li>
            ))}
          </ol>
        </details>
        <div className="place-actions">
          <Link className="btn btn-small" to={`/earth?q=${encodeURIComponent(d.name)}`}>
            <Globe size={14} aria-hidden="true" /> Globe
          </Link>
          <Link
            className="btn btn-small btn-primary"
            to={`/travel?from=${encodeURIComponent(origin)}&to=${encodeURIComponent(d.name)}&mode=road`}
            aria-disabled={!origin}
          >
            <Route size={14} aria-hidden="true" /> Plan trip
          </Link>
          <button
            className="btn btn-small"
            onClick={() => {
              const r = addToWatchlist(d.name, { lat: d.lat, lon: d.lon });
              toast.show(r.ok ? `${d.name} added to your watchlist.` : r.reason, r.ok ? 'success' : 'info');
            }}
            aria-label={`Watch ${d.name}`}
          >
            <Star size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}

const TAGS = ['family', 'budget', 'heritage', 'hills', 'coastal', 'beach', 'snow-chance', 'food', 'city'];

/** Christmas Explorer — sample destinations with live weather and winter risk. */
export default function ChristmasPage() {
  const { watchlist } = useWorkspace();
  const [state, setState] = useState({ status: 'loading' });
  const [origin, setOrigin] = useState(watchlist[0]?.name || 'Guntur');
  const [tag, setTag] = useState('all');
  const [maxBudget, setMaxBudget] = useState(8000);
  const [lowRiskOnly, setLowRiskOnly] = useState(false);
  const [sort, setSort] = useState('risk');

  useEffect(() => {
    if (!isApiConfigured()) {
      setState({ status: 'no-backend' });
      return;
    }
    api
      .christmas()
      .then((data) => setState({ status: 'ready', data }))
      .catch((err) => setState({ status: 'error', error: err.message }));
  }, []);

  const list = useMemo(() => {
    if (state.status !== 'ready') return [];
    return state.data.destinations
      .filter((d) => tag === 'all' || d.tags.includes(tag))
      .filter((d) => d.budget_per_day[0] <= maxBudget)
      .filter((d) => !lowRiskOnly || (d.risk && d.risk.level.id === 'low'))
      .sort((a, b) =>
        sort === 'budget'
          ? a.budget_per_day[0] - b.budget_per_day[0]
          : sort === 'warm'
            ? (b.weather?.temperature ?? -99) - (a.weather?.temperature ?? -99)
            : (a.risk?.score ?? 999) - (b.risk?.score ?? 999)
      );
  }, [state, tag, maxBudget, lowRiskOnly, sort]);

  return (
    <div className="page">
      <PageHeader
        icon={TreePine}
        eyebrow="Festive discovery"
        title="Christmas Explorer"
        description="Explore festive destinations with live weather and winter risk, then plan the trip with NEXUS Travel."
      />

      <div className="notice glass" role="note">
        <DataBadge kind="sample" />
        <p>
          {state.data?.label ||
            'Sample destinations curated for demonstration — general characteristics only, not verified event listings.'}{' '}
          Budgets and itineraries are examples. Weather and risk are live.
        </p>
      </div>

      <section className="glass panel xmas-filters" aria-label="Filters">
        <label className="tf-field">
          <span>Travelling from</span>
          <input className="field" value={origin} maxLength={80} onChange={(e) => setOrigin(e.target.value)} />
        </label>
        <div className="tf-field">
          <span>Type</span>
          <div className="filter-row" role="group" aria-label="Destination type">
            {['all', ...TAGS].map((t) => (
              <button key={t} className={`chip ${tag === t ? 'is-selected' : ''}`} aria-pressed={tag === t} onClick={() => setTag(t)}>
                {t.replace('-', ' ')}
              </button>
            ))}
          </div>
        </div>
        <label className="tf-field">
          <span>Max daily budget from: {inr(maxBudget)}</span>
          <input type="range" min="1500" max="8000" step="500" value={maxBudget} onChange={(e) => setMaxBudget(Number(e.target.value))} />
        </label>
        <label className="tf-field">
          <span>Sort by</span>
          <select className="field" value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="risk">Lowest winter risk</option>
            <option value="budget">Lowest budget</option>
            <option value="warm">Warmest now</option>
          </select>
        </label>
        <label className="toggle">
          <input type="checkbox" checked={lowRiskOnly} onChange={(e) => setLowRiskOnly(e.target.checked)} />
          <span>Low risk only</span>
        </label>
      </section>

      {state.status === 'loading' && (
        <section className="glass panel">
          <SkeletonRows rows={4} />
        </section>
      )}
      {state.status === 'no-backend' && (
        <section className="glass panel">
          <EmptyState icon={TreePine} title="Backend not configured">
            <p>Start the backend to load destinations with live weather.</p>
          </EmptyState>
        </section>
      )}
      {state.status === 'error' && (
        <section className="glass panel">
          <EmptyState icon={TreePine} title="Could not load destinations">
            <p>{state.error}</p>
          </EmptyState>
        </section>
      )}
      {state.status === 'ready' &&
        (list.length === 0 ? (
          <section className="glass panel">
            <EmptyState icon={TreePine} title="No destinations match these filters" />
          </section>
        ) : (
          <div className="xmas-grid">
            {list.map((d) => (
              <DestinationCard key={d.id} d={d} origin={origin.trim()} />
            ))}
          </div>
        ))}
    </div>
  );
}
