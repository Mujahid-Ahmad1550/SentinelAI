# SentinelAI – Frontend (React + Vite + Tailwind)

Connected to the SentinelAI FastAPI backend. There is no mock mode: every screen reads and writes real data through the API.

## Run
1. Start the backend first (see `sentinelai-backend/README.md`), on http://localhost:8000
2. Then:
```bash
copy .env.example .env      # Linux/macOS: cp .env.example .env
npm install
npm run dev                 # http://localhost:5173
npm run build               # production build
```
`.env` only needs `VITE_API_BASE_URL=http://localhost:8000/api/v1`.

## Login
Use the local admin configured in the backend's private `.env` (`ADMIN_EMAIL` / `ADMIN_PASSWORD`). This repository does not publish a production login/password. Changing `ADMIN_PASSWORD` after the admin has been created does not update the existing account.

## What is wired to the backend
Login / session restore / logout, forgot + reset password, change password · Dashboard · Live Monitoring (real snapshots when a camera has a stream URL) ·
Video Analysis (upload, background job with progress, cancel, review, raise incident) · Campus & Industry zones (create, edit, delete) ·
Alerts & Incidents (status, notes, history, evidence image, manual report) · Analytics · Reports (CSV / Excel / PDF + history) ·
Settings (general, profile, users, roles & permissions, cameras with connection test, detection thresholds, notifications, system info).
Menus and buttons are hidden according to the signed-in user's role; the server enforces the same rules.

## Honesty rules
Live Monitoring automatically loads public Windy webcam listings and hides simulated camera clips in its site-camera grid. Listings may provide a still preview, live player, or timelapse; only webcams that provide a live player can show video. Set `WINDY_WEBCAMS_API_KEY` on the backend, never in the frontend.

Other camera tiles without a stream URL can still play a looping, simulated CCTV clip (`public/demo-cameras/<scene>.mp4`) with a DEMO badge; cameras with a stream URL show server-fetched snapshots (or "No signal" if unreachable). Regenerate the clips with `python backend/scripts/generate_demo_videos.py`. Detections are prompts for a person to review. Sample incidents (if the backend loaded them) are tagged SAMPLE.

## Demo camera videos
Any camera with **no stream URL** (and not disabled) plays the demo clip for its scene, even if the database says it is offline. It gets an amber **Demo** pill instead of Online/Offline. Add a real stream URL in Settings → Camera Configuration and that camera switches to real snapshots.
Clips play only while on screen and pause when the tab is hidden (or if the OS asks for reduced motion).
