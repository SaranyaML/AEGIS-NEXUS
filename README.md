# AEGIS NEXUS

**Predict. Explore. Travel. Protect.**

A winter-intelligence platform that combines a real-world 3D globe, weather data, transparent winter-risk scoring, travel planning and the NEXUS JARVIS assistant. Built for Winter Hacks 2026.

> Work in progress. This README is completed in Phase 8 (features, architecture, AWS details, screenshots, limitations).

## Status

| Phase | Scope | Status |
|---|---|---|
| 1 | Foundation: Vite + React, Winter Frost design tokens, themes, routing, app shell | ✅ Done |
| 2 | Command Centre and interface components | ✅ Done |
| 3 | CesiumJS 3D Earth, location search, boundaries, elevation | ✅ Done |
| 4 | FastAPI backend, weather adapter, rule-based risk engine | Planned |
| 5 | NEXUS JARVIS (text + voice) | Planned |
| 6 | NEXUS Travel and Christmas Explorer | Planned |
| 7 | AWS deployment | Planned |
| 8 | Testing, documentation, demo | Planned |

## Run the frontend locally

```powershell
cd frontend
npm install
npm run dev
```

Then open http://localhost:5173.

## Repository layout

```
frontend/       React + Vite app (JavaScript)
backend/        FastAPI service (Phase 4)
ml-engine/      Data preparation and future ML models
documentation/  Architecture, API and AWS notes
```

No credentials are stored in this repository. Copy `frontend/.env.example` to `frontend/.env.local` for local settings.
