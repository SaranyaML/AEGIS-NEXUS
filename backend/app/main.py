"""AEGIS NEXUS API — FastAPI application.

Run locally:   uvicorn app.main:app --reload --port 8000   (from the backend/ folder)
API docs:      http://localhost:8000/docs
"""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app import __version__
from app.api.routes import router
from app.config import settings
from app.services.runtime import close_client

logger = logging.getLogger("aegis")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    yield
    await close_client()


app = FastAPI(
    title="AEGIS NEXUS API",
    version=__version__,
    description="Winter-risk intelligence: weather, geocoding and transparent rule-based risk scoring.",
    lifespan=lifespan,
)

# Only the configured frontend origins may call the API from a browser.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    # Optional, e.g. ^https://([a-z0-9-]+\.)?aegis-nexus\.pages\.dev$ for Cloudflare Pages preview URLs.
    allow_origin_regex=settings.allowed_origin_regex or None,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


@app.exception_handler(Exception)
async def unhandled(_request: Request, exc: Exception):
    # Log the details server-side; never leak internals to the client.
    logger.exception("Unhandled error: %s", exc)
    return JSONResponse(status_code=500, content={"detail": "Internal server error."})


app.include_router(router)
