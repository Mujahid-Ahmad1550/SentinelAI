# SentinelAI – full project

```
SentinelAI/
  backend/    FastAPI + SQLAlchemy (SQLite by default, PostgreSQL supported)
  frontend/   React + Vite + Tailwind
```

## Run (two terminals)

**1. Backend** (http://localhost:8000, docs at /docs)
```
cd backend
python -m venv venv
venv\Scripts\activate          # Linux/macOS: . venv/bin/activate
pip install -r requirements.txt
copy .env.example .env         # Linux/macOS: cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

**2. Frontend** (http://localhost:5173)
```
cd frontend
copy .env.example .env         # Linux/macOS: cp .env.example .env
npm install
npm run dev
```

**Login:** `admin@sentinelai.demo` / `Sentinel@123` (change in backend `.env` before first start).

**PostgreSQL:** set `DATABASE_URL=postgresql+psycopg2://user:pass@host:5432/sentinelai` in `backend/.env`, or run `docker compose up --build` inside `backend/`.

**Tests:** `cd backend && pytest -q`

See `backend/README.md` and `frontend/README.md` for details.

## Deploy a public demo on Render

The root `render.yaml` Blueprint creates the FastAPI service, React static site, and PostgreSQL database. In Render, choose **New → Blueprint**, connect `Mujahid-Ahmad1550/SentinelAI`, select `main`, and enter a strong `ADMIN_PASSWORD` when prompted. The Blueprint generates the API secret keys and seeds clearly labelled sample incidents.

The default public URLs are:
- Frontend: https://sentinelai-web-mujahid.onrender.com
- API: https://sentinelai-api-mujahid.onrender.com

`ADMIN_PASSWORD` bootstraps the first Super Admin; changing it later does not change an existing account. For a one-time recovery, set `RESET_ADMIN_PASSWORD=true` on the API service and deploy. After the deploy succeeds, immediately remove that variable or set it to `false` and deploy again. This resets the configured Super Admin password to the current `ADMIN_PASSWORD`, clears login lockout, and invalidates existing tokens.

This Blueprint uses Render's free plans for a demo. Free web services sleep after 15 minutes without traffic, and free PostgreSQL expires after 30 days. Uploaded files are temporary and can be lost when the API restarts. Upgrade the services/database and configure persistent file storage before relying on it for ongoing use.
