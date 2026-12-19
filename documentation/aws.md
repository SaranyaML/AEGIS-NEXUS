# AEGIS NEXUS on AWS

## Architecture

```
Browser ──HTTPS──► AWS Amplify Hosting (static React build, SPA rewrite rule)
   │
   └──HTTPS──► Amazon API Gateway (HTTP API, CORS = Amplify URL, throttled 10 rps / burst 20)
                   │
                   ▼
              AWS Lambda (Python 3.13, FastAPI via Mangum, 512 MB, 29 s timeout)
                   │            │
                   │            └──► Amazon DynamoDB  (risk-assessment history, on-demand, SSE, 30-day TTL)
                   │
                   └──► Open-Meteo · OpenStreetMap Nominatim · OSRM   (external, keyless public APIs)
Logs: Amazon CloudWatch Logs (14-day retention)
```

| Service | Purpose in AEGIS NEXUS | Defined in |
|---|---|---|
| AWS Amplify Hosting | Serves the built frontend over HTTPS with SPA routing | `deploy/deploy.ps1` |
| Amazon API Gateway (HTTP API) | Public API entry point, CORS, throttling | `infrastructure/template.yaml` |
| AWS Lambda | Runs the FastAPI backend (weather, risk engine, travel, JARVIS) | `infrastructure/template.yaml` |
| Amazon DynamoDB | Stores generated risk assessments (`/api/assessments/recent`) | `infrastructure/template.yaml` |
| Amazon S3 | Holds the Lambda deployment package (private bucket, public access blocked) | `deploy/deploy.ps1` |
| Amazon CloudWatch Logs | Lambda logs, 14-day retention | `infrastructure/template.yaml` |

**Not used (yet):** Amazon SNS (alerts are in-app only) and Amazon Bedrock (JARVIS runs in local rule-based mode). The app does not claim either.

## Data flow

1. The browser loads the static app from Amplify.
2. The app calls the API Gateway URL (baked in at build time as `VITE_API_URL`).
3. Lambda fetches weather/geocoding/routes from public APIs, runs the rule-based risk engine, and stores each assessment summary in DynamoDB.
4. Responses return to the browser; no AWS credentials ever reach the frontend.

## Security controls

- No credentials in the repository or frontend; deployment uses the developer's local AWS CLI profile.
- Lambda role is least-privilege: CRUD on the one DynamoDB table only (`DynamoDBCrudPolicy`).
- CORS restricted to the Amplify URL (+ localhost for development).
- API throttling (10 req/s, burst 20) protects upstream free APIs and limits cost.
- DynamoDB encryption at rest; items expire after 30 days (TTL).
- Input validation (Pydantic) and generic error messages; details only in CloudWatch.
- Artifact S3 bucket blocks all public access.

## Environment variables (Lambda)

| Variable | Value |
|---|---|
| `AEGIS_ENV` | `production` |
| `STORAGE_BACKEND` | `dynamodb` |
| `ASSESSMENTS_TABLE` | created table name |
| `ALLOWED_ORIGINS` | Amplify URL, `http://localhost:5173` |
| `NOMINATIM_USER_AGENT` | identifies the app to OpenStreetMap |

## Deploy

See [`deploy/README.md`](../deploy/README.md).

## Cost notes

All services are pay-per-use. For hackathon/demo traffic, Lambda, API Gateway and DynamoDB on-demand typically stay within or near the AWS Free Tier; Amplify Hosting charges small amounts for build minutes/storage/bandwidth beyond its free tier. **Set an AWS Budgets alert before deploying** and run `deploy/destroy.ps1` when the demo is over.
