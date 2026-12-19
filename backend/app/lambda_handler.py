"""AWS Lambda entry point: runs the same FastAPI app behind API Gateway (HTTP API) via Mangum."""

from mangum import Mangum

from app.main import app

handler = Mangum(app, lifespan="off")
