# AEGIS NEXUS

**Predict. Explore. Travel. Protect.**

AEGIS NEXUS is a winter-intelligence platform built for **Winter Hacks 2026**. It puts a real satellite 3D Earth, live weather, a transparent winter-risk engine, smart travel planning and the **NEXUS JARVIS** assistant into one application — so people can see where winter conditions become dangerous, why, and how to travel more safely.

![Command Centre](documentation/screenshots/01-command-centre.png)

---

## The problem

Winter brings dense fog, cold waves, heavy rain and, in the hills, snow and ice. In India alone, fog-related road accidents and cold waves cost lives every season. The information exists — forecasts, terrain, routes — but it is scattered, technical and rarely tells a traveller *"this route is risky at 6 AM, leave at 11 AM instead"*.

## The solution

AEGIS NEXUS turns open forecast and geographic data into **explained, location-specific winter-risk intelligence**:

- See any place on a **real satellite globe** with the live day/night line.
- Get a **0–100 winter-risk score** where every point is explained (cold, fog, rain, snow/ice, wind).
- Look **7 days ahead** across a watchlist and see which day and which factor drives the risk.
- Plan a road trip and see **weather and risk at the time you will reach each point** of the route, with departure-time advice.
- Ask **JARVIS** in plain language (text or voice) — it uses the same real tools, never invented numbers.

---

## Features (all implemented and tested)

| Module | What it does |
|---|---|
| **Command Centre** | Live satellite Earth preview, watchlist with risk, weather, risk distribution, priority alerts, 7-day outlook, Christmas and resource cards, JARVIS shortcuts, travel, recent activity |
| **3D Earth** | CesiumJS globe with **Sentinel-2 satellite imagery** (default), NASA Blue Marble, OpenStreetMap; real-time sun lighting with **NASA night lights**; atmosphere; search (countries, states, cities) with result picker; administrative boundaries; elevation; click-to-inspect; layer panel (risk, temperature, **RainViewer precipitation radar**); **real 3D terrain** (Terrain Tiles on AWS Open Data — SRTM/GMTED/ETOPO — with computed relief shading; Cesium World Terrain when a token is configured); guided zoom tour Earth → India → Andhra Pradesh → Guntur; tilt |
| **NEXUS JARVIS** | Text + browser voice assistant (local, rule-based command mode). Executes real tools: fly the globe, analyse, compare, rank elevated risk, summarise, plan trips, weather along route, budgets, Christmas suggestions, checklists, navigation, theme. Conversation history, timestamps, suggestions, Ctrl+J panel on every page |
| **Predictive Winter Intelligence** | 7-day outlook: KPIs, data-derived forecast summary, risk-by-day table, peak-risk chart, factor drivers, night-time minimum temperatures |
| **Geospatial Intelligence** | Compare up to 4 places: coordinates, elevation, live weather, risk, highlights, great-circle distance matrix |
| **Risk Analytics** | Explained score, factor breakdown, precautions, 5 charts (risk forecast, temperature, **historical comparison with last year**, visibility, precipitation), location comparison, published methodology, print report |
| **Resource Forecasting** | Transparent demand calculator (blankets, clothing, meals, water, shelter space, medical) from user-entered population and editable assumptions; estimated demand kept separate from verified stock |
| **Alert Centre** | Alerts generated from risk assessments, priority levels, read/unread, filters, preferences (in-app) |
| **NEXUS Travel** | OSRM road routes on the satellite globe, risk at each point's arrival time, departure options ±6 h, factor-aware checklist, editable budget estimate; train/flight as labelled planning-only estimates |
| **Christmas Explorer** | 10 curated sample destinations (clearly labelled) with live weather and risk, Wikipedia photos, filters, sample itineraries and budgets, one-click trip planning |
| **System Monitor** | Real, checked status of the backend, AI provider and every data source (backend- and browser-side probes) |
| **Settings** | Dark/light theme, text size, motion, notification preferences, JARVIS voice, local-data inventory and clearing |

Design: adapted from the **UberDesigner Alpha Project** build prompt — Frost Blue WebGL preloader that melts away from the centre, word-by-word blur-in headlines, header rise-in, frosted link pill with a white active link, white "Menu"-style JARVIS pair, ring cursor with labels, blur page transitions, and Alpha's pinned scroll story re-imagined as a descent on the real Earth (orbit → India → Andhra Pradesh → Guntur) with three copy blocks and two live-data glass cards. The **Alpha Project frozen-blue ice cave** (original 120 frames + depth maps, loaded from the Alpha asset CDN) is the global backdrop of every page: one shared WebGL depth-parallax renderer, mounted once in the app shell, glides through the cave between per-route stations, idles at zero GPU cost, respects reduced motion and falls back to a static original frame without WebGL. The 3D Earth module still shows the real CesiumJS planet. AEGIS tokens override Alpha's: Winter Frost palette (no purple/pink), **Space Grotesk** headings, **Inter** body, **IBM Plex Mono** data; complete dark and light themes; keyboard navigation, visible focus, screen-reader labels, reduced motion, responsive down to 375 px.

<table>
<tr><td><img src="documentation/screenshots/02-earth-satellite-andhra-pradesh.png" alt="3D Earth — Sentinel-2 satellite imagery of Andhra Pradesh with boundary"></td><td><img src="documentation/screenshots/03-risk-analytics.png" alt="Risk Analytics — explained score for Srinagar"></td></tr>
<tr><td><img src="documentation/screenshots/04-predictive-outlook.png" alt="Predictive Winter Intelligence — 7-day outlook"></td><td><img src="documentation/screenshots/05-travel-route.png" alt="NEXUS Travel — Guntur to Hyderabad route on satellite imagery"></td></tr>
<tr><td><img src="documentation/screenshots/14-ice-cave-predictive.png" alt="Ice-cave background behind Predictive outlook"></td><td><img src="documentation/screenshots/15-ice-cave-earth.png" alt="Real Cesium Earth framed by the ice cave"></td></tr>
<tr><td><img src="documentation/screenshots/12-preloader.png" alt="Frost preloader"></td><td><img src="documentation/screenshots/10-story-guntur-final.png" alt="Scroll story — final view over Guntur with live-data glass cards"></td></tr>
<tr><td><img src="documentation/screenshots/08-terrain-himalaya-annapurna.png" alt="Real 3D terrain — Annapurna, Himalaya"></td><td><img src="documentation/screenshots/09-command-centre-light.png" alt="Command Centre — light theme"></td></tr>
<tr><td><img src="documentation/screenshots/06-jarvis.png" alt="NEXUS JARVIS — intelligence summary"></td><td><img src="documentation/screenshots/07-christmas-explorer.jpg" alt="Christmas Explorer"></td></tr>
</table>

---

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser — React + Vite (JavaScript)"]
    UI["12 modules<br/>Command Centre · Earth · JARVIS · Predictive · Geospatial · Risk<br/>Resources · Alerts · Travel · Christmas · Monitor · Settings"]
    Globe["CesiumJS globe"]
    Voice["Web Speech API<br/>(voice in / out)"]
  end

  subgraph Backend["FastAPI backend (local: uvicorn · AWS: Lambda + API Gateway)"]
    API["REST API + validation + CORS"]
    Risk["Rule-based winter-risk engine v1"]
    Jarvis["JARVIS: command parser + tools"]
    Travel["Travel planner<br/>(route risk, departure advice, budget)"]
    Store["Assessment store<br/>(memory · DynamoDB)"]
  end

  subgraph Data["Open data providers"]
    OM["Open-Meteo<br/>forecast · archive · elevation"]
    NOM["OpenStreetMap Nominatim<br/>geocoding · boundaries"]
    OSRM["OSRM<br/>road routing"]
    IMG["Sentinel-2 cloudless (EOX)<br/>NASA GIBS Blue/Black Marble"]
    RV["RainViewer radar"]
    WIKI["Wikipedia photos"]
  end

  UI -->|HTTPS JSON| API
  API --> Risk & Jarvis & Travel
  Jarvis --> Risk & Travel
  Risk --> OM
  API --> NOM
  Travel --> OSRM & OM
  API --> Store
  Globe --> IMG & RV
  UI --> WIKI
```

Full details: [documentation/architecture.md](documentation/architecture.md) · API: [documentation/api.md](documentation/api.md) · AWS: [documentation/aws.md](documentation/aws.md)

## The winter-risk engine (transparent, rule-based)

The score is the sum of five factors with **published thresholds**, capped at 100 — every point is explained in the UI. It is a **rule-based estimate, not a trained ML model, and never an official warning**.

| Factor | Metric (next 24 h) | Max points |
|---|---|---|
| Cold stress | lowest feels-like temperature (≤10 °C … ≤−15 °C) | 35 |
| Fog / low visibility | lowest visibility (≤2000 m … ≤200 m) | 30 |
| Rainfall | total precipitation, IMD bands (≥2.5 … ≥115.6 mm) | 25 |
| Snow / ice | snowfall (+ freezing precipitation) | 30 |
| Strong wind | highest gust (≥40 … ≥90 km/h) | 20 |

Levels: Low 0–24 · Moderate 25–49 · High 50–74 · Severe 75–100. Full table in [documentation/api.md](documentation/api.md).

## Technology

- **Frontend:** React 19, Vite, JavaScript, React Router, Framer Motion, Lucide, Recharts, CesiumJS
- **Backend:** Python 3.13, FastAPI, httpx, Pydantic, Mangum (Lambda adapter)
- **Cloud (prepared):** AWS Lambda, API Gateway (HTTP API), DynamoDB, S3 (deployment artifacts), Amplify Hosting, CloudWatch Logs
- **Data:** Open-Meteo, OpenStreetMap Nominatim, OSRM, Sentinel-2 cloudless (EOX), NASA GIBS, RainViewer, Wikipedia

## Run locally

Prerequisites: Node.js 20+, Python 3.11+.

```powershell
# Backend (terminal 1)
cd backend
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

```powershell
# Frontend (terminal 2)
cd frontend
npm install
copy .env.example .env.local     # then edit if needed
npm run dev
```

Open http://localhost:5173 · API docs at http://localhost:8000/docs

### Environment variables

| File | Variable | Purpose |
|---|---|---|
| `frontend/.env.local` | `VITE_API_URL` | Backend URL (`http://localhost:8000` locally) |
| `frontend/.env.local` | `VITE_CESIUM_ION_ACCESS_TOKEN` | Optional, free Cesium ion token (browser token: give it `assets:read` only and restrict its allowed URLs). Verified with a real ion API call, then enables Cesium World Terrain + Bing aerial imagery. Without it, or if ion rejects it, the globe uses Sentinel-2 imagery on open Terrain Tiles |
| `backend/.env` | `GEMINI_API_KEY` (+ `GEMINI_MODEL`) | Optional: makes JARVIS an LLM assistant (Google Gemini API) that calls the app's real data tools. Server-side only |
| `backend/.env` | `JARVIS_LLM_PROVIDER=bedrock`, `BEDROCK_MODEL_ID`, `AWS_REGION` | Optional alternative: Amazon Bedrock (Converse API with tool use) via the standard AWS credential chain. Billed per token |
| `backend/.env` | `STORAGE_BACKEND=sqlite` | Persist assessments in a local SQLite file (default: memory) |
| `backend/.env` | `ALLOWED_ORIGINS`, `NOMINATIM_USER_AGENT`, `WEATHER_CACHE_SECONDS`, … | See `backend/.env.example` |

JARVIS without an LLM falls back to the local rule-based command parser, and does so automatically whenever the model fails (timeout, quota, network); each reply shows which engine answered. The System Monitor marks the AI provider ONLINE only after a real model call succeeds.

No secrets are committed; `.env*` files (except examples) are git-ignored.

### Tests

```powershell
cd backend
.\.venv\Scripts\python.exe -m unittest discover -s tests -t .
```

Covers the risk engine thresholds, every JARVIS example command from the brief, the Lambda adapter and the DynamoDB store.

## AWS deployment

Infrastructure-as-code (`infrastructure/template.yaml`) and one-command scripts (`deploy/deploy.ps1`, `deploy/destroy.ps1`) deploy the backend to **Lambda + API Gateway + DynamoDB** and the frontend to **Amplify Hosting**. See [deploy/README.md](deploy/README.md).

> **Status:** prepared and tested locally (Lambda handler invoked with API Gateway events; DynamoDB store tested with a fake table). **Not yet deployed** — deployment requires the project owner's AWS CLI credentials.

## Data sources and honesty labels

Every value carries its provenance in the UI: *Live data*, *Forecast*, *Historical*, *Satellite composite*, *Rule-based estimate*, *Estimate*, *Sample*.

| Source | Use | Licence / terms |
|---|---|---|
| Open-Meteo | Forecast, ERA5 archive, elevation (Copernicus DEM) | CC BY 4.0 |
| OpenStreetMap Nominatim | Geocoding, boundaries | ODbL; rate-limited, cached, identifying User-Agent |
| OSRM | Road routes (free-flow, no traffic) | Demo server, light use |
| Sentinel-2 cloudless 2024 (EOX) | Default satellite basemap | Non-commercial with attribution |
| Terrain Tiles (Mapzen, AWS Open Data) | 3D terrain + relief shading | Open data (SRTM, GMTED2010, ETOPO1 and others) |
| NASA GIBS | Blue Marble, Black Marble night lights | NASA open data |
| RainViewer | Precipitation radar | Free API with attribution |
| Wikipedia | Destination photos | CC BY-SA |

## Known limitations

- 3D terrain uses open Terrain Tiles (≈30–90 m source data). Cesium World Terrain (sharper) needs a Cesium ion token, which is not configured; that code path is untested.
- **Satellite imagery is a cloud-free 2024 composite**, not live imagery; city close-ups are ~10 m resolution.
- **No daily cloud layer** — NASA GIBS daily true-colour tiles returned 404 during development.
- **JARVIS runs in local rule-based mode**: it understands command patterns, not free conversation. No LLM is connected.
- **Train and flight** are planning-only estimates (no schedules, availability or fares). Road times exclude live traffic.
- **Christmas destinations** are curated samples, not verified event listings.
- **Alerts are in-app only** (Amazon SNS not connected).
- **No trained ML model**; the forecast uses the rule-based engine on model weather data.
- **Not deployed to AWS yet** (see above). Assessment history is in memory locally.
- Voice input depends on browser support (Chrome/Edge).

## Future scope

- Cesium ion imagery (sharper city close-ups); daily cloud layer when a reliable source is available
- Amazon Bedrock (or another LLM) behind JARVIS's existing tool interface
- Amazon SNS e-mail/SMS alerts with confirmed subscriptions; S3 report export
- A trained fog/cold-wave model evaluated against historical observations
- Rail/flight provider integrations; verified festive-event data
- Offline-capable PWA for low-connectivity regions

## Project structure

```
frontend/        React app (pages, components, contexts, services, styles)
backend/         FastAPI app (api, services, jarvis, schemas, data) + tests
infrastructure/  AWS SAM template
deploy/          Build, deploy and destroy scripts
documentation/   Architecture, API, AWS, audit, demo script, screenshots
ml-engine/       Reserved for future trained models
```
