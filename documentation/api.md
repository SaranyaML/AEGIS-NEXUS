# AEGIS NEXUS API

Base URL (local): `http://localhost:8000` · Interactive docs: `http://localhost:8000/docs`

All coordinates are decimal degrees (`lat` −90…90, `lon` −180…180) and are validated; invalid input returns **422**.
Upstream provider failures return **502** with a safe, user-readable `detail` message.

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Service status, storage type, and the real state of each upstream data source (from its most recent call) |
| GET | `/api/geocode?q=&limit=` | Place search via OpenStreetMap Nominatim (rate-limited to 1 req/s, cached 24 h), includes boundary GeoJSON |
| GET | `/api/elevation?lat=&lon=` | Ground elevation (Copernicus DEM GLO-90 via Open-Meteo) |
| GET | `/api/weather?lat=&lon=` | Current conditions, next 48 h hourly, 7 past + 7 forecast days (Open-Meteo, cached 10 min) |
| GET | `/api/history?lat=&lon=` | The same 14-day window compared with last year (Open-Meteo historical archive, ERA5) |
| GET | `/api/risk?lat=&lon=&name=` | Rule-based winter-risk assessment for the next 24 h + daily scores for 7 days |
| POST | `/api/risk/batch` | Up to 12 locations `{locations:[{name, lat?, lon?}]}`; names without coordinates are geocoded |
| GET | `/api/risk/methodology` | Every factor, threshold and point value used by the engine |
| POST | `/api/travel/plan` | `{origin, destination, depart?, mode: road\|train\|flight}` → route, weather/risk at each point's arrival time, departure options (±6 h), checklist, budget estimate. Road via OSRM (free-flow, no traffic); train/flight are planning-only estimates |
| GET | `/api/christmas/destinations` | Curated **sample** destinations with live weather and risk (photos are fetched by the browser from Wikipedia) |
| POST | `/api/jarvis` | `{message, context:{last_location?, last_intent?, watchlist?}}` → `{intent, reply, data, actions[], context}` |
| GET | `/api/jarvis/suggestions` | Suggested commands and the active provider |
| GET | `/api/assessments/recent` | Recently generated assessments (in-memory store; DynamoDB in Phase 7) |

## Risk engine (rule-based, v1.0)

Score 0–100 = sum of five factor scores, capped at 100. **This is not a trained ML model.**

| Factor | Metric (next 24 h) | Thresholds → points | Max |
|---|---|---|---|
| Cold stress | lowest apparent temperature | ≤ −15 °C → 35 · ≤ −5 → 28 · ≤ 0 → 20 · ≤ 5 → 12 · ≤ 10 → 6 | 35 |
| Fog / low visibility | lowest visibility | ≤ 200 m → 30 · ≤ 500 → 24 · ≤ 1000 → 16 · ≤ 2000 → 8 | 30 |
| Rainfall | total precipitation (IMD bands) | ≥ 115.6 mm → 25 · ≥ 64.5 → 18 · ≥ 15.6 → 10 · ≥ 2.5 → 4 | 25 |
| Snow / ice | total snowfall | ≥ 15 cm → 30 · ≥ 5 → 22 · ≥ 1 → 14 · > 0 → 8 (+10 for freezing precipitation) | 30 |
| Strong wind | highest gust | ≥ 90 km/h → 20 · ≥ 62 → 14 · ≥ 40 → 7 | 20 |

Levels: Low 0–24 · Moderate 25–49 · High 50–74 · Severe 75–100.
If visibility is missing, fog is estimated (12 points) from humidity ≥ 95 % and dew-point spread ≤ 1 °C for ≥ 3 h — flagged in the response.

Scores are planning estimates from forecast data, **not official warnings**.

## Data sources & licences

- Weather, archive, elevation: [Open-Meteo](https://open-meteo.com) — CC BY 4.0, no key.
- Road routing: [OSRM demo server](https://project-osrm.org) on OpenStreetMap data — light use, cached, 1 req/s.
- Destination photos: Wikipedia REST API, loaded by the browser, credited on each card (CC BY-SA).
- Geocoding & boundaries: [OpenStreetMap Nominatim](https://nominatim.org) — © OpenStreetMap contributors, ODbL; usage policy respected (identifying User-Agent, ≤ 1 req/s, caching).
