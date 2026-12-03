"""로그인과 세션, 작업 공간 저장, 설정을 실제 서버에 대고 검사한다. 브라우저가 필요 없다.

    python tests/auth_test.py

시연 비밀번호는 src/data.story.js 에서 읽어 쓰고, 화면에 찍지 않는다.
작업 공간은 임시 폴더의 파일에 저장해 보고, 실제 저장 파일(var/workspace.json)은 건드리지 않는다.
"""
import http.client
import json
import os
import re
import shutil
import sys
import tempfile
import threading
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
import serve  # noqa: E402
from serve import make_server  # noqa: E402
from server import ai, auth  # noqa: E402
from server import store as store_mod  # noqa: E402


class _Stay(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


_OPEN = urllib.request.build_opener(_Stay())


def call(base, path, body=None, cookie=None, headers=None, method=None):
    """(상태 코드, JSON 본문 또는 None, Set-Cookie 값)."""
    h = {"Content-Type": "application/json"} if body is not None else {}
    if cookie:
        h["Cookie"] = cookie
    h.update(headers or {})
    req = urllib.request.Request(base + path, data=json.dumps(body).encode() if body is not None else None, headers=h, method=method)
    try:
        r = _OPEN.open(req, timeout=20)
    except urllib.error.HTTPError as e:
        r = e
    raw = r.read().decode("utf-8", "replace")
    try:
        out = json.loads(raw)
    except ValueError:
        out = None
    return r.status if hasattr(r, "status") else r.code, out, r.headers.get("Set-Cookie", "")


def bare(port, method, path, length=None, cookie=None):
    """본문 없이 머리만 보내고 (상태 코드, Allow 값)을 받는다. 본문 크기만 보고 거절하는지, 어떤 메서드를 받는지 볼 때 쓴다."""
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
    try:
        conn.putrequest(method, path)
        if length is not None:
            conn.putheader("Content-Type", "application/json")
            conn.putheader("Content-Length", str(length))
        if cookie:
            conn.putheader("Cookie", cookie)
        conn.endheaders()
        r = conn.getresponse()
        r.read()
        return r.status, r.getheader("Allow") or ""
    finally:
        conn.close()


class _Canned:
    """모델 서버를 흉내 낸다. 받은 요청을 적어 두고 정해 둔 답을 준다 (인터넷으로 나가지 않는다)."""

    def __init__(self):
        self.sent = None
        self.headers = {}

    def open(self, req, timeout=None):
        self.sent = json.loads(req.data.decode("utf-8"))
        return self

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def read(self, n=-1):
        return json.dumps({"status": "completed", "output": [{"content": [{"type": "output_text", "text": "{\"ok\": true}"}]}]}).encode("utf-8")


class _NoKey:
    """가짜 키. 진짜 키 객체는 읽지 않고 잠깐 바꿔 끼운다."""

    def get(self):
        return "not-a-real-key", ""


def rows():
    # 평소 셸에 실제 키가 있어도 이 검사는 외부 모델을 호출하지 않는다.
    class Offline:
        def get(self):
            return "", "no_key"
    key, gate = ai.KEY, ai.GATE
    ai.KEY, ai.GATE = Offline(), ai._Gate()
    try:
        return _rows()
    finally:
        ai.KEY, ai.GATE = key, gate


def _rows():
    data = (ROOT / "src/data.story.js").read_text(encoding="utf-8")
    password = re.search(r"export const DEMO_PASS = '([^']+)'", data).group(1)
    real = store_mod.DEFAULT
    before = (real.exists(), real.stat().st_mtime_ns if real.exists() else 0)
    out = []

    def check(i, name, ok, info=""):
        out.append({"id": f"6.{i}", "name": name, "ok": bool(ok), "info": info})

    srv = make_server(0)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_address[1]}"
    auth._tries.clear()
    try:
        s, b, _ = call(base, "/api/auth/me")
        check(1, "로그인 전에는 아무도 아니다", s == 200 and b["user"] is None and b["links"] is False, f"{s}")

        s, b, c = call(base, "/api/auth/login", {"user": "jiwoo", "password": password + "x"})
        check(2, "틀린 비밀번호는 들어오지 못한다", s == 401 and not c, f"{s} {b}")

        s, b, c = call(base, "/api/auth/login", {"user": "nobody", "password": password})
        check(3, "없는 계정도 같은 답을 받는다", s == 401 and b == {"error": "bad_credentials"}, f"{s} {b}")

        s, b, c = call(base, "/api/auth/login", {"user": " JIWOO ", "password": password})
        cookie = c.split(";")[0]
        flags = c.lower()
        check(4, "맞으면 스크립트가 읽지 못하는 세션 쿠키를 받는다", s == 200 and b == {"user": "jiwoo"} and "httponly" in flags and "samesite=lax" in flags and len(cookie) > 40, f"{s}")

        s, b, _ = call(base, "/api/auth/me", cookie=cookie)
        check(5, "쿠키가 있으면 누구인지 안다", s == 200 and b["user"] == "jiwoo", f"{s} {b}")

        s1, b1, _ = call(base, "/api/answer", {"question": "x", "candidates": []})
        s2, b2, _ = call(base, "/api/answer", {"question": "x", "candidates": []}, cookie=cookie)
        check(6, "모델은 로그인한 사람만 부른다", s1 == 401 and b1 == {"error": "login_required"} and s2 != 401, f"{s1} {s2}")

        s, b, _ = call(base, "/api/auth/login", {"user": "jiwoo", "password": password}, headers={"Origin": "http://evil.example"})
        check(7, "다른 사이트에서 온 요청은 받지 않는다", s == 403, f"{s} {b}")

        s, _, _ = call(base, "/api/auth/login", {"user": "jiwoo", "password": password}, headers={"Content-Type": "text/plain"})
        check(8, "JSON 이 아닌 본문은 받지 않는다", s == 415, f"{s}")

        s, b, c = call(base, "/api/auth/logout", {}, cookie=cookie)
        s2, b2, _ = call(base, "/api/auth/me", cookie=cookie)
        check(9, "로그아웃하면 그 쿠키는 더 쓸 수 없다", s == 200 and "max-age=0" in c.lower() and b2["user"] is None, f"{s} {b2}")

        codes = [call(base, f"/{p}")[0] for p in ("server/users.json", "server/auth.py", "tests/", "scripts/shots.py", "serve.py", "README.md")]
        opened = [call(base, f"/{p}")[0] for p in ("", "index.html", "src/main.js", "styles/tokens.css")]
        check(10, "화면이 쓰는 것만 내보내고 서버 쪽 파일은 내보내지 않는다", codes == [404] * 6 and opened == [200] * 4, f"{codes} {opened}")

        s, _, _ = call(base, "/api/auth/google/start")
        check(11, "키가 없는 소셜 로그인은 열리지 않는다", s == 404 and call(base, "/api/auth/me")[1]["providers"] == [], f"{s}")

        raw = (ROOT / "server/users.json").read_text(encoding="utf-8")
        check(12, "계정 파일에는 비밀번호가 없다", password not in raw and set(json.loads(raw)["users"]) == set(auth.USERS), "")

        auth._tries.clear()
        codes = [call(base, "/api/auth/login", {"user": "jiwoo", "password": ""})[0] for _ in range(auth.MAX_TRIES + 1)]
        s, _, _ = call(base, "/api/auth/login", {"user": "jiwoo", "password": password})
        check(13, "여러 번 틀리면 잠시 막는다", codes[:-1] == [401] * auth.MAX_TRIES and codes[-1] == 429 and s == 429, f"{codes[-2:]} {s}")
        auth._tries.clear()
    finally:
        srv.shutdown()

    demo = make_server(0, demo=True)
    threading.Thread(target=demo.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{demo.server_address[1]}"
    try:
        s, b, _ = call(base, "/api/auth/me")
        s2, _, _ = call(base, "/api/answer", {"question": "x", "candidates": []})
        check(14, "시연 주소는 --demo 로 켰을 때만 열린다", b["links"] is True and s2 != 401, f"{s} {s2}")
    finally:
        demo.shutdown()

    # ---------------------------------------------------------------- 작업 공간 저장과 설정
    tmp = Path(tempfile.mkdtemp())
    file = tmp / "새 폴더" / "workspace.json"  # 없는 폴더는 처음 저장할 때 만든다
    kept_settings = (ai.MODEL, ai.EFFORT, list(ai.MODELS))
    srv = make_server(0, store=file)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    port = srv.server_address[1]
    base, ws = f"http://127.0.0.1:{port}", "/api/workspace"
    auth._tries.clear()
    try:
        doyun = call(base, "/api/auth/login", {"user": "doyun", "password": password})[2].split(";")[0]
        jiwoo = call(base, "/api/auth/login", {"user": "jiwoo", "password": password})[2].split(";")[0]
        work = {"abs": {"ab-doyun": {"cards": [{"id": "k1", "title": "결제 QA 최종 점검 대응하기"}]}}, "clock": "pre"}

        s1 = call(base, ws)[0]
        s2 = call(base, ws, {"rev": 0, "data": work}, method="PUT")[0]
        s3 = call(base, ws, {"rev": 0, "data": work}, cookie=doyun, headers={"Origin": "http://evil.example"}, method="PUT")[0]
        check(15, "작업 공간은 로그인한 사람만, 이 화면에서만 읽고 쓴다", (s1, s2, s3) == (401, 401, 403) and not file.exists(), f"{s1} {s2} {s3}")

        s, b, _ = call(base, ws, cookie=doyun)
        check(16, "처음에는 비어 있다", s == 200 and b == {"rev": 0, "data": None, "by": None, "at": None}, f"{s} {b}")

        s, b, _ = call(base, ws, {"rev": 0, "data": work}, cookie=jiwoo, method="PUT")  # 빈 서버에 처음 올리는 것은 PM 이다 (6.49)
        s2, b2, _ = call(base, ws, cookie=doyun)
        check(17, "올리면 판 번호가 오르고, 다른 사람이 그대로 받는다", s == 200 and b.get("rev") == 1 and isinstance(b.get("at"), str) and set(b) == {"rev", "at"}
              and s2 == 200 and b2 == {"rev": 1, "data": work, "by": "jiwoo", "at": b["at"]}, f"{s} {s2}")

        b1 = call(base, ws + "?rev=1", cookie=jiwoo)[1]
        b2 = call(base, ws + "?rev=0", cookie=jiwoo)[1]
        b3 = call(base, ws + "?rev=x", cookie=jiwoo)[1]
        check(18, "판 번호가 같으면 내용 없이 같다고만 답한다", b1 == {"rev": 1, "same": True} and b2.get("data") == work and b3.get("data") == work, f"{b1}")

        late = {"abs": {"ab-doyun": {"cards": []}}}
        s, b, _ = call(base, ws, {"rev": 0, "data": late}, cookie=jiwoo, method="PUT")
        s9 = call(base, ws, {"rev": 9, "data": late}, cookie=jiwoo, method="PUT")[0]
        still = call(base, ws, cookie=doyun)[1]
        s2, b2, _ = call(base, ws, {"rev": b.get("rev"), "data": late}, cookie=jiwoo, method="PUT")
        now = call(base, ws, cookie=doyun)[1]
        check(19, "뒤늦은 저장은 받지 않고 지금 내용을 돌려준다. 받은 판 위에서 다시 올리면 저장된다", s == 409 and s9 == 409 and b.get("error") == "stale" and b.get("rev") == 1 and b.get("data") == work and b.get("by") == "jiwoo"
              and still["rev"] == 1 and still["data"] == work and s2 == 200 and b2["rev"] == 2 and now["data"] == late and now["by"] == "jiwoo", f"{s} {s9} {s2}")

        bads = [{"rev": 2, "data": []}, {"rev": 2, "data": {"cards": []}}, {"rev": 2, "data": {"abs": []}}, {"rev": "2", "data": {"abs": {}}}, {"rev": True, "data": {"abs": {}}}, {"data": {"abs": {}}},
                {"rev": 2, "data": {"abs": {}, "n": float("nan")}}, {"rev": 2, "data": {"abs": {}, "t": "\ud800"}}]  # 끝의 둘은 다른 화면이 읽지 못하는 값이다
        codes = [call(base, ws, x, cookie=doyun, method="PUT")[0] for x in bads]
        rev = call(base, ws, cookie=doyun)[1]["rev"]
        check(20, "모양이 틀린 것은 저장하지 않는다", codes == [400] * len(bads) and rev == 2, f"{codes} {rev}")

        big = {**late, "pad": "가" * 40000}  # 보낼 때 24만 바이트쯤. 다른 길의 한도(64KB)는 넘고 2MB 는 안 넘는다. 부재는 그대로 둔다 (통째로 지우는 것은 PM 만 한다, 6.50)
        s_ok = call(base, ws, {"rev": 2, "data": big}, cookie=doyun, method="PUT")[0]
        s_over = bare(port, "PUT", ws, store_mod.MAX_BODY + 1, doyun)[0]
        s_model = bare(port, "POST", "/api/answer", ai.MAX_BODY + 1, doyun)[0]
        check(21, "작업 공간은 2MB 까지 받고, 다른 길은 그대로 64KB 까지다", (s_ok, s_over, s_model) == (200, 413, 413), f"{s_ok} {s_over} {s_model}")

        m1, m2, m3 = bare(port, "DELETE", ws, cookie=doyun), bare(port, "GET", "/api/settings"), bare(port, "POST", "/api/status", 2)
        check(22, "받지 않는 메서드에는 405 와 함께 받는 메서드를 알려 준다", (m1, m2, m3) == ((405, "GET, PUT"), (405, "POST"), (405, "GET")), f"{m1} {m2} {m3}")

        on_disk = json.loads(file.read_text(encoding="utf-8"))
        codes = [call(base, p)[0] for p in ("/var/workspace.json", "/var/", "/var")]
        check(23, "저장 파일은 화면으로 내보내지 않고, 임시 파일도 남기지 않는다", "var" not in serve.OPEN and store_mod.DEFAULT.relative_to(ROOT).parts[0] == "var" and codes == [404] * 3
              and on_disk["rev"] == 3 and on_disk["by"] == "doyun" and [p.name for p in file.parent.iterdir()] == [file.name], f"{codes}")

        again = make_server(0, store=file)
        threading.Thread(target=again.serve_forever, daemon=True).start()
        try:
            b = call(f"http://127.0.0.1:{again.server_address[1]}", ws, cookie=doyun)[1]
        finally:
            again.shutdown()
        s_o = store_mod.Store(file).put({"rev": 3, "data": {"abs": {"ab-doyun": {}}}}, "jiwoo")[0]  # 알려진 부재를 다른 서버 프로세스가 저장한 것처럼
        seen = call(base, ws, cookie=doyun)[1]
        file.write_text("{깨진 파일", encoding="utf-8")
        kept = call(base, ws, cookie=doyun)[1]
        s_fix = call(base, ws, {"rev": 4, "data": {"abs": {}}}, cookie=jiwoo, method="PUT")[0]  # 남의 부재를 지우는 것은 PM 만 한다 (6.38)
        fixed = json.loads(file.read_text(encoding="utf-8"))["rev"]
        check(24, "서버를 다시 켜도 남아 있고, 파일이 밖에서 바뀌면 따라간다. 깨진 파일은 무시하고 다음 저장이 고쳐 쓴다", b["rev"] == 3 and b["data"] == big and b["by"] == "doyun"
              and s_o == 200 and seen["rev"] == 4 and seen["data"] == {"abs": {"ab-doyun": {}}} and seen["by"] == "jiwoo" and kept == seen and s_fix == 200 and fixed == 5, f"{b['rev']} {seen['rev']} {fixed}")

        s, b, _ = call(base, "/api/status")
        check(25, "상태에 고를 수 있는 모델과 추론 강도가 함께 나온다", s == 200 and {"ai", "model", "reason", "ms", "models", "effort"} <= set(b) and b["model"] in b["models"] and b["effort"] in ai.EFFORTS, f"{b.get('models')} {b.get('effort')}")

        s = call(base, "/api/settings", {"effort": "high" if ai.EFFORT != "high" else "low"})[0]
        check(26, "설정은 로그인한 사람만 바꾼다", s == 401 and (ai.MODEL, ai.EFFORT) == kept_settings[:2], f"{s}")

        ai.MODELS.append("phew-test-model")
        s, b, _ = call(base, "/api/settings", {"model": "phew-test-model", "effort": "high"}, cookie=jiwoo)
        st = call(base, "/api/status")[1]
        real_key, real_opener, fake = ai.KEY, ai._OPENER, _Canned()
        ai.KEY, ai._OPENER = _NoKey(), fake
        try:
            got = ai.call("지시", "글", "probe", {"type": "object"})
        finally:
            ai.KEY, ai._OPENER = real_key, real_opener
        check(27, "목록에 있는 모델로 바꾸면 상태와 그 뒤의 모델 호출이 따라간다", s == 200 and b == {"model": "phew-test-model", "effort": "high", "models": ai.MODELS}
              and (st["model"], st["effort"]) == ("phew-test-model", "high") and got == {"ok": True} and fake.sent["model"] == "phew-test-model" and fake.sent["reasoning"] == {"effort": "high"}, f"{s} {st['model']} {st['effort']}")

        r1 = call(base, "/api/settings", {"model": "nope"}, cookie=jiwoo)[:2]
        r2 = call(base, "/api/settings", {"effort": "invalid"}, cookie=jiwoo)[:2]
        r3 = call(base, "/api/settings", {"model": kept_settings[0], "effort": "invalid"}, cookie=jiwoo)[:2]
        r4 = call(base, "/api/settings", {"model": 5}, cookie=jiwoo)[:2]
        s5, b5, _ = call(base, "/api/settings", {"effort": "medium"}, cookie=jiwoo)
        check(28, "목록에 없는 모델과 틀린 강도는 받지 않고, 하나라도 틀리면 아무것도 바꾸지 않는다", r1 == (400, {"error": "bad_model"}) and r2 == (400, {"error": "bad_effort"}) and r3 == (400, {"error": "bad_effort"})
              and r4 == (400, {"error": "bad_model"}) and s5 == 200 and (b5["model"], b5["effort"]) == ("phew-test-model", "medium") == (ai.MODEL, ai.EFFORT), f"{r1[0]} {r2[0]} {r3[0]} {r4[0]} {s5}")

        r6 = call(base, "/api/settings", {"model": kept_settings[0], "effort": "low"}, cookie=doyun)[:2]
        s7, b7, _ = call(base, "/api/status", cookie=doyun)
        check(58, "모델과 추론 강도는 PM 만 바꾼다. 사원이 바꾸려 하면 받지 않고 값은 그대로다. 지금 값을 읽는 것은 누구나 한다",
              r6 == (403, {"error": "pm_only"}) and (ai.MODEL, ai.EFFORT) == ("phew-test-model", "medium") and s7 == 200 and (b7["model"], b7["effort"]) == ("phew-test-model", "medium")
              and [srv.store.is_pm(u) for u in ("jiwoo", "sunghun", "doyun", "haram", "nobody", "", None)] == [True, True, False, False, False, False, False], f"{r6[0]} {s7}")

        check(29, "PHEW_MODELS 는 모양이 맞는 이름만 적은 순서대로 읽고, 지금 쓰는 모델은 꼭 넣는다", ai._listed("b, a,,b, 틀린 이름, " + "x" * 49, "cur") == ["cur", "b", "a"]
              and ai._listed("a,cur,b", "cur") == ["a", "cur", "b"] and ai._listed("", "cur") == ["cur"], "")

        start, results = call(base, ws, cookie=doyun)[1]["rev"], []
        racers = [threading.Thread(target=lambda i=i: results.append(call(base, ws, {"rev": start, "data": {"abs": {}, "who": i}}, cookie=jiwoo if i % 2 else doyun, method="PUT")[0])) for i in range(12)]
        for t in racers:
            t.start()
        for t in racers:
            t.join()
        end = call(base, ws, cookie=doyun)[1]
        check(30, "여럿이 같은 판 위에 동시에 올리면 한 사람 것만 저장된다", sorted(results) == [200] + [409] * 11 and end["rev"] == start + 1, f"{sorted(results)}")
    finally:
        srv.shutdown()
        ai.MODEL, ai.EFFORT = kept_settings[:2]
        ai.MODELS[:] = kept_settings[2]

    demo = make_server(0, demo=True)
    threading.Thread(target=demo.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{demo.server_address[1]}"
    try:
        s1, b1, _ = call(base, ws)
        s2, b2, _ = call(base, ws, {"rev": 0, "data": {"abs": {}}}, method="PUT")
        b3 = call(base, ws)[1]
        check(31, "시연 서버는 로그인 없이 읽고 쓰지만 파일에는 남기지 않는다", demo.store.path is None and (s1, b1["rev"], s2, b2.get("rev")) == (200, 0, 200, 1) and b3["data"] == {"abs": {}} and b3["by"] is None, f"{s1} {s2}")
    finally:
        demo.shutdown()
        shutil.rmtree(tmp, ignore_errors=True)

    sys.path.insert(0, str(ROOT / "tests"))
    import keyscan  # noqa: E402
    fake = "OPENAI_API_KEY=" + "sk-" + "proj-" + "Ab3d" * 9  # 검사용으로 그 자리에서 만든 가짜 값
    found = keyscan.find_keys("첫 줄\n" + fake + "\n")
    check(33, "글 파일에 키 모양이 있으면 찾아내고, 값은 앞의 여섯 글자만 알린다. 지금 저장소에는 없다",
          found == [(2, "sk-pro...")] and not keyscan.find_keys("sk 로 시작하는 낱말, task-list, risk-free") and keyscan.scan(ROOT) == [], f"{len(keyscan.scan(ROOT))}건")

    kept_off, tmp_off = ai.OFF_FILE, Path(tempfile.mkdtemp())
    ai.OFF_FILE = str(tmp_off / "ai.off")
    try:
        on = (ai.handle("/api/answer", {})[0], ai.status()[1]["reason"] != "ai_off")
        Path(ai.OFF_FILE).write_text("", encoding="utf-8")
        off = (ai.handle("/api/answer", {}), ai.handle("/api/cards/extract", {})[0], ai.status()[1]["ai"], ai.status()[1]["reason"])
        Path(ai.OFF_FILE).write_text("# 대신 답하기만 끈다\n/api/answer\n", encoding="utf-8")
        part = (ai.handle("/api/answer", {})[0], ai.handle("/api/cards/extract", {})[0], ai.status()[1]["reason"] != "ai_off")
        long_text, seen = "가" * 20500, {}
        kept_call = ai.call
        ai.call = lambda instructions, text, name, schema, max_tokens=900: seen.setdefault("text", text) and {"title": "긴 글", "kind": "inbox", "quotes": {}}  # 모델 대신 받은 글만 적어 둔다
        try:
            cut = ai.handle("/api/cards/extract", {"name": "긴 글", "text": long_text})
            whole = ai.handle("/api/cards/extract", {"name": "짧은 글", "text": "짧은 글이에요"})
        finally:
            ai.call = kept_call
        check(37, "2만 자를 넘는 글은 앞부분만 모델로 가고, 응답에 잘렸다고 적힌다. 짧은 글에는 적히지 않는다",
              cut[0] == 200 and cut[1].get("truncated") is True and "가" * 20001 not in seen["text"] and "가" * 19000 in seen["text"] and whole[1].get("truncated") is False, f"{cut[0]} {cut[1].get('truncated')} {whole[1].get('truncated')}")
        check(34, "var/ai.off 파일을 두면 모델을 부르지 않는다. 비어 있으면 전부, 경로를 적으면 그 경로만 끈다. 파일이 없으면 그대로 돈다",
              on == (400, True) and off == ((503, {"error": "ai_off"}), 503, False, "ai_off") and part == (503, 400, True), f"{on} {off[1:]} {part}")
    finally:
        ai.OFF_FILE = kept_off
        shutil.rmtree(tmp_off, ignore_errors=True)

    head = make_server(0, demo=True)  # 앞의 서버들은 이미 내렸으므로 새로 띄워 묻는다
    threading.Thread(target=head.serve_forever, daemon=True).start()
    try:
        csp = dict(_OPEN.open(f"http://127.0.0.1:{head.server_address[1]}/", timeout=5).headers).get("Content-Security-Policy", "")
    finally:
        head.shutdown()
    parts = {p.strip().split(" ")[0]: p.strip().split(" ")[1:] for p in csp.split(";") if p.strip()}
    check(35, "화면은 이 서버의 스크립트만 돌리고, 폼은 이 서버로만 가고, 다른 사이트의 틀 안에 넣을 수 없다",
          parts.get("script-src") == ["'self'"] and parts.get("form-action") == ["'self'"] and parts.get("frame-ancestors") == ["'none'"] and parts.get("object-src") == ["'none'"] and "'unsafe-inline'" not in parts.get("script-src", []), csp[:60])

    tmp_shape = Path(tempfile.mkdtemp())
    shape = make_server(0, store=tmp_shape / "shape.json")
    threading.Thread(target=shape.serve_forever, daemon=True).start()
    try:
        sb = f"http://127.0.0.1:{shape.server_address[1]}"
        auth._tries.clear()
        sc = call(sb, "/api/auth/login", {"user": "jiwoo", "password": password})[2].split(";")[0]
        card = {"id": "k1", "project": "pay", "kind": "deadline", "hours": 3, "title": "제목"}
        put = lambda c, rev=0: call(sb, ws, {"rev": rev, "data": {"abs": {"ab-doyun": {"cards": [c]}}}}, cookie=sc, method="PUT")[:2]  # noqa: E731
        good = put(card)
        bads = [put({**card, **x}, 1)[1].get("error") for x in ({"id": 'k1" onmouseover="x'}, {"id": ""}, {"project": "<img src=x>"}, {"kind": "script"}, {"hours": "3"}, {"hours": -1})]
        check(36, "카드 번호, 프로젝트, 종류, 시간이 정한 모양이 아니면 저장하지 않는다. 맞는 카드는 저장된다", good[0] == 200 and bads == ["bad_shape"] * 6, f"{good[0]} {bads}")
    finally:
        shape.shutdown()
        shutil.rmtree(tmp_shape, ignore_errors=True)

    # ---------------------------------------------------------------- 누가 무엇을 바꿔도 되는지 (server/policy.py)
    from server import policy  # noqa: E402
    tmp_role = Path(tempfile.mkdtemp())
    role = make_server(0, store=tmp_role / "role.json")
    threading.Thread(target=role.serve_forever, daemon=True).start()
    try:
        rb = f"http://127.0.0.1:{role.server_address[1]}"
        auth._tries.clear()
        pm = call(rb, "/api/auth/login", {"user": "jiwoo", "password": password})[2].split(";")[0]
        emp = call(rb, "/api/auth/login", {"user": "doyun", "password": password})[2].split(";")[0]
        rev = [0]
        card = {"id": "k1", "project": "pay", "kind": "deadline", "hours": 3, "title": "결제 QA 최종 점검 대응하기", "steps": ["하나"], "faq": []}
        rules = {"keywords": ["결제 장애"], "auto": [{"id": "answer", "on": True}, {"id": "external", "on": False, "locked": True}], "byCard": {}, "byPerson": {}}
        base_doc = {"abs": {"ab-doyun": {"collected": True, "cards": [card], "removed": [], "reviewed": {"k1": True}, "lastActive": "2026-11-27", "conditions": [{"id": "ev1", "text": "외부 교육", "change": {"type": "capacity", "person": "harin", "cap": -8}, "on": False}],
                                         "custom": None, "confirmed": None, "handoff": {}, "rules": rules, "inputs": [], "skills": [], "sourcesOn": {"doc": True}},
                            "ab-serin": {"collected": True, "cards": [{"id": "s1", "project": "pay", "kind": "deadline", "hours": 2}], "handoff": {}, "rules": rules}},
                    "team": {"fills": {}, "asks": []}}
        clone = lambda d: json.loads(json.dumps(d))  # noqa: E731

        def put(doc, who):
            s, b, _ = call(rb, ws, {"rev": rev[0], "data": doc}, cookie=who, method="PUT")
            if s == 200:
                rev[0] = b["rev"]
            return s if s == 200 else b.get("error")

        def tried(change, who):
            """지금 서버에 있는 것에서 한 곳만 바꿔 올려 본다."""
            doc = clone(call(rb, ws, cookie=pm)[1]["data"])
            change(doc)
            return put(doc, who)

        seeded = put(base_doc, pm)
        others = [tried(lambda d: d["abs"]["ab-serin"]["cards"].clear(), emp), tried(lambda d: d["abs"].pop("ab-serin"), emp), tried(lambda d: d["abs"].update({"ab-new": {"cards": []}}), emp)]
        mine = tried(lambda d: d["abs"]["ab-doyun"]["cards"][0].update({"title": "고친 제목"}), emp)
        check(38, "사원은 자기 부재만 바꾼다. 남의 부재를 고치면 받지 않는다. 부재를 통째로 지우거나 새로 올리는 것은 PM 만 한다 (6.50)",
              seeded == 200 and others == ["not_yours", "pm_only", "pm_only"] and mine == 200, f"{seeded} {others} {mine}")

        hand = lambda st, to="harin": (lambda d: d["abs"]["ab-doyun"]["handoff"].update({"k1": {"to": to, "state": st}}))  # noqa: E731
        asked = tried(hand("requested"), emp)
        forged = [tried(hand("accepted"), emp), tried(hand("approved"), emp), tried(hand("rejected"), emp)]
        own_card = tried(hand("accepted", "doyun"), emp)  # 자기에게 온 카드는 자기가 수락한다
        back = tried(hand("requested"), emp)
        by_pm = [tried(hand("accepted"), pm), tried(hand("approved"), pm)]  # PM 도 받는 사람 대신 수락하지 못하고, 수락되지 않은 것을 승인하지 못한다
        in_order = [tried(hand("requested", "doyun"), emp), tried(hand("accepted", "doyun"), emp), tried(hand("approved", "doyun"), pm)]  # 받는 사람이 수락한 것은 PM 이 승인한다
        kept = tried(lambda d: d["abs"]["ab-doyun"]["cards"][0].update({"title": "승인된 뒤에 고친 제목"}), emp)  # 승인된 상태를 그대로 둔 저장은 받는다
        check(39, "승인과 반려는 PM 만, 수락과 거절은 받는 사람만 한다. 사원이 자기 인수인계를 수락하거나 승인하지 못하고, PM 도 순서를 건너뛰지 못한다",
              asked == 200 and forged == ["receiver_only", "pm_only", "pm_only"] and own_card == 200 and back == 200 and by_pm == ["receiver_only", "invalid_transition"] and in_order == [200, 200, 200] and kept == 200, f"{asked} {forged} {own_card} {by_pm} {in_order} {kept}")

        rcv = call(rb, "/api/auth/login", {"user": "haram", "password": password})[2].split(";")[0]  # 넘겨받는 사람의 계정
        to_rcv = tried(hand("requested", "haram"), pm)
        took = tried(hand("accepted", "haram"), rcv)
        barred = [tried(hand("accepted", "harin"), rcv), tried(hand("approved", "haram"), rcv), tried(lambda d: d["abs"]["ab-doyun"]["cards"][0].update({"title": "받는 사람이 고친 제목"}), rcv)]
        check(47, "넘겨받는 사람은 자기에게 온 카드의 수락과 거절만 한다. 남에게 온 카드, 승인, 카드의 내용은 바꾸지 못한다",
              to_rcv == 200 and took == 200 and barred == ["not_yours", "pm_only", "not_yours"], f"{to_rcv} {took} {barred}")

        flip = lambda rid: (lambda d: [r.update({"on": not r["on"]}) for r in d["abs"]["ab-doyun"]["rules"]["auto"] if r["id"] == rid])  # noqa: E731
        unlock = lambda d: [r.pop("locked") for r in d["abs"]["ab-doyun"]["rules"]["auto"] if r.get("locked")]  # noqa: E731
        locked = [tried(flip("external"), emp), tried(flip("external"), pm), tried(unlock, emp), tried(lambda d: d["abs"]["ab-doyun"]["rules"]["auto"].pop(), emp)]
        free = tried(flip("answer"), emp)
        check(40, "잠근 자동화 규칙은 누구도 켜거나 풀거나 지우지 못한다. 잠그지 않은 규칙은 바꾼다", locked == ["locked"] * 4 and free == 200, f"{locked} {free}")

        fill = lambda by, v="12월 8일": (lambda d: d["team"]["fills"].setdefault("w1", {}).update({"due": {"v": v, "by": by, "at": "2026-11-27"}}))  # noqa: E731
        ask = lambda sender: (lambda d: d["team"]["asks"].append({"id": "q1", "card": "w3", "from": sender, "to": "harin", "at": "2026-11-27"}))  # noqa: E731
        f1 = [tried(fill("jiwoo"), emp), tried(fill("doyun"), emp), tried(fill("jiwoo"), pm), tried(fill("doyun", "바꾼 값"), emp), tried(lambda d: d["team"]["fills"].pop("w1"), emp)]
        a1 = [tried(ask("jiwoo"), emp), tried(ask("doyun"), emp), tried(ask("jiwoo"), pm), tried(lambda d: d["team"]["asks"].clear(), emp),
              tried(lambda d: d["team"].update({"asks": [a for a in d["team"]["asks"] if a["from"] != "doyun"]}), emp)]
        check(41, "팀 카드의 칸은 자기 이름으로만 채우고 남이 채운 칸은 건드리지 못한다. 채워 달라는 요청도 자기 것만 넣고 거둔다",
              f1 == ["not_yours", 200, 200, "not_yours", "not_yours"] and a1 == ["not_yours", 200, 200, "not_yours", 200], f"{f1} {a1}")

        cover = lambda by, to="harin": (lambda d: d["team"].setdefault("covers", {}).update({"w3": {"to": to, "by": by, "why": "같은 문서 1개를 써요", "at": "2026-11-27"}}))  # noqa: E731
        c1 = [tried(cover("doyun"), emp), tried(cover("jiwoo"), emp), tried(cover("jiwoo"), pm), tried(cover("doyun", "doyun"), emp), tried(lambda d: d["team"]["covers"].clear(), emp),
              tried(lambda d: d["team"]["covers"].update({"w3": {"to": "<b>", "by": "jiwoo"}}), pm), tried(lambda d: d["team"]["covers"].clear(), pm)]
        check(48, "빈자리에 받을 사람을 정하거나 되돌리는 것은 PM 만 한다. 사원이 자기 이름이나 PM 이름으로 넣어도 받지 않고, 번호가 아닌 값도 받지 않는다",
              c1 == ["pm_only", "pm_only", 200, "pm_only", "pm_only", "bad_shape", 200], f"{c1}")

        dd = lambda d: d["abs"]["ab-doyun"]  # noqa: E731
        bads = [tried(c, pm) for c in (
            lambda d: dd(d)["conditions"].append({"id": 'x"><b>', "on": True}), lambda d: dd(d)["conditions"][0]["change"].update({"cap": "<img src=x>"}),
            lambda d: dd(d)["cards"][0].update({"steps": {"length": "<b>"}}), lambda d: dd(d)["cards"][0].update({"cautions": "글"}), lambda d: dd(d).update({"lastActive": "zzz"}),
            lambda d: dd(d).update({"handoff": None}), lambda d: dd(d)["handoff"].update({"k1": {"to": "harin", "state": "done"}}), lambda d: dd(d)["inputs"].append({"id": 'u1" data-act="reset'}),
            lambda d: dd(d)["rules"]["auto"].append({"id": "<i>", "on": True}), lambda d: dd(d).update({"removed": [{"id": "<b>"}]}), lambda d: dd(d).update({"custom": {"k1": "<b>"}}),
            lambda d: dd(d)["skills"].append({"steps": "글"}), lambda d: d["team"]["asks"].append({"card": "w1", "from": "<b>", "to": "harin"}), lambda d: d["team"].update({"fills": {"w1": {"due": "글"}}}))]
        many = tried(lambda d: [d["abs"].update({f"a{i}": {"cards": []}}) for i in range(policy.MAX_ABSENCES)], pm)
        fine = tried(lambda d: dd(d)["conditions"].append({"id": "u2", "text": "최민재 님 외근", "change": {"type": "capacity", "person": "minjae", "cap": -4}, "on": True}), pm)
        check(42, "화면이 속성과 계산에 그대로 쓰는 값은 정한 모양일 때만 저장한다 (번호, 숫자인 시간, 목록인 순서, 날짜, 인수인계 상태). 부재 수에도 한도가 있다",
              bads == ["bad_shape"] * len(bads) and many == "bad_shape" and fine == 200, f"{bads} {many} {fine}")

        def cond(change, text="새로 들어온 조건"):
            return lambda d: dd(d)["conditions"].append({"id": "u9", "text": text, "change": change, "on": True})

        less = {"type": "capacity", "person": "harin", "cap": -40}
        blank = [tried(c, pm) for c in (cond(less, ""), cond(less, "  \n"), cond(less, None), cond(less, 3), lambda d: dd(d)["conditions"].append({"id": "u9", "change": less, "on": True}))]
        odd = [tried(cond(ch), pm) for ch in (None, {}, "capacity", {"type": "boost", "person": "harin", "cap": 4}, {**less, "cap": -81}, {**less, "base": 81}, {"type": "capacity", "cap": -8}, {**less, "person": "<b>"},
                                               {"type": "due", "card": "k1", "to": "내일"}, {"type": "due", "to": "2026-12-01"}, {"type": "prefer", "aim": "fast"}, {"type": "prefer"}, {"type": "lock", "project": "<b>"}, {"type": "lock"})]
        kinds = [tried(cond(ch), pm) for ch in ({**less, "base": 4}, {"type": "due", "card": "k1", "to": "2026-12-01"}, {"type": "prefer", "aim": "quality"}, {"type": "lock", "project": "pulse"})]
        check(54, "조건은 글이 있고, 화면이 아는 종류(기한, 가용 시간, 먼저 볼 것, 일정 고정)이며 값이 정한 범위 안일 때만 저장한다. 글이 빈 조건, 모르는 종류, 두 주 치를 넘는 시간은 받지 않는다",
              blank == ["bad_shape"] * len(blank) and odd == ["bad_shape"] * len(odd) and kinds == [200] * len(kinds), f"{blank} {odd} {kinds}")

        c0 = lambda d: dd(d)["cards"][0]  # noqa: E731
        nos = [tried(lambda d, v=v: c0(d).update({"no": v}), pm) for v in (0, 1000, -1, "3", 2.5, True)]
        tri = [tried(lambda d, v=v: dd(d).update({"triage": v}), pm) for v in ({"k1": "delete"}, {"k1": None}, {"<b>": "auto"}, ["k1"], "auto", {f"k{i}": "end" for i in range(policy.MAX_CARDS + 1)})]
        aims = [tried(lambda d, k=k, v=v: dd(d).update({k: v}), pm) for k, v in (("priority", "<b>"), ("priority", 3), ("priority", "x" * 65), ("objective", "a b"), ("objective", ["fit"]), ("objective", ""))]
        more = [tried(lambda d, v=v: dd(d).update({"added": v}), pm) for v in (["mix"] * 9, ["<b>"], "mix", [1], {"mix": True})]
        logs = [tried(lambda d, v=v: dd(d).update({"decisions": v}), pm) for v in ("글", ["글"], {"by": "한지우 님"})]
        good = tried(lambda d: (c0(d).update({"no": 7}), dd(d).update({"triage": {"k1": "auto", "k2": "hand", "k3": "end", "k4": "keep"}, "priority": "quality", "objective": "mix2", "added": ["mix", "mix2"]})), pm)
        none = tried(lambda d: (c0(d).pop("no"), dd(d).update({"triage": None, "priority": None, "objective": None, "added": None, "decisions": None})), pm)
        check(55, "카드 번호(1부터 999), 카드의 처리(자동화, 인계, 종료, 보관), 먼저 볼 것과 고른 대안의 번호, 표에 넣은 대안(여덟 개까지), 정한 기록이 정한 모양일 때만 저장한다. 비어 있는 것은 받는다",
              nos == ["bad_shape"] * len(nos) and tri == ["bad_shape"] * len(tri) and aims == ["bad_shape"] * len(aims) and more == ["bad_shape"] * len(more) and logs == ["bad_shape"] * len(logs) and good == 200 and none == 200,
              f"{nos} {tri} {aims} {more} {logs} {good} {none}")
    finally:
        role.shutdown()
        shutil.rmtree(tmp_role, ignore_errors=True)

    # ---------------------------------------------------------------- PM 이 정하는 변동, 빈 서버, 정한 기록 (server/policy.py)
    tmp_long = Path(tempfile.mkdtemp())
    desk = make_server(0, store=tmp_long / "long.json")
    threading.Thread(target=desk.serve_forever, daemon=True).start()
    try:
        lb = f"http://127.0.0.1:{desk.server_address[1]}"
        auth._tries.clear()
        # PM, 퇴사하는 사람(장기 변동의 주인), 넘겨받는 사람, 휴가 가는 사람(단기 변동의 주인)
        boss, leaver, heir, short = (call(lb, "/api/auth/login", {"user": u, "password": password})[2].split(";")[0] for u in ("sunghun", "taeoh", "haram", "doyun"))
        lrev = [0]
        lrules = {"keywords": ["이상사례"], "auto": [{"id": "answer", "on": False}, {"id": "external", "on": False, "locked": True}], "byCard": {}, "byPerson": {}}
        a1 = {"id": "a1", "no": 1, "project": "pharma", "kind": "skill", "hours": 3, "title": "문헌 스크리닝 돌리기"}
        a2 = {"id": "a2", "no": 2, "project": "pharma", "kind": "inbox", "hours": 2, "title": "임상 용어 사전 고치기"}
        long_doc = {"abs": {"ab-taeoh": {"collected": True, "sourcesOn": {"git": True}, "excluded": {}, "seen": {}, "inputs": [], "cards": [a1, a2], "removed": [], "reviewed": {}, "lastActive": "2026-11-27", "log": [], "skills": [], "wishes": [], "teach": None,
                                         "conditions": [{"id": "evq", "text": "PV팀이 검토 품질을 가장 먼저 봐 달라고 했어요", "change": {"type": "prefer", "aim": "quality"}, "on": True}], "condUnknown": [], "objective": None, "priority": "steady",
                                         "triage": {}, "added": [], "custom": None, "confirmed": None, "handoff": {}, "decisions": [], "nudged": None, "rules": lrules},
                            "ab-doyun": {"collected": True, "cards": [{"id": "k1", "project": "pay", "kind": "deadline", "hours": 3, "title": "결제 QA 최종 점검 대응하기"}], "conditions": [], "confirmed": None, "handoff": {}, "decisions": [], "rules": lrules}},
                    "team": {"fills": {}, "asks": []}}

        def lput(doc, who):
            s, b, _ = call(lb, ws, {"rev": lrev[0], "data": doc}, cookie=who, method="PUT")
            if s == 200:
                lrev[0] = b["rev"]
            return s if s == 200 else b.get("error")

        def ltried(change, who):
            """지금 서버에 있는 것에서 한 곳만 바꿔 올려 본다."""
            doc = call(lb, ws, cookie=boss)[1]["data"]
            change(doc)
            return lput(doc, who)

        first = [lput(long_doc, heir), lput(long_doc, leaver), lput(long_doc, short)]
        empty = call(lb, ws, cookie=heir)[1]
        first.append(lput(long_doc, boss))
        check(49, "빈 서버에 처음 올리는 것은 PM 만 한다. 넘겨받는 사람이나 변동의 주인이 먼저 올려도 받지 않고 서버는 빈 채로 남는다",
              first == ["pm_only", "pm_only", "pm_only", 200] and empty["rev"] == 0 and empty["data"] is None and lrev[0] == 1, f"{first} {empty['rev']}")

        new_one = lambda d: d["abs"].update({"ab-zzz": {"cards": []}})  # noqa: E731
        whole = [ltried(lambda d: d["abs"].pop("ab-taeoh"), leaver), ltried(lambda d: d["abs"].pop("ab-doyun"), short), ltried(new_one, heir), ltried(new_one, leaver), ltried(new_one, boss),
                 ltried(lambda d: d["abs"].pop("ab-zzz"), heir), ltried(lambda d: d["abs"].pop("ab-zzz"), boss)]
        check(50, "변동을 새로 올리거나 통째로 지우는 것은 PM 만 한다. 주인이 자기 변동을 지우는 것도 받지 않는다", whole == ["pm_only", "pm_only", "pm_only", "pm_only", 200, "pm_only", 200], f"{whole}")

        tt = lambda d: d["abs"]["ab-taeoh"]  # noqa: E731
        pm_keys = [ltried(c, leaver) for c in (
            lambda d: tt(d)["triage"].update({"a1": "end"}), lambda d: tt(d)["conditions"][0].update({"on": False}), lambda d: tt(d)["conditions"].clear(), lambda d: tt(d)["condUnknown"].append("모르는 조건"),
            lambda d: tt(d).update({"priority": "light"}), lambda d: tt(d).update({"objective": "move"}), lambda d: tt(d)["added"].append("mix"), lambda d: tt(d).update({"custom": {"a1": "haram"}}),
            lambda d: tt(d).update({"confirmed": {"routes": {"a1": "taeoh"}, "long": True}}), lambda d: tt(d).update({"nudged": "2026-11-27 09:00"}), lambda d: tt(d)["rules"]["auto"][0].update({"on": True}),
            lambda d: tt(d)["rules"]["keywords"].append("급함"), lambda d: tt(d).update({"note": "모르는 칸"}), lambda d: tt(d).pop("triage"))]
        own_keys = [ltried(c, leaver) for c in (
            lambda d: tt(d)["cards"][0].update({"title": "고친 제목"}), lambda d: tt(d)["reviewed"].update({"a1": True}), lambda d: tt(d)["log"].append({"q": "a1:faq:f1", "card": "a1", "a": "네"}),
            lambda d: tt(d)["skills"].append({"name": "스크리닝", "steps": ["하나"]}), lambda d: tt(d).update({"lastActive": "2026-11-28", "fresh": {"card": "a1", "field": "next"}}), lambda d: tt(d).pop("fresh"),
            lambda d: tt(d)["sourcesOn"].update({"mail": True}), lambda d: tt(d)["removed"].append(tt(d)["cards"].pop()),
            lambda d: tt(d).update({"collected": False, "cards": [], "reviewed": {}, "confirmed": None, "custom": None, "handoff": {}}))]  # 확정되기 전의 처음부터 다시
        check(51, "PM 이 정하는 변동(인력 대안이 있는 장기 변동)에서 주인은 자기가 적는 칸만 바꾼다. 조건, 먼저 볼 것, 카드의 처리, 고른 대안, 확정, 재촉, 자동화 규칙, 모르는 칸은 바꾸지 못한다",
              pm_keys == ["pm_only"] * len(pm_keys) and own_keys == [200] * len(own_keys), f"{pm_keys} {own_keys}")

        def confirm(d):  # PM 이 대안을 확정한 뒤의 모습
            tt(d).update({"collected": True, "cards": [a1, a2], "removed": [], "confirmed": {"routes": {"a1": "haram", "a2": "agent", "a3": "taeoh"}, "objective": "hire", "long": True, "at": "2026-11-27 09:00"},
                          "handoff": {"a1": {"to": "haram", "state": "requested"}, "a2": {"to": "agent", "state": "auto"}, "a3": {"to": "taeoh", "state": "requested"}},
                          "decisions": [{"at": "2026-11-27 09:00", "title": "처리와 받을 사람을 정함", "by": "박성훈 님", "alt": "외부 투입"}]})

        hh = lambda d: tt(d)["handoff"]  # noqa: E731
        done = ltried(confirm, boss)
        undone = [ltried(c, leaver) for c in (
            lambda d: tt(d).update({"confirmed": None}), lambda d: tt(d).update({"handoff": {}}), lambda d: tt(d)["decisions"].clear(),
            lambda d: tt(d).update({"collected": False, "cards": [], "reviewed": {}, "confirmed": None, "custom": None, "handoff": {}}),  # 확정된 뒤의 처음부터 다시
            lambda d: hh(d).update({"a1": {"to": "sejin", "state": "requested"}}), lambda d: tt(d)["confirmed"]["routes"].update({"a1": "sejin"}), lambda d: hh(d).pop("a2"),
            lambda d: hh(d).update({"a9": {"to": "taeoh", "state": "mine"}}), lambda d: hh(d)["a2"].update({"state": "mine"}), lambda d: hh(d)["a3"].update({"state": "mine"}),
            lambda d: hh(d)["a1"].update({"state": "accepted"}), lambda d: hh(d)["a1"].update({"state": "approved"}))]
        allowed = [ltried(lambda d: tt(d)["cards"][0].update({"title": "확정된 뒤에 고친 제목"}), leaver), ltried(lambda d: hh(d)["a3"].update({"state": "accepted"}), leaver),
                   ltried(lambda d: hh(d)["a1"].update({"state": "accepted"}), heir), ltried(lambda d: hh(d)["a1"].update({"state": "approved"}), boss)]
        after = call(lb, ws, cookie=boss)[1]["data"]["abs"]["ab-taeoh"]
        check(52, "PM 이 확정한 뒤에 주인은 확정, 인수인계, 정한 기록을 지우지 못하고, 받는 사람을 바꾸거나 줄을 넣고 빼지 못한다. 자기 카드를 고치고 자기에게 온 카드를 수락하는 것은 된다",
              done == 200 and undone == ["pm_only"] * 10 + ["receiver_only", "pm_only"] and allowed == [200] * 4 and after["confirmed"]["routes"]["a1"] == "haram" and after["handoff"]["a1"] == {"to": "haram", "state": "approved"}
              and len(after["decisions"]) == 1, f"{done} {undone} {allowed}")

        dy = lambda d: d["abs"]["ab-doyun"]  # noqa: E731
        row = lambda by, title="받을 사람을 정함": {"at": "2026-11-27 09:00", "title": title, "by": by}  # noqa: E731
        log = lambda key: [(r["title"], r["by"]) for r in call(lb, ws, cookie=boss)[1]["data"]["abs"][key]["decisions"]]  # noqa: E731
        doc = call(lb, ws, cookie=boss)[1]["data"]
        dy(doc)["decisions"].insert(0, row("박성훈 님"))  # 단기 변동의 주인이 PM 의 이름으로 적어 보낸다
        s, b, _ = call(lb, ws, {"rev": lrev[0], "data": doc}, cookie=short, method="PUT")
        lrev[0] = b.get("rev", lrev[0])
        signed = (s, log("ab-doyun"), [r["by"] for r in ((b.get("data") or {}).get("abs") or {}).get("ab-doyun", {}).get("decisions", [])])
        plain = ltried(lambda d: dy(d)["cards"][0].update({"title": "이름이 적힌 뒤에 고친 제목"}), short)
        by_pm = ltried(lambda d: dy(d)["decisions"].insert(0, row("문태오 님", "PM 이 다시 정함")), boss)  # PM 이 남의 이름으로 적어 보내도 PM 의 이름이 적힌다
        both = log("ab-doyun")
        barred = [ltried(lambda d: dy(d)["decisions"].pop(0), short), ltried(lambda d: dy(d)["decisions"][0].update({"title": "고친 기록"}), short), ltried(lambda d: dy(d)["decisions"].clear(), short),
                  ltried(lambda d: dy(d)["decisions"].append(row("유하람 님")), heir), ltried(lambda d: tt(d)["decisions"].insert(0, row("박성훈 님", "처리와 받을 사람을 정함")), leaver)]
        back = ltried(lambda d: dy(d)["decisions"].pop(), short)  # 자기가 넣은 줄은 거둔다 (되돌리기)
        left = log("ab-doyun")
        table = policy.load_roles()
        was, now = {"abs": {"ab-doyun": {"decisions": []}}}, {"abs": {"ab-doyun": {"decisions": [row("박성훈 님")]}}}
        alone = (policy.check(was, now, "doyun", table), policy.stamp(was, now, "doyun", table), policy.check(was, now, "doyun", table))  # 이름을 고쳐 적기 전에는 받지 않는다
        check(53, "정한 기록에 새로 생긴 줄의 이름은 서버가 로그인한 사람의 이름으로 적고, 있던 줄은 그대로 둔다. 남이 정한 줄을 지우거나 고치는 것은 PM 만 하고, PM 이 정하는 변동에는 주인도 줄을 넣지 못한다",
              signed == (200, [("받을 사람을 정함", "박도윤 님")], ["박도윤 님"]) and plain == 200 and by_pm == 200 and both == [("PM 이 다시 정함", "박성훈 님"), ("받을 사람을 정함", "박도윤 님")]
              and barred == ["pm_only", "pm_only", "pm_only", "not_yours", "pm_only"] and back == 200 and left == [("PM 이 다시 정함", "박성훈 님")] and alone == ("pm_only", True, None), f"{signed[0]} {both} {barred} {back} {alone}")
    finally:
        desk.shutdown()
        shutil.rmtree(tmp_long, ignore_errors=True)

    listed = []
    for f in ("src/data.story.js", "src/data.pharma.js", "src/data.team.js"):  # 자료 묶음마다 부재가 다르다. 서버는 그 모두의 주인과 PM 을 안다
        listed += re.findall(r"id: '(ab-[\w-]+)', kind: '[^']+',[^\n]*? owner: '(\w+)', pm: '(\w+)'", (ROOT / f).read_text(encoding="utf-8"))
    roles = policy.load_roles()
    check(43, "서버의 역할 파일이 화면의 부재와 같다 (부재마다 주인이 같고, PM 이 같다)", len(listed) >= 2 and roles["owners"] == {a: o for a, o, _ in listed} and roles["pm"] == {m for _, _, m in listed}, f"{sorted(roles['owners'])}")

    sys.path.insert(0, str(ROOT / "scripts"))
    import make_accounts  # noqa: E402
    on_file = json.loads((ROOT / "server/roles.json").read_text(encoding="utf-8"))
    check(56, "역할 파일은 스크립트가 자료에서 만든 그대로다. PM 이 정하는 변동은 인력 대안이 적힌 장기 변동이고, 계정마다 화면에 적히는 이름이 있다",
          on_file == make_accounts.roles() and roles["pmDecides"] == {"ab-taeoh"} and roles["pmDecides"] <= set(roles["owners"]) and set(roles["names"]) == set(auth.USERS)
          and (roles["names"]["sunghun"], roles["names"]["doyun"]) == ("박성훈 님", "박도윤 님"), f"{sorted(roles['pmDecides'])} {len(roles['names'])}")

    from functools import partial  # noqa: E402
    from http.server import ThreadingHTTPServer  # noqa: E402
    tmp_open = Path(tempfile.mkdtemp())
    (tmp_open / "src").mkdir()
    for name in ("ok.js", "secret.key", "prod.pem", "id_rsa", "backup.sql", "token.bin"):
        (tmp_open / "src" / name).write_text("x", encoding="utf-8")
    files = ThreadingHTTPServer(("127.0.0.1", 0), partial(serve.Handler, directory=str(tmp_open)))
    files.demo, files.store = False, store_mod.Store(None)
    threading.Thread(target=files.serve_forever, daemon=True).start()
    try:
        fb = f"http://127.0.0.1:{files.server_address[1]}"
        got = [call(fb, "/src/" + n)[0] for n in ("ok.js", "secret.key", "secret.key.", "secret.key%20", "secret.key::$DATA", "ok.js.", "ok.js::$DATA", "prod.pem.", "id_rsa", "backup.sql", "token.bin")]
    finally:
        files.shutdown()
        shutil.rmtree(tmp_open, ignore_errors=True)
    check(44, "열린 폴더 안에서도 정해 둔 종류의 파일만 내보낸다. 이름 끝에 점, 빈칸, 콜론을 붙여 돌아가지 못한다", got == [200] + [404] * 10, f"{got}")

    kept_env = {k: os.environ.get(k) for k in ("PHEW_PUBLIC_URL", "PHEW_DEMO_LOGIN")}
    try:
        auth._tries.clear()
        for k in kept_env:
            os.environ.pop(k, None)
        local = (auth.demo_ok(), auth.login("jiwoo", password, "t1")[0])
        os.environ["PHEW_PUBLIC_URL"] = "https://phew.example.com"
        outside = (auth.demo_ok(), auth.login("jiwoo", password, "t1")[0])
        os.environ["PHEW_DEMO_LOGIN"] = "1"
        asked_on = (auth.demo_ok(), auth.login("jiwoo", password, "t1")[0])
    finally:
        for k, v in kept_env.items():
            os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)
    check(45, "시연 계정은 이 컴퓨터에서만 열 때 들어온다. 바깥 주소로 열 때는 따로 켜야 한다 (시연 비밀번호는 화면 코드에 있다)",
          local == (True, 200) and outside == (False, 401) and asked_on == (True, 200) and auth.DEMO_USERS == set(auth.USERS), f"{local} {outside} {asked_on}")

    auth._tries.clear()
    wrong = [auth.login("jiwoo", "", "t2")[0] for _ in range(auth.MAX_TRIES + 1)]
    other = (auth.login("doyun", password, "t2")[0], auth.login("jiwoo", password, "t3")[0], auth.login("jiwoo", password, "t2")[0])
    spray = [auth.login(f"nobody{i}", "", "t4")[0] for i in range(auth.MAX_TRIES_IP + 1)]
    auth._tries.clear()
    check(46, "틀린 횟수는 주소와 계정을 묶어 센다. 한 계정이 막혀도 같은 주소의 다른 계정은 들어온다. 계정을 바꿔 가며 찔러도 주소 한도에서 막힌다",
          wrong[-1] == 429 and other == (200, 200, 429) and spray[-1] == 429 and spray[-2] == 401, f"{wrong[-1]} {other} {spray[-2:]}")

    theirs = auth.login("sunghun", password, "t5")[2]  # PM 의 세션. 다른 계정이 아무리 많이 들어와도 남아 있어야 한다
    opened = [auth.login("haram", password, "t5")[2]] + [auth._open("haram") for _ in range(auth.MAX_SESSIONS)]  # 한도보다 하나 더
    alive = [auth.who(t) for t in opened]
    flood = [auth._open("haram") for _ in range(600)]  # 시연 계정 하나로 여러 번 들어온다
    count = sum(1 for u, _ in auth._sessions.values() if u == "haram")
    check(57, "세션은 계정마다 다섯 개까지다. 여섯 번째로 들어오면 그 계정의 가장 오래된 세션이 닫히고, 다른 계정의 세션은 밀려나지 않는다",
          auth.MAX_SESSIONS == 5 and alive == [None] + ["haram"] * auth.MAX_SESSIONS and count == auth.MAX_SESSIONS and auth.who(theirs) == "sunghun"
          and [auth.who(t) for t in flood[-auth.MAX_SESSIONS:]] == ["haram"] * auth.MAX_SESSIONS and auth.who(flood[0]) is None, f"{alive} {count} {auth.who(theirs)}")
    for t in [theirs, *flood[-auth.MAX_SESSIONS:]]:
        auth.logout(t)

    check(32, "검사는 실제 저장 파일(var/workspace.json)을 건드리지 않는다", (real.exists(), real.stat().st_mtime_ns if real.exists() else 0) == before, "")
    return out


if __name__ == "__main__":
    result = rows()
    for r in result:
        print(("통과 " if r["ok"] else "실패 ") + r["id"], r["name"], "|", r["info"])
    bad = [r for r in result if not r["ok"]]
    print(f"{len(result) - len(bad)}/{len(result)} 통과")
    sys.exit(1 if bad else 0)
