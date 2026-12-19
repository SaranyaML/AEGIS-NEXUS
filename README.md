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
| 4 | FastAPI backend, Open-Meteo weather, rule-based risk engine, risk analytics, alerts | ✅ Done |
| 5 | NEXUS JARVIS (text + voice, local command mode, risk-map layer) | ✅ Done |
| 6 | NEXUS Travel (route risk, departure advice, budget), Christmas Explorer, Resource Forecasting | ✅ Done |
| 7 | AWS deployment (prepared: Lambda, API Gateway, DynamoDB, Amplify scripts) | ⏳ Waiting for AWS credentials |
| 7a | Realistic satellite Earth, typography, 12-module structure (Predictive Winter Intelligence, Geospatial Intelligence, System Monitor, Settings) | ✅ Done |
| 8 | Testing, documentation, demo | Planned |

## Run locally

Backend (Python 3.11+):

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

Frontend (Node 20+), in a second terminal:

```powershell
cd frontend
npm install
copy .env.example .env.local
npm run dev
```

Open http://localhost:5173. API docs: http://localhost:8000/docs · API reference: [documentation/api.md](documentation/api.md).

Backend tests: `cd backend; .\.venv\Scripts\python.exe -m unittest discover -s tests -t .`

## Repository layout

```
frontend/       React + Vite app (JavaScript)
backend/        FastAPI service (Phase 4)
ml-engine/      Data preparation and future ML models
documentation/  Architecture, API and AWS notes
```

No credentials are stored in this repository. Copy `frontend/.env.example` to `frontend/.env.local` for local settings.
