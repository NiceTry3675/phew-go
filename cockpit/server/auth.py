"""로그인과 세션. 표준 라이브러리만 쓴다.

비밀번호는 소금을 친 해시(PBKDF2)로만 두고, 맞으면 이 서버가 만든 세션 쿠키를 준다.
쿠키는 HttpOnly 라서 화면의 스크립트가 읽지 못한다. 세션은 서버 메모리에만 있고 8시간 뒤에 끝난다.
모델을 부르는 /api 는 로그인한 사람만 쓸 수 있다 (serve.py 가 확인한다).

계정은 server/users.json 에 있다 (소금과 해시만). 다시 만들려면 python scripts/make_accounts.py.

소셜 로그인(구글, 카카오, 네이버)은 환경 변수로 키를 주면 켜진다. 키가 없으면 목록에 나오지 않는다.
    PHEW_OAUTH_GOOGLE_ID, PHEW_OAUTH_GOOGLE_SECRET   (카카오는 KAKAO, 네이버는 NAVER)
    PHEW_OAUTH_USERS   소셜 계정의 메일과 이 화면의 계정을 잇는 표. 예: pm@example.com=jiwoo,dev@example.com=doyun
소셜 로그인은 키가 없어 실제 제공자와는 시험하지 못했다. 흐름은 표준 인가 코드 방식이다.
"""
import hashlib
import hmac
import json
import os
import secrets
import threading
import time
import urllib.parse
import urllib.request
from pathlib import Path

TTL = 8 * 3600
COOKIE = "phew_session"
MAX_TRIES = 8  # 한 주소에서 한 계정에 1분 동안 틀릴 수 있는 횟수
MAX_TRIES_IP = 40  # 한 주소에서 계정을 가리지 않고 1분 동안 틀릴 수 있는 횟수
MAX_SESSIONS = 5  # 한 계정이 함께 열어 둘 수 있는 세션의 수. 넘으면 그 계정의 가장 오래된 것을 닫는다


def _load():
    try:
        saved = json.loads((Path(__file__).resolve().parent / "users.json").read_text(encoding="utf-8"))
        users = {k: (bytes.fromhex(v["salt"]), v["hash"]) for k, v in saved["users"].items()}
        return int(saved["rounds"]), users, {k for k, v in saved["users"].items() if v.get("demo") is True}
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return 600_000, {}, set()  # 계정 파일이 없으면 아무도 들어오지 못한다


ROUNDS, USERS, DEMO_USERS = _load()


def demo_ok():
    """시연 계정으로 들어올 수 있는가. 시연 비밀번호는 화면 코드에 있어서 누구나 안다.
    이 컴퓨터에서만 열 때는 켜 두고, 바깥 주소(PHEW_PUBLIC_URL)로 열 때는 PHEW_DEMO_LOGIN=1 을 줘야 켜진다."""
    asked = os.environ.get("PHEW_DEMO_LOGIN", "").strip()
    return asked == "1" if asked else not os.environ.get("PHEW_PUBLIC_URL", "").strip()
_NOBODY = (b"\x00" * 16, "0" * 64)  # 없는 계정에도 같은 계산을 해서, 걸린 시간으로 계정이 있는지 알 수 없게 한다

_lock = threading.Lock()
_sessions = {}  # 세션 값 -> (계정, 끝나는 때)
_tries = {}     # 주소 -> 틀린 때의 목록
_states = {}    # 소셜 로그인의 state -> (제공자, 끝나는 때)


def login(user, password, ip):
    """(상태 코드, 본문, 세션 값). 맞으면 세션을 만든다."""
    now = time.time()
    user = user.strip().lower()[:64] if isinstance(user, str) else ""
    password = password if isinstance(password, str) else ""
    # 틀린 횟수는 주소와 계정을 묶어 센다. 한 사람이 틀려도 같은 주소의 다른 계정은 막히지 않는다.
    # 계정을 바꿔 가며 찔러 보는 것은 주소 전체의 한도로 막는다.
    with _lock:
        for k in [k for k, v in _tries.items() if not v or now - v[-1] >= 60]:
            del _tries[k]
        mine = [t for t in _tries.get((ip, user), []) if now - t < 60]
        here = sum(1 for (addr, _), v in _tries.items() if addr == ip for t in v if now - t < 60)
        if len(mine) >= MAX_TRIES or here >= MAX_TRIES_IP:
            return 429, {"error": "too_many_tries"}, None
    salt, want = USERS.get(user, _NOBODY)
    got = hashlib.pbkdf2_hmac("sha256", password[:256].encode("utf-8"), salt, ROUNDS).hex()
    if not (hmac.compare_digest(got, want) and user in USERS) or (user in DEMO_USERS and not demo_ok()):
        with _lock:
            _tries.setdefault((ip, user), []).append(now)
        return 401, {"error": "bad_credentials"}, None
    return 200, {"user": user}, _open(user)


def _open(user):
    token, now = secrets.token_urlsafe(32), time.time()
    with _lock:
        for k in [k for k, v in _sessions.items() if v[1] < now]:
            del _sessions[k]
        # 한도는 계정마다 따로 센다. 전체를 함께 세면 한 계정으로 여러 번 들어와 남의 세션을 밀어낼 수 있다
        mine = [k for k, v in _sessions.items() if v[0] == user]  # 넣은 순서라 앞의 것이 오래된 것이다
        for k in mine[:max(0, len(mine) - MAX_SESSIONS + 1)]:
            del _sessions[k]
        _sessions[token] = (user, now + TTL)
    return token


def who(token):
    """세션 값의 주인. 없거나 끝났으면 None."""
    if not token:
        return None
    with _lock:
        hit = _sessions.get(token)
        if not hit:
            return None
        if hit[1] < time.time():
            del _sessions[token]
            return None
        return hit[0]


def logout(token):
    with _lock:
        _sessions.pop(token, None)


def token_of(cookie_header):
    for part in (cookie_header or "").split(";"):
        name, _, value = part.strip().partition("=")
        if name == COOKIE:
            return value
    return None


def cookie(token, secure=False):
    """Set-Cookie 값. token 이 없으면 쿠키를 지운다."""
    tail = "HttpOnly; SameSite=Lax; Path=/" + ("; Secure" if secure else "")
    return f"{COOKIE}={token}; {tail}; Max-Age={TTL}" if token else f"{COOKIE}=; {tail}; Max-Age=0"


# ---------------------------------------------------------------- 소셜 로그인 (키가 있을 때만)
PROVIDERS = {
    "google": {"label": "구글", "auth": "https://accounts.google.com/o/oauth2/v2/auth", "token": "https://oauth2.googleapis.com/token",
               "me": "https://openidconnect.googleapis.com/v1/userinfo", "scope": "openid email", "email": lambda d: d.get("email")},
    "kakao": {"label": "카카오", "auth": "https://kauth.kakao.com/oauth/authorize", "token": "https://kauth.kakao.com/oauth/token",
              "me": "https://kapi.kakao.com/v2/user/me", "scope": "account_email", "email": lambda d: (d.get("kakao_account") or {}).get("email")},
    "naver": {"label": "네이버", "auth": "https://nid.naver.com/oauth2.0/authorize", "token": "https://nid.naver.com/oauth2.0/token",
              "me": "https://openapi.naver.com/v1/nid/me", "scope": "", "email": lambda d: (d.get("response") or {}).get("email")},
}


def _keys(name):
    return os.environ.get(f"PHEW_OAUTH_{name.upper()}_ID", "").strip(), os.environ.get(f"PHEW_OAUTH_{name.upper()}_SECRET", "").strip()


def providers():
    return [{"id": k, "label": v["label"]} for k, v in PROVIDERS.items() if all(_keys(k))]


def _account(email):
    table = dict(x.strip().split("=", 1) for x in os.environ.get("PHEW_OAUTH_USERS", "").split(",") if "=" in x)
    user = table.get(email.strip().lower() if isinstance(email, str) else "", "").strip()
    return user if user in USERS else None


def oauth_start(name, base):
    """제공자의 로그인 화면 주소. 켜져 있지 않으면 None."""
    p, (cid, secret) = PROVIDERS.get(name), _keys(name)
    if not p or not cid or not secret:
        return None
    state, now = secrets.token_urlsafe(24), time.time()
    with _lock:
        for k in [k for k, v in _states.items() if v[1] < now]:
            del _states[k]
        _states[state] = (name, now + 600)
    q = {"client_id": cid, "redirect_uri": f"{base}/api/auth/{name}/callback", "response_type": "code", "state": state}
    if p["scope"]:
        q["scope"] = p["scope"]
    return p["auth"] + "?" + urllib.parse.urlencode(q)


def oauth_finish(name, code, state, base):
    """인가 코드를 계정으로 바꾼다. 맞으면 세션 값, 아니면 None."""
    p, (cid, secret) = PROVIDERS.get(name), _keys(name)
    with _lock:
        saved = _states.pop(state, None)
    if not p or not cid or not secret or not code or not saved or saved[0] != name or saved[1] < time.time():
        return None
    try:
        body = urllib.parse.urlencode({"grant_type": "authorization_code", "code": code, "client_id": cid, "client_secret": secret,
                                       "redirect_uri": f"{base}/api/auth/{name}/callback", "state": state}).encode()
        with urllib.request.urlopen(urllib.request.Request(p["token"], data=body, headers={"Accept": "application/json"}), timeout=8) as r:
            access = json.loads(r.read().decode("utf-8")).get("access_token")
        if not access:
            return None
        with urllib.request.urlopen(urllib.request.Request(p["me"], headers={"Authorization": f"Bearer {access}"}), timeout=8) as r:
            email = p["email"](json.loads(r.read().decode("utf-8")))
    except Exception:  # 제공자와의 통신이 어떤 까닭으로든 실패하면 로그인시키지 않는다
        return None
    user = _account(email)
    return _open(user) if user else None
