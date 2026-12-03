import importlib

from fastapi.testclient import TestClient


def test_serves_built_dashboard(tmp_path, monkeypatch):
    """STATIC_DIR 에 빌드 결과가 있으면 "/" 에서 대시보드를 주고, API 와 404 는 그대로다."""
    (tmp_path / "index.html").write_text("<title>Phew, Go!</title>", encoding="utf-8")
    monkeypatch.setenv("STATIC_DIR", str(tmp_path))

    import main

    client = TestClient(importlib.reload(main).app)
    try:
        assert "Phew, Go!" in client.get("/").text
        assert client.get("/api/info").status_code == 200
        assert client.get("/healthz").json() == {"status": "ok"}
        assert client.get("/no-such-page").status_code == 404
    finally:
        monkeypatch.delenv("STATIC_DIR")
        importlib.reload(main)
