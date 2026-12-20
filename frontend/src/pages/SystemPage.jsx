import { useCallback, useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { Activity, RefreshCw } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import StatusPill from '../components/ui/StatusPill.jsx';
import { API_URL, api } from '../services/api.js';
import { BASE_LAYERS, HAS_ION, NIGHT_LIGHTS, RADAR } from '../config/globe.js';

const fmtTime = (d) => (d ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—');
const fmtUptime = (s) => {
  if (typeof s !== 'number') return '—';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h} h ${m} min` : `${m} min ${s % 60} s`;
};

/**
 * Status row for a backend-side source. Online only after a real request to it succeeded — either a
 * normal API call or the active connectivity check (POST /api/status/check).
 */
function backendSource(name, key, health, check) {
  if (health.state !== 'online') return { name, via: 'backend', state: 'unavailable', detail: 'Backend not reachable, so this can\u2019t be checked' };
  if (check.state === 'running') return { name, via: 'backend', state: 'checking', detail: 'Connectivity check in progress' };
  const s = check.result?.data_sources?.[key] || health.detail.data_sources?.[key];
  if (!s) {
    return {
      name,
      via: 'backend',
      state: check.state === 'error' ? 'unavailable' : 'unchecked',
      detail: check.state === 'error' ? `Connectivity check failed: ${check.error}` : 'Not called yet since the backend started',
    };
  }
  const probe = check.result?.probes?.[key];
  const ok = s.state === 'online';
  const latency = probe?.ok && probe.latency_ms != null ? ` · ${probe.latency_ms} ms` : '';
  return {
    name,
    via: 'backend',
    state: ok ? 'online' : 'offline',
    detail: ok ? `Last request succeeded${latency}` : `Last request failed: ${s.detail}`,
    checkedAt: new Date(ok ? s.last_success : s.last_error),
  };
}

/** Loads one image tile in the browser — a real reachability check for imagery providers. */
const probeImage = (url) =>
  new Promise((resolve) => {
    const img = new Image();
    const started = performance.now();
    const timer = setTimeout(() => resolve({ ok: false, detail: 'No response within 8 s' }), 8000);
    img.onload = () => {
      clearTimeout(timer);
      resolve({ ok: true, detail: `Tile loaded in ${Math.round(performance.now() - started)} ms` });
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve({ ok: false, detail: 'Tile request failed' });
    };
    img.src = `${url}${url.includes('?') ? '&' : '?'}_=${Date.now()}`;
  });

const probeJson = async (url) => {
  const started = performance.now();
  try {
    const res = await fetch(url, { cache: 'no-store' });
    return res.ok ? { ok: true, detail: `HTTP 200 in ${Math.round(performance.now() - started)} ms` } : { ok: false, detail: `HTTP ${res.status}` };
  } catch {
    return { ok: false, detail: 'Not reachable' };
  }
};

const tile = (tpl) => tpl.replace('{z}', '3').replace('{y}', '3').replace('{x}', '5');

/** Browser-side sources (the browser talks to these directly). */
const BROWSER_CHECKS = [
  { name: 'Satellite imagery (Sentinel-2, EOX)', run: () => probeImage(tile(BASE_LAYERS.find((b) => b.id === 'sentinel').url)) },
  { name: 'Satellite imagery (NASA Blue Marble)', run: () => probeImage(tile(BASE_LAYERS.find((b) => b.id === 'bluemarble').url)) },
  { name: 'Night lights (NASA Black Marble)', run: () => probeImage(tile(NIGHT_LIGHTS.url)) },
  { name: '3D terrain (Terrain Tiles, AWS Open Data)', run: () => probeImage('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/3/5/3.png') },
  { name: 'Precipitation radar (RainViewer)', run: () => probeJson(RADAR.metadataUrl) },
  { name: 'Destination photos (Wikipedia)', run: () => probeJson('https://en.wikipedia.org/api/rest_v1/page/summary/Shillong') },
];

/** System Monitor — real, checked status of every part of AEGIS NEXUS. Nothing is hard-coded online. */
export default function SystemPage() {
  const { health, refreshHealth } = useOutletContext();
  const [browserRows, setBrowserRows] = useState(BROWSER_CHECKS.map((c) => ({ name: c.name, via: 'browser', state: 'checking' })));

  const runBrowserChecks = useCallback(async () => {
    setBrowserRows(BROWSER_CHECKS.map((c) => ({ name: c.name, via: 'browser', state: 'checking' })));
    const results = await Promise.all(BROWSER_CHECKS.map((c) => c.run()));
    setBrowserRows(
      BROWSER_CHECKS.map((c, i) => ({
        name: c.name,
        via: 'browser',
        state: results[i].ok ? 'online' : 'offline',
        detail: results[i].detail,
        checkedAt: new Date(),
      }))
    );
  }, []);

  // Active probe of the backend's upstream providers (rate-limited server-side to one round a minute).
  const [check, setCheck] = useState({ state: 'idle' });
  const runBackendCheck = useCallback(async () => {
    setCheck((c) => ({ ...c, state: 'running' }));
    try {
      const result = await api.statusCheck();
      setCheck({ state: 'done', result });
    } catch (err) {
      setCheck({ state: 'error', error: err.message || 'request failed' });
    }
  }, []);

  useEffect(() => {
    runBrowserChecks();
  }, [runBrowserChecks]);

  const backendOnline = health.state === 'online';
  useEffect(() => {
    if (backendOnline) runBackendCheck();
  }, [backendOnline, runBackendCheck]);

  const checkAll = async () => {
    await refreshHealth();
    runBrowserChecks();
    runBackendCheck();
  };

  const online = health.state === 'online';
  const rows = [
    { name: 'Frontend application', via: 'browser', state: 'online', detail: `Running (${import.meta.env.MODE} build)` },
    {
      name: 'Backend API',
      via: 'network',
      state: health.state,
      detail: online
        ? `${API_URL} · ${health.latencyMs} ms`
        : health.state === 'not-configured'
          ? 'Set VITE_API_URL in frontend/.env.local'
          : health.detail || 'Waiting for first check',
      checkedAt: health.checkedAt,
    },
    backendSource('Weather & elevation (Open-Meteo)', 'open-meteo', health, check),
    backendSource('Location search (OpenStreetMap Nominatim)', 'nominatim', health, check),
    backendSource('Road routing (OSRM)', 'osrm', health, check),
    online
      ? {
          name: 'AI provider (JARVIS)',
          via: 'backend',
          state: health.detail.ai_provider?.llm ? 'online' : 'limited',
          detail: health.detail.ai_provider?.llm ? `${health.detail.ai_provider.name} (LLM)` : 'Local rule-based command parser, no AI/LLM provider connected (answers come from live data tools)',
        }
      : { name: 'AI provider (JARVIS)', via: 'backend', state: 'unavailable', detail: 'Backend not reachable' },
    online
      ? {
          name: 'Assessment storage',
          via: 'backend',
          ...(check.result?.storage
            ? check.result.storage.ok
              ? {
                  state: check.result.storage.persistent ? 'online' : 'limited',
                  detail: `${health.detail.storage_detail || health.detail.storage} · ${check.result.storage.detail}`,
                  checkedAt: new Date(check.result.checked_at),
                }
              : { state: 'offline', detail: `Storage check failed: ${check.result.storage.detail}` }
            : { state: check.state === 'running' ? 'checking' : 'unchecked', detail: health.detail.storage_detail || health.detail.storage }),
        }
      : { name: 'Assessment storage', via: 'backend', state: 'unavailable', detail: 'Backend not reachable' },
    {
      name: 'Cesium ion (World Terrain, Bing imagery)',
      via: 'browser',
      state: HAS_ION ? 'configured' : 'not-configured',
      detail: HAS_ION ? 'Token set (not verified here; Earth page reports token errors)' : 'Not configured: no VITE_CESIUM_ION_TOKEN. The Earth uses open Terrain Tiles + Sentinel-2 instead',
    },
    {
      name: 'Imagery shown on 3D Earth',
      via: 'browser',
      state: 'configured',
      detail: 'Default: Sentinel-2 cloudless 2024 (EOX) by day + NASA Black Marble night lights on the night side. Blue Marble and OpenStreetMap are switchable in Layers',
    },
    ...browserRows,
  ];

  const counts = rows.reduce((m, r) => ({ ...m, [r.state]: (m[r.state] || 0) + 1 }), {});

  return (
    <div className="page">
      <PageHeader
        icon={Activity}
        eyebrow="System monitor"
        title="System Monitor"
        description="Live, checked status of the backend, the AI provider and every data source. Preferences are in Settings."
        actions={
          <>
            <button className="btn" onClick={checkAll} disabled={health.state === 'checking' || check.state === 'running'}>
              <RefreshCw size={16} aria-hidden="true" className={health.state === 'checking' || check.state === 'running' ? 'spin' : undefined} /> Check everything
            </button>
            <Link className="btn" to="/settings">
              Settings
            </Link>
          </>
        }
      />

      <section className="kpi-row" aria-label="System summary">
        <div className="kpi glass">
          <span className="kpi-label">Services online</span>
          <span className="kpi-value">
            {counts.online || 0}
            <span className="kpi-of">/{rows.length}</span>
          </span>
          <span className="kpi-sub">
            {counts.offline ? `${counts.offline} offline` : 'none offline'} · {counts.limited || 0} limited
          </span>
        </div>
        <div className="kpi glass">
          <span className="kpi-label">API latency</span>
          <span className="kpi-value">{online ? `${health.latencyMs}` : '—'}<span className="kpi-of">{online ? ' ms' : ''}</span></span>
          <span className="kpi-sub">/health round trip</span>
        </div>
        <div className="kpi glass">
          <span className="kpi-label">Backend uptime</span>
          <span className="kpi-value kpi-text mono">{online ? fmtUptime(health.detail.uptime_seconds) : '—'}</span>
          <span className="kpi-sub mono">{online ? `v${health.detail.version}` : 'Not reachable'}</span>
        </div>
        <div className="kpi glass">
          <span className="kpi-label">Cloud deployment</span>
          <span className="kpi-value kpi-text">{online && health.detail.storage === 'dynamodb' ? 'AWS' : 'Local'}</span>
          <span className="kpi-sub">{online && health.detail.storage === 'dynamodb' ? 'Lambda + DynamoDB' : 'Not deployed to AWS yet'}</span>
        </div>
      </section>

      <section className="glass panel" aria-labelledby="status-heading">
        <div className="panel-head">
          <h2 id="status-heading" className="section-title">
            Services and data sources
          </h2>
          <span className="subtle small">“via” shows whether the browser or the backend calls the service</span>
        </div>
        <div className="table-wrap">
          <table className="status-table">
            <thead>
              <tr>
                <th scope="col">Service</th>
                <th scope="col">Status</th>
                <th scope="col">Via</th>
                <th scope="col">Detail</th>
                <th scope="col">Last checked</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.name}>
                  <th scope="row">{r.name}</th>
                  <td>
                    <StatusPill state={r.state} />
                  </td>
                  <td className="subtle mono">{r.via}</td>
                  <td className="muted">{r.detail || '—'}</td>
                  <td className="subtle mono">{fmtTime(r.checkedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
