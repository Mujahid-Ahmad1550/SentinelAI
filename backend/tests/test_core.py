from datetime import timedelta
from types import SimpleNamespace

from sqlalchemy import select

from app.core.config import Settings
from app.core.security import hash_password, verify_password
from app.core.timeutil import utcnow
from app.db.models import User
from app.db.seed import seed_core
from app.db.session import SessionLocal
from app.db.session import _normalize_database_url


def test_production_allows_demo_password_only_for_explicit_one_time_reset():
    settings = Settings(
        environment="production",
        secret_key="a" * 32,
        camera_api_key="camera-key",
        admin_password="Sentinel@123",
        reset_admin_password=True,
    )
    settings.validate_for_production()

    settings.reset_admin_password = False
    try:
        settings.validate_for_production()
    except RuntimeError as exc:
        assert "ADMIN_PASSWORD must not be the default demo password" in str(exc)
    else:
        raise AssertionError("Production must reject the demo admin password outside recovery")


def test_postgres_url_defaults_to_installed_driver():
    assert _normalize_database_url("postgresql://user:pass@host/db") == "postgresql+psycopg2://user:pass@host/db"
    assert _normalize_database_url("postgresql+psycopg2://user:pass@host/db") == "postgresql+psycopg2://user:pass@host/db"
    assert _normalize_database_url("sqlite:///./data/test.db") == "sqlite:///./data/test.db"


def test_health(client):
    r = client.get("/api/v1/health")
    assert r.status_code == 200 and r.json()["status"] == "ok"


def test_login_wrong_password(client):
    r = client.post("/api/v1/auth/login", json={"email": "admin@sentinelai.demo", "password": "nope-nope"})
    assert r.status_code == 401 and r.json()["detail"] == "Invalid email or password."


def test_login_shape_matches_frontend(client):
    r = client.post("/api/v1/auth/login", json={"email": "admin@sentinelai.demo", "password": "Sentinel@123"})
    body = r.json()
    assert body["token"] and body["user"]["role"] == "Super Admin" and body["demo"] is False
    assert {"name", "email", "role"} <= body["user"].keys()


def test_seed_core_resets_existing_admin_password_only_when_explicitly_enabled(client, monkeypatch):
    with SessionLocal() as db:
        admin = db.scalar(select(User).where(User.email == "admin@sentinelai.demo"))
        original = (admin.password_hash, admin.failed_attempts, admin.locked_until, admin.token_version)
        old_version = admin.token_version
        try:
            admin.password_hash = hash_password("Old-Admin#123")
            admin.failed_attempts = 4
            admin.locked_until = utcnow() + timedelta(minutes=10)
            db.commit()

            monkeypatch.setattr(
                "app.db.seed.get_settings",
                lambda: SimpleNamespace(
                    admin_email="admin@sentinelai.demo",
                    admin_password="New-Admin#456",
                    admin_name="Admin",
                    reset_admin_password=True,
                ),
            )
            seed_core(db)
            db.expire_all()
            admin = db.scalar(select(User).where(User.email == "admin@sentinelai.demo"))

            assert verify_password("New-Admin#456", admin.password_hash)
            assert admin.failed_attempts == 0
            assert admin.locked_until is None
            assert admin.token_version == old_version + 1
        finally:
            admin = db.scalar(select(User).where(User.email == "admin@sentinelai.demo"))
            admin.password_hash, admin.failed_attempts, admin.locked_until, admin.token_version = original
            db.commit()


def test_requires_auth(client):
    assert client.get("/api/v1/cameras").status_code == 401
    assert client.get("/api/v1/incidents").status_code == 401


def test_cameras_shape(client, admin_headers):
    cams = client.get("/api/v1/cameras", headers=admin_headers).json()
    assert len(cams) == 30
    c = cams[0]
    assert {"id", "location", "scene", "zone", "online", "env", "lastActive", "resolution", "fps", "ip", "uptime", "enabled"} <= c.keys()
    assert isinstance(c["uptime"], float)


def test_incidents_shape_and_filters(client, admin_headers):
    r = client.get("/api/v1/incidents", headers=admin_headers)
    inc = r.json()
    assert isinstance(inc, list) and len(inc) > 20 and int(r.headers["X-Total-Count"]) == len(inc)
    i = inc[0]
    assert {"id", "type", "title", "env", "severity", "status", "cameraId", "location", "scene", "at", "confidence", "source", "verifiedBy", "notes"} <= i.keys()
    assert i["at"].endswith("Z")
    only = client.get("/api/v1/incidents?env=campus&severity=Critical", headers=admin_headers).json()
    assert all(x["env"] == "campus" and x["severity"] == "Critical" for x in only)


def test_incident_status_flow(client, admin_headers):
    inc = next(i for i in client.get("/api/v1/incidents?status=New", headers=admin_headers).json())
    r = client.patch(f"/api/v1/incidents/{inc['id']}/status", headers=admin_headers, json={"status": "Verified", "notes": "checked"})
    assert r.status_code == 200 and r.json()["status"] == "Verified" and r.json()["verifiedBy"] == "Admin"
    back = client.patch(f"/api/v1/incidents/{inc['id']}/status", headers=admin_headers, json={"status": "Under Review"}).json()
    assert back["verifiedBy"] is None
    assert client.patch(f"/api/v1/incidents/{inc['id']}/status", headers=admin_headers, json={"status": "Bogus"}).status_code == 422
    detail = client.get(f"/api/v1/incidents/{inc['id']}", headers=admin_headers).json()
    assert [h["action"] for h in detail["history"]][0] == "created" and len(detail["history"]) >= 3


def test_zones(client, admin_headers):
    z = client.get("/api/v1/zones/campus", headers=admin_headers).json()
    assert len(z) == 6 and {"zoneType", "cameras", "gx", "camId", "status"} <= z[0].keys()
    new = client.post("/api/v1/zones", headers=admin_headers, json={"env": "campus", "name": "New Annex", "zoneType": "Restricted Zone", "cameras": ["CAM-06"], "notes": "x"})
    assert new.status_code == 201 and new.json()["gx"] is None
    dup = client.post("/api/v1/zones", headers=admin_headers, json={"env": "campus", "name": "new annex", "cameras": ["CAM-06"]})
    assert dup.status_code == 409
    wrong = client.post("/api/v1/zones", headers=admin_headers, json={"env": "campus", "name": "Cross Env", "cameras": ["CAM-101"]})
    assert wrong.status_code == 422


def test_rbac_viewer_cannot_update(client, admin_headers):
    r = client.post("/api/v1/users", headers=admin_headers, json={"name": "View Er", "email": "viewer@x.com", "role": "Viewer", "password": "Viewer#1234"})
    assert r.status_code == 201
    tok = client.post("/api/v1/auth/login", json={"email": "viewer@x.com", "password": "Viewer#1234"}).json()["token"]
    h = {"Authorization": f"Bearer {tok}"}
    assert client.get("/api/v1/incidents", headers=h).status_code == 200
    inc = client.get("/api/v1/incidents", headers=h).json()[0]
    assert client.patch(f"/api/v1/incidents/{inc['id']}/status", headers=h, json={"status": "Resolved"}).status_code == 403
    assert client.get("/api/v1/users", headers=h).status_code == 403


def test_cannot_demote_last_super_admin(client, admin_headers):
    me = client.get("/api/v1/auth/me", headers=admin_headers).json()
    assert client.patch(f"/api/v1/users/{me['id']}", headers=admin_headers, json={"role": "Viewer"}).status_code == 409
    assert client.patch(f"/api/v1/users/{me['id']}", headers=admin_headers, json={"active": False}).status_code == 409


def test_lockout(client):
    client.post("/api/v1/users", headers={"Authorization": "Bearer " + client.post("/api/v1/auth/login", json={"email": "admin@sentinelai.demo", "password": "Sentinel@123"}).json()["token"]},
                json={"name": "Lock Me", "email": "lock@x.com", "role": "Viewer", "password": "Locked#1234"})
    for _ in range(5):
        client.post("/api/v1/auth/login", json={"email": "lock@x.com", "password": "wrong-wrong"})
    r = client.post("/api/v1/auth/login", json={"email": "lock@x.com", "password": "Locked#1234"})
    assert r.status_code == 429
