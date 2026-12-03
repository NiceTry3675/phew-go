from fastapi.testclient import TestClient

from main import app

client = TestClient(app)


def test_healthz():
    r = client.get("/healthz")
    assert r.status_code == 200
    assert r.json() == {"status": "ok"}


def test_api_info():
    r = client.get("/api/info")
    assert r.status_code == 200
    assert r.json()["team"] == "psh-12"


def test_unknown_path_is_404():
    assert client.get("/no-such-page").status_code == 404
