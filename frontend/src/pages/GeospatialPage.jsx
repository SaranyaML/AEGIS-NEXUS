import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Globe, LoaderCircle, MapPinned, Plus, Ruler, X } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import DataBadge from '../components/ui/DataBadge.jsx';
import RiskBadge from '../components/ui/RiskBadge.jsx';
import { api, isApiConfigured } from '../services/api.js';
import { searchPlaces } from '../services/geocoding.js';
import { getElevation, ELEVATION_SOURCE } from '../services/elevation.js';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useLocalStorage } from '../hooks/useLocalStorage.js';
import { fmtPct, fmtTemp, fmtVis, fmtWind } from '../utils/weather.js';
import { formatCoord } from '../utils/format.js';

const MAX_PLACES = 4;

/** Great-circle distance in km (haversine). */
function distanceKm(a, b) {
  const r = 6371.0088;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
}

/** Loads elevation + weather + risk for one place. */
function usePlaceData(place) {
  const [state, setState] = useState({ status: 'loading' });
  useEffect(() => {
    const ctrl = new AbortController();
    setState({ status: 'loading' });
    Promise.all([
      getElevation(place.lat, place.lon, { signal: ctrl.signal }),
      isApiConfigured() ? api.risk(place.lat, place.lon, place.name, { signal: ctrl.signal }) : Promise.resolve(null),
    ])
      .then(([elevation, risk]) => setState({ status: 'ready', elevation, risk }))
      .catch((err) => !ctrl.signal.aborted && setState({ status: 'error', error: err.message }));
    return () => ctrl.abort();
  }, [place.lat, place.lon, place.name]);
  return state;
}

function PlaceColumn({ place, onRemove, onData }) {
  const d = usePlaceData(place);
  useEffect(() => {
    if (d.status === 'ready') onData(place.id, d);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d.status]);
  const c = d.risk?.current;
  return (
    <article className="geo-col glass" aria-label={place.name}>
      <header className="place-head">
        <div>
          <span className="badge">{place.kind || 'Place'}</span>
          <h2 className="place-title">{place.name}</h2>
        </div>
        <button className="icon-btn icon-btn-sm" onClick={() => onRemove(place.id)} aria-label={`Remove ${place.name} from comparison`}>
          <X size={16} />
        </button>
      </header>
      <p className="subtle small geo-full">{place.fullName}</p>
      <dl className="facts">
        <div>
          <dt>Coordinates</dt>
          <dd>{formatCoord(place.lat, place.lon)}</dd>
        </div>
        <div>
          <dt>Elevation</dt>
          <dd>{d.status === 'loading' ? 'Loading…' : d.elevation === null || d.elevation === undefined ? 'Not available' : `${Math.round(d.elevation).toLocaleString()} m`}</dd>
        </div>
        {d.status === 'ready' && c && (
          <>
            <div>
              <dt>Now</dt>
              <dd>
                {fmtTemp(c.temperature)} · {c.description}
              </dd>
            </div>
            <div>
              <dt>Feels like / humidity</dt>
              <dd>
                {fmtTemp(c.apparent)} · {fmtPct(c.humidity)}
              </dd>
            </div>
            <div>
              <dt>Visibility / wind</dt>
              <dd>
                {fmtVis(c.visibility)} · {fmtWind(c.wind)}
              </dd>
            </div>
            <div>
              <dt>Winter risk (24 h)</dt>
              <dd>
                <RiskBadge level={d.risk.level} score={d.risk.score} />
              </dd>
            </div>
          </>
        )}
      </dl>
      {d.status === 'error' && <p className="earth-msg-error small">{d.error}</p>}
      <div className="place-actions">
        <Link className="btn btn-small" to={`/earth?q=${encodeURIComponent(place.name)}`}>
          <Globe size={14} aria-hidden="true" /> Globe
        </Link>
        <Link className="btn btn-small" to={`/risk?lat=${place.lat.toFixed(4)}&lon=${place.lon.toFixed(4)}&name=${encodeURIComponent(place.name)}`}>
          Risk analysis
        </Link>
      </div>
    </article>
  );
}

/** Geospatial Intelligence — side-by-side comparison of real places. */
export default function GeospatialPage() {
  const { watchlist, logActivity } = useWorkspace();
  const toast = useToast();
  const [places, setPlaces] = useLocalStorage('aegis.geo.places', []);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [data, setData] = useState({});

  const add = async (e) => {
    e?.preventDefault();
    const q = query.trim();
    if (!q) return;
    if (places.length >= MAX_PLACES) {
      toast.show(`Compare up to ${MAX_PLACES} places at a time.`, 'info');
      return;
    }
    setBusy(true);
    try {
      const [r] = await searchPlaces(q, { limit: 1 });
      if (!r) toast.show(`No place found for “${q}”.`, 'error');
      else if (places.some((p) => p.id === r.id)) toast.show(`${r.name} is already in the comparison.`, 'info');
      else {
        setPlaces((p) => [...p, { id: r.id, name: r.name, fullName: r.fullName, kind: r.kind, lat: r.lat, lon: r.lon }]);
        logActivity('analysis', `Compared ${r.name}`, '/geospatial');
        setQuery('');
      }
    } catch (err) {
      toast.show(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const loadWatchlist = () => {
    const usable = watchlist.filter((w) => w.lat !== undefined).slice(0, MAX_PLACES);
    if (!usable.length) {
      toast.show('Your watched locations have no coordinates yet — open the Command Centre first.', 'info');
      return;
    }
    setPlaces(usable.map((w) => ({ id: `watch-${w.id}`, name: w.name, fullName: 'From your watchlist', kind: 'Watched', lat: w.lat, lon: w.lon })));
  };

  const remove = (id) => setPlaces((p) => p.filter((x) => x.id !== id));
  const onData = (id, d) => setData((m) => ({ ...m, [id]: d }));

  // Highlights from loaded data only.
  const loaded = places.map((p) => ({ ...p, d: data[p.id] })).filter((p) => p.d?.status === 'ready');
  const pick = (fn, dir) => {
    const vals = loaded.map((p) => ({ p, v: fn(p) })).filter((x) => typeof x.v === 'number');
    if (vals.length < 2) return null;
    return vals.sort((a, b) => (dir === 'max' ? b.v - a.v : a.v - b.v))[0];
  };
  const highlights = [
    ['Highest', pick((p) => p.d.elevation, 'max'), (v) => `${Math.round(v).toLocaleString()} m`],
    ['Coldest now', pick((p) => p.d.risk?.current.apparent, 'min'), (v) => `${Math.round(v)}°C feels-like`],
    ['Lowest visibility', pick((p) => p.d.risk?.current.visibility, 'min'), fmtVis],
    ['Highest winter risk', pick((p) => p.d.risk?.score, 'max'), (v) => `${v} / 100`],
  ].filter(([, x]) => x);

  return (
    <div className="page">
      <PageHeader
        icon={MapPinned}
        eyebrow="Geospatial intelligence"
        title="Compare places"
        description="Put up to four real places side by side: coordinates, elevation, distance, current weather and winter risk."
      />

      <section className="glass panel geo-toolbar">
        <form className="inline-form" role="search" onSubmit={add}>
          <label htmlFor="geo-add" className="sr-only">
            Add a country, state or city
          </label>
          <input id="geo-add" className="field" placeholder="Add a place — e.g. Srinagar, Kerala, Nepal" value={query} maxLength={120} onChange={(e) => setQuery(e.target.value)} />
          <button className="btn btn-primary" type="submit" disabled={!query.trim() || busy || places.length >= MAX_PLACES}>
            {busy ? <LoaderCircle size={16} className="spin" /> : <Plus size={16} />} Add
          </button>
        </form>
        <div className="filter-row">
          <button className="btn btn-small" onClick={loadWatchlist} disabled={!watchlist.length}>
            Compare my watchlist
          </button>
          {places.length > 0 && (
            <button className="btn btn-small" onClick={() => setPlaces([])}>
              Clear
            </button>
          )}
          <span className="subtle small">
            {places.length}/{MAX_PLACES} places
          </span>
        </div>
      </section>

      {places.length === 0 ? (
        <section className="glass panel">
          <EmptyState icon={MapPinned} title="Nothing to compare yet">
            <p>Add places above, or load your watchlist. Try Guntur, Hyderabad and Srinagar to see how geography changes winter risk.</p>
          </EmptyState>
        </section>
      ) : (
        <>
          <div className="geo-grid">
            {places.map((p) => (
              <PlaceColumn key={p.id} place={p} onRemove={remove} onData={onData} />
            ))}
          </div>

          {highlights.length > 0 && (
            <section className="kpi-row" aria-label="Comparison highlights">
              {highlights.map(([label, x, fmt]) => (
                <div key={label} className="kpi glass">
                  <span className="kpi-label">{label}</span>
                  <span className="kpi-value kpi-text">{x.p.name}</span>
                  <span className="kpi-sub mono">{fmt(x.v)}</span>
                </div>
              ))}
            </section>
          )}

          {places.length > 1 && (
            <section className="glass panel" aria-labelledby="dist-title">
              <div className="panel-head">
                <h2 id="dist-title" className="section-title">
                  <Ruler size={18} aria-hidden="true" /> Great-circle distance (km)
                </h2>
                <span className="subtle small">Straight-line distance over the Earth's surface — not road distance</span>
              </div>
              <div className="table-wrap">
                <table className="status-table">
                  <thead>
                    <tr>
                      <th scope="col">From \ To</th>
                      {places.map((p) => (
                        <th key={p.id} scope="col" className="num">
                          {p.name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {places.map((a) => (
                      <tr key={a.id}>
                        <th scope="row">{a.name}</th>
                        {places.map((b) => (
                          <td key={b.id} className="num">
                            {a.id === b.id ? '—' : Math.round(distanceKm(a, b)).toLocaleString()}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <p className="subtle small source-note">
            Places: © OpenStreetMap contributors (Nominatim) <DataBadge kind="live" /> · Elevation: {ELEVATION_SOURCE} · Weather:
            Open-Meteo · Risk: AEGIS rule-based engine v1. Region outlines are shown on the 3D Earth.
          </p>
        </>
      )}
    </div>
  );
}
