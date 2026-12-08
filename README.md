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
