import io


def _login(client, email, pw):
    return {"Authorization": "Bearer " + client.post("/api/v1/auth/login", json={"email": email, "password": pw}).json()["token"]}


def test_analytics_shape(client, admin_headers):
    r = client.get("/api/v1/analytics?range=weekly", headers=admin_headers).json()
    assert len(r["weekly"]) == 7 and len(r["monthly"]) == 30 and len(r["hourly"]) == 12
    assert {"label", "campus", "industry"} <= r["weekly"][0].keys()
    assert r["cameraPerformance"] and {"id", "location", "uptime", "alerts"} <= r["cameraPerformance"][0].keys()
    assert sum(d["campus"] + d["industry"] for d in r["monthly"]) > 0 and r["hasDemoData"] is True


def test_notifications_and_prefs(client, admin_headers):
    n = client.get("/api/v1/notifications", headers=admin_headers).json()
    assert isinstance(n, list)
    assert client.post("/api/v1/notifications/read-all", headers=admin_headers).status_code == 200
    assert all(x["read"] for x in client.get("/api/v1/notifications", headers=admin_headers).json())
    p = client.put("/api/v1/notifications/prefs", headers=admin_headers, json={"prefs": {"medium": True}, "email": "a@b.co"})
    assert p.status_code == 200 and p.json()["prefs"]["medium"] is True
    assert client.put("/api/v1/notifications/prefs", headers=admin_headers, json={"prefs": {"bogus": True}}).status_code == 422


def test_settings_roundtrip_and_validation(client, admin_headers):
    cur = client.get("/api/v1/settings", headers=admin_headers).json()
    cur["general"]["org"] = "Test Org"
    assert client.put("/api/v1/settings/general", headers=admin_headers, json={"value": cur["general"]}).json()["org"] == "Test Org"
    bad = {**cur["general"], "retention": 0}
    assert client.put("/api/v1/settings/general", headers=admin_headers, json={"value": bad}).status_code == 422
    info = client.get("/api/v1/system/info", headers=admin_headers).json()
    assert info["database"]["ok"] and info["counts"]["cameras"] == 30


def test_reports_generate_and_download(client, admin_headers):
    r = client.post("/api/v1/reports", headers=admin_headers, json={"type": "monthly", "dateFrom": "2000-01-01", "dateTo": "2100-01-01"})
    assert r.status_code == 422  # more than a year
    from datetime import date, timedelta
    a, b = (date.today() - timedelta(days=13)).isoformat(), date.today().isoformat()
    r = client.post("/api/v1/reports", headers=admin_headers, json={"type": "campus", "dateFrom": a, "dateTo": b})
    assert r.status_code == 201
    body = r.json()
    assert body["rowCount"] > 0 and all(x["env"] == "campus" for x in body["rows"]) and body["hasDemoData"]
    for fmt, magic in (("csv", b"\xef\xbb\xbfID"), ("xlsx", b"PK"), ("pdf", b"%PDF")):
        d = client.get(f"/api/v1/reports/{body['id']}/download?format={fmt}", headers=admin_headers)
        assert d.status_code == 200 and d.content.startswith(magic), fmt
    assert any(x["id"] == body["id"] for x in client.get("/api/v1/reports", headers=admin_headers).json())


def test_video_upload_rejects_bad_files(client, admin_headers):
    r = client.post("/api/v1/videos/upload", headers=admin_headers, files={"file": ("x.txt", b"hi", "text/plain")})
    assert r.status_code == 422
    r = client.post("/api/v1/videos/upload", headers=admin_headers, files={"file": ("x.mp4", b"not a video", "video/mp4")})
    assert r.status_code == 422


def _make_video(tmp_path):
    import cv2, numpy as np
    p = str(tmp_path / "t.mp4")
    w = cv2.VideoWriter(p, cv2.VideoWriter_fourcc(*"mp4v"), 10, (160, 120))
    for i in range(30):
        w.write(np.full((120, 160, 3), i * 5, np.uint8))
    w.release()
    return p


def test_video_upload_and_analysis_flow(client, admin_headers, tmp_path):
    import time
    with open(_make_video(tmp_path), "rb") as fh:
        up = client.post("/api/v1/videos/upload", headers=admin_headers, files={"file": ("t.mp4", fh, "video/mp4")})
    assert up.status_code == 201 and up.json()["width"] == 160
    job = client.post("/api/v1/videos/analyze", headers=admin_headers, json={"videoId": up.json()["id"], "environment": "campus", "categories": ["person", "zone", "fire"]})
    assert job.status_code in (202, 503)  # 503 only if ML is switched off for the test run
    if job.status_code == 202:
        jid = job.json()["id"]
        for _ in range(100):
            st = client.get(f"/api/v1/videos/jobs/{jid}", headers=admin_headers).json()
            if st["status"] in ("done", "failed", "cancelled"):
                break
            time.sleep(0.3)
        assert st["status"] == "done", st
        assert st["detections"] == [] and st["warnings"]  # blank video: nothing found, and unavailable checks are explained


def test_ingest_requires_key_and_creates_incident(client):
    h = {"X-Camera-Key": "change-me-camera-key"}
    assert client.post("/api/v1/ingest/alert", json={"cameraId": "CAM-01", "type": "Others"}).status_code == 401
    r = client.post("/api/v1/ingest/alert", headers=h, json={"cameraId": "CAM-01", "type": "Restricted Entry", "confidence": 80})
    assert r.status_code == 201 and r.json()["source"].startswith("Camera worker")
    assert client.post("/api/v1/ingest/heartbeat", headers=h, json={"cameraId": "NOPE"}).status_code == 404


def test_camera_crud(client, admin_headers):
    r = client.post("/api/v1/cameras", headers=admin_headers, json={"id": "CAM-900", "env": "campus", "location": "Test Gate", "ip": "10.1.1.9"})
    assert r.status_code == 201 and r.json()["online"] is False and r.json()["snapshotUrl"] is None
    assert client.patch("/api/v1/cameras/CAM-900", headers=admin_headers, json={"ip": "999"}).status_code == 422
    assert client.patch("/api/v1/cameras/CAM-900", headers=admin_headers, json={"enabled": False}).json()["enabled"] is False
    assert client.post("/api/v1/cameras/CAM-900/test-connection", headers=admin_headers).json()["ok"] is False
    assert client.delete("/api/v1/cameras/CAM-900", headers=admin_headers).status_code == 204


def test_notification_prefs_per_user_and_viewer_blocked_from_reports(client, admin_headers):
    client.post("/api/v1/users", headers=admin_headers, json={"name": "Rep Viewer", "email": "rv@x.com", "role": "Viewer", "password": "Viewer#5678"})
    h = _login(client, "rv@x.com", "Viewer#5678")
    assert client.get("/api/v1/reports", headers=h).status_code == 403
    assert client.get("/api/v1/notifications", headers=h).status_code == 200
    assert client.post("/api/v1/videos/analyze", headers=h, json={"videoId": "x", "environment": "campus", "categories": ["person"]}).status_code == 403
