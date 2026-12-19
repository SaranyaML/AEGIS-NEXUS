# AEGIS NEXUS — Backend

FastAPI service built in Phase 4: weather adapter (Open-Meteo), geocoding, rule-based winter-risk engine, route analysis and the JARVIS endpoint. The same code runs locally with uvicorn and on AWS Lambda behind API Gateway.

- `app/api/` — HTTP routes
- `app/services/` — external data adapters and the risk engine
- `app/schemas/` — request/response models
