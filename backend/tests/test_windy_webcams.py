import asyncio

import httpx
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.services import windy_webcams


def test_search_webcams_sends_key_server_side_and_normalizes_response(monkeypatch):
    seen = {}

    class MockClient:
        def __init__(self, timeout):
            assert timeout == 12

        async def __aenter__(self):
            return self

        async def __aexit__(self, *_):
            return None

        async def get(self, url, *, params, headers):
            seen.update(url=url, params=params, headers=headers)
            return httpx.Response(
                200,
                request=httpx.Request("GET", url),
                json={
                    "total": 1,
                    "webcams": [{
                        "webcamId": 123,
                        "title": "City view",
                        "status": "active",
                        "images": {"current": {"icon": "https://images-webcams.windy.com/preview.jpg"}},
                        "location": {"city": "Delhi", "country": "India", "latitude": 28.6, "longitude": 77.2},
                        "player": {
                            "live": "https://player.windy.com/webcams/123",
                            "day": "https://player.windy.com/webcams/123/day",
                        },
                        "urls": {"detail": "https://www.windy.com/webcams/123"},
                    }],
                },
            )

    monkeypatch.setattr(windy_webcams, "get_settings", lambda: SimpleNamespace(windy_webcams_api_key="test-key"))
    monkeypatch.setattr(windy_webcams.httpx, "AsyncClient", MockClient)

    result = asyncio.run(windy_webcams.search_webcams("IN", 24))

    assert seen["url"] == windy_webcams.WINDY_WEBCAMS_URL
    assert seen["headers"] == {"x-windy-api-key": "test-key"}
    assert seen["params"]["countries"] == "IN"
    assert seen["params"]["limit"] == 24
    assert result["total"] == 1
    assert result["webcams"][0] == {
        "id": "123",
        "title": "City view",
        "status": "active",
        "imageUrl": "https://images-webcams.windy.com/preview.jpg",
        "city": "Delhi",
        "country": "India",
        "latitude": 28.6,
        "longitude": 77.2,
        "livePlayerUrl": "https://player.windy.com/webcams/123",
        "timelapsePlayerUrl": "https://player.windy.com/webcams/123/day",
        "detailUrl": "https://www.windy.com/webcams/123",
    }


def test_search_webcams_rejects_missing_api_key(monkeypatch):
    monkeypatch.setattr(windy_webcams, "get_settings", lambda: SimpleNamespace(windy_webcams_api_key=""))

    async def run():
        with pytest.raises(HTTPException) as exc:
            await windy_webcams.search_webcams("IN", 24)
        return exc.value

    exc = asyncio.run(run())
    assert exc.status_code == 503


def test_windy_links_reject_non_windy_player_urls():
    assert windy_webcams._windy_url("https://attacker.example/player") is None
    assert windy_webcams._windy_url("http://player.windy.com/webcam") is None


def test_public_webcams_requires_a_configured_key(client, admin_headers, monkeypatch):
    monkeypatch.setattr(windy_webcams, "get_settings", lambda: SimpleNamespace(windy_webcams_api_key=""))

    response = client.get("/api/v1/webcams/public?country=IN", headers=admin_headers)

    assert response.status_code == 503
    assert "WINDY_WEBCAMS_API_KEY" in response.json()["detail"]


def test_public_webcams_requires_authentication(client):
    assert client.get("/api/v1/webcams/public").status_code == 401
