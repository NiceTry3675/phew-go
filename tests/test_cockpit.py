"""콕핏이 백엔드에 붙어 있는지 본다: 화면, 로그인, 저장, 권한, 모델 호출이 한 서버에서 이어진다 (app/cockpit_api.py)."""
import importlib
import re
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
# 시연 계정의 비밀번호는 화면 코드에 있다 (cockpit/README.md). 검사는 거기서 읽는다
PASSWORD = re.search(r"export const DEMO_PASS = '([^']+)'", (ROOT / "cockpit/src/data.story.js").read_text(encoding="utf-8")).group(1)
CARD = {"id": "k1", "project": "pay", "kind": "deadline", "hours": 3, "title": "결제 QA 최종 점검 대응하기"}
WORK = {"abs": {"ab-doyun": {"cards": [CARD], "handoff": {}}, "ab-serin": {"cards": [], "handoff": {}}}, "team": {"fills": {}, "asks": []}}


def load(monkeypatch, tmp_path, **env):
    """환경을 정하고 백엔드를 새로 올린다. 모델 키는 없는 것으로 둔다 (검사가 바깥을 부르지 않게)."""
    for name in ("STATIC_DIR", "PHEW_PUBLIC_URL", "PHEW_DEMO_LOGIN", "OPENAI_API_KEY", "PHEW_KEY_FILE"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("PHEW_STORE", str(tmp_path / "workspace.json"))
    for name, value in env.items():
        monkeypatch.setenv(name, value)
    import main

    app = importlib.reload(main).app
    parts = app.state.cockpit
    parts["auth"]._tries.clear()
    key = parts["ai"].KEY
    monkeypatch.setattr(key, "_loaded", True)
    monkeypatch.setattr(key, "_value", "")
    monkeypatch.setattr(key, "_reason", "no_key")
    return app, parts


@pytest.fixture()
def site(monkeypatch, tmp_path):
    app, parts = load(monkeypatch, tmp_path)
    yield app, parts
    import main

    importlib.reload(main)


def signed_in(app, user):
    client = TestClient(app)
    r = client.post("/api/auth/login", json={"user": user, "password": PASSWORD})
    assert r.status_code == 200, r.text
    return client


def test_root_is_the_cockpit_and_only_its_screen_files_are_served(site):
    client = TestClient(site[0])
    r = client.get("/")
    assert r.status_code == 200 and "Phew, Go! 콕핏" in r.text
    assert "script-src 'self'" in r.headers["content-security-policy"] and r.headers["cache-control"] == "no-store"
    assert client.get("/src/main.js").status_code == 200
    assert client.get("/styles/tokens.css").status_code == 200
    assert client.get("/assets/favicon.svg").status_code == 200
    # 서버 쪽 파일, 검사, 문서, 이름 끝을 바꾼 요청은 나가지 않는다
    for path in ("/server/users.json", "/serve.py", "/tests/index.html", "/README.md", "/src/data.js.", "/src/data.js::$DATA", "/src/.env"):
        assert client.get(path).status_code == 404, path
    # 원래 있던 것은 그대로다
    assert client.get("/api/info").status_code == 200
    assert client.get("/healthz").json() == {"status": "ok"}
    assert client.get("/office-demo/slack.html").status_code == 200
    assert client.get("/no-such-page").status_code == 404


def test_login_then_save_and_read_the_workspace(site):
    app = site[0]
    anon = TestClient(app)
    assert anon.get("/api/auth/me").json() == {"user": None, "providers": [], "links": False, "demo": True}
    assert anon.get("/api/workspace").status_code == 401
    assert anon.put("/api/workspace", json={"rev": 0, "data": WORK}).status_code == 401
    assert anon.post("/api/auth/login", json={"user": "jiwoo", "password": "틀림"}).status_code == 401

    pm = TestClient(app)
    r = pm.post("/api/auth/login", json={"user": "jiwoo", "password": PASSWORD})
    assert r.status_code == 200 and r.json() == {"user": "jiwoo"}
    assert "HttpOnly" in r.headers["set-cookie"] and "SameSite=Lax" in r.headers["set-cookie"] and "Secure" not in r.headers["set-cookie"]
    assert pm.get("/api/auth/me").json()["user"] == "jiwoo"
    assert pm.get("/api/workspace").json() == {"rev": 0, "data": None, "by": None, "at": None}
    assert pm.put("/api/workspace", json={"rev": 0, "data": WORK}).json()["rev"] == 1
    got = pm.get("/api/workspace").json()
    assert got["data"] == WORK and got["by"] == "jiwoo"
    assert pm.get("/api/workspace?rev=1").json() == {"rev": 1, "same": True}
    assert pm.put("/api/workspace", json={"rev": 0, "data": WORK}).status_code == 409  # 묵은 판
    assert pm.post("/api/auth/logout", json={}).status_code == 200
    assert pm.get("/api/workspace").status_code == 401


def test_server_checks_who_may_change_what(site):
    app = site[0]
    pm, emp = signed_in(app, "jiwoo"), signed_in(app, "doyun")
    assert pm.put("/api/workspace", json={"rev": 0, "data": WORK}).status_code == 200
    other = {**WORK, "abs": {**WORK["abs"], "ab-serin": {"cards": [CARD], "handoff": {}}}}
    r = emp.put("/api/workspace", json={"rev": 1, "data": other})
    assert (r.status_code, r.json()) == (403, {"error": "not_yours"})  # 사원은 남의 부재를 바꾸지 못한다
    approve = {**WORK, "abs": {**WORK["abs"], "ab-doyun": {"cards": [CARD], "handoff": {"k1": {"to": "harin", "state": "approved"}}}}}
    assert emp.put("/api/workspace", json={"rev": 1, "data": approve}).json() == {"error": "pm_only"}  # 승인은 PM 만
    mine = {**WORK, "abs": {**WORK["abs"], "ab-doyun": {"cards": [{**CARD, "title": "고친 제목"}], "handoff": {}}}}
    assert emp.put("/api/workspace", json={"rev": 1, "data": mine}).status_code == 200
    assert pm.put("/api/workspace", json={"rev": 2, "data": {"abs": {"x": {"cards": [{"id": "<b>"}]}}}}).json() == {"error": "bad_shape"}


def test_requests_from_elsewhere_and_odd_bodies_are_refused(site):
    app = site[0]
    pm = signed_in(app, "jiwoo")
    assert pm.get("/api/workspace", headers={"Host": "evil.example"}).json() == {"error": "bad_host"}
    assert pm.put("/api/workspace", json={"rev": 0, "data": WORK}, headers={"Origin": "http://evil.example"}).json() == {"error": "bad_origin"}
    assert pm.put("/api/workspace", json={"rev": 0, "data": WORK}, headers={"Origin": "null"}).status_code == 403
    assert pm.put("/api/workspace", content=b'{"rev":0,"data":{"abs":{}}}', headers={"Content-Type": "text/plain"}).status_code == 415
    assert pm.put("/api/workspace", content=b"[1]", headers={"Content-Type": "application/json"}).status_code == 400
    assert pm.put("/api/workspace", content=b"{", headers={"Content-Type": "application/json"}).json() == {"error": "bad_json"}
    big = b'{"text":"' + b"a" * 70000 + b'"}'
    assert pm.post("/api/conditions/parse", content=big, headers={"Content-Type": "application/json"}).status_code == 413
    assert pm.get("/api/workspace").json()["rev"] == 0  # 아무것도 저장되지 않았다


def test_model_routes_reach_the_model_code(site, monkeypatch):
    app, parts = site
    ai = parts["ai"]
    ask = {"text": "윤하린 님이 12월 1일에 외부 교육이에요", "today": "2026-11-27", "people": [{"id": "harin", "name": "윤하린"}], "cards": []}
    assert TestClient(app).get("/api/status").json()["ai"] is False
    assert TestClient(app).post("/api/conditions/parse", json=ask).status_code == 401  # 모델은 로그인한 사람만 부른다
    pm = signed_in(app, "jiwoo")
    r = pm.post("/api/conditions/parse", json=ask)
    assert (r.status_code, r.json()) == (503, {"error": "ai_off"})  # 키가 없으면 화면이 규칙 기반 대역으로 넘어간다
    assert pm.post("/api/conditions/parse", json={}).status_code == 400

    seen = {}

    def fake_call(instructions, text, name, schema, max_tokens=900):
        """모델 자리에 선 대역. 무엇이 모델로 가는지 보고, 정해 둔 모양의 답을 돌려준다."""
        seen.update(instructions=instructions, text=text, name=name)
        return {"type": "capacity", "person": "harin", "hours": -8, "card": "", "to": "", "summary": "윤하린 님의 시간이 8시간 줄어요"}

    monkeypatch.setattr(ai, "call", fake_call)
    r = pm.post("/api/conditions/parse", json=ask)
    assert r.status_code == 200
    out = r.json()
    assert (out["type"], out["person"], out["hours"]) == ("capacity", "harin", -8) and out["model"] == ai.MODEL
    assert "윤하린" in seen["text"] and seen["name"] == "condition"
    for path in ai.HANDLERS:  # 모델을 부르는 길이 모두 붙어 있다
        assert pm.post(path, json={}).status_code in (400, 502, 503), path


def test_outside_address_takes_only_that_host_and_keeps_demo_accounts_out(monkeypatch, tmp_path):
    try:
        app, _ = load(monkeypatch, tmp_path, PHEW_PUBLIC_URL="https://phew.example.com")
        outside = {"Host": "phew.example.com", "X-Forwarded-Proto": "https", "X-Forwarded-For": "203.0.113.7"}
        client = TestClient(app)
        assert client.get("/api/auth/me", headers=outside).json()["demo"] is False
        # 바깥에서 열 때는 이름을 가리지 않는다. 다른 사이트의 화면에서 온 요청은 받지 않는다
        assert client.get("/api/auth/me", headers={"Host": "app.psh-12.svc"}).status_code == 200
        assert client.get("/api/auth/me", headers={**outside, "Origin": "https://evil.example"}).json() == {"error": "bad_origin"}
        # 시연 비밀번호는 화면 코드에 있어서, 바깥 주소에서는 따로 켜야 시연 계정이 들어온다
        assert client.post("/api/auth/login", json={"user": "jiwoo", "password": PASSWORD}, headers=outside).status_code == 401

        app, _ = load(monkeypatch, tmp_path, PHEW_PUBLIC_URL="https://phew.example.com", PHEW_DEMO_LOGIN="1")
        r = TestClient(app).post("/api/auth/login", json={"user": "jiwoo", "password": PASSWORD}, headers={**outside, "Origin": "https://phew.example.com"})
        assert r.status_code == 200 and "Secure" in r.headers["set-cookie"]
    finally:
        monkeypatch.undo()
        import main

        importlib.reload(main)


@pytest.mark.parametrize("headers", [{}, {"X-Forwarded-Proto": "http"}])
def test_https_public_url_keeps_cookie_secure_behind_http_proxy(monkeypatch, tmp_path, headers):
    try:
        app, _ = load(monkeypatch, tmp_path, PHEW_PUBLIC_URL="https://phew.example.com", PHEW_DEMO_LOGIN="1")
        client = TestClient(app)
        response = client.post("/api/auth/login", json={"user": "jiwoo", "password": PASSWORD}, headers=headers)
        assert response.status_code == 200
        assert "Secure" in response.headers["set-cookie"]
        response = client.post("/api/auth/logout", json={}, headers=headers)
        assert response.status_code == 200
        assert "Secure" in response.headers["set-cookie"]
    finally:
        monkeypatch.undo()
        import main

        importlib.reload(main)


RUN = {"skill": "customer-request-log", "title": "고객 요청 확인과 등록", "grade": "되돌릴 수 있는 변경", "input": "파트너 결과 확인을 12월 5일로 당길 수 있는지",
       "ok": True, "report": "1. 판정: PM 판단 필요\n2. 요청 요약: 일정 당김", "steps": 21, "elapsedMs": 28000, "engine": "web", "owner": "doyun"}


def test_agent_runs_are_received_and_shown_to_people_who_are_logged_in(site):
    app, parts = site
    agent = TestClient(app)  # 데스크톱 에이전트. 로그인하지 않는다
    r = agent.post("/api/agent/runs", json=RUN)
    assert (r.status_code, r.json()) == (201, {"id": 1, "kind": "handoff"})  # 보고에 "PM 판단 필요"가 있으면 넘긴 것으로 본다
    kinds = [agent.post("/api/agent/runs", json={**RUN, **change}).json()["kind"] for change in (
        {"report": "1. 판정: 사실 확인 답변"}, {"ok": False}, {"ok": False, "timedOut": True}, {"cancelled": True})]
    assert kinds == ["done", "failed", "timeout", "cancelled"]
    bad = [agent.post("/api/agent/runs", json=b).status_code for b in ({}, {**RUN, "skill": "<b>"}, {**RUN, "skill": 3})]
    assert bad == [400, 400, 400]
    assert agent.post("/api/agent/runs", json=RUN, headers={"Origin": "http://evil.example"}).status_code == 403  # 다른 사이트의 화면이 대신 보내지 못한다
    assert agent.get("/api/agent/runs").status_code == 401  # 읽는 것은 로그인한 사람만

    pm = signed_in(app, "jiwoo")
    got = pm.get("/api/agent/runs").json()
    assert got["last"] == 5 and [x["kind"] for x in got["runs"]] == ["handoff", "done", "failed", "timeout", "cancelled"]
    first = got["runs"][0]
    assert (first["title"], first["owner"], first["steps"], first["input"]) == (RUN["title"], "doyun", 21, RUN["input"]) and first["at"]
    assert [x["id"] for x in pm.get("/api/agent/runs?after=3").json()["runs"]] == [4, 5]
    assert parts["runs"].path.name == "agent-runs.json" and parts["runs"].path.is_file()  # 작업 공간 옆의 파일에 남는다
    long = agent.post("/api/agent/runs", json={**RUN, "report": "가" * 9000, "steps": -3, "elapsedMs": "오래", "owner": "<i>"})
    last = pm.get("/api/agent/runs?after=5").json()["runs"][0]
    assert long.status_code == 201 and len(last["report"]) == 8000 and (last["steps"], last["elapsedMs"], last["owner"]) == (0, 0, "")


def test_outside_address_takes_agent_runs_only_with_the_token(monkeypatch, tmp_path):
    try:
        outside = {"Host": "phew.example.com", "X-Forwarded-Proto": "https"}
        app, _ = load(monkeypatch, tmp_path, PHEW_PUBLIC_URL="https://phew.example.com")
        assert TestClient(app).post("/api/agent/runs", json=RUN, headers=outside).json() == {"error": "agent_off"}  # 토큰을 정하지 않았으면 받지 않는다
        app, _ = load(monkeypatch, tmp_path, PHEW_PUBLIC_URL="https://phew.example.com", PHEW_AGENT_TOKEN="t0ken-for-test")  # 검사에서만 쓰는 값
        client = TestClient(app)
        assert client.post("/api/agent/runs", json=RUN, headers=outside).json() == {"error": "bad_token"}
        assert client.post("/api/agent/runs", json=RUN, headers={**outside, "Authorization": "Bearer wrong"}).status_code == 401
        assert client.post("/api/agent/runs", json=RUN, headers={**outside, "Authorization": "Bearer t0ken-for-test"}).status_code == 201
    finally:
        monkeypatch.undo()
        import main

        importlib.reload(main)
