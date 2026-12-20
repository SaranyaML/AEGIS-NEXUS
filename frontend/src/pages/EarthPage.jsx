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
import LayerPanel from '../components/globe/LayerPanel.jsx';
import { TERRARIUM_CREDIT } from '../components/globe/terrariumTerrain.js';
import { verifyIon } from '../components/globe/ionAuth.js';
import DataBadge from '../components/ui/DataBadge.jsx';
import { searchPlaces } from '../services/geocoding.js';
import { getElevation, ELEVATION_SOURCE } from '../services/elevation.js';
import { DEFAULT_LAYERS, HAS_ION, NIGHT_LIGHTS, RADAR, getBaseLayer } from '../config/globe.js';
import { usePreferences } from '../context/PreferencesContext.jsx';
import { useWorkspace } from '../context/WorkspaceContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useLocalStorage } from '../hooks/useLocalStorage.js';
import { formatCoord } from '../utils/format.js';

const QUICK = ['India', 'Andhra Pradesh', 'Guntur', 'Hyderabad'];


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
  // Layer settings, saved on this device (merged with defaults so new layers get sensible values).
  const [savedLayers, setSavedLayers] = useLocalStorage('aegis.globe.layers', DEFAULT_LAYERS);
  // Cesium ion: verified with a real request before ion imagery is used (see ionAuth.js).
  const [ion, setIon] = useState({ state: HAS_ION ? 'checking' : 'not-configured', imagery: false, terrain: false });
  const [ionImageryFailed, setIonImageryFailed] = useState(false);
  useEffect(() => {
    let live = true;
    verifyIon().then((r) => live && setIon(r));
    return () => {
      live = false;
    };
  }, []);
  const ionImagery = ion.state === 'online' && ion.imagery && !ionImageryFailed;

  const layers = { ...DEFAULT_LAYERS, ...savedLayers };
  // Use ion imagery where available, unless the user picked a base map themselves.
  if (layers.base === 'sentinel' && !savedLayers.baseChosen && ionImagery) layers.base = 'ion';
  if (getBaseLayer(layers.base).requiresIon && !ionImagery) layers.base = DEFAULT_LAYERS.base;
  const setLayer = (key, value, { auto = false } = {}) =>
    setSavedLayers((l) => ({ ...DEFAULT_LAYERS, ...l, [key]: value, ...(key === 'base' && !auto ? { baseChosen: true } : {}) }));
  const imagery = layers.base;
  const showBoundary = layers.boundaries;
  const setShowBoundary = (v) => setLayer('boundaries', v);

  const [globeStatus, setStatusState] = useState({ loadingTiles: 0, dayNight: false, closeUp: false });
  const setGlobeStatus = (s) => setStatusState((prev) => ({ ...prev, ...s }));
  const [tokenNoticeHidden, setTokenNoticeHidden] = useState(() => sessionStorage.getItem('aegis.tokenNotice') === 'hidden');

  // Graceful fallback when an imagery provider fails: Sentinel-2 → NASA Blue Marble → street map.
  const onImageryError = (failedId) => {
    const next = { sentinel: 'bluemarble', ion: 'sentinel', bluemarble: 'osm' }[failedId];
    const failed = getBaseLayer(failedId).label;
    if (failedId === 'ion') setIonImageryFailed(true);
    if (next) {
      setLayer('base', next, { auto: true });
      toast.show(`${failed} is not loading. Switched to ${getBaseLayer(next).label}.`, 'error', 7000);
    } else {
      toast.show(`${failed} is not loading. Check your internet connection.`, 'error', 7000);
    }
  };

  // Precipitation radar (RainViewer): latest radar frame, refreshed every 10 minutes while enabled.
  const [radar, setRadar] = useState(null);
  useEffect(() => {
    if (!layers.radar) {
      setRadar(null);
      return undefined;
    }
    let alive = true;
    const load = () =>
      fetch(RADAR.metadataUrl)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then((m) => {
          const frame = m.radar?.past?.[m.radar.past.length - 1];
          if (alive && frame) setRadar({ path: `${m.host}${frame.path}`, time: new Date(frame.time * 1000) });
        })
        .catch(() => {
          if (alive) {
            setRadar(null);
            toast.show('Precipitation radar is unavailable right now.', 'error');
            setLayer('radar', false);
          }
        });
    load();
    const id = setInterval(load, 10 * 60 * 1000);
    return () => {
      alive = false;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layers.radar]);

  // Risk layer (?layer=risk from JARVIS, or the layer panel): watched locations by risk level.
  const { items: intelItems } = useIntelligence();
  const riskLayer = params.get('layer') === 'risk' || layers.risk;
  const setRiskLayer = (on) => {
    setLayer('risk', on);
    if (!on && params.get('layer') === 'risk') {
      const next = new URLSearchParams(params);
      next.delete('layer');
      setParams(next);
    }
  };
  const markers = useMemo(() => {
    if (!riskLayer && !layers.temperature) return [];
    const css = getComputedStyle(document.documentElement);
    return intelItems
      .filter((i) => i.result?.ok)
      .map((i) => {
        const a = i.result.assessment;
        const level = RISK_LEVELS.find((l) => l.id === a.level.id);
        const parts = [i.name];
        if (riskLayer) parts.push(`${a.level.label} ${a.score}`);
        if (layers.temperature && typeof a.current.temperature === 'number') parts.push(`${Math.round(a.current.temperature)}°C`);
        return {
          id: i.id,
          lat: i.result.lat,
          lon: i.result.lon,
          label: parts.join(' · '),
          color: riskLayer ? css.getPropertyValue(level.color.replace(/var\((.*)\)/, '$1')).trim() || '#6CA6D9' : '#B9E8F5',
        };
      });
  }, [riskLayer, layers.temperature, intelItems]);

  const base = getBaseLayer(imagery);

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

  // Guided zoom: whole Earth → India → Andhra Pradesh → Guntur, using the real search and fly-to.
  const [touring, setTouring] = useState(null);
  const runTour = async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    setTouring('Earth');
    setPlace(null);
    globeRef.current?.home();
    await wait(3000);
    for (const stop of ['India', 'Andhra Pradesh', 'Guntur']) {
      setTouring(stop);
      setParams({ q: stop });
      await wait(5500);
    }
    setTouring(null);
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
      <h1 className="sr-only">3D Earth Intelligence{place ? ` — ${place.name}` : ''}</h1>
      <div className="earth-stage">
        <GlobeViewer
          ref={globeRef}
          imagery={imagery}
          terrain={layers.terrain}
          relief={layers.relief}
          lighting={layers.lighting}
          nightLights={layers.nightLights}
          spin={layers.spin && !place}
          radarPath={layers.radar ? radar?.path : null}
          place={place}
          showBoundary={showBoundary}
          pickedPoint={picked}
          onPick={setPicked}
          onStatus={setGlobeStatus}
          onImageryError={onImageryError}
          reduceMotion={reduceMotion}
          markers={markers}
        />

        {globeStatus.loadingTiles > 0 && (
          <div className="globe-loading" role="status" aria-live="polite">
            <LoaderCircle size={14} className="spin" aria-hidden="true" /> Streaming imagery · {globeStatus.loadingTiles} tiles
          </div>
        )}

        {(ion.state === 'not-configured' || ion.state === 'invalid' || ion.state === 'offline') && !tokenNoticeHidden && (
          <div className="globe-notice" role="note">
            <p>
              {ion.state === 'not-configured' ? (
                <>
                  <strong>Real terrain on (Terrain Tiles, AWS Open Data).</strong> For sharper Cesium World Terrain and
                  Cesium satellite imagery, add a free Cesium ion token as <code>VITE_CESIUM_ION_ACCESS_TOKEN</code> in{' '}
                  <code>frontend/.env.local</code>.
                </>
              ) : (
                <>
                  <strong>Cesium ion unavailable:</strong> {ion.detail}. Showing Sentinel-2 imagery and Terrain Tiles
                  instead.
                </>
              )}
            </p>
            <button
              className="icon-btn icon-btn-sm"
              aria-label="Dismiss terrain notice"
              onClick={() => {
                sessionStorage.setItem('aegis.tokenNotice', 'hidden');
                setTokenNoticeHidden(true);
              }}
            >
              <X size={14} />
            </button>
          </div>
        )}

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
            <button className="icon-btn" onClick={() => globeRef.current?.tilt()} aria-label="Tilt camera" title="Tilt / top-down view">
              <Mountain size={18} />
            </button>
            <button className="icon-btn" onClick={() => globeRef.current?.home()} aria-label="Reset view" title="Reset view">
              <House size={18} />
            </button>
          </div>
          <LayerPanel
            layers={layers}
            setLayer={setLayer}
            ionAvailable={ionImagery}
            ionDetail={ion.detail}
            riskOn={riskLayer}
            setRiskOn={setRiskLayer}
            radarInfo={radar ? `Radar frame ${radar.time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : null}
          />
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
        <div className="quick-chips" aria-label="Guided views">
          <button className="chip chip-accent" onClick={runTour} disabled={touring}>
            {touring ? `Touring… ${touring}` : '▶ Zoom tour: Earth → India → Andhra Pradesh → Guntur'}
          </button>
          <button
            className="chip chip-accent"
            onClick={() => {
              setPlace(null);
              globeRef.current?.flyToView({ lon: 83.75, lat: 28.05, height: 26000, heading: 5, pitch: -12, duration: 4 });
            }}
          >
            ▲ Himalaya in 3D (Annapurna)
          </button>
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
              Imagery: {base.credit} <DataBadge kind={base.dark ? 'composite' : 'live'} title={base.note} />
            </li>
            <li>
              Terrain:{' '}
              {!layers.terrain
                ? 'off (smooth globe)'
                : globeStatus.terrainSource === 'cesium'
                  ? 'Cesium World Terrain (Cesium ion)'
                  : TERRARIUM_CREDIT.replace('Terrain: ', '')}
              {globeStatus.terrainNote ? ` (${globeStatus.terrainNote})` : ''}
            </li>
            {layers.lighting && (
              <li>
                Lighting: real-time sun position (CesiumJS){globeStatus.closeUp ? ' — paused while zoomed in (daylight imagery)' : ''}
              </li>
            )}
            {globeStatus.dayNight && layers.nightLights && <li>Night side: {NIGHT_LIGHTS.credit}</li>}
            {layers.radar && radar && (
              <li>
                {RADAR.credit}, frame {radar.time.toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{' '}
                <DataBadge kind="live" />
              </li>
            )}
          </ul>
        </footer>
      </aside>
    </div>
  );
}
