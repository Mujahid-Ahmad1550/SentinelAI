# SentinelAI

SentinelAI is an AI-assisted security monitoring platform with a React dashboard and a FastAPI backend. It supports site camera monitoring, video analysis, incident workflows, analytics, reports, and optional public webcam previews.

> **Important:** AI detections are decision-support signals for human review, not proof that an incident occurred. Demo clips and sample incidents are labeled as such.

## Live demo

- **Web app:** https://sentinelai-web-mujahid.onrender.com
- **API health:** https://sentinelai-api-mujahid.onrender.com/api/v1/health

The Render services use free demo plans. They can sleep when idle, and their storage/database have the limitations described under [Render deployment](#render-deployment).


ADMIN_EMAIL=admin@sentinelai.demo
ADMIN_PASSWORD=Sentinel@123
ADMIN_NAME=Admin


## Features

- **Authentication and access control:** JWT login, account lockout, users, roles, and server-enforced permissions.
- **Live monitoring:** Site cameras can show server-fetched snapshots from configured camera streams. Cameras without configured feeds are not represented as real footage in the Live Monitoring grid.
- **Public webcams:** Live Monitoring automatically requests up to 24 public Windy webcam listings for the selected country (default `IN`). Results may have an image preview, a live player, or a timelapse. A continuous live stream is not available for every listing.
- **Video analysis:** Upload a video, review asynchronous analysis progress and detections, and optionally raise an incident from a reviewed detection.
- **Incidents and evidence:** Search and filter incidents, update status, add notes, view history, and attach evidence.
- **Zones and cameras:** Configure campus/industry zones, camera metadata, stream URLs, and connection checks.
- **Analytics and reports:** Summaries and trends from stored incidents; export reports as CSV, XLSX, or PDF.
- **Notifications and settings:** Per-user notification preferences, optional SMTP alerts, detection settings, user management, and system information.

## Technology

| Area | Stack |
|---|---|
| Frontend | React 18, Vite, Tailwind CSS |
| Backend | FastAPI, SQLAlchemy 2, Pydantic |
| Database | SQLite for local development; PostgreSQL supported and used on Render |
| Video/vision | OpenCV; optional YOLO through `backend/requirements-ml.txt` |
| Deployment | Render Blueprint defined in `render.yaml` |

## Repository layout

```text
backend/
  app/api/v1/          FastAPI routes
  app/core/            Settings, authentication, and security
  app/db/              Database models and session setup
  app/services/        Analysis, camera, report, and webcam services
  tests/               Backend tests
  .env.example         Local configuration template
frontend/
  src/pages/           Application pages
  src/components/      Shared and feature components
  public/demo-cameras/ Clearly labeled simulated clips
render.yaml            Render services and environment configuration
```

More implementation detail is in the [backend guide](./backend/README.md) and [frontend guide](./frontend/README.md).

## Requirements

- Python 3.10 or newer
- Node.js 18 or newer
- Git
- Optional: Docker Desktop for the bundled API/PostgreSQL setup

## Run locally

The default local ports are API `8000` and frontend `5173`.

### 1. Configure and run the backend

In PowerShell:

```powershell
cd backend
py -m venv venv
.\venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

If `backend/.env` already exists, edit it instead of overwriting it. Set private local values for `SECRET_KEY`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`. To use Windy public webcams locally, also set `WINDY_WEBCAMS_API_KEY` in this backend-only file. Never put API keys or passwords in `frontend/.env` or commit a real `.env` file.

Start the API:

```powershell
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Linux/macOS setup equivalents:

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
python -m pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

The first Super Admin is created from `ADMIN_EMAIL` and `ADMIN_PASSWORD` when the database is seeded. Changing those environment variables later does **not** change an existing account's password. Do not use shared demo defaults for a deployed service.

Local API endpoints:

- Health: http://127.0.0.1:8000/api/v1/health
- Interactive API docs (development only): http://127.0.0.1:8000/docs

### 2. Configure and run the frontend

Open a second terminal:

```powershell
cd frontend
Copy-Item .env.example .env
npm install
npm run dev -- --host 127.0.0.1
```

Linux/macOS:

```bash
cd frontend
cp .env.example .env
npm install
npm run dev -- --host 127.0.0.1
```

Set `VITE_API_BASE_URL` in `frontend/.env` to the backend API base URL, normally `http://127.0.0.1:8000/api/v1`. Restart Vite after changing environment values. Open the URL printed by Vite (normally http://127.0.0.1:5173).

### Login

Configure local login details with `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the private `backend/.env`. This README intentionally does not publish an email/password pair. For a database that already has an admin account, use that account's current password or perform the documented password-recovery procedure; changing `.env` alone does not reset it.

## Public Windy webcams

The webcam browser is separate from SentinelAI's own campus/industry cameras:

1. Add `WINDY_WEBCAMS_API_KEY` to `backend/.env`.
2. Restart the backend so it loads the new setting.
3. Open **Live Monitoring**. The app automatically requests public webcam listings; the load button is available for refresh/retry.

The key stays on the backend and is sent to Windy by the server-side proxy; it is never exposed in frontend configuration. The UI hides simulated demo clips in Live Monitoring. Clicking a webcam opens its available player when Windy supplies one; otherwise it shows the preview image or timelapse information. Public webcams are not private site CCTV.

For Render, set the same variable on the **API web service** as `WINDY_WEBCAMS_API_KEY`, not on the static frontend. The Render Blueprint declares it as an unsynchronized secret (`sync: false`); keep its value in Render's environment settings, not in this repository.

## Site camera streams and demo footage

Public webcams and site cameras are different sources. To monitor a camera belonging to your site, configure its stream under **Settings → Camera Configuration**. The backend can probe supported RTSP/HTTP sources and provide snapshots; the host running the backend must be able to reach the camera. A browser page cannot make a private camera reachable if the backend/network cannot access it.

Set `ENABLE_LIVE_WORKERS=true` if the backend should periodically check configured camera streams and update their online status. Cameras without a configured stream may still appear as clearly labeled simulated footage in dashboard/demo components; that footage is not a real camera feed.

## AI/video analysis limitations

- OpenCV's built-in HOG person detector is the basic fallback. Install `backend/requirements-ml.txt` to enable the optional YOLO person detector.
- Helmet/vest and fire/smoke checks require compatible custom weights configured with `PPE_MODEL_PATH` and `FIRE_MODEL_PATH`.
- Restricted-zone alerts depend on a detected person's position and the configured zone.
- The application does not claim to automatically detect every kind of unauthorized access or unsafe activity.
- Analysis results require human review. Keep incident response decisions under an authorized operator's control.
- Sample incidents are enabled by `SEED_DEMO_DATA`; they are identified as sample/demo data in the UI and exports.

## Database and storage

- **SQLite:** default for local development; the database file is under `backend/data/`.
- **PostgreSQL:** set `DATABASE_URL` in the backend environment. The Render Blueprint provisions PostgreSQL.
- **Schema changes:** tables are created on startup, but this repository does not include Alembic migrations. Plan and test migrations before changing models on a database with data.
- **Uploaded files:** local development uses the configured `STORAGE_DIR`. Render's free service filesystem is ephemeral; use persistent/object storage before relying on uploaded evidence or videos.

Optional PostgreSQL development stack:

```powershell
cd backend
docker compose up --build
```

## Tests and production build

Backend tests:

```powershell
cd backend
pytest -q
```

Frontend production build:

```powershell
cd frontend
npm ci
npm run build
```

## Render deployment

The root `render.yaml` Blueprint defines:

- `sentinelai-api-mujahid`: FastAPI service
- `sentinelai-web-mujahid`: static React site
- `sentinelai-db-mujahid`: PostgreSQL database

To deploy through a Blueprint, connect this GitHub repository and select the `main` branch. Set required values such as `ADMIN_PASSWORD` through Render's dashboard; never add production passwords, secret keys, camera keys, or Windy keys to Git. The Windy variable belongs on the API service and is declared `sync: false` in the Blueprint.

Current service URLs:

- Frontend: https://sentinelai-web-mujahid.onrender.com
- API: https://sentinelai-api-mujahid.onrender.com

Changing `ADMIN_PASSWORD` in Render does not update an existing database account. If an account reset is required, use the one-time `RESET_ADMIN_PASSWORD=true` procedure on the API service, deploy, then immediately remove the variable or set it to `false` and deploy again. Keep recovery flags disabled otherwise.

The current Blueprint uses free plans for a demo. Free web services can sleep after inactivity, and free PostgreSQL has a limited lifetime. Free service storage is not durable across restarts. Review Render's current plan limits before using the deployment for ongoing operations.

## Troubleshooting

| Symptom | Check |
|---|---|
| Frontend cannot reach the API | Check the API health URL, `VITE_API_BASE_URL`, and exact frontend origin in backend `CORS_ORIGINS`; restart the affected service after changes. |
| Login fails after changing `.env` | The database account already exists; changing `ADMIN_PASSWORD` does not update its stored password. Use the approved recovery flow if necessary. |
| Public webcams show a setup error | Confirm `WINDY_WEBCAMS_API_KEY` is set on the backend/API service, then restart or redeploy it. Do not put the key in frontend variables. |
| Webcam preview loads but is not video | That listing may only provide still images or a timelapse; a live player is available only when Windy provides one. |
| Site camera shows no signal | Verify the stream URL and that the backend host can reach it; use the camera connection test in Settings. |
| Video analysis skips a detector | Check `ML_ENABLED`, installed optional ML packages, and required model-weight paths. |

## Security

- Keep `.env` files, API keys, passwords, JWT secrets, and production database URLs out of Git and screenshots.
- Rotate a key immediately if it has been exposed.
- Use unique production credentials and HTTPS. Never rely on local/demo values for a public service.
- Restrict `CORS_ORIGINS` to the frontend origins you actually use.
