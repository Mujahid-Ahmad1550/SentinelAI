# SentinelAI Backend

FastAPI + SQLAlchemy 2 on a SQL database (SQLite by default, PostgreSQL for production).
It serves exactly the API the SentinelAI React frontend calls.

## What is in it
| Area | Endpoints |
|---|---|
| Auth | login (JWT, lockout after 5 tries), me, logout, change / forgot / reset password |
| Users & roles | list/create/edit users, admin password reset, role permission matrix (enforced on every route) |
| Cameras | CRUD, test connection (real OpenCV probe), live snapshot, uptime from a status log |
| Zones | CRUD, status derived from open incidents on the zone's cameras |
| Incidents | list/filter/search, detail with history, status flow, notes, manual report, evidence images |
| Video analysis | upload, analyse in the background with progress, cancel, review detections, raise an incident from a detection |
| Analytics | weekly / monthly trend, time of day, camera performance, all computed from stored incidents |
| Reports | generate over a date range, history, download as CSV / XLSX / PDF |
| Notifications | per-user read state and preferences, e-mail for critical/high if SMTP is set |
| Settings | general, detection thresholds, access hours, system information |
| Public webcams | authenticated Windy Webcams API proxy; key remains server-side |
| Camera workers | `POST /ingest/heartbeat` and `/ingest/alert` with the `X-Camera-Key` header |

20 SQL tables, created automatically on first start. First Super Admin comes from `.env`.

## Run (Windows)
```
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload --port 8000
```
Linux / macOS: `. venv/bin/activate` and `cp .env.example .env`.
API docs: http://localhost:8000/docs · Health: http://localhost:8000/api/v1/health

Configure local login details with `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the private `.env`. The first Super Admin is seeded when the database is initialized; changing the environment value later does not update an existing account. Do not use demo defaults in production.

Tests: `pytest -q`

## Database
- **SQLite** (default): nothing to install. File is `data/sentinelai.db`.
- **PostgreSQL**: set `DATABASE_URL=postgresql+psycopg2://user:pass@host:5432/sentinelai`. Or `docker compose up --build` to get API + Postgres together.
- Tables are created on start (`create_all`). If you change a model after you already have data, add an Alembic migration or recreate the database.
- `SEED_DEMO_DATA=true` loads about 100 sample incidents. They are flagged `isDemo` and labelled "sample" in the UI and in every export. Leave it `false` for real use.

## AI analysis, honestly
- Without extra packages, people are found with OpenCV's built-in HOG detector. It works but is basic.
- `pip install -r requirements-ml.txt` adds YOLO (ultralytics) for much better people detection.
- **Restricted-zone violations**: a detected person whose feet are inside the camera's restricted area (set per camera, or sent with the request).
- **Helmet / vest and fire / smoke** need custom weights (`PPE_MODEL_PATH`, `FIRE_MODEL_PATH`). Without them these checks are skipped and the response says so. They are never faked.
- "Unauthorized access" and "unsafe activity" have no automatic detector; report them as incidents manually.
- Detections are prompts for a human. The UI labels them "Requires Human Review".

## Live cameras
Add a camera with a stream URL (RTSP / HTTP / file) in Settings → Camera Configuration. "Test connection" really opens it.
With `ENABLE_LIVE_WORKERS=true` the server re-checks every camera that has a stream URL each minute and updates Online/Offline.
External detectors can post alerts to `/api/v1/ingest/alert` using `CAMERA_API_KEY`.

## Public webcams
`GET /api/v1/webcams/public` returns public webcam listings through the Windy API. It requires an authenticated user and a backend-only `WINDY_WEBCAMS_API_KEY` setting. Configure it in `backend/.env` locally or on the Render API service, then restart/redeploy the backend. The API may return a preview image, live player, or timelapse; it does not guarantee a continuous live stream for every webcam.

## Production checklist
`ENVIRONMENT=production` refuses to start with the default `SECRET_KEY`, admin password or camera key. Use PostgreSQL, HTTPS, and set `CORS_ORIGINS` to your real frontend URL.

## Notes
- `opencv-python-headless` is pinned below version 5: OpenCV 5 removed the HOG person detector this project uses without YOLO.
- Use e-mail domains such as `.com` / `.dev`. Reserved ones like `.local` are rejected by the e-mail validator.
- PostgreSQL was tested (20 tables created, login, incidents, analytics, reports all work). The client encoding is forced to UTF-8.
- Camera stream URLs accept any path OpenCV can open (RTSP / HTTP / file). Only Super Admin / Security Admin roles with "Change system settings" can set them.

## Not included
Alembic migration files and a real-time WebSocket push (the frontend refreshes every 30 s instead).
