# AEGIS NEXUS — Architecture

## Overview

```mermaid
flowchart TB
  user([User: mouse, keyboard, voice])
  subgraph FE["Frontend — React + Vite (code-split per page)"]
    layout["App shell: sidebar · top bar · global search · JARVIS panel (Ctrl+J)"]
    ctx["Contexts: Preferences · Workspace (watchlist, activity) · Intelligence (assessments, alerts) · JARVIS"]
    pages["Pages: Command Centre · 3D Earth · JARVIS · Predictive · Geospatial · Risk · Resources · Alerts · Travel · Christmas · System Monitor · Settings"]
    cesium["CesiumJS GlobeViewer<br/>imagery · lighting · night lights · boundaries · markers · routes · radar"]
  end
  subgraph BE["Backend — FastAPI"]
    routes["/health · /api/geocode · /api/elevation · /api/weather · /api/history · /api/risk · /api/risk/batch · /api/risk/methodology · /api/travel/plan · /api/christmas/destinations · /api/jarvis"]
    risk["risk_engine.py — 5 factors, published thresholds"]
    jarvis["jarvis/parser.py + assistant.py — intents → tools"]
    travel["travel.py — route sampling, arrival-time risk, departure options, budget"]
    runtime["runtime.py — pooled HTTP client, TTL caches, source-status tracking"]
    store["store.py — memory (local) / DynamoDB (AWS)"]
  end
  user --> layout --> pages
  pages --> ctx
  pages --> cesium
  ctx -->|fetch JSON| routes
  routes --> risk & jarvis & travel
  jarvis --> risk & travel
  risk & travel --> runtime
  routes --> store
```

## Request flow examples

**"Analyse Guntur" (JARVIS)**
1. Frontend sends `POST /api/jarvis` with the message and context (last place, watchlist).
2. Parser → intent `analyse`, entity `Guntur`.
3. Assistant geocodes via Nominatim (cached), fetches Open-Meteo forecast (cached 10 min), runs the risk engine on the next 24 h, saves the assessment.
4. Reply text is composed only from those values; actions (`/risk?...`, `/earth?q=...`) are returned as buttons.

**Travel plan Guntur → Hyderabad**
1. `POST /api/travel/plan` → OSRM road geometry (free-flow duration).
2. Seven points sampled along the route; each point's forecast is fetched and scored at the hour the traveller would arrive.
3. Departures ±6 h are re-scored to recommend the lowest-risk time; checklist items are added per active factor; a budget is estimated from returned assumptions.
4. The frontend draws the route and per-point risk markers on the satellite globe.

## Key design decisions

| Decision | Reason |
|---|---|
| Rule-based risk engine, clearly labelled | Transparent and explainable; no validated training data available in the time frame |
| JARVIS as parser + tools in the backend | Same tool layer can later sit behind an LLM (Bedrock) without changing the UI; no hallucinated numbers |
| Sentinel-2 cloudless as default imagery | Real ~10 m satellite imagery without an API key; Cesium ion upgrades it when a token exists |
| Close-up views switch to daylight imagery | Whole-Earth shows the true day/night state; places stay explorable at any hour |
| Browser fetches Wikipedia photos | Wikimedia requires server clients to send contact details; browsers need none |
| All pages except the dashboard are lazy-loaded | CesiumJS (~4 MB) and Recharts load only when needed; main bundle ≈ 470 kB |
| In-memory TTL caches + rate-limit locks | Respect Nominatim/OSRM usage policies; fast repeat queries; fits Lambda containers |
