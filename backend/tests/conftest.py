import os
import tempfile

_tmp = tempfile.mkdtemp(prefix="sentinel-test-")
os.environ.update({
    "DATABASE_URL": f"sqlite:///{_tmp}/test.db", "STORAGE_DIR": f"{_tmp}/storage", "ENVIRONMENT": "development",
    "SEED_DEMO_DATA": "true", "ML_ENABLED": "false", "ADMIN_EMAIL": "admin@sentinelai.demo", "ADMIN_PASSWORD": "Sentinel@123",
})

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="session")
def admin_headers(client):
    r = client.post("/api/v1/auth/login", json={"email": "admin@sentinelai.demo", "password": "Sentinel@123"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}
