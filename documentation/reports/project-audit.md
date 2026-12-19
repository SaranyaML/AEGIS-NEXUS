# AEGIS NEXUS — Project audit against the master brief

Audit date: 20 December 2026 · Repository: `C:\dev\aegis-nexus` · 7 commits, clean working tree.
Verified: backend unit tests (13) pass, frontend production build succeeds, app runs locally.

## 1. What exists and works (tested)

| Area | State | Evidence |
|---|---|---|
| App shell | ✅ Sidebar, top bar, global search, dark/light themes (persisted), text size, reduced motion, intro loader, toasts, dialogs | Browser-tested desktop + 375 px |
| Command Centre | ✅ Live watchlist, weather, risk distribution, alerts, JARVIS shortcuts, travel, recent activity | Live data from backend |
| 3D Earth | ⚠️ CesiumJS works (search, boundaries, elevation, click-inspect, risk layer, routes) **but imagery is OpenStreetMap street tiles on a smooth ellipsoid, lighting off, no terrain** | Screenshot: pale street-map globe |
| Weather + risk engine | ✅ Open-Meteo forecast/archive; transparent rule-based engine v1 (5 factors, published thresholds, explanations) | Unit tests; live API |
| Risk Analytics | ✅ Explained score, factors, precautions, 5 charts with table views, comparison, methodology, print | Browser-tested |
| JARVIS | ✅ Local rule-based mode (no LLM) using real tools: show/analyse/weather/compare/elevated/summary/trip/route weather/budget/Christmas/checklist/navigation/theme; voice in/out via browser | 24 parser tests; live conversation test |
| NEXUS Travel | ✅ OSRM road routes, risk at arrival time per point, departure advice, checklist, editable budget; train/flight planning-only | Browser-tested |
| Christmas Explorer | ✅ 10 curated sample destinations (labelled), live weather/risk, Wikipedia photos | Browser-tested |
| Resource Forecasting | ✅ Transparent calculator, user-entered population, demand vs verified stock | Browser-tested |
| Alert Centre | ✅ In-app alerts from assessments, read/unread, filters, preferences | Browser-tested |
| System page | ✅ Real backend + per-source status | Browser-tested |
| AWS | ⚠️ Prepared, **not deployed**: Lambda handler, DynamoDB store, SAM template, deploy/destroy scripts | Tests pass; AWS CLI not installed, no credentials |

## 2. Gaps against the new brief

| # | Requirement | Gap | Severity |
|---|---|---|---|
| 1 | Photorealistic Earth, satellite default, terrain, day/night, atmosphere, city lights, clouds | Street-map default; lighting off; no terrain (no Cesium ion token); no night lights; no clouds | **Critical** (acceptance criterion fails) |
| 2 | Missing-token setup message | Silent fallback; only a small note in the source list | High |
| 3 | Layer controls (satellite / street / terrain / overlays) | Only imagery select + risk-layer toggle | High |
| 4 | Weather overlay on the globe | Only per-place weather in the panel | Medium |
| 5 | Typography: Space Grotesk / Inter / IBM Plex Mono | Inter only; mono = system fonts | Medium (quick) |
| 6 | Modules: Predictive Winter Intelligence, Geospatial Intelligence, separate System Monitor and Settings | Combined into Risk Analytics / 3D Earth / System & Settings | Medium |
| 7 | Command Centre: realistic Earth preview, Christmas overview, resource summary, predictive chart | Preview is an SVG illustration; no Christmas/resource/predictive cards | Medium |
| 8 | Alpha Project / Ennoia design | Original frost-glass design; template material never supplied | Needs user input |
| 9 | AWS deployed (Amplify, API GW, Lambda, DynamoDB) + S3 + SNS | Not deployed; S3 only for artifacts; SNS absent | High (needs AWS CLI + credentials) |
| 10 | ML model when data allows | None (rule-based only, correctly labelled) | Low / optional |
| 11 | Bedrock / LLM | Local mode only (by decision) | Optional |
| 12 | README screenshots, architecture diagram, demo script | Partial README/API/AWS docs | Phase 9 |

## 3. Imagery and terrain sources verified (no key required)

| Source | Use | Result | Licence / terms |
|---|---|---|---|
| EOX **Sentinel-2 cloudless** 2024 (WMTS, ~10 m) | Default satellite basemap | HTTP 200, CORS OK | Free for non-commercial use with attribution "Sentinel-2 cloudless by EOX IT Services GmbH (contains modified Copernicus Sentinel data)" |
| NASA GIBS **Blue Marble NG** | Low-zoom true colour | HTTP 200, CORS `*` | NASA open data |
| NASA GIBS **Black Marble** (VIIRS night lights) | City lights on the night side | HTTP 200, CORS `*` | NASA open data |
| NASA GIBS daily VIIRS/MODIS true colour (clouds) | Real daily cloud imagery | **404 for all recent dates tested** — not usable yet | — |
| **Cesium World Terrain + Bing imagery** | Real 3D terrain, higher-res city imagery | Requires a free Cesium ion token (`VITE_CESIUM_ION_TOKEN` is empty) | Cesium ion free tier |

Terrain is the one item that cannot be delivered without the Cesium ion token.
