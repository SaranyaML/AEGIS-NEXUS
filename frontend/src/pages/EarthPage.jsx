import { useEffect, useMemo, useRef, useState } from 'react';
import { useIntelligence } from '../context/IntelligenceContext.jsx';
import { RISK_LEVELS } from '../config/risk.js';
import { Link, useSearchParams } from 'react-router-dom';
import RiskBadge from '../components/ui/RiskBadge.jsx';
import { SkeletonRows } from '../components/ui/Skeleton.jsx';
import { api, isApiConfigured } from '../services/api.js';
import { fmtTemp, fmtVis } from '../utils/weather.js';
import {
  Copy,
  Crosshair,
  House,
  Layers,
  LoaderCircle,
  MapPin,
  Minus,
  Mountain,
  Plus,
  Search,
  Star,
  X,
} from 'lucide-react';
import GlobeViewer from '../components/globe/GlobeViewer.jsx';
import DataBadge from '../components/ui/DataBadge.jsx';
import { searchPlaces } from '../services/geocoding.js';
import { getElevation, ELEVATION_SOURCE } from '../services/elevation.js';
import { DEFAULT_IMAGERY, HAS_ION, IMAGERY_OPTIONS } from '../config/globe.js';
import { usePreferences } from '../context/PreferencesContext.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useLocalStorage } from '../hooks/useLocalStorage.js';

const QUICK = ['India', 'Andhra Pradesh', 'Guntur', 'Hyderabad'];

export const formatCoord = (lat, lon) =>
  `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(4)}° ${lon >= 0 ? 'E' : 'W'}`;

const formatElevation = (m) => (m === null ? 'Not available' : `${Math.round(m).toLocaleString()} m above sea level`);

/** Loads an elevation value for a point; returns { value, loading }. */
function useElevation(point) {
  const [state, setState] = useState({ value: null, loading: false });
  useEffect(() => {
    if (!point) return undefined;
    const ctrl = new AbortController();
    setState({ value: null, loading: true });
    getElevation(point.lat, point.lon, { signal: ctrl.signal })
      .then((value) => setState({ value, loading: false }))
      .catch(() => {});
    return () => ctrl.abort();
  }, [point]);
  return state;
}

/** Current weather + winter-risk score for the selected place (from the backend). */
function PlaceIntel({ place }) {
  const [state, setState] = useState({ status: 'idle' });
  useEffect(() => {
    if (!isApiConfigured()) {
      setState({ status: 'no-backend' });
      return undefined;
    }
    const ctrl = new AbortController();
    setState({ status: 'loading' });
    api
      .risk(place.lat, place.lon, place.name, { signal: ctrl.signal })
      .then((risk) => setState({ status: 'ready', risk }))
      .catch((err) => !ctrl.signal.aborted && setState({ status: 'error', error: err.message }));
    return () => ctrl.abort();
  }, [place]);

  if (state.status === 'no-backend')
    return <p className="subtle small place-intel">Weather and risk need the AEGIS backend (VITE_API_URL).</p>;
  if (state.status === 'loading')
    return (
      <div className="place-intel">
        <SkeletonRows rows={2} />
      </div>
    );
  if (state.status === 'error') return <p className="small place-intel earth-msg-error">{state.error}</p>;
  if (state.status !== 'ready') return null;
  const { risk } = state;
  const riskPath = `/risk?lat=${place.lat.toFixed(4)}&lon=${place.lon.toFixed(4)}&name=${encodeURIComponent(place.name)}`;
  return (
    <div className="place-intel">
      <div className="place-intel-row">
        <span>
          <strong>{fmtTemp(risk.current.temperature)}</strong> · {risk.current.description}
        </span>
        <DataBadge kind="live" title="Open-Meteo model output" />
      </div>
      <div className="place-intel-row subtle">
        Feels {fmtTemp(risk.current.apparent)} · Visibility {fmtVis(risk.current.visibility)}
      </div>
      <div className="place-intel-row">
        <span>Winter risk (next 24 h)</span>
        <RiskBadge level={risk.level} score={risk.score} />
      </div>
      <Link to={riskPath} className="btn btn-small">
        Full risk analysis
      </Link>
    </div>
  );
}

/** 3D Earth Intelligence — real-world globe with location search. */
export default function EarthPage() {
  const [params, setParams] = useSearchParams();
  const query = params.get('q') || '';
  const { reduceMotion } = usePreferences();
  const { addToWatchlist, logActivity } = useWorkspace();
  const toast = useToast();
  const globeRef = useRef(null);

  const [input, setInput] = useState(query);
  const [search, setSearch] = useState({ status: 'idle', results: [], error: null });
  const [place, setPlace] = useState(null);
  const [picked, setPicked] = useState(null);
  const [showBoundary, setShowBoundary] = useState(true);
  const [savedImagery, setImagery] = useLocalStorage('aegis.globe.imagery', DEFAULT_IMAGERY);
  const imagery = !HAS_ION && savedImagery === 'satellite' ? 'osm' : savedImagery;

  // Risk layer (?layer=risk): watched locations coloured by their current risk level.
  const { items: intelItems } = useIntelligence();
  const riskLayer = params.get('layer') === 'risk';
  const setRiskLayer = (on) => {
    const next = new URLSearchParams(params);
    if (on) next.set('layer', 'risk');
    else next.delete('layer');
    setParams(next);
  };
  const markers = useMemo(() => {
    if (!riskLayer) return [];
    const css = getComputedStyle(document.documentElement);
    return intelItems
      .filter((i) => i.result?.ok)
      .map((i) => {
        const a = i.result.assessment;
        const level = RISK_LEVELS.find((l) => l.id === a.level.id);
        return {
          id: i.id,
          lat: i.result.lat,
          lon: i.result.lon,
          label: `${i.name} · ${a.level.label} ${a.score}`,
          color: css.getPropertyValue(level.color.replace(/var\((.*)\)/, '$1')).trim() || '#6CA6D9',
        };
      });
  }, [riskLayer, intelItems]);

  const placeElevation = useElevation(place);
  const pickedElevation = useElevation(picked);

  // Run a search whenever ?q= changes (top bar, this page, dashboard links, JARVIS later).
  useEffect(() => {
    setInput(query);
    if (!query) {
      setSearch({ status: 'idle', results: [], error: null });
      return undefined;
    }
    const ctrl = new AbortController();
    setSearch({ status: 'loading', results: [], error: null });
    searchPlaces(query, { signal: ctrl.signal })
      .then((results) => {
        setSearch({ status: results.length ? 'done' : 'empty', results, error: null });
        setPlace(results[0] || null);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') setSearch({ status: 'error', results: [], error: err.message });
      });
    return () => ctrl.abort();
  }, [query]);

  const runSearch = (text) => {
    const q = text.trim().slice(0, 120);
    if (!q) return;
    const path = `/earth?q=${encodeURIComponent(q)}`;
    if (q !== query) logActivity('search', `Searched “${q}”`, path);
    setParams(riskLayer ? { q, layer: 'risk' } : { q });
  };

  const onSubmit = (e) => {
    e.preventDefault();
    runSearch(input);
  };

  const copyCoords = async (lat, lon) => {
    try {
      await navigator.clipboard.writeText(`${lat.toFixed(5)}, ${lon.toFixed(5)}`);
      toast.show('Coordinates copied.', 'success');
    } catch {
      toast.show('Could not access the clipboard.', 'error');
    }
  };

  const watch = (name, coords) => {
    const r = addToWatchlist(name, coords);
    toast.show(r.ok ? `${name} added to your watchlist.` : r.reason, r.ok ? 'success' : 'error');
  };

  return (
    <div className="earth-layout">
      <div className="earth-stage">
        <GlobeViewer
          ref={globeRef}
          imagery={imagery}
          place={place}
          showBoundary={showBoundary}
          pickedPoint={picked}
          onPick={setPicked}
          reduceMotion={reduceMotion}
          markers={markers}
        />

        {riskLayer && (
          <div className="globe-legend" aria-label="Risk layer legend">
            <strong>Winter risk · next 24 h</strong>
            <ul>
              {RISK_LEVELS.map((l) => (
                <li key={l.id}>
                  <span className="risk-swatch" style={{ background: l.color }} aria-hidden="true" />
                  {l.label} {l.min}–{l.max}
                </li>
              ))}
            </ul>
            <span className="small">
              {markers.length ? `${markers.length} watched location${markers.length > 1 ? 's' : ''}` : 'No assessed watched locations yet'}
            </span>
          </div>
        )}

        {/* Camera + layer controls */}
        <div className="globe-controls" role="toolbar" aria-label="Globe controls">
          <div className="globe-control-group glass">
            <button className="icon-btn" onClick={() => globeRef.current?.zoomIn()} aria-label="Zoom in" title="Zoom in">
              <Plus size={18} />
            </button>
            <button className="icon-btn" onClick={() => globeRef.current?.zoomOut()} aria-label="Zoom out" title="Zoom out">
              <Minus size={18} />
            </button>
            <button className="icon-btn" onClick={() => globeRef.current?.home()} aria-label="Reset view" title="Reset view">
              <House size={18} />
            </button>
          </div>
          <label className="globe-control-group glass globe-layer-select">
            <input type="checkbox" checked={riskLayer} onChange={(e) => setRiskLayer(e.target.checked)} />
            <span>Risk layer</span>
          </label>
          <label className="globe-control-group glass globe-layer-select">
            <Layers size={16} aria-hidden="true" />
            <span className="sr-only">Map imagery</span>
            <select value={imagery} onChange={(e) => setImagery(e.target.value)}>
              {IMAGERY_OPTIONS.map((o) => (
                <option key={o.id} value={o.id} disabled={o.requiresIon && !HAS_ION}>
                  {o.label}
                  {o.requiresIon && !HAS_ION ? ' (needs token)' : ''}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Side panel */}
      <aside className="earth-panel glass" aria-label="Location intelligence">
        <form className="earth-search" role="search" onSubmit={onSubmit}>
          <label htmlFor="earth-search-input" className="sr-only">
            Search a country, state or city
          </label>
          <input
            id="earth-search-input"
            className="field"
            type="search"
            placeholder="Country, state or city"
            value={input}
            maxLength={120}
            onChange={(e) => setInput(e.target.value)}
          />
          <button className="btn btn-primary" type="submit" disabled={!input.trim() || search.status === 'loading'}>
            {search.status === 'loading' ? <LoaderCircle size={16} className="spin" /> : <Search size={16} />}
            <span className="sr-only">Search</span>
          </button>
        </form>

        <div className="quick-chips" aria-label="Quick explore">
          {QUICK.map((q) => (
            <button key={q} className="chip" onClick={() => runSearch(q)}>
              {q}
            </button>
          ))}
        </div>

        {/* Search state */}
        <div aria-live="polite">
          {search.status === 'loading' && <p className="subtle earth-msg">Searching OpenStreetMap…</p>}
          {search.status === 'error' && (
            <p className="earth-msg earth-msg-error" role="alert">
              {search.error}
            </p>
          )}
          {search.status === 'empty' && <p className="earth-msg">No places found for “{query}”. Try a different spelling.</p>}
        </div>

        {search.results.length > 1 && (
          <div className="earth-section">
            <h2 className="earth-section-title">Matches</h2>
            <ul className="result-list">
              {search.results.map((r) => (
                <li key={r.id}>
                  <button
                    className={`result-item ${place?.id === r.id ? 'is-selected' : ''}`}
                    onClick={() => setPlace(r)}
                    aria-pressed={place?.id === r.id}
                  >
                    <span className="result-name">{r.name}</span>
                    <span className="result-meta">
                      {r.kind} · {r.fullName.split(',').slice(-1)[0].trim()}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Selected place */}
        {place ? (
          <section className="earth-section place-card" aria-labelledby="place-title">
            <div className="place-head">
              <div>
                <span className="badge">{place.kind}</span>
                <h2 id="place-title" className="place-title">
                  {place.name}
                </h2>
              </div>
              <button className="icon-btn" onClick={() => setPlace(null)} aria-label="Clear selected place">
                <X size={18} />
              </button>
            </div>
            <p className="place-full subtle">{place.fullName}</p>

            <dl className="facts">
              <div>
                <dt>
                  <Crosshair size={14} aria-hidden="true" /> Coordinates
                </dt>
                <dd>{formatCoord(place.lat, place.lon)}</dd>
              </div>
              <div>
                <dt>
                  <Mountain size={14} aria-hidden="true" /> Elevation
                </dt>
                <dd>{placeElevation.loading ? 'Loading…' : formatElevation(placeElevation.value)}</dd>
              </div>
            </dl>

            {place.boundary ? (
              <label className="toggle">
                <input type="checkbox" checked={showBoundary} onChange={(e) => setShowBoundary(e.target.checked)} />
                <span>Show boundary outline</span>
              </label>
            ) : (
              <p className="subtle small">No boundary outline is available for this place.</p>
            )}

            <div className="place-actions">
              <button className="btn" onClick={() => watch(place.name, { lat: place.lat, lon: place.lon })}>
                <Star size={16} aria-hidden="true" /> Watch
              </button>
              <button className="btn" onClick={() => copyCoords(place.lat, place.lon)}>
                <Copy size={16} aria-hidden="true" /> Copy coordinates
              </button>
            </div>

            <PlaceIntel place={place} />
          </section>
        ) : (
          search.status === 'idle' && (
            <div className="earth-section earth-intro">
              <MapPin size={20} aria-hidden="true" />
              <p>
                Search for a country, state or city, or click anywhere on the globe to read its coordinates and
                elevation.
              </p>
            </div>
          )
        )}

        {/* Clicked point */}
        {picked && (
          <section className="earth-section" aria-labelledby="picked-title">
            <div className="place-head">
              <h2 id="picked-title" className="earth-section-title">
                Inspected point
              </h2>
              <button className="icon-btn icon-btn-sm" onClick={() => setPicked(null)} aria-label="Clear inspected point">
                <X size={16} />
              </button>
            </div>
            <dl className="facts">
              <div>
                <dt>Coordinates</dt>
                <dd>{formatCoord(picked.lat, picked.lon)}</dd>
              </div>
              <div>
                <dt>Elevation</dt>
                <dd>{pickedElevation.loading ? 'Loading…' : formatElevation(pickedElevation.value)}</dd>
              </div>
            </dl>
            <button className="btn btn-small" onClick={() => copyCoords(picked.lat, picked.lon)}>
              <Copy size={14} aria-hidden="true" /> Copy
            </button>
          </section>
        )}

        <footer className="earth-sources">
          <h2 className="earth-section-title">Data sources</h2>
          <ul>
            <li>
              Places &amp; boundaries: © OpenStreetMap contributors (Nominatim) <DataBadge kind="live" />
            </li>
            <li>Elevation: {ELEVATION_SOURCE}</li>
            <li>Weather: Open-Meteo (CC BY 4.0) · Risk: AEGIS rule-based engine v1</li>
            <li>
              Imagery: {IMAGERY_OPTIONS.find((o) => o.id === imagery)?.credit}
              {!HAS_ION && ' · 3D terrain off (no Cesium ion token)'}
            </li>
          </ul>
        </footer>
      </aside>
    </div>
  );
}
