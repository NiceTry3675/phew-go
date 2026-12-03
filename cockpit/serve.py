"""콕핏을 이 컴퓨터에서만 연다 (127.0.0.1). 인터넷과 설치가 필요 없다.

    python serve.py            # http://127.0.0.1:8770
    python serve.py --port 8771
    python serve.py --demo     # 로그인 없이 주소로 화면을 바로 연다 (검사와 화면 캡처용)
    python serve.py --store D:\\phew\\workspace.json   # 작업 공간을 저장할 파일을 바꾼다

로그인은 이 서버가 확인한다. 계정은 server/users.json 에 해시로만 있고, 맞으면 세션 쿠키를 준다 (server/auth.py).
업무 카드와 인수인계 상태는 var/workspace.json 에 저장하고, 로그인한 사람들이 같은 것을 본다 (server/store.py).
모델을 붙이려면 키를 환경 변수로만 준다 (파일에 적어 이 폴더에 두지 않는다).
    PHEW_KEY_FILE    키가 적힌 파일의 경로 (이 폴더 밖에 있어야 한다). 이 값이 있으면 이것만 쓴다
    OPENAI_API_KEY   키 값. PHEW_KEY_FILE 이 없을 때만 쓴다
    PHEW_MODEL       모델 이름 (기본값 gpt-6.2-astra)
    PHEW_MODELS      화면의 설정에서 고를 수 있는 모델 이름들 (쉼표로 나눈다)
    PHEW_PUBLIC_URL  같은 컴퓨터의 프록시 뒤에서 열 때의 바깥 주소 (예: https://phew.example.com)
키가 없거나 인터넷이 없으면 모델 /api 는 오류를 돌려주고, 화면은 규칙 기반 대역으로 돈다. 자세한 내용은 docs/API.md.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit
import argparse
import json
import os
import re
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from server import ai, auth  # noqa: E402
from server.integration import Skills, repository
from server.store import DEFAULT as STORE_FILE, MAX_BODY as STORE_MAX, Store  # noqa: E402

CSP = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; "
       "img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' http://127.0.0.1:* http://localhost:*; "
       "object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'")
AUTH_ROUTES = {"/api/auth/me": "GET", "/api/auth/login": "POST", "/api/auth/logout": "POST"}
WORKSPACE = "/api/workspace"
# 경로마다 받는 메서드. 작업 공간만 읽기(GET)와 쓰기(PUT) 두 가지를 받는다
ROUTES = {**{p: (m,) for p, m in {**ai.ROUTES, **AUTH_ROUTES}.items()}, WORKSPACE: ("GET", "PUT"), "/api/skills": ("GET", "POST"), "/api/repository": ("GET",)}
GUARDED = {WORKSPACE, "/api/settings", "/api/skills", "/api/repository"}  # 본문을 읽기 전에 로그인부터 보는 길
SOCIAL = re.compile(r"^/api/auth/(google|kakao|naver)/(start|callback)$")
PUBLIC = os.environ.get("PHEW_PUBLIC_URL", "").strip().rstrip("/")
OPEN = {"index.html", "src", "styles", "assets", "docs"}  # 화면이 쓰는 것과 문서만 내보낸다. 서버 쪽 폴더는 목록에 없다
# 내보내는 파일의 종류. 목록에 없는 확장자는 열린 폴더 안에 있어도 내보내지 않는다 (키, 덤프, 확장자 없는 파일)
SERVED = {".html", ".js", ".mjs", ".css", ".svg", ".png", ".jpg", ".jpeg", ".webp", ".ico", ".woff2", ".json", ".md", ".txt"}


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".mjs": "text/javascript"}

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Security-Policy", CSP)
        super().end_headers()

    def list_directory(self, path):
        self.send_error(403)
        return None

    def log_message(self, *args):
        pass

    # ---------------------------------------------------------------- 파일
    def send_head(self):
        # 정해 둔 폴더만 내보낸다. 숨김 파일과 키처럼 보이는 파일은 그 안에 있어도 내보내지 않는다 (검사 화면은 --demo 일 때만 연다)
        parts = [p.lower() for p in unquote(urlsplit(self.path).path).replace("\\", "/").split("/") if p]
        allowed = OPEN | ({"tests"} if self.server.demo else set())
        # 윈도우는 이름 끝의 점과 빈칸, 콜론 뒤(다른 자료 흐름)를 떼고 파일을 연다. 그런 이름은 받지 않는다
        odd = any(p != p.strip(" .") or ":" in p for p in parts)
        if odd or any(p.startswith(".") or p.startswith("apikey") or p.endswith((".key", ".env", ".pyc", ".pem")) for p in parts) or (parts and parts[0] not in allowed):
            self.send_error(404)
            return None
        target = Path(self.translate_path(self.path))
        if target.is_file() and target.suffix.lower() not in SERVED:
            self.send_error(404)
            return None
        return super().send_head()

    def _ip(self):
        """틀린 로그인을 세는 주소. 바깥 주소로 열 때는 같은 컴퓨터의 프록시가 넘겨 준 주소(X-Forwarded-For 의 마지막)를 쓴다."""
        peer = self.client_address[0]
        if PUBLIC and peer in ("127.0.0.1", "::1"):
            last = self.headers.get("X-Forwarded-For", "").split(",")[-1].strip()
            if last and len(last) <= 64:
                return last
        return peer

    # ---------------------------------------------------------------- /api
    def _is_api(self):
        path = urlsplit(self.path).path
        return path == "/api" or path.startswith("/api/")

    def _json(self, status, payload, allow=None, cookie=None):
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        if allow:
            self.send_header("Allow", allow)
        if cookie:
            self.send_header("Set-Cookie", cookie)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(data)

    def _go(self, to, cookie=None):
        self.send_response(302)
        self.send_header("Location", to)
        self.send_header("Content-Length", "0")
        if cookie:
            self.send_header("Set-Cookie", cookie)
        self.end_headers()

    def _api(self):
        url, port = urlsplit(self.path), self.server.server_address[1]
        path, social = url.path, SOCIAL.match(url.path)
        allow = ("GET",) if social else ROUTES.get(path)
        if allow is None:
            return self._json(404, {"error": "not_found"})
        if self.command not in allow:
            self.close_connection = True
            return self._json(405, {"error": "method_not_allowed"}, allow=", ".join(allow))
        # 이 컴퓨터에서 연 이 화면만 부를 수 있다 (다른 사이트가 대신 부르지 못하게)
        outside = urlsplit(PUBLIC) if PUBLIC else None
        hosts = {f"127.0.0.1:{port}", f"localhost:{port}"} | ({outside.netloc.lower()} if outside else set())
        origins = {f"http://127.0.0.1:{port}", f"http://localhost:{port}"} | ({PUBLIC.lower()} if PUBLIC else set())
        host = self.headers.get("Host", "").lower()
        if host not in hosts:
            return self._json(403, {"error": "bad_host"})
        origin = self.headers.get("Origin")
        if origin and origin.lower() not in origins:
            self.close_connection = True
            return self._json(403, {"error": "bad_origin"})
        secure = PUBLIC.startswith("https://")
        token = auth.token_of(self.headers.get("Cookie"))
        if social:
            base, (name, step) = PUBLIC or f"http://{host}", social.groups()
            if step == "start":
                to = auth.oauth_start(name, base)
                return self._go(to) if to else self._json(404, {"error": "not_found"})
            q = parse_qs(url.query)
            made = auth.oauth_finish(name, q.get("code", [""])[0], q.get("state", [""])[0], base)
            return self._go("/", auth.cookie(made, secure)) if made else self._go("/?login=failed")
        user = auth.who(token)
        if path == "/api/auth/me":
            return self._json(200, {"user": user, "providers": auth.providers(), "links": self.server.demo, "demo": auth.demo_ok()})
        # 작업 공간과 설정은 본문을 읽기 전에 로그인부터 본다
        if path in GUARDED and not (self.server.demo or user):
            if self.command != "GET":
                self.close_connection = True  # 본문을 읽지 않고 답한다
            return self._json(401, {"error": "login_required"})
        if self.command == "GET":
            if path == "/api/skills":
                return self._json(*self.server.skills.catalog(user))
            if path == "/api/repository":
                return self._json(*repository(parse_qs(url.query).get("path", [""])[0]))
            if path == WORKSPACE:  # ?rev=N 이 지금 판과 같으면 내용 없이 같다고만 답한다
                rev = parse_qs(url.query).get("rev", [""])[0]
                return self._json(*self.server.store.get(int(rev) if rev.isascii() and rev.isdigit() and len(rev) < 16 else None))
            return self._json(*ai.status())
        self.close_connection = True  # 본문을 다 읽지 않고 답하는 경우가 있어 연결을 이어 쓰지 않는다
        if not self.headers.get("Content-Type", "").lower().startswith("application/json"):
            return self._json(415, {"error": "bad_content_type"})
        try:
            length = int(self.headers.get("Content-Length", ""))
        except ValueError:
            return self._json(411, {"error": "length_required"})
        if length > (STORE_MAX if path == WORKSPACE else ai.MAX_BODY):
            return self._json(413, {"error": "too_large"})
        if length <= 0:
            return self._json(400, {"error": "bad_request"})
        try:
            body = json.loads(self.rfile.read(length).decode("utf-8"))
        except (ValueError, UnicodeDecodeError, RecursionError):
            return self._json(400, {"error": "bad_json"})
        if not isinstance(body, dict):
            return self._json(400, {"error": "bad_request"})
        if path == "/api/auth/logout":
            auth.logout(token)
            return self._json(200, {"ok": True}, cookie=auth.cookie(None, secure))
        if path == "/api/auth/login":
            status, out, made = auth.login(body.get("user"), body.get("password"), self._ip())
            if made:
                auth.logout(token)  # 앞서 쓰던 세션은 닫는다
            return self._json(status, out, cookie=auth.cookie(made, secure) if made else None)
        # 모델은 로그인한 사람만 부른다
        if not self.server.demo and not user:
            return self._json(401, {"error": "login_required"})
        if path == "/api/skills":
            if not user:
                return self._json(401, {"error": "login_required"})
            return self._json(*self.server.skills.save(body, user))
        if path == WORKSPACE:
            return self._json(*self.server.store.put(body, user))
        if path == "/api/settings":
            if user is not None and not self.server.store.is_pm(user):  # 모델과 추론 강도는 모두가 함께 쓰는 값이라 PM 만 바꾼다 (로그인 없는 시연 서버는 그대로 받는다)
                return self._json(403, {"error": "pm_only"})
            return self._json(*ai.settings(body))
        return self._json(*ai.handle(path, body))

    def do_GET(self):
        return self._api() if self._is_api() else super().do_GET()

    def do_HEAD(self):
        return self._api() if self._is_api() else super().do_HEAD()

    def _other(self):
        return self._api() if self._is_api() else self.send_error(501, f"Unsupported method ({self.command!r})")

    do_POST = do_PUT = do_PATCH = do_DELETE = do_OPTIONS = _other


def make_server(port=8770, demo=False, store=None):
    """demo 가 참이면 로그인 없이 주소로 화면을 열 수 있고, 모델과 작업 공간도 로그인 없이 쓴다 (검사와 화면 캡처용).
    store 는 작업 공간을 저장할 파일이다. 주지 않으면 var/workspace.json 에 저장하고, demo 일 때는 파일 없이 메모리에만 둔다."""
    root = str(Path(__file__).resolve().parent)
    srv = ThreadingHTTPServer(("127.0.0.1", port), partial(Handler, directory=root))
    srv.demo = demo
    srv.store = Store(store or (None if demo else STORE_FILE))
    srv.skills = Skills(srv.store, srv.store.path.with_name("skills.json") if srv.store.path else None)
    return srv


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8770)
    ap.add_argument("--demo", action="store_true", help="로그인 없이 주소로 화면을 연다 (검사와 화면 캡처용)")
    ap.add_argument("--store", default=None, help="작업 공간을 저장할 파일 (기본값 var/workspace.json, --demo 일 때는 저장하지 않음)")
    args = ap.parse_args()
    state = ai.status()[1]
    srv = make_server(args.port, args.demo, args.store)
    print(f"Phew, Go! 콕핏: http://127.0.0.1:{args.port}", flush=True)
    print(f"로그인: 계정 {len(auth.USERS)}개" + (", 시연 주소 열림 (--demo)" if args.demo else ""), flush=True)
    where = srv.store.path
    try:
        where = where and where.resolve().relative_to(Path(__file__).resolve().parent)
    except ValueError:  # 이 폴더 밖에 두었으면 적은 그대로 보여 준다
        pass
    print("저장: " + (str(where) if where else "파일 없이 이 서버가 켜져 있는 동안만"), flush=True)
    print(f"모델: {state['model']} 연결됨" if state["ai"] else f"모델: 꺼짐 ({state['reason']}). 규칙 기반 대역으로 돌아요", flush=True)
    srv.serve_forever()
