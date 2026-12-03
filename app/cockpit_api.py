"""콕핏(cockpit/)의 화면을 이 백엔드가 내보내고, 콕핏의 /api 를 받는다.

콕핏은 자기 서버(cockpit/serve.py)로도 뜬다. 여기서는 같은 모듈(cockpit/server/ 의 로그인, 저장, 권한, 모델 호출)을
그대로 불러서, 배포되는 서비스 한 주소에서 화면과 서버와 모델이 이어지게 한다. 규칙은 cockpit/serve.py 와 같다.

    PHEW_PUBLIC_URL   바깥에서 여는 주소 (예: https://hack2026-team12.pre-skala.com). 없으면 이 컴퓨터의 이름으로 온 요청만 받는다
    PHEW_DEMO_LOGIN   1 이면 바깥 주소에서도 시연 계정을 받는다 (cockpit/server/auth.py 의 demo_ok)
    PHEW_STORE        작업 공간을 저장할 파일. 없으면 임시 폴더에 둔다 (파드가 다시 뜨면 비워진다)
    OPENAI_API_KEY    모델 키. 없으면 모델 /api 는 503 을 돌려주고 화면은 규칙 기반 대역으로 돈다
    PHEW_AGENT_TOKEN  데스크톱 에이전트가 실행 결과를 보낼 때 쓰는 토큰. 바깥 주소로 열 때는 이 값이 있어야 결과를 받는다
    COCKPIT_DIR       cockpit 폴더의 위치. 없으면 이 폴더의 cockpit/ 또는 한 단계 위의 cockpit/ 을 쓴다
"""
import hmac
import json
import os
import re
import sys
import tempfile
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import FastAPI, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles

# 화면이 쓰는 폴더와 내보내는 파일의 종류. cockpit/serve.py 의 OPEN, SERVED 와 같은 뜻이다 (문서 폴더는 화면이 쓰지 않아 뺐다)
OPEN = ("src", "styles", "assets")
SERVED = {".html", ".js", ".mjs", ".css", ".svg", ".png", ".jpg", ".jpeg", ".webp", ".ico", ".woff2", ".json", ".txt"}
LOCAL = ("127.0.0.1", "localhost", "testserver")  # testserver 는 검사(TestClient)가 쓰는 이름
CSP = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; "
       "img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; "
       "object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
SOCIAL = re.compile(r"^(google|kakao|naver)$")


def find_cockpit():
    here = Path(__file__).resolve().parent
    for p in (os.environ.get("COCKPIT_DIR"), here / "cockpit", here.parent / "cockpit"):
        if p and (Path(p) / "index.html").is_file() and (Path(p) / "server" / "auth.py").is_file():
            return Path(p).resolve()
    return None


class Assets(StaticFiles):
    """정해 둔 종류의 파일만 내보낸다. 숨김 파일과, 윈도우가 이름 끝에서 떼는 점, 빈칸, 콜론이 붙은 이름은 받지 않는다."""

    async def get_response(self, path, scope):
        parts = [p for p in path.replace("\\", "/").split("/") if p]
        odd = any(p.startswith(".") or p != p.strip(" .") or ":" in p for p in parts)
        if odd or not parts or Path(parts[-1]).suffix.lower() not in SERVED:
            return Response(status_code=404)
        return await super().get_response(path, scope)


def _err(status, code, **extra):
    return JSONResponse({"error": code, **extra}, status_code=status)


def register_cockpit(app: FastAPI) -> bool:
    """콕핏을 붙인다. cockpit 폴더가 없으면 아무것도 하지 않고 False 를 돌려준다."""
    root = find_cockpit()
    if root is None:
        return False
    if str(root) not in sys.path:
        sys.path.insert(0, str(root))
    from server import ai, auth  # noqa: E402  (cockpit/server)
    from server.integration import Skills, repository
    from server.runs import Runs  # noqa: E402
    from server.store import MAX_BODY as STORE_MAX, Store  # noqa: E402

    public = os.environ.get("PHEW_PUBLIC_URL", "").strip().rstrip("/")
    public_host = urlsplit(public).netloc.lower() if public else ""
    store = Store(os.environ.get("PHEW_STORE") or Path(tempfile.gettempdir()) / "phew-go" / "workspace.json")
    runs = Runs(store.path.with_name("agent-runs.json") if store.path else None)  # 에이전트가 실제로 실행한 기록
    skills = Skills(store, store.path.with_name("skills.json") if store.path else None)
    agent_token = os.environ.get("PHEW_AGENT_TOKEN", "").strip()
    app.state.cockpit = {"root": root, "store": store, "runs": runs, "ai": ai, "auth": auth}

    def guard(request: Request):
        """이 서비스의 화면에서 온 요청만 받는다. 다른 사이트가 로그인한 사람의 브라우저로 대신 부르지 못하게 한다.
        이 컴퓨터에서만 열 때는 이 컴퓨터의 이름으로 온 요청만 받는다 (다른 사이트가 자기 이름을 이 컴퓨터로 돌려 부르는 것을 막는다).
        바깥 주소로 열 때는 누구나 닿는 서비스라 이름은 가리지 않는다. 어느 쪽이든 다른 사이트의 화면에서 온 요청은 받지 않는다."""
        host = request.headers.get("host", "").lower()
        name = host.rsplit(":", 1)[0] if host.count(":") == 1 else host
        if not public and name not in LOCAL:
            return _err(403, "bad_host")
        origin = request.headers.get("origin")
        if origin is not None and urlsplit(origin.lower()).netloc not in {host, public_host} - {""}:
            return _err(403, "bad_origin")
        return None

    def secure(request: Request):
        # 외부 HTTPS가 앞단에서 종료되면 프록시는 HTTP로 전달할 수 있다.
        # 서비스의 공개 주소가 HTTPS이면 프록시 헤더와 무관하게 Secure를 유지한다.
        return (urlsplit(public).scheme == "https" or
                request.headers.get("x-forwarded-proto", request.url.scheme).split(",")[0].strip() == "https")

    def client_ip(request: Request):
        """틀린 로그인을 세는 주소. 바깥 주소로 열 때는 앞단(인그레스)이 넘겨 준 주소를 쓴다."""
        last = request.headers.get("x-forwarded-for", "").split(",")[-1].strip()
        if public and last and len(last) <= 64:
            return last
        return request.client.host if request.client else "?"

    def user_of(request: Request):
        token = auth.token_of(request.headers.get("cookie"))
        return token, auth.who(token)

    async def body_of(request: Request, limit):
        if not request.headers.get("content-type", "").lower().startswith("application/json"):
            return None, _err(415, "bad_content_type")
        try:
            length = int(request.headers.get("content-length", ""))
        except ValueError:
            return None, _err(411, "length_required")
        if length > limit:
            return None, _err(413, "too_large")
        raw = await request.body()
        if not raw:
            return None, _err(400, "bad_request")
        if len(raw) > limit:
            return None, _err(413, "too_large")
        try:
            body = json.loads(raw.decode("utf-8"))
        except (ValueError, UnicodeDecodeError, RecursionError):
            return None, _err(400, "bad_json")
        if not isinstance(body, dict):
            return None, _err(400, "bad_request")
        return body, None

    def with_cookie(response, value):
        response.headers["Set-Cookie"] = value
        return response

    # ---------------------------------------------------------------- 로그인
    @app.get("/api/auth/me", tags=["cockpit"])
    def me(request: Request):
        bad = guard(request)
        if bad:
            return bad
        return {"user": user_of(request)[1], "providers": auth.providers(), "links": False, "demo": auth.demo_ok()}

    @app.post("/api/auth/login", tags=["cockpit"])
    async def login(request: Request):
        bad = guard(request)
        if bad:
            return bad
        body, bad = await body_of(request, ai.MAX_BODY)
        if bad:
            return bad
        status, out, made = await run_in_threadpool(auth.login, body.get("user"), body.get("password"), client_ip(request))
        res = JSONResponse(out, status_code=status)
        if made:
            auth.logout(user_of(request)[0])  # 앞서 쓰던 세션은 닫는다
            with_cookie(res, auth.cookie(made, secure(request)))
        return res

    @app.post("/api/auth/logout", tags=["cockpit"])
    async def logout(request: Request):
        bad = guard(request)
        if bad:
            return bad
        _, bad = await body_of(request, ai.MAX_BODY)
        if bad:
            return bad
        auth.logout(user_of(request)[0])
        return with_cookie(JSONResponse({"ok": True}), auth.cookie(None, secure(request)))

    @app.get("/api/auth/{name}/{step}", tags=["cockpit"], include_in_schema=False)
    async def social(name: str, step: str, request: Request, code: str = "", state: str = ""):
        bad = guard(request)
        if bad:
            return bad
        if not SOCIAL.match(name) or step not in ("start", "callback"):
            return _err(404, "not_found")
        base = public or f"http://{request.headers.get('host', '')}"
        if step == "start":
            to = auth.oauth_start(name, base)
            return RedirectResponse(to, status_code=302) if to else _err(404, "not_found")
        made = await run_in_threadpool(auth.oauth_finish, name, code, state, base)
        if not made:
            return RedirectResponse("/?login=failed", status_code=302)
        return with_cookie(RedirectResponse("/", status_code=302), auth.cookie(made, secure(request)))

    # ---------------------------------------------------------------- 작업 공간 (업무 카드와 인수인계 상태)
    @app.get("/api/workspace", tags=["cockpit"])
    def workspace(request: Request, rev: str = ""):
        bad = guard(request)
        if bad:
            return bad
        if not user_of(request)[1]:
            return _err(401, "login_required")
        status, out = store.get(int(rev) if rev.isascii() and rev.isdigit() and len(rev) < 16 else None)
        return JSONResponse(out, status_code=status)

    @app.put("/api/workspace", tags=["cockpit"])
    async def save_workspace(request: Request):
        bad = guard(request)
        if bad:
            return bad
        user = user_of(request)[1]
        if not user:  # 본문을 읽기 전에 로그인부터 본다
            return _err(401, "login_required")
        body, bad = await body_of(request, STORE_MAX)
        if bad:
            return bad
        status, out = await run_in_threadpool(store.put, body, user)
        return JSONResponse(out, status_code=status)

    # ---------------------------------------------------------------- 모델
    @app.get("/api/status", tags=["cockpit"])
    def status(request: Request):
        bad = guard(request)
        if bad:
            return bad
        code, out = ai.status()
        return JSONResponse(out, status_code=code)

    @app.post("/api/settings", tags=["cockpit"])
    async def settings(request: Request):
        bad = guard(request)
        if bad:
            return bad
        user = user_of(request)[1]
        if not user:
            return _err(401, "login_required")
        if not store.is_pm(user):  # 모델과 추론 강도는 모두에게 적용되므로 PM 만 바꾼다
            return _err(403, "pm_only")
        body, bad = await body_of(request, ai.MAX_BODY)
        if bad:
            return bad
        code, out = ai.settings(body)
        return JSONResponse(out, status_code=code)

    def model_route(path):
        async def call(request: Request):
            bad = guard(request)
            if bad:
                return bad
            body, bad = await body_of(request, ai.MAX_BODY)
            if bad:
                return bad
            if not user_of(request)[1]:  # 모델은 로그인한 사람만 부른다
                return _err(401, "login_required")
            code, out = await run_in_threadpool(ai.handle, path, body)  # 모델을 기다리는 동안 다른 요청을 막지 않는다
            return JSONResponse(out, status_code=code)
        return call

    for path in ai.HANDLERS:
        app.add_api_route(path, model_route(path), methods=["POST"], tags=["cockpit"], name=path.strip("/").replace("/", "_"))

    @app.get("/api/skills", tags=["cockpit"])
    async def skill_list(request: Request):
        bad = guard(request)
        if bad:
            return bad
        user = user_of(request)[1]
        if not user:
            return _err(401, "login_required")
        code, out = await run_in_threadpool(skills.catalog, user)
        return JSONResponse(out, status_code=code)

    @app.post("/api/skills", tags=["cockpit"])
    async def skill_save(request: Request):
        bad = guard(request)
        if bad:
            return bad
        user = user_of(request)[1]
        if not user:
            return _err(401, "login_required")
        body, bad = await body_of(request, ai.MAX_BODY)
        if bad:
            return bad
        code, out = await run_in_threadpool(skills.save, body, user)
        return JSONResponse(out, status_code=code)

    @app.get("/api/repository", tags=["cockpit"])
    async def repository_files(request: Request):
        bad = guard(request)
        if bad:
            return bad
        if not user_of(request)[1]:
            return _err(401, "login_required")
        code, out = await run_in_threadpool(repository, request.query_params.get("path", ""))
        return JSONResponse(out, status_code=code)

    # ---------------------------------------------------------------- 에이전트가 실행한 기록
    def from_agent(request: Request):
        """데스크톱 에이전트가 보낸 것인지 본다. 토큰이 정해져 있으면 그 토큰을 든 요청만 받는다.
        토큰이 없으면 이 컴퓨터에서만 열 때에 한해 이 컴퓨터에서 온 것을 받는다. 바깥 주소로 열 때는 토큰 없이 받지 않는다."""
        if agent_token:
            return hmac.compare_digest(request.headers.get("authorization", "").encode(), f"Bearer {agent_token}".encode())
        return not public and (request.client.host if request.client else "") in ("127.0.0.1", "::1", "testclient")

    @app.post("/api/agent/runs", tags=["cockpit"], status_code=201)
    async def add_run(request: Request):
        """스킬을 한 번 실행한 결과를 받는다. 콕핏의 "자동 처리"가 이 기록을 읽는다."""
        bad = guard(request)
        if bad:
            return bad
        if not from_agent(request):
            return _err(401, "bad_token") if agent_token else _err(503, "agent_off")
        body, bad = await body_of(request, ai.MAX_BODY)
        if bad:
            return bad
        code, out = await run_in_threadpool(runs.add, body)
        return JSONResponse(out, status_code=code)

    @app.post("/api/desktop/runs", tags=["cockpit"], status_code=201)
    async def desktop_run(request: Request):
        bad = guard(request)
        if bad:
            return bad
        user = user_of(request)[1]
        if not user:
            return _err(401, "login_required")
        body, bad = await body_of(request, ai.MAX_BODY)
        if bad:
            return bad
        body['owner'] = user
        code, out = await run_in_threadpool(runs.add, body)
        return JSONResponse(out, status_code=code)

    @app.get("/api/agent/runs", tags=["cockpit"])
    def list_runs(request: Request, after: str = ""):
        bad = guard(request)
        if bad:
            return bad
        user = user_of(request)[1]
        if not user:
            return _err(401, "login_required")
        code, out = runs.list(int(after) if after.isascii() and after.isdigit() and len(after) < 12 else None)
        if user not in store.roles["pm"]:
            out["runs"] = [r for r in out["runs"] if r.get("owner") == user]
        return JSONResponse(out, status_code=code)

    @app.post("/api/agent/runs/{run_id}/review", tags=["cockpit"])
    async def review_run(run_id: int, request: Request):
        bad = guard(request)
        if bad:
            return bad
        user = user_of(request)[1]
        if not user:
            return _err(401, "login_required")
        if user not in store.roles["pm"]:
            return _err(403, "pm_only")
        body, bad = await body_of(request, ai.MAX_BODY)
        if bad:
            return bad
        code, out = await run_in_threadpool(runs.review, run_id, body, user)
        return JSONResponse(out, status_code=code)

    # ---------------------------------------------------------------- 화면
    @app.get("/", include_in_schema=False)
    def index():
        return FileResponse(root / "index.html", media_type="text/html; charset=utf-8")

    for folder in OPEN:
        app.mount(f"/{folder}", Assets(directory=root / folder), name=f"cockpit-{folder}")

    api_paths = {"/api/auth/me", "/api/auth/login", "/api/auth/logout", "/api/workspace", "/api/status", "/api/settings", "/api/agent/runs", "/api/skills", "/api/repository", "/api/desktop/runs", *ai.HANDLERS}

    @app.middleware("http")
    async def cockpit_headers(request: Request, call_next):
        response = await call_next(request)
        path = request.url.path
        if path == "/" or path in api_paths or path.startswith(("/api/auth/", "/api/agent/", *(f"/{f}/" for f in OPEN))):
            response.headers["X-Content-Type-Options"] = "nosniff"
            response.headers["Referrer-Policy"] = "no-referrer"
            response.headers["Cache-Control"] = "no-store"
            response.headers["Content-Security-Policy"] = CSP
        return response

    return True
