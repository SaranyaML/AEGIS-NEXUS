# AEGIS NEXUS — Deploying on Cloudflare Pages (frontend) + a Python host (backend)

AEGIS NEXUS has two parts that are deployed separately:

| Part | What it is | Where it runs |
|---|---|---|
| `frontend/` | React + Vite single-page app (CesiumJS 3D Earth, all 12 modules) | **Cloudflare Pages** (static hosting) |
| `backend/` | Python FastAPI API (weather, geocoding, routing, risk engine, JARVIS + Gemini) | **Render** (free web service) **or** your existing **Vercel** backend project |

> **Why the backend is not on Cloudflare Pages:** Pages serves static files and runs JavaScript
> Functions. It cannot run a Python FastAPI server (uvicorn, httpx, pydantic), so the API is hosted
> on a platform that runs Python and the frontend calls it over HTTPS.

The Gemini API key lives **only** in the backend's environment. Nothing secret is in the frontend,
in this ZIP or in the Git repository.

---

## 0. Before you start

- A GitHub account with this project in a repository (for example `SaranyaML/AEGIS-NEXUS`).
  Cloudflare and Render both deploy directly from GitHub.
- A Cloudflare account (free) — <https://dash.cloudflare.com>
- A Render account (free) — <https://render.com> — *only if you are not keeping the Vercel backend.*
- A Google Gemini API key — <https://aistudio.google.com/apikey> (backend only).
- Optional: a Cesium ion access token — <https://ion.cesium.com/tokens> (frontend, public by design).

If you start from the ZIP instead of the existing repository, create a new GitHub repository and
push the unzipped folder to it first:

```powershell
cd AEGIS-NEXUS
git init
git add .
git commit -m "AEGIS NEXUS"
git branch -M main
git remote add origin https://github.com/<you>/<repo>.git
git push -u origin main
```

---

## 1. Deploy the backend (first, so you know its URL)

### Option A — keep the existing Vercel backend (already deployed and verified)

The backend currently runs at `https://aegis-nexus-hfxj.vercel.app` (its production domain).
Use that URL as `VITE_API_URL`. Only update its CORS settings once the Cloudflare URL exists — see step 3.

Use the **production domain** shown on the project's main page, never a per-deployment URL like
`https://aegis-nexus-hfxj-<hash>-<team>.vercel.app`: those are behind Vercel Authentication and the
browser receives a login page instead of the API.

### Option B — Render (free web service)

1. Render dashboard → **New** → **Blueprint** → connect GitHub → pick the repository.
   Render reads `render.yaml` from the repository root and creates the `aegis-nexus-api` web service.
2. When asked for the values marked *sync: false*, enter:
   - `GEMINI_API_KEY` — your Gemini key (secret).
   - `ALLOWED_ORIGINS` — leave a placeholder such as `https://example.invalid` for now; you will set the
     real Cloudflare URL in step 3.
   - `ALLOWED_ORIGIN_REGEX` — leave empty for now.
3. Click **Apply** and wait for the deploy to show **Live**.

Manual setup (instead of the Blueprint), **New → Web Service**:

| Setting | Value |
|---|---|
| Root Directory | `backend` |
| Runtime | Python 3 |
| Build Command | `pip install -r requirements.txt` |
| Start Command | `uvicorn app.main:app --host 0.0.0.0 --port $PORT` |
| Health Check Path | `/health` |
| Instance type | Free |

Check it: open `https://<your-service>.onrender.com/health`. You should see `"status":"ok"` and
`"ai_provider": {"name": "gemini", "configured": true, ...}`.

Free Render services sleep after about 15 minutes without traffic; the first request afterwards
takes up to about a minute while it wakes. The frontend waits 12 s for `/health`, so right after a
wake-up the System Monitor can show the backend OFFLINE once; press **Re-check** after a moment.

---

## 2. Deploy the frontend on Cloudflare Pages

1. Cloudflare dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**
   → choose the repository → **Begin setup**.
2. Build settings:

| Setting | Value |
|---|---|
| Project name | e.g. `aegis-nexus` (gives `https://aegis-nexus.pages.dev`) |
| Production branch | `main` |
| Framework preset | `Vite` (or `None`; the values below are what matter) |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Root directory (advanced) | `frontend` |

3. **Environment variables** (same screen, or later under Settings → Variables and Secrets), for
   **Production** (and **Preview** if you use preview deployments):

| Variable | Value |
|---|---|
| `VITE_API_URL` | Backend URL from step 1, e.g. `https://aegis-nexus-api.onrender.com` — `https://`, no trailing slash |
| `VITE_CESIUM_ION_ACCESS_TOKEN` | Your Cesium ion token (optional) |
| `NODE_VERSION` | `22` (also pinned by `frontend/.node-version`) |

4. **Save and Deploy**. The build runs `npm ci`, copies the CesiumJS runtime into `public/cesium`
   (`prebuild` script) and runs `vite build`. About 1–2 minutes.

`VITE_*` values are compiled into the JavaScript at build time. **After changing any of them, start a
new deployment** (Deployments → ⋯ → Retry deployment, or push a commit) — saving the variable alone
does not change the live site.

### Routing and headers (already in the project)

- **Client-side routes** (`/earth`, `/jarvis`, `/system` …): the build has no top-level `404.html`, so
  Cloudflare Pages serves it as a single-page application and returns `index.html` for unknown paths.
  No `_redirects` file is needed (a `/* /index.html 200` rule is rejected by Pages as an infinite loop).
- **`frontend/public/_headers`**: caches hashed files in `/assets/*` for a year and adds
  `X-Content-Type-Options` and `Referrer-Policy` headers.
- `frontend/vercel.json` is only for Vercel and is not included in the Cloudflare package.

Build output: about 370 files, 13 MB; the largest file is about 4.2 MB — well within the Pages
limits (20,000 files, 25 MiB per file).

---

## 3. Connect the two (CORS)

The backend only answers browsers from origins you allow. On the **backend** host, set:

| Variable | Value |
|---|---|
| `ALLOWED_ORIGINS` | `https://aegis-nexus.pages.dev` (your exact Pages URL; add a custom domain with a comma) |
| `ALLOWED_ORIGIN_REGEX` | Optional, to allow preview deployments: `^https://([a-z0-9-]+\.)?aegis-nexus\.pages\.dev$` |

- **Render:** service → Environment → edit → **Save, rebuild and deploy**.
- **Vercel:** backend project → Settings → Environment Variables → then Deployments → ⋯ → **Redeploy**.
  Setting `ALLOWED_ORIGINS` replaces the built-in default list, so include every frontend URL you use
  (for example `https://aegis-nexus.pages.dev,https://aegis-nexus-coral.vercel.app`).

Then in **Cesium ion** → Access Tokens → your token → **Allowed URLs**, add your Pages URL.

---

## 4. Verify

1. `https://<backend>/health` → `"status":"ok"`.
2. Open `https://aegis-nexus.pages.dev/system` → **Re-check**. Expect:
   Backend API ONLINE · Gemini ONLINE · Open-Meteo / Nominatim / OSRM ONLINE · Cesium ion ONLINE (if a
   token is set; otherwise NOT CONFIGURED with Sentinel-2 + Terrain Tiles fallback).
3. Open `https://aegis-nexus.pages.dev/earth` directly (tests SPA routing), search "Shimla".
4. JARVIS (Ctrl+J): "What is the weather in Shimla?" — the reply should name the Gemini provider.

| Symptom | Cause / fix |
|---|---|
| System Monitor: Backend OFFLINE, "took too long" | Wrong `VITE_API_URL` (typo, per-deployment Vercel URL) or a sleeping Render service — check `/health` in the browser, fix the variable, redeploy the frontend |
| Browser console: "blocked by CORS policy" | Pages URL missing from backend `ALLOWED_ORIGINS` (exact match, no trailing slash) — fix and redeploy the backend |
| JARVIS says it uses the local parser | `GEMINI_API_KEY` missing on the backend, or the key is invalid — see `/health` → `ai_provider.reason` |
| Globe shows Sentinel-2 instead of Cesium imagery | `VITE_CESIUM_ION_ACCESS_TOKEN` not set at build time, or Pages URL not in the token's Allowed URLs |
| 404 on `/earth` | A `404.html` was added to `frontend/public` — remove it |

---

## 5. Environment variables — complete list

### Frontend (Cloudflare Pages → Settings → Variables and Secrets) — all are public, none is secret

| Variable | Required | Value |
|---|---|---|
| `VITE_API_URL` | **Yes** | Public HTTPS URL of the backend, no trailing slash |
| `VITE_CESIUM_ION_ACCESS_TOKEN` | Optional | Cesium ion token (restrict its Allowed URLs to your site) |
| `NODE_VERSION` | Recommended | `22` |

Never put the Gemini key or any other secret in a `VITE_*` variable: everything in them is shipped to
every visitor's browser.

### Backend (Render / Vercel environment)

| Variable | Required | Secret | Value |
|---|---|---|---|
| `GEMINI_API_KEY` | For AI JARVIS | **Yes** | Google AI Studio key. Without it JARVIS uses the local parser (LIMITED) |
| `ALLOWED_ORIGINS` | **Yes** | No | Frontend URL(s), comma-separated, no trailing slash |
| `ALLOWED_ORIGIN_REGEX` | Optional | No | Regex for preview URLs (see step 3) |
| `GEMINI_MODEL` | Optional | No | `gemini-3.5-flash-lite` (default) |
| `PYTHON_VERSION` | Render only | No | `3.13.7` |
| `STORAGE_BACKEND` | Optional | No | `memory` (default). Free hosts have no persistent disk, so saved assessments reset on restart |
| `NOMINATIM_USER_AGENT` | Optional | No | Identifies the app to OpenStreetMap; the default works |
| `JARVIS_LLM_PROVIDER` | Optional | No | Empty = Gemini when a key is set; `none` forces the local parser |
| `LLM_TIMEOUT_SECONDS`, `HTTP_TIMEOUT_SECONDS`, `WEATHER_CACHE_SECONDS` | Optional | No | Defaults 25 / 10 / 600 |
| `AEGIS_ENV` | Optional | No | `production` (label only) |

AWS-only variables (`ASSESSMENTS_TABLE`, `BEDROCK_MODEL_ID`, `AWS_REGION`, AWS credentials) are not
needed for Render, Vercel or Cloudflare.

---

## 6. Run locally

```powershell
# Backend (Python 3.12+)
cd backend
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
copy .env.example .env        # then put your GEMINI_API_KEY in .env
.venv\Scripts\uvicorn app.main:app --reload --port 8000
```

```powershell
# Frontend (Node 20.19+ or 22.12+), in a second terminal
cd frontend
npm ci
copy .env.example .env.local  # VITE_API_URL=http://localhost:8000
npm run dev                   # http://localhost:5173
```

Tests: `cd backend; .venv\Scripts\python -m unittest discover -s tests` · Production build: `cd frontend; npm run build`.
