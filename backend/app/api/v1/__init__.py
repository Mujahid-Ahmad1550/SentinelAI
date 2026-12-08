from fastapi import APIRouter

from app.api.v1 import analytics, auth, cameras, health, incidents, ingest, notifications, reports, settings, users, videos, webcams, zones

api_router = APIRouter()
for module in (health, auth, users, cameras, webcams, zones, incidents, videos, analytics, reports, notifications, settings, ingest):
    api_router.include_router(module.router)
