from urllib.parse import urlparse

import httpx
from fastapi import HTTPException

from app.core.config import get_settings

WINDY_WEBCAMS_URL = "https://api.windy.com/webcams/api/v3/webcams"


def _windy_url(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    parsed = urlparse(value)
    if parsed.scheme != "https" or not parsed.hostname:
        return None
    if parsed.hostname != "windy.com" and not parsed.hostname.endswith(".windy.com"):
        return None
    return value


def _player_url(value: object) -> str | None:
    if isinstance(value, dict):
        value = value.get("embed")
    return _windy_url(value)


def _webcam_out(webcam: dict) -> dict:
    images = webcam.get("images") or {}
    current = images.get("current") or {}
    location = webcam.get("location") or {}
    urls = webcam.get("urls") or {}
    player = webcam.get("player") or {}
    return {
        "id": str(webcam.get("webcamId", "")),
        "title": webcam.get("title") or "Untitled webcam",
        "status": webcam.get("status") or "unknown",
        "imageUrl": _windy_url(current.get("icon") or current.get("preview")),
        "city": location.get("city") or location.get("region") or "",
        "country": location.get("country") or "",
        "latitude": location.get("latitude"),
        "longitude": location.get("longitude"),
        "livePlayerUrl": _player_url(player.get("live")),
        "timelapsePlayerUrl": _player_url(player.get("day")),
        "detailUrl": _windy_url(urls.get("detail")),
    }


async def search_webcams(country: str, limit: int) -> dict:
    api_key = get_settings().windy_webcams_api_key.strip()
    if not api_key:
        raise HTTPException(503, "Windy Webcams is not configured. Add WINDY_WEBCAMS_API_KEY to backend/.env.")

    try:
        async with httpx.AsyncClient(timeout=12) as client:
            response = await client.get(
                WINDY_WEBCAMS_URL,
                params={
                    "countries": country,
                    "limit": limit,
                    "include": "images,location,player,urls",
                    "lang": "en",
                    "sortKey": "popularity",
                    "sortDirection": "desc",
                },
                headers={"x-windy-api-key": api_key},
            )
            response.raise_for_status()
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code in (401, 403):
            raise HTTPException(502, "Windy rejected the API key. Check the key in backend/.env.") from exc
        if exc.response.status_code == 429:
            raise HTTPException(502, "Windy Webcams API rate limit reached. Try again later.") from exc
        raise HTTPException(502, "Windy Webcams API request failed.") from exc
    except httpx.RequestError as exc:
        raise HTTPException(502, "Could not reach the Windy Webcams API.") from exc

    try:
        payload = response.json()
    except ValueError as exc:
        raise HTTPException(502, "Windy Webcams API returned invalid JSON.") from exc
    webcams = payload.get("webcams") if isinstance(payload, dict) else None
    if not isinstance(webcams, list):
        raise HTTPException(502, "Windy Webcams API returned an unexpected response.")

    return {
        "total": payload.get("total", len(webcams)),
        "webcams": [_webcam_out(webcam) for webcam in webcams if isinstance(webcam, dict)],
    }
