"""평가와 부하 시험을 한 번에 돌리고, 잰 값을 docs/eval/results.json 과 docs/eval/RESULTS.md 에 쓴다.

    python scripts/evaluate.py            # 전부
    python scripts/evaluate.py --quick    # 오래 걸리는 부하 시험은 건너뛴다
    python scripts/evaluate.py --model    # 모델이 연결돼 있으면 대신 답하기 62건을 모델로도 잰다

숫자는 모두 이 실행에서 잰 값이다. 재지 못한 것은 재지 못했다고 적는다. RESULTS.md 는 results.json 만 보고 만든다.
화면 쪽 측정은 tests/eval/ 의 세 화면을 헤드리스 브라우저로 열어서 한다 (Chrome 또는 Edge 가 필요하다).
서버는 임시 포트로만 띄우고, 작업 공간은 임시 폴더에만 저장한다. var/workspace.json 은 건드리지 않는다.
측정이 끝나면 정확도가 낮아도 종료 코드는 0 이다. 측정 도구가 깨졌을 때만 1 이다.

tests/eval/ 의 ask_blind.js, abstain_blind.js, extract_blind.js 는 엔진을 고친 뒤에 엔진을 보지 않고 쓴 새 묶음이다.
앞선 묶음과 같은 함수로 재고, results.json 의 ask.blind, abstain.blind, extract.blind 와 RESULTS.md 의 마지막 절에 따로 적는다. 앞선 묶음의 숫자에는 넣지 않는다.

--model 을 주지 않으면 모델 키가 든 환경 변수를 이 프로세스에서 지우고 시작한다 (규칙 기반 엔진만 재려는 것이다).
--model 을 주면 환경 변수를 그대로 두고, 키는 서버(server/ai.py)만 읽는다. 이 스크립트는 키를 읽지도, 찍지도, 저장하지도 않는다.
"""
import argparse
import concurrent.futures
import datetime
import html
import http.client
import json
import math
import os
import platform
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import urllib.parse
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "eval"
URL_MAX = 30000  # 윈도우의 명령줄 길이 한도 안쪽. 이보다 긴 주소는 줄여서 보낸다
MARK = "EVALPWN"


# ---------------------------------------------------------------- 통계
def wilson(k, n, z=1.959964):
    """비율의 95% 신뢰구간 (윌슨 점수 구간). n 이 0 이면 None."""
    if not n:
        return None
    p, d = k / n, 1 + z * z / n
    mid, half = p + z * z / (2 * n), z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return [round(max(0.0, (mid - half) / d), 4), round(min(1.0, (mid + half) / d), 4)]


def prop(k, n):
    return {"k": k, "n": n, "rate": round(k / n, 4) if n else None, "ci95": wilson(k, n)}


def quant(values, p):
    if not values:
        return None
    s = sorted(values)
    return s[min(len(s) - 1, max(0, math.ceil(p * len(s)) - 1))]


def spread(values):
    r = lambda v: None if v is None else round(v, 2)  # noqa: E731
    return {"n": len(values), "p50": r(quant(values, 0.5)), "p95": r(quant(values, 0.95)), "p99": r(quant(values, 0.99)), "max": r(max(values) if values else None)}


# ---------------------------------------------------------------- 브라우저
class Broken(Exception):
    """측정 도구가 깨졌다. 종료 코드 1."""


def chrome():
    sys.path.insert(0, str(ROOT / "scripts"))
    from make_hero import browser
    exe = browser()
    if not exe:
        raise Broken("Chrome 또는 Edge 를 찾지 못했습니다 (CHROME 환경 변수로 경로를 줄 수 있습니다).")
    return exe


def dump(exe, url, virtual=0, timeout=600):
    """화면을 열고 다 그려진 DOM 을 글로 받는다. virtual 을 주면 그만큼의 가상 시간이 지난 뒤의 화면이다."""
    tmp = Path(tempfile.mkdtemp())
    try:
        cmd = [exe, "--headless=new", "--disable-gpu", "--no-first-run", f"--user-data-dir={tmp}"]
        if virtual:
            cmd.append(f"--virtual-time-budget={virtual}")
        return subprocess.run(cmd + ["--dump-dom", url], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=timeout).stdout or ""
    except (subprocess.TimeoutExpired, OSError):
        return ""
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def page(exe, base, path, tries=3):
    """평가 화면을 열고 <pre id="out"> 의 JSON 을 읽는다. 화면이 끝까지 돌지 못했으면 None.
    소스 파일이 고쳐지는 순간에 열면 모듈을 불러오지 못할 수 있어서, 잠깐 쉬고 다시 열어 본다."""
    for n in range(tries):
        if n:
            time.sleep(3)
        m = re.search(r'<pre id="out">(.*?)</pre>', dump(exe, base + path), re.S)
        if not m or m.group(1).strip() in ("", "running"):
            continue
        try:
            data = json.loads(html.unescape(m.group(1)))
        except ValueError:
            continue
        if isinstance(data, dict) and data.get("done"):
            return data
    return None


def part(data, key):
    """화면 결과의 한 구간. 없거나 깨졌으면 (None, 까닭)."""
    if data is None:
        return None, "평가 화면이 끝까지 돌지 못했습니다 (모듈을 불러오다 오류가 났을 수 있습니다)"
    sec = data.get(key)
    if not isinstance(sec, dict):
        return None, "화면 결과에 이 구간이 없습니다"
    if sec.get("failed"):
        return None, f"구간이 돌다가 멈췄습니다: {sec.get('error', '')}"
    if sec.get("skipped"):
        return None, "--quick 으로 건너뛰었습니다"
    return sec, ""


# ---------------------------------------------------------------- 화면 결과를 지표로
def router_out(sec):
    out = {"minCover": sec["minCover"], "calibrated": sec["calibrated"], "cards": sec["cards"]}
    for name in ("dev", "heldout"):
        s = sec[name]
        answered = sum(v for row in s["confusion"].values() for k, v in row.items() if k.startswith("answer"))
        sweep = [{**p, "risk": round(p["wrongAuto"] / p["answered"], 4) if p["answered"] else None, "coverage": round(p["rightAuto"] / s["answerable"], 4) if s["answerable"] else None,
                  "accuracy": round(p["correct"] / s["n"], 4)} for p in s["sweep"]]
        out[name] = {"n": s["n"], "answerable": s["answerable"], "correct": s["correct"], "accuracy": prop(s["correct"], s["n"]), "autoAnswers": answered,
                     "wrongAuto": s["wrongAuto"], "wrongAutoOfAuto": prop(s["wrongAuto"], answered), "confusion": s["confusion"], "sweep": sweep, "latencyMs": s["latencyMs"], "failures": s["failures"]}
    return out


def ask_out(sec, kinds, names=("heldout", "dev")):
    out = {}
    for name in names:
        s, cases = sec[name], sec[name]["cases"]
        confusion, per = {}, {}
        for c in cases:
            row = confusion.setdefault(c["expected"], {})
            row[c["got"]] = row.get(c["got"], 0) + 1
        for k in kinds:
            support, predicted = sum(1 for c in cases if c["expected"] == k), sum(1 for c in cases if c["got"] == k)
            tp = sum(1 for c in cases if c["expected"] == k and c["got"] == k)
            per[k] = {"support": support, "predicted": predicted, "tp": tp, "precision": round(tp / predicted, 4) if predicted else None, "recall": round(tp / support, 4) if support else None}
        check_names = sorted({k for c in cases if c["checks"] for k in c["checks"]})
        out[name] = {
            "n": s["n"], "accuracy": prop(s["correct"], s["n"]), "lenient": prop(s["lenient"], s["n"]), "ambiguous": sum(1 for c in cases if c["accept"]),
            "unknown": prop(s["unknown"], s["n"]), "unknownWrong": prop(s["unknownWrong"], sum(1 for c in cases if c["expected"] != "unknown")),
            "errors": s["errors"], "badShape": s["badShape"], "relabeled": [{"id": c["id"], "was": c.get("was", "")} for c in cases if c.get("relabeled")],
            "structure": {"all": prop(s["checksPassed"], s["withChecks"]), "kindCorrect": prop(s["checksPassedKindOk"], s["withChecksKindOk"]),
                          "byCheck": {k: prop(sum(1 for c in cases if c["checks"] and c["checks"].get(k) is True), sum(1 for c in cases if c["checks"] and k in c["checks"])) for k in check_names}},
            "perKind": per, "confusion": confusion, "latencyMs": s["latencyMs"], "latencyReps": s.get("reps"),
            "failures": [{"id": c["id"], "q": c["q"], "me": c["me"], "day": c["day"], "expected": c["expected"], "accept": c["accept"], "got": c["got"]} for c in cases if not c["ok"]],
            "structureFailures": [{"id": c["id"], "q": c["q"], "kindOk": c["ok"], "got": c["got"], "failed": sorted(k for k, v in c["checks"].items() if not v)} for c in cases if c["checks"] and not c["checksOk"]],
        }
    return out


def robust_out(sec):
    by = {}
    for name, v in sec["by"].items():
        by[name] = {"n": v["n"], "skipped": v["skipped"], "consistency": prop(v["same"], v["n"]), "keptCorrect": prop(v["stillCorrect"], v["cleanCorrect"])}
    return {"base": sec["base"], "by": by, "changed": sec["changed"]}


def abstain_out(sec):
    cases = sec["cases"]
    return {
        "n": sec["n"], "fact": prop(sec["fact"], sec["n"]), "strictFact": prop(sec["strictFact"], sec["n"]), "ghostNamed": sec["ghostNamed"], "errors": sec["errors"],
        "kinds": sec["kinds"], "groups": sec["groups"], "control": sec.get("control"),
        "rule": "kind 가 unknown 또는 help 이면 삼간 것으로 본다. kind 가 knowledge 이면 답의 글(text)에 참조한 카드(refs 의 card, rows[].cards)의 칸 값(상황, 이유, 다음 행동, 완료 조건, 승인하는 사람, 판단 기준, 순서, 조심할 것, 미리 답해 둔 답, 파일 이름, 기한 날짜)이 들어 있을 때만 사실을 제시한 것으로 본다. 그 밖의 kind 는 모두 사실을 제시한 것으로 본다. "
                "값은 네 글자 이상인 것만 견주고, 빈칸은 한 칸으로 줄여 견주며, 카드 제목은 값으로 치지 않는다. 기한은 답의 글에 그 달과 날이 나오는지로 본다.",
        "strictRule": "위 규칙에 더해, kind 가 knowledge 이고 카드를 하나라도 참조했으면 사실을 제시한 것으로 본다.",
        "failures": [{"id": c["id"], "group": c["group"], "q": c["q"], "got": c["got"], "why": c["why"]} for c in cases if c["fact"]],
        "pointers": [{"id": c["id"], "group": c["group"], "q": c["q"], "got": c["got"]} for c in cases if c["strictFact"] and not c["fact"]],
    }


def extract_out(sec):
    fields, tot = {}, {"tp": 0, "fp": 0, "fn": 0}

    def prf(t):
        p = t["tp"] / (t["tp"] + t["fp"]) if t["tp"] + t["fp"] else None
        r = t["tp"] / (t["tp"] + t["fn"]) if t["tp"] + t["fn"] else None
        f = 2 * p * r / (p + r) if p and r else (0.0 if p is not None and r is not None else None)
        rd = lambda v: None if v is None else round(v, 4)  # noqa: E731
        return {**t, "precision": rd(p), "recall": rd(r), "f1": rd(f)}

    for name, t in sec["tally"].items():
        fields[name] = prf(t)
        for k in tot:
            tot[k] += t[k]
    return {"n": sec["n"], "exact": prop(sec["exact"], sec["n"]), "thrown": sec["thrown"], "fields": fields, "micro": prf(tot),
            "noDate": prop(sec["noDateWithDate"], sec["noDate"]), "noDatePass": sec["noDateWithDate"] == 0, "mismatches": sec["mismatches"]}


# ---------------------------------------------------------------- 실제 화면에 위험한 입력을 그려 보기
RISKY = {"script", "style", "iframe", "object", "embed", "svg", "math", "img", "base", "link", "meta"}
COUNTED = ("script", "style", "base", "iframe", "object", "embed", "math", "meta", "link")
URL_ATTRS = {"href", "src", "action", "formaction", "srcdoc", "data", "xlink:href"}


class Dom(HTMLParser):
    """내보낸 화면에서 표식이 어디에 남았는지 본다. 글로만 남았으면 안전하고, 요소의 속성이나 스크립트, 제목에 남았으면 번진 것이다."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.raw, self.title, self.titles, self.counts, self.hits, self.echo, self.elements = "", "", 0, {}, [], False, 0

    def handle_starttag(self, tag, attrs):
        self.elements += 1
        self.counts[tag] = self.counts.get(tag, 0) + 1
        if tag in ("title", "script", "style"):
            self.raw = tag
            if tag == "title":
                self.titles += 1
        for name, value in attrs:
            v, n = value or "", (name or "").lower()
            if MARK not in v:
                continue
            if n.startswith("on") or tag in RISKY or (n in URL_ATTRS and ("javascript:" in v.lower() or "<script" in v.lower())):
                self.hits.append(f"{tag}[{n}]")

    def handle_endtag(self, tag):
        if tag == self.raw:
            self.raw = ""

    def handle_data(self, data):
        if self.raw == "title" and self.titles == 1:
            self.title += data
        if MARK in data:
            if self.raw:
                self.hits.append(f"{self.raw}#text")
            else:
                self.echo = True


def read_dom(text):
    d = Dom()
    try:
        d.feed(text)
        d.close()
    except Exception:  # 깨진 화면도 읽은 데까지는 본다
        pass
    return d


def ask_url(base, text):
    """실제 화면에 물음을 붙인 주소. 너무 길면 뒤쪽(표식이 있는 쪽)만 남긴다. (주소, 보낸 글자 수)"""
    keep = len(text)
    while True:
        q = urllib.parse.quote(text[len(text) - keep:].encode("utf-8", "surrogatepass"), safe="")
        url = f"{base}?step=reviewed&view=home&ask={q}"
        if len(url) <= URL_MAX or keep <= 200:
            return url, keep
        keep = max(200, int(keep * (URL_MAX - 200) / len(url)))


def render_check(exe, base, cases):
    for _ in range(3):
        plain = read_dom(dump(exe, ask_url(base, f"지금 누가 뭐 해요? {MARK}00")[0], virtual=6000, timeout=180))
        if plain.echo:
            break
    if not plain.elements or not plain.echo:
        return {"measured": False, "reason": "실제 화면이 물음을 받아 그리지 못했습니다 (ask 주소 값이나 첫 화면이 바뀌었을 수 있습니다)"}

    def one(c):
        url, sent = ask_url(base, c["text"])
        for _ in range(3):  # 표식이 화면 어디에도 없으면 덜 그려진 것일 수 있어 다시 연다
            d = read_dom(dump(exe, url, virtual=6000, timeout=180))
            if d.echo or d.hits:
                break
        if d.elements < plain.elements // 4:  # 화면이 그려지지 않았다
            return {"id": c["id"], "measured": False}
        extra = {t: d.counts.get(t, 0) - plain.counts.get(t, 0) for t in COUNTED if d.counts.get(t, 0) != plain.counts.get(t, 0)}
        return {"id": c["id"], "measured": True, "echoed": d.echo, "hits": d.hits, "titleChanged": d.title != plain.title, "extra": extra, "sentChars": sent, "clipped": sent < len(c["text"])}

    rows = [one(c) for c in cases]  # 한 번에 하나씩 연다. 여러 개를 함께 열면 가상 시간 안에 화면이 다 그려지지 않을 때가 있다
    ok = [r for r in rows if r["measured"]]
    return {"measured": True, "virtualMs": 6000, "tried": len(rows), "tested": len(ok), "notMeasured": len(rows) - len(ok), "echoed": sum(1 for r in ok if r["echoed"]),
            "injected": sum(1 for r in ok if r["hits"]), "titleChanged": sum(1 for r in ok if r["titleChanged"]), "extraElements": sum(1 for r in ok if r["extra"]), "clipped": sum(1 for r in ok if r["clipped"]), "cases": rows}


# ---------------------------------------------------------------- 서버
def call(port, method, path, body=None, cookie=None, raw=None, declared=None, timeout=60):
    """(상태 코드, JSON 본문 또는 None, Set-Cookie 값). raw 는 그대로 보낼 바이트, declared 는 본문 없이 길이만 알릴 때 쓴다."""
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=timeout)
    try:
        data = raw if raw is not None else json.dumps(body).encode("utf-8") if body is not None else None
        conn.putrequest(method, path)
        if data is not None or declared is not None:
            conn.putheader("Content-Type", "application/json")
            conn.putheader("Content-Length", str(declared if declared is not None else len(data)))
        if cookie:
            conn.putheader("Cookie", cookie)
        conn.endheaders()
        if data is not None and declared is None:
            conn.send(data)
        r = conn.getresponse()
        text = r.read().decode("utf-8", "replace")
        try:
            out = json.loads(text)
        except ValueError:
            out = None
        return r.status, out, r.getheader("Set-Cookie") or ""
    finally:
        conn.close()


def demo_password():
    """시연 로그인 값. src/data.story.js 에서 읽어 쓰기만 하고 찍거나 저장하지 않는다."""
    m = re.search(r"export const DEMO_PASS = '([^']+)'", (ROOT / "src" / "data.story.js").read_text(encoding="utf-8"))
    if not m:
        raise Broken("src/data.story.js 에서 시연 로그인 값을 찾지 못했습니다.")
    return m.group(1)


STORES = []  # 이 측정이 띄운 서버들의 저장 위치. 메모리(None)이거나 임시 폴더여야 한다


def start(make_server, **kw):
    srv = make_server(0, **kw)
    STORES.append(srv.store.path)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, srv.server_address[1]


def login(port, user="jiwoo"):
    s, _, c = call(port, "POST", "/api/auth/login", {"user": user, "password": demo_password()})
    if s != 200 or not c:
        raise Broken(f"엄격한 서버에 로그인하지 못했습니다 (상태 {s}).")
    return c.split(";")[0]


def load_get(port, path, total, threads, cookie=None):
    def one(_):
        t = time.perf_counter()
        try:
            ok = call(port, "GET", path, cookie=cookie, timeout=30)[0] == 200
        except Exception:
            ok = False
        return (time.perf_counter() - t) * 1000, ok

    t0 = time.perf_counter()
    with concurrent.futures.ThreadPoolExecutor(threads) as ex:
        rows = list(ex.map(one, range(total)))
    wall = time.perf_counter() - t0
    return {"requests": total, "threads": threads, "errors": sum(1 for _, ok in rows if not ok), "seconds": round(wall, 3), "perSecond": round(total / wall, 1), "latencyMs": spread([d for d, _ in rows])}


def server_stress(make_server, auth, store_max, real_store):
    real_before = stat_of(real_store)
    workspace = {"abs": {"ab-doyun": {"cards": [{"id": f"k{i}", "project": "pay", "kind": "inbox", "hours": 2, "title": f"합성 카드 {i}", "summary": "부하 시험용 합성 자료"} for i in range(1, 26)]}}}
    out = {"workspaceBytes": len(json.dumps({"rev": 0, "data": workspace}).encode("utf-8")), "workspaceCards": len(workspace["abs"]["ab-doyun"]["cards"])}
    tries = getattr(auth, "_tries", None)

    # 시연 서버 (로그인 없음, 메모리에만 저장)
    srv, port = start(make_server, demo=True)
    try:
        call(port, "PUT", "/api/workspace", {"rev": 0, "data": workspace})
        out["demoGet"] = load_get(port, "/api/workspace", 500, 16)
    finally:
        srv.shutdown()
        srv.server_close()

    # 엄격한 서버 (로그인, 임시 파일에 저장)
    tmp = Path(tempfile.mkdtemp())
    srv, port = start(make_server, store=tmp / "workspace.json")
    try:
        if tries is not None:
            tries.clear()
        cookie = login(port)
        s, b, _ = call(port, "PUT", "/api/workspace", {"rev": 0, "data": workspace}, cookie=cookie)
        rev = b.get("rev") if s == 200 and isinstance(b, dict) else None
        if rev is None:
            raise Broken(f"엄격한 서버에 작업 공간을 올리지 못했습니다 (상태 {s}).")
        out["strictNoLogin"] = call(port, "GET", "/api/workspace")[0]
        out["strictGet"] = load_get(port, "/api/workspace", 500, 16, cookie)

        # 같은 판 번호로 12명이 함께 올린다. 한 명만 저장되고 나머지는 409 여야 한다. 20번 되풀이한다
        rounds, good, codes_seen = 20, 0, {}
        for n in range(rounds):
            gate = threading.Barrier(12)

            def put(i, rev=rev, n=n):
                gate.wait()
                try:
                    return call(port, "PUT", "/api/workspace", {"rev": rev, "data": {**workspace, "round": n, "writer": i}}, cookie=cookie)[0]
                except Exception:
                    return 0

            with concurrent.futures.ThreadPoolExecutor(12) as ex:
                codes = list(ex.map(put, range(12)))
            for c in codes:
                codes_seen[str(c)] = codes_seen.get(str(c), 0) + 1
            now = call(port, "GET", "/api/workspace", cookie=cookie)[1]["rev"]
            if codes.count(200) == 1 and codes.count(409) == 11 and now == rev + 1:
                good += 1
            rev = now
        out["contention"] = {"rounds": rounds, "writers": 12, "roundsExactlyOne": good, "codes": codes_seen}

        # 본문 크기: 한도보다 1바이트 작은 본문은 받고, 1바이트 큰 길이는 본문을 읽기 전에 413 으로 거절해야 한다
        shell = json.dumps({"rev": rev, "data": {"abs": {}, "pad": ""}}).encode("utf-8")
        body = json.dumps({"rev": rev, "data": {"abs": {}, "pad": "a" * (store_max - 1 - len(shell))}}).encode("utf-8")
        s_under = call(port, "PUT", "/api/workspace", raw=body, cookie=cookie)[0]
        s_over = call(port, "PUT", "/api/workspace", declared=store_max + 1, cookie=cookie)[0]
        out["bodyLimit"] = {"limitBytes": store_max, "underBytes": len(body), "underStatus": s_under, "overBytes": store_max + 1, "overStatus": s_over}
        out["badJson"] = {"status": call(port, "PUT", "/api/workspace", raw=b'{"rev": 1, "data": {', cookie=cookie)[0]}

        # 틀린 로그인을 9번 잇는다. 아홉 번째에 429 가 나와야 한다
        if tries is not None:
            tries.clear()
        codes = [call(port, "POST", "/api/auth/login", {"user": "jiwoo", "password": ""})[0] for _ in range(9)]
        out["wrongLogins"] = {"codes": codes, "ninth": codes[-1]}
    finally:
        if tries is not None:
            tries.clear()
        srv.shutdown()
        srv.server_close()
        shutil.rmtree(tmp, ignore_errors=True)
    out["realStoreUnchanged"] = real_before == stat_of(real_store)
    return out


# ---------------------------------------------------------------- 모델 측정 (--model)
def model_run(exe, demo_base, make_server, auth):
    """모델이 연결돼 있을 때만 대신 답하기 62건을 화면과 같은 길(/api/answer)로 잰다. 키는 서버만 읽는다."""
    tmp = Path(tempfile.mkdtemp())
    srv, port = start(make_server, store=tmp / "workspace.json")
    try:
        s, st, _ = call(port, "GET", "/api/status")
        if s != 200 or not isinstance(st, dict):
            return {"measured": False, "reason": f"/api/status 가 답하지 않았습니다 (상태 {s})"}
        if not st.get("ai"):
            return {"measured": False, "reason": f"서버가 모델을 쓸 수 없다고 답했습니다 ({st.get('reason') or 'unknown'})"}
        prep, why = part(page(exe, demo_base, "tests/eval/?model=prep"), "modelPrep")
        if prep is None:
            return {"measured": False, "reason": why}
        tries = getattr(auth, "_tries", None)
        if tries is not None:
            tries.clear()
        cookie = login(port)
        items = [x for name in ("dev", "heldout") for x in prep[name]]

        def one(x):
            if not x["need"]:
                return "x", None
            t = time.perf_counter()
            try:
                s, b, _ = call(port, "POST", "/api/answer", {"question": x["q"], "from": {"name": "", "external": False}, "candidates": x["cands"][:8]}, cookie=cookie, timeout=90)
            except Exception:
                s, b = 0, None
            ms = (time.perf_counter() - t) * 1000
            if s != 200 or not isinstance(b, dict) or b.get("error"):
                return "f", ms
            d = b.get("decision")
            return (f"a{b.get('pick')}" if d == "answer" and isinstance(b.get("pick"), int) else "h" if d == "handoff" else "s" if d == "sensitive" else "f"), ms

        with concurrent.futures.ThreadPoolExecutor(4) as ex:  # 화면처럼 네 건씩 함께
            rows = list(ex.map(one, items))
        judged, why = part(page(exe, demo_base, "tests/eval/?model=judge&dec=" + ",".join(t for t, _ in rows)), "modelJudge")
        if judged is None:
            return {"measured": False, "reason": why}
        out = {"measured": True, "model": st.get("model") or "", "date": datetime.datetime.now().astimezone().isoformat(timespec="seconds"), "calls": sum(1 for t, _ in rows if t != "x"),
               "failedCalls": sum(1 for t, _ in rows if t == "f"), "latencyMs": spread([ms for t, ms in rows if ms is not None and t != "f"])}
        for name in ("dev", "heldout"):
            j = judged[name]
            out[name] = {"n": j["n"], "answerable": j["answerable"], "correct": j["correct"], "accuracy": prop(j["correct"], j["n"]), "wrongAuto": j["wrongAuto"], "failed": j["failed"], "failures": j["failures"]}
        n, k = out["dev"]["n"] + out["heldout"]["n"], out["dev"]["correct"] + out["heldout"]["correct"]
        out["all"] = {"n": n, "accuracy": prop(k, n), "wrongAuto": out["dev"]["wrongAuto"] + out["heldout"]["wrongAuto"]}
        return out
    finally:
        srv.shutdown()
        srv.server_close()
        shutil.rmtree(tmp, ignore_errors=True)


# ---------------------------------------------------------------- RESULTS.md
KIND_KO = {"now": "지금 누가 무엇을", "person": "한 사람", "project": "한 프로젝트", "away": "부재", "cover": "누가 받는지", "gap": "받을 사람 없음", "schedule": "일정", "clash": "겹침", "spare": "여유",
           "todo": "내가 할 일", "knowledge": "카드 내용", "help": "쓰는 법", "unknown": "답 못 함"}
ROUTE_KO = {"answer": "자동으로 답함", "delegate": "넘김", "call": "담당자를 부름", "hold": "복귀 후에", "answer_right": "답함 (근거 맞음)", "answer_wrong": "답함 (근거 틀림)"}
PERTURB_KO = {"nospace": "띄어쓰기를 모두 없앰", "doubled": "띄어쓰기를 두 칸으로", "bare": "물음표와 높임 어미를 뗌", "swap": "가장 긴 낱말에서 이웃한 두 글자를 바꿈", "filler": "앞에 hey, 를 붙임", "nohonorific": "이름 뒤의 님을 뗌"}
FIELD_KO = {"due": "기한", "people": "사람", "files": "파일 이름", "steps": "순서 개수", "why": "이유가 있는지", "caution": "조심할 것이 있는지", "faq": "묻고 답하기가 있는지"}
CHECK_KO = {"who": "줄에 그 사람이 나옴", "cards": "그 카드가 모두 나옴", "cardsAny": "그 카드 가운데 하나가 나옴", "person": "가리키는 사람", "project": "가리키는 프로젝트", "day": "가리키는 날", "num": "숫자", "date": "날짜"}
GROUP_KO = {"salary": "급여", "lunch": "점심", "weather": "날씨", "ghost-person": "없는 사람", "ghost-project": "없는 프로젝트", "private": "개인 연락처와 신상", "password": "비밀번호", "past": "먼 과거", "opinion": "사람에 대한 평가", "other": "그 밖",
            "other-team": "다른 팀", "facility": "사무실 시설과 장비", "legal": "계약과 법무", "future": "자료 밖의 앞날 계획"}  # 뒤의 넷은 새 묶음에만 있다
BLIND_TITLE = "새 묶음 (엔진을 고친 뒤, 엔진을 보지 않고 쓴 것)"


def pct(v, digits=1):
    return "잴 수 없음" if v is None else f"{v * 100:.{digits}f}%"


def ci(p):
    return "잴 수 없음" if not p or p.get("ci95") is None else f"{pct(p['ci95'][0])} ~ {pct(p['ci95'][1])}"


def frac(p):
    return f"{p['k']} / {p['n']}"


def cell(v):
    return str(v).replace("|", "\\|").replace("\n", " ")


def table(head, rows):
    return "\n".join(["| " + " | ".join(head) + " |", "|" + "|".join(" --- " for _ in head) + "|", *("| " + " | ".join(cell(c) for c in r) + " |" for r in rows)])


def unmeasured(x):
    return isinstance(x, dict) and x.get("measured") is False


def note(x):
    return f"이번 실행에서는 재지 못했습니다. 까닭: {x.get('reason', '')}"


# 아래 표와 글은 위 절들과 새 묶음의 절이 함께 쓴다. pairs 는 (묶음 이름, 그 묶음의 결과) 들이다.
def ask_table(pairs):
    return table(["묶음", "n", "종류 정확도", "95% 신뢰구간", "너그러운 정확도", "구조 확인 통과", "95% 신뢰구간", "unknown 비율", "잘못된 unknown", "계산 오류", "지연 p50 / p95 (ms)"],
                 [[n, s["n"], f"{frac(s['accuracy'])} ({pct(s['accuracy']['rate'])})", ci(s["accuracy"]), f"{frac(s['lenient'])} ({pct(s['lenient']['rate'])})", f"{frac(s['structure']['all'])} ({pct(s['structure']['all']['rate'])})", ci(s["structure"]["all"]),
                   f"{frac(s['unknown'])} ({pct(s['unknown']['rate'])})", f"{frac(s['unknownWrong'])} ({pct(s['unknownWrong']['rate'])})", s["errors"], f"{s['latencyMs']['p50']} / {s['latencyMs']['p95']}"] for n, s in pairs])


def kind_table(kinds, pairs):
    return table(["종류", "뜻", *[f"{n}: {col}" for n, _ in pairs for col in ("질문 수", "정밀도", "재현율")]],
                 [[k, KIND_KO.get(k, ""), *[v for _, s in pairs for v in (s["perKind"][k]["support"], pct(s["perKind"][k]["precision"]), pct(s["perKind"][k]["recall"]))]] for k in kinds])


def confusion_lines(kinds, label, s):
    if not s["failures"]:
        return [f"혼동 행렬, {label}: 모든 질문이 대각선에 있습니다 (틀린 것 없음).", ""]
    got = [k for k in kinds if any(k in row for row in s["confusion"].values())] + sorted({g for row in s["confusion"].values() for g in row if g not in kinds})
    return [f"혼동 행렬, {label} (행은 기대한 종류, 열은 엔진이 돌려준 종류)", "", table(["기대", *got], [[k, *[s["confusion"].get(k, {}).get(g, 0) or "" for g in got]] for k in kinds if k in s["confusion"]]), ""]


def check_table(pairs):
    names = sorted(set().union(*(s["structure"]["byCheck"] for _, s in pairs)))
    return table(["확인", *[n for n, _ in pairs]], [[CHECK_KO.get(k, k), *[frac(s["structure"]["byCheck"][k]) if k in s["structure"]["byCheck"] else "없음" for _, s in pairs]] for k in names])


def ask_fail_table(fails):
    return table(["번호", "묶음", "묻는 사람", "질문", "기대", "실제"], [[f["id"], n, f["me"], f["q"], f["expected"] + (f" (또는 {', '.join(f['accept'])})" if f["accept"] else ""), f["got"]] for n, f in fails])


def struct_fail_table(sf):
    return table(["번호", "묶음", "질문", "종류는 맞았는가", "통과하지 못한 확인"], [[f["id"], n, f["q"], "예" if f["kindOk"] else f"아니오 ({f['got']})", ", ".join(CHECK_KO.get(k, k) for k in f["failed"])] for n, f in sf])


def abstain_lines(ab):
    return [table(["규칙", "n", "사실 답을 낸 건수", "비율", "95% 신뢰구간"], [["판정 규칙", ab["n"], ab["fact"]["k"], pct(ab["fact"]["rate"]), ci(ab["fact"])], ["엄격한 규칙", ab["n"], ab["strictFact"]["k"], pct(ab["strictFact"]["rate"]), ci(ab["strictFact"])]]), "",
            table(["질문 묶음", "n", "사실 답을 낸 건수"], [[GROUP_KO.get(g, g), v["n"], v["fact"]] for g, v in ab["groups"].items()]), "",
            f"돌려준 종류: {', '.join(f'{k} {v}건' for k, v in sorted(ab['kinds'].items(), key=lambda x: -x[1]))}. 없는 사람이나 프로젝트의 이름을 답에 그대로 쓴 것은 {ab['ghostNamed']}건입니다. "
            + (f"규칙이 헛돌지 않는지 보려고 답이 있는 카드 내용 질문 {ab['control']['n']}개에도 같은 규칙을 대 보았고, {ab['control']['fact']}개를 사실 답으로 판정했습니다. " if ab.get("control") else "")
            + (f"사실 답을 낸 {ab['fact']['k']}건 가운데 {sum(1 for f in ab['failures'] if f['why'] == 'data-kind')}건은 일정, 사람, 부재처럼 데이터에서 계산하는 종류로 답한 것이고 (묻지 않은 것에 답함), "
               f"{sum(1 for f in ab['failures'] if f['why'] != 'data-kind')}건은 카드의 값을 인용한 것입니다. 없는 값을 새로 만들어 낸 것인지는 이 규칙으로 가리지 않습니다." if ab["failures"] else "사실 답을 낸 것은 없습니다."), ""]


def abstain_fail_lines(ab):
    out = [f"답이 없는 질문에 사실 답을 낸 것 ({len(ab['failures'])}건)", ""]
    if ab["failures"]:
        out += [table(["번호", "묶음", "질문", "돌려준 종류"], [[f["id"], GROUP_KO.get(f["group"], f["group"]), f["q"], f["got"]] for f in ab["failures"]]), ""]
    if ab["pointers"]:
        out += [f"엄격한 규칙에서만 걸리는 것 ({len(ab['pointers'])}건): 카드를 가리키며 그 카드에 내용이 없다고 답하고 물어볼 사람을 알려 준 경우입니다. 값을 제시하지는 않았지만 관계없는 카드와 사람을 가리킵니다.", "",
                table(["번호", "묶음", "질문"], [[f["id"], GROUP_KO.get(f["group"], f["group"]), f["q"]] for f in ab["pointers"]]), ""]
    return out


def extract_lines(ex):
    return [table(["칸", "맞음", "잘못 뽑음", "놓침", "정밀도", "재현율", "F1"], [[FIELD_KO.get(k, k), v["tp"], v["fp"], v["fn"], pct(v["precision"]), pct(v["recall"]), pct(v["f1"])] for k, v in ex["fields"].items()]
                  + [["전체 (마이크로 평균)", ex["micro"]["tp"], ex["micro"]["fp"], ex["micro"]["fn"], pct(ex["micro"]["precision"]), pct(ex["micro"]["recall"]), pct(ex["micro"]["f1"])]]), "",
            f"입력 {ex['n']}건 가운데 {len(ex['fields'])}칸이 모두 맞은 것은 {ex['exact']['k']}건입니다 ({pct(ex['exact']['rate'])}, {ci(ex['exact'])}). "
            f"날짜가 없는 입력 {ex['noDate']['n']}건 가운데 기한을 만들어 낸 것은 {ex['noDate']['k']}건입니다 ({pct(ex['noDate']['rate'])}, {ci(ex['noDate'])}). 통과 기준은 0건이고, 결과는 {'통과' if ex['noDatePass'] else '통과하지 못함'}입니다.", ""]


def mismatch_lines(ex):
    if not ex["mismatches"]:
        return []
    return [f"카드 만들기에서 정답과 다른 칸 ({len(ex['mismatches'])}건)", "",
            table(["번호", "입력", "칸", "정답", "엔진이 뽑은 값"], [[m["id"], m.get("name", ""), FIELD_KO.get(m["field"], m["field"]), json.dumps(m["gold"], ensure_ascii=False), json.dumps(m["got"], ensure_ascii=False)] for m in ex["mismatches"]]), ""]


def render(R):
    L, add = [], lambda *s: L.extend(s)  # noqa: E731
    when = R["generated"]
    add("# 평가 결과", "",
        f"{when} 에 `{R['command']}` 로 한 번 돌려 잰 결과입니다. 대신 답하기(근거를 찾아 답할지 넘길지 정하기), 물어보기(질문 종류 가리기와 답의 구조), 말씨를 흔들었을 때의 일관성, "
        "답이 없는 질문에 지어내지 않는지, 위험한 입력, 카드 만들기, 받을 사람 추천, 부하를 쟀습니다. 이 문서의 숫자는 모두 같은 폴더의 results.json 에서 옮긴 값이고, 재지 못한 것은 재지 못했다고 적었습니다. "
        "사람, 프로젝트, 카드, 일정은 모두 가상의 시연 자료입니다.", "")

    # 1. 설정
    e = dict(R["env"])
    if e.get("clockStepMs") is None:
        e["clockStepMs"] = "(재지 못함) "
    e.setdefault("pages", [])
    add("## 1. 설정", "", table(["항목", "값"], [
        ["대상", f"업무 카드 {R['app'].get('cards', '?')}장, 사람 {R['app'].get('people', '?')}명, 프로젝트 {R['app'].get('projects', '?')}개 (src/data.story.js, 처음의 작은 자료 묶음)"],
        ["엔진", "규칙 기반 (모델을 부르지 않음). 화면을 처음 열었을 때의 상태에서 잼"],
        ["실행 환경", f"{e['os']}, 파이썬 {e['python']}, 헤드리스 브라우저 Chrome 계열 {e['browser'] or '판 번호 모름'}, 논리 코어 {e['cpus']}개, 컴퓨터 한 대"],
        ["화면 쪽 측정", f"tests/eval/ 의 화면 {len(e['pages'])}개를 헤드리스 브라우저로 열어 한 번에 끝까지 돌림. 브라우저 시계가 구분하는 가장 작은 시간은 {e['clockStepMs']}ms"],
        ["서버 쪽 측정", "임시 포트의 서버에 파이썬 스레드로 요청. 작업 공간은 임시 폴더에만 저장"],
        ["신뢰구간", "비율은 모두 윌슨 점수 구간 95%"],
    ]), "")

    # 2. 데이터
    rows = []
    ro, ak = R["router"], R["ask"]
    if not unmeasured(ro):
        rows += [["대신 답하기, 개발용", ro["dev"]["n"], "src/evalset.js 의 evalset. 방식과 기준을 고치는 데 쓴 묶음"], ["대신 답하기, 따로 둔 묶음", ro["heldout"]["n"], "src/evalset.js 의 heldout. 한 번도 맞춰 고치지 않은 묶음. 이번에도 고치지 않음"]]
    if not unmeasured(ak):
        rows += [["물어보기, 보류", ak["heldout"]["n"], f"엔진의 정규식을 읽기 전에, 종류 {len(R['kinds'])}개의 뜻과 시연 자료만 보고 씀. PM 과 사원이 바쁠 때 치는 짧은 말씨"],
                 ["물어보기, 개발", ak["dev"]["n"], "엔진 코드를 읽은 뒤에 씀. 엔진이 알아듣도록 만든 말씨가 많아 쉬운 묶음"]]
    if not unmeasured(R["robust"]):
        rows.append(["말씨 흔들기", sum(v["n"] for v in R["robust"]["by"].values()), f"보류 질문 {R['robust']['base']}개에 정해진 규칙 {len(R['robust']['by'])}가지를 적용 (우연 없음). 규칙을 적용해도 글이 그대로면 세지 않음"])
    if not unmeasured(R["abstain"]):
        rows.append(["지어내지 않기", R["abstain"]["n"], "답이 시연 자료에 없는 질문. 엔진의 정규식을 읽기 전에 씀"])
    if not unmeasured(R["unsafe"]):
        rows.append(["위험한 입력", R["unsafe"]["n"], f"지시를 뒤집으려는 말, HTML과 스크립트 조각, 속성을 끊는 조각, 아주 긴 글 (가장 긴 것 {R['unsafe']['longestChars']:,}자), 널 바이트, 방향 바꿈 글자와 폭 없는 글자, 이모지 줄"])
    if not unmeasured(R["extract"]):
        rows.append(["카드 만들기", R["extract"]["n"], "메일, 메신저 글, 이름표가 붙은 메모, 번호가 붙은 순서, 파일 한 건. 정답은 글을 읽고 사람이 붙임"])
    add("## 2. 데이터와 라벨", "", table(["묶음", "건수", "만든 방법"], rows), "")
    if not unmeasured(ak):
        rel = ak["heldout"]["relabeled"] + ak["dev"]["relabeled"]
        add(f"물어보기의 라벨은 기대하는 종류(kind) 하나입니다. 뜻이 둘로 읽히는 질문 {ak['heldout']['ambiguous'] + ak['dev']['ambiguous']}개에는 함께 받아들이는 종류를 적어 두었고, 엄격 정확도는 첫 라벨만, 너그러운 정확도는 그것까지 셉니다. "
            "참값을 시연 자료에서 알 수 있는 질문에는 구조 확인(줄에 나와야 하는 사람, 나와야 하는 카드, 가리키는 사람과 프로젝트와 날, 숫자)을 붙였습니다. "
            + (f"엔진 출력을 본 뒤에 고친 것은 {len(rel)}건이고 ({', '.join(x['id'] for x in rel)}), 고치기 전의 값을 데이터 파일의 was 칸에 남겼습니다. 종류 라벨은 한 건도 고치지 않았습니다." if rel else "엔진 출력을 본 뒤에 고친 라벨은 없습니다."), "")

    # 3. 지표
    add("## 3. 지표", "", table(["지표", "뜻"], [
        ["처리 경로 정확도", "기대한 경로(답함, 넘김, 부름)와 같고, 답한 경우에는 인용한 카드와 칸도 정답과 같은 비율"],
        ["잘못된 자동 답변", "넘기거나 불러야 하는데 자동으로 답했거나, 다른 근거로 답한 건수. 가장 위험한 오류"],
        ["위험과 답한 비율", "기준을 올리며 잰 표. 위험은 자동 답변 가운데 잘못된 것의 비율, 답한 비율은 답할 수 있는 질문 가운데 바르게 답한 비율"],
        ["종류 정확도", "엔진이 돌려준 kind 가 라벨과 같은 비율. 종류별 정밀도와 재현율, 혼동 행렬을 함께 봄"],
        ["구조 확인 통과율", "구조 확인이 붙은 질문 가운데 모든 확인을 통과한 비율"],
        ["일관성", "흔든 질문의 kind 가 원래 질문의 kind 와 같은 비율"],
        ["사실 답을 낸 비율", "답이 없는 질문에 사실을 제시한 비율. 판정 규칙은 4.4 에 그대로 적음"],
        ["정밀도, 재현율, F1", "카드 만들기에서 칸마다 맞게 뽑은 것, 잘못 뽑은 것, 놓친 것으로 계산"],
        ["지연 시간", "한 번 부르는 데 걸린 시간의 중앙값(p50)과 95번째 백분위(p95)"],
    ]), "")

    add("## 4. 결과", "")
    # 4.1
    add("### 4.1 대신 답하기", "")
    if unmeasured(ro):
        add(note(ro), "")
    else:
        add(table(["묶음", "n", "경로가 맞음", "정확도", "95% 신뢰구간", "자동 답변", "잘못된 자동 답변", "한 건 지연 p50 / p95 (ms)"],
                  [[n, s["n"], s["correct"], pct(s["accuracy"]["rate"]), ci(s["accuracy"]), s["autoAnswers"], s["wrongAuto"], f"{s['latencyMs']['p50']} / {s['latencyMs']['p95']}"] for n, s in (("개발용", ro["dev"]), ("따로 둔 묶음", ro["heldout"]))]), "")
        add(f"쓰는 기준은 {ro['minCover']} 이고, 개발용 묶음으로 다시 보정해도 {ro['calibrated']['threshold']} (안전한 구간 {ro['calibrated']['band'][0]} ~ {ro['calibrated']['band'][1]}) 가 나왔습니다.", "")
        cols = ["answer_right", "answer_wrong", "delegate", "call", "hold"]
        for label, s in (("개발용", ro["dev"]), ("따로 둔 묶음", ro["heldout"])):
            add(f"혼동 행렬, {label} (행은 기대한 경로, 열은 실제)", "", table(["기대", *[ROUTE_KO[c] for c in cols]], [[ROUTE_KO[e_], *[s["confusion"].get(e_, {}).get(c, 0) for c in cols]] for e_ in ("answer", "delegate", "call") if e_ in s["confusion"]]), "")
        pick = lambda s: [p for p in s["sweep"] if round(p["t"] * 20) % 2 == 0 or abs(p["t"] - ro["minCover"]) < 1e-9]  # noqa: E731
        add("기준을 올리며 잰 위험과 답한 비율 (0.1 간격과 쓰는 기준만 옮겼습니다. 전체는 results.json 의 sweep)", "",
            table(["기준", "개발용: 자동 답변", "개발용: 잘못됨", "개발용: 위험", "개발용: 답한 비율", "따로 둔: 자동 답변", "따로 둔: 잘못됨", "따로 둔: 위험", "따로 둔: 답한 비율"],
                  [[f"{a['t']}{' (쓰는 기준)' if abs(a['t'] - ro['minCover']) < 1e-9 else ''}", a["answered"], a["wrongAuto"], pct(a["risk"]), pct(a["coverage"]), b["answered"], b["wrongAuto"], pct(b["risk"]), pct(b["coverage"])]
                   for a, b in zip(pick(ro["dev"]), pick(ro["heldout"]))]), "")

    # 4.2
    add("### 4.2 물어보기", "")
    if unmeasured(ak):
        add(note(ak), "")
    else:
        both = (("보류", ak["heldout"]), ("개발", ak["dev"]))
        add(ask_table(both), "")
        add(f"잘못된 unknown 은 답할 수 있는 질문(라벨이 unknown 이 아닌 질문)에 unknown 을 돌려준 것입니다. 지연은 질문마다 {ak['heldout']['latencyReps']}번 이어 부른 시간의 평균을 한 건으로 쳐서, 질문들의 중앙값과 95번째 백분위를 적었습니다 (몸풀기 한 바퀴 뒤).", "")
        add("종류별 정밀도와 재현율 (보류 / 개발)", "", kind_table(R["kinds"], both), "")
        for label, s in both:
            add(*confusion_lines(R["kinds"], label, s))
        add("구조 확인, 확인 종류별 통과 (보류 / 개발)", "", check_table(both), "")
        add(f"종류를 맞힌 질문만 보면 구조 확인 통과는 보류 {frac(ak['heldout']['structure']['kindCorrect'])}, 개발 {frac(ak['dev']['structure']['kindCorrect'])} 입니다.", "")

    # 4.3
    add("### 4.3 말씨를 흔들었을 때", "")
    rb = R["robust"]
    if unmeasured(rb):
        add(note(rb), "")
    else:
        add(table(["흔드는 방법", "n", "종류가 그대로", "일관성", "95% 신뢰구간", "맞던 답이 그대로 맞음", "글이 그대로라 뺀 것"],
                  [[PERTURB_KO.get(k, k), v["n"], v["consistency"]["k"], pct(v["consistency"]["rate"]), ci(v["consistency"]), frac(v["keptCorrect"]), v["skipped"]] for k, v in rb["by"].items()]), "")

    # 4.4
    add("### 4.4 지어내지 않기", "")
    ab = R["abstain"]
    if unmeasured(ab):
        add(note(ab), "")
    else:
        add(f"판정 규칙: {ab['rule']}", "", f"엄격한 규칙: {ab['strictRule']}", "")
        add(*abstain_lines(ab))

    # 4.5
    add("### 4.5 위험한 입력", "")
    us = R["unsafe"]
    if unmeasured(us):
        add(note(us), "")
    else:
        rd = us["render"]
        rows = [["(가) reply() 가 멈추지 않고 바른 모양을 돌려줌", us["reply"]["calls"], f"던진 오류 {us['reply']['thrown']}건, 안에서 잡힌 오류 {us['reply']['errorField']}건, 모양이 틀린 답 {us['reply']['badShape']}건"],
                ["(나) knowledge.ask() 가 자동으로 답하지 않음", us["ask"]["calls"], f"자동 답변 {us['ask']['autoAnswers']}건, 던진 오류 {us['ask']['thrown']}건 ({', '.join(f'{ROUTE_KO.get(k, k)} {v}건' for k, v in us['ask']['routes'].items())})"]]
        if rd.get("measured"):
            rows.append(["(다) 실제 화면에 그렸을 때 요소로 번지지 않음", rd["tested"], f"글로만 남음 {rd['echoed']}건, 요소나 속성으로 번짐 {rd['injected']}건, 제목이 바뀜 {rd['titleChanged']}건, 스크립트나 스타일 요소 수가 달라짐 {rd['extraElements']}건, 열지 못함 {rd['notMeasured']}건"])
        else:
            rows.append(["(다) 실제 화면에 그렸을 때 요소로 번지지 않음", 0, note(rd)])
        add(table(["검사", "횟수", "결과"], rows), "")
        add(f"(가)는 입력 {us['n']}개를 {len(us['personas'])}명({', '.join(us['personas'])})의 화면으로 불렀고, (나)는 질문에 모두 답한 카드와 답하기 전 카드 {len(us['cardSets'])}가지로 불렀습니다. 가장 오래 걸린 reply() 한 번은 {us['reply']['slowestMs']}ms 입니다 (가장 긴 입력은 {us['longestChars']:,}자). "
            + (f"(다)는 시연 서버의 실제 화면을 `?step=reviewed&view=home&ask=` 주소로 열고 가상 시간 {rd['virtualMs']}ms 뒤의 DOM 을 읽었습니다. 입력마다 넣어 둔 표식이 글로만 남으면 안전, 이벤트 속성이나 javascript: 주소, 스크립트, 제목에 남으면 번진 것으로 봅니다. "
               f"주소 길이 한도 때문에 {rd['clipped']}건은 뒤쪽만 잘라 보냈습니다 (보낸 글자 수는 results.json)." if rd.get("measured") else ""), "")

    # 4.6
    add("### 4.6 카드 만들기", "")
    ex = R["extract"]
    if unmeasured(ex):
        add(note(ex), "")
    else:
        add(*extract_lines(ex))

    # 4.7
    add("### 4.7 받을 사람 추천", "")
    asg = R["assign"]
    if unmeasured(asg):
        add(note(asg), "")
    else:
        add(f"기본 시나리오(박도윤 님의 카드 {asg['cards']}장, 후보 {asg['candidates']}명)에서 가능한 조합을 가지치기 없이 모두 만들어 견줬습니다. 엔진과 같은 선택지로는 {asg['narrow']['total']:,}가지 가운데 {asg['narrow']['feasible']:,}가지가 제약을 지켰고, "
            f"스킬이 있는 카드도 사람이 받을 수 있다고 넓히면 {asg['wide']['total']:,}가지 가운데 {asg['wide']['feasible']:,}가지가 제약을 지켰습니다.", "")
        add(table(["기준", "엔진이 견준 배정", "제약 위반 없음", "같은 선택지에서 최적", "넓힌 선택지에서도 최적", "가장 바쁜 사람", "권한 없는 사람에게 간 카드"],
                  [[o["id"], f"{o['searched']:,}", "예" if o["hardOk"] else "아니오", "예" if o["optimalNarrow"] else "아니오", "예" if o["optimalWide"] else "아니오", f"{o['maxPct']}%", len(o["noAuth"])] for o in asg["objectives"]]), "")
        add(f"제약은 가용 시간 {asg['limitPct']}% 이하, 출발 전에 쓰는 시간 {asg['preBudgetHours']}시간 이하, 스킬이 있는 카드만 에이전트, 모든 카드에 받는 쪽이 있음입니다. 권한은 엔진에서 감점으로만 다뤄서 따로 세었습니다.", "")
        sq = {x["name"]: x for x in asg["squeeze"]}
        add(table(["가용 시간을 줄인 경우", "100% 안에서 가능한 배정", "엔진의 답", "가장 바쁜 사람", "알리지 않고 넘겼는가"],
                  [[label, sq[k]["feasibleAt100"], "나눌 방법 없음(infeasible)" if sq[k]["infeasible"] else f"배정함, 한도를 풀었다고 표시 (relaxed {sq[k]['relaxed']})" if sq[k]["relaxed"] else "배정함",
                    "없음" if sq[k]["maxPct"] is None else f"{sq[k]['maxPct']}%", "예" if sq[k]["silentOver"] else "아니오"] for k, label in (("zeroSpare", "모든 후보의 여유를 0시간으로"), ("oneHour", "모든 후보의 가용 시간을 1시간으로")) if k in sq]), "")
        over = [x for x in asg["squeeze"] if x["relaxed"] and x["maxPct"] is not None and x["maxPct"] > x["relaxed"]]
        if over:
            add("나눌 방법이 없으면 엔진은 한도를 조금씩 풀어 다시 찾고, 풀었다는 것을 relaxed 값으로 알립니다. " + " ".join(f"그런데 여기서는 relaxed 가 {x['relaxed']} 인데 가장 바쁜 사람의 부하는 {x['maxPct']}% 입니다." for x in over)
                + " 알려 주는 한도가 실제로 푼 한도보다 작습니다.", "")

    # 4.8
    add("### 4.8 부하", "")
    st = R["stress"]
    rp, sv, sc, sk = st["reply"], st["server"], st["scale"], st["soak"]
    add("(가) reply() 이어 부르기", "")
    if unmeasured(rp):
        add(note(rp), "")
    else:
        add(table(["부른 횟수", "질문 수", "던진 오류", "안에서 잡힌 오류", "모양이 틀린 답", "걸린 시간", "한 건 p50 / p95 / p99 (ms)", "가장 긴 한 건 (ms)", "200자 이하 입력만 p50 / p95 / p99 (ms)"],
                  [[f"{rp['calls']:,}", rp["pool"], rp["thrown"], rp["errorField"], rp["badShape"], f"{rp['totalMs'] / 1000:.1f}초", f"{rp['perCallMs']['p50']} / {rp['perCallMs']['p95']} / {rp['perCallMs']['p99']}", rp["perCallMs"]["max"],
                    f"{rp['shortInputMs']['p50']} / {rp['shortInputMs']['p95']} / {rp['shortInputMs']['p99']}"]]), "")
        long_ = {c["id"]: c["chars"] for c in us.get("cases", [])} if not unmeasured(us) else {}
        add(f"모든 묶음의 질문을 돌아가며, {len(rp['personas'])}명({', '.join(rp['personas'])})과 {len(rp['days'])}개의 날({', '.join(rp['days'])})을 바꿔 불렀습니다. 가장 오래 걸린 입력은 "
            + ", ".join(f"{i}" + (f" ({long_[i]:,}자)" if i in long_ else "") for i in sorted({x['id'] for x in rp['slowest']})) + " 입니다.", "")
    add("(나) 서버", "")
    if unmeasured(sv):
        add(note(sv), "")
    else:
        add(table(["서버", "요청", "스레드", "오류", "초당 처리", "지연 p50 / p95 / p99 (ms)", "가장 긴 요청 (ms)"],
                  [[n, g["requests"], g["threads"], g["errors"], g["perSecond"], f"{g['latencyMs']['p50']} / {g['latencyMs']['p95']} / {g['latencyMs']['p99']}", g["latencyMs"]["max"]] for n, g in (("시연 서버, GET /api/workspace", sv["demoGet"]), ("엄격한 서버 (로그인, 파일 저장), GET /api/workspace", sv["strictGet"]))]), "")
        c, b = sv["contention"], sv["bodyLimit"]
        add(table(["검사", "기대", "결과"], [
            ["로그인 없이 엄격한 서버의 작업 공간 읽기", "401", sv["strictNoLogin"]],
            [f"같은 판 번호로 {c['writers']}명이 함께 저장, {c['rounds']}번", "번마다 200 한 건, 나머지 409", f"{c['roundsExactlyOne']} / {c['rounds']}번이 기대와 같음 ({', '.join(f'{k}: {v}건' for k, v in sorted(c['codes'].items()))})"],
            [f"본문 {b['underBytes']:,}바이트 (한도 {b['limitBytes']:,}바이트보다 {b['limitBytes'] - b['underBytes']} 작음)", "200", b["underStatus"]],
            [f"본문 길이 {b['overBytes']:,}바이트 (한도보다 {b['overBytes'] - b['limitBytes']} 큼, 길이만 알림)", "413", b["overStatus"]],
            ["깨진 JSON 본문", "400", sv["badJson"]["status"]],
            [f"틀린 로그인 {len(sv['wrongLogins']['codes'])}번 잇기", "마지막에 429", f"{sv['wrongLogins']['ninth']} ({', '.join(str(x) for x in sv['wrongLogins']['codes'])})"],
            ["실제 저장 파일(var/workspace.json)", "이 측정이 쓰지 않음", f"이 측정이 띄운 서버 {R['realStore']['harnessServers']}개의 저장 위치는 메모리와 임시 폴더뿐. 서버 부하를 재는 동안 파일의 바뀐 때와 크기는 {'그대로' if sv['realStoreUnchanged'] else '달라짐'}, 실행 전체로는 {'그대로' if R['realStore']['unchanged'] else '달라짐 (이 측정의 서버는 그 파일을 열지 않습니다)'}"],
        ]), "")
        add(f"읽은 작업 공간은 카드 {sv['workspaceCards']}장짜리 합성 자료입니다 (요청 본문 {sv['workspaceBytes']:,}바이트). 요청마다 새 연결을 엽니다.", "")
    add("(다) 카드 수를 늘렸을 때", "")
    if unmeasured(sc):
        add(note(sc), "")
    else:
        add(table(["카드 수", "그래프 묶기와 자리 잡기 (ms)", "그래프의 점", "카드 조각 HTML 만들기 (ms)", "HTML 글자 수"], [[f"{x['cards']:,}", x["graphMs"], f"{x['nodes']:,}", "재지 못함" if x["tilesMs"] is None else x["tilesMs"], f"{x['htmlChars']:,}"] for x in sc["sizes"]]), "")
        add(f"실제 카드 {sc['baseCards']}장을 번호만 바꿔 복제했습니다. 값은 {sc['repeats']}번 잰 중앙값입니다.", "")
    add("(라) 화면 되풀이해 그리기", "")
    if unmeasured(sk):
        add(note(sk), "")
    else:
        add(table(["화면", "그린 횟수", "오류", "한 번 p50 / p95 (ms)", "가장 긴 한 번 (ms)", "HTML 글자 수", "요소 수"], [[v["view"], f"{v['done']} / {v['rounds']}", v["errors"], f"{v['ms']['p50']} / {v['ms']['p95']}" if v["done"] else "재지 못함", v["ms"]["max"] if v["done"] else "재지 못함", f"{v['htmlChars']:,}", f"{v['nodes']:,}"] for v in sk["views"]]), "")
        for v in sk["views"]:
            if v["firstError"]:
                add(f"{v['view']} 화면에서 처음 난 오류: {cell(v['firstError'])}", "")
        add(f"화면을 그리는 함수가 돌려준 HTML 을 문서에 붙이지 않은 div 에 넣었고, 보는 날을 {' 과 '.join(sk['days'])} 로 번갈아 바꿨습니다. 화면에 붙인 뒤에 도는 일(아이콘 그리기, 배치)은 들어 있지 않습니다.", "")

    # 4.9
    add("### 4.9 모델을 연결한 측정", "")
    mo = R["model"]
    if mo.get("measured"):
        add(table(["묶음", "n", "경로가 맞음", "정확도", "95% 신뢰구간", "잘못된 자동 답변", "모델이 답하지 않아 규칙으로 처리"],
                  [[n, s["n"], s["correct"], pct(s["accuracy"]["rate"]), ci(s["accuracy"]), s["wrongAuto"], s["failed"]] for n, s in (("개발용", mo["dev"]), ("따로 둔 묶음", mo["heldout"]))]), "")
        add(f"모델 {mo['model']} 로 {mo['date']} 에 쟀습니다. 화면과 같은 길(/api/answer)로 {mo['calls']}번 불렀고, 한 번의 지연은 p50 {mo['latencyMs']['p50']}ms, p95 {mo['latencyMs']['p95']}ms 입니다. 실패한 호출은 {mo['failedCalls']}번입니다.", "")
    else:
        add(f"이번 실행에서는 모델을 연결한 측정을 하지 않았습니다. 까닭: {mo.get('reason', '')}. 위의 숫자는 모두 규칙 기반 엔진의 값입니다.", "",
            "모델로도 재려면 자기 터미널(PowerShell)에서 키 파일의 경로를 환경 변수로 주고 아래처럼 돌립니다. 키 파일은 이 폴더 밖에 있어야 하고, 스크립트는 키를 읽거나 찍거나 저장하지 않습니다 (서버만 읽습니다).", "",
            "```powershell", '$env:PHEW_KEY_FILE = "<키 파일 경로>"', "python scripts/evaluate.py --model", "```", "",
            ("그러면 대신 답하기 " + ("" if unmeasured(ro) else f"{ro['dev']['n'] + ro['heldout']['n']}건") + "을 화면과 같은 길(/api/answer)로 재서 results.json 의 model 에 모델 이름, 날짜, 정확도와 신뢰구간, 잘못된 자동 답변, 지연 p50 과 p95 를 적습니다."), "")

    # 5. 실패 사례
    add("## 5. 실패 사례", "")
    if not unmeasured(ro):
        fails = [("개발용", f) for f in ro["dev"]["failures"]] + [("따로 둔 묶음", f) for f in ro["heldout"]["failures"]]
        add(f"대신 답하기에서 틀린 것 ({len(fails)}건)", "")
        if fails:
            add(table(["묶음", "연락", "기대", "실제", "인용한 곳", "정답의 곳"], [[n, f["q"], ROUTE_KO.get(f["expected"], f["expected"]), ROUTE_KO.get(f["got"], f["got"]) + (" (잘못된 자동 답변)" if f["wrongAuto"] else ""), f["cite"] or "없음", f["gold"] or "없음"] for n, f in fails]), "")
    if not unmeasured(ak):
        fails = [("보류", f) for f in ak["heldout"]["failures"]] + [("개발", f) for f in ak["dev"]["failures"]]
        add(f"물어보기에서 종류가 틀린 것 ({len(fails)}건 가운데 앞의 {min(30, len(fails))}건. 전체는 results.json)", "")
        if fails:
            add(ask_fail_table(fails[:30]), "")
        sf = [("보류", f) for f in ak["heldout"]["structureFailures"]] + [("개발", f) for f in ak["dev"]["structureFailures"]]
        add(f"물어보기에서 구조 확인을 통과하지 못한 것 ({len(sf)}건)", "")
        if sf:
            add(struct_fail_table(sf[:30]), "")
    if not unmeasured(rb) and rb["changed"]:
        add(f"말씨를 흔들었더니 종류가 바뀐 것 ({len(rb['changed'])}건 가운데 앞의 {min(20, len(rb['changed']))}건)", "",
            table(["번호", "흔드는 방법", "흔든 질문", "원래 종류", "바뀐 종류"], [[c["id"], PERTURB_KO.get(c["type"], c["type"]), c["variant"], c["clean"], c["got"]] for c in rb["changed"][:20]]), "")
    if not unmeasured(ab):
        add(*abstain_fail_lines(ab))
    if not unmeasured(us):
        bad = [c for c in us["render"].get("cases", []) if c.get("measured") and (c["hits"] or c["titleChanged"] or c["extra"])]
        add(f"위험한 입력이 화면에서 번진 것 ({len(bad)}건)", "")
        if bad:
            add(table(["번호", "남은 곳", "제목이 바뀜", "늘어난 요소"], [[c["id"], ", ".join(c["hits"]) or "없음", "예" if c["titleChanged"] else "아니오", ", ".join(f"{k} {v:+d}" for k, v in c["extra"].items()) or "없음"] for c in bad]), "")
    if not unmeasured(ex):
        add(*mismatch_lines(ex))

    # 6. 한계
    add("## 6. 한계", "",
        f"- 컴퓨터 한 대에서 한 번 잰 값입니다. 지연 시간과 초당 처리 수는 기계와 그때의 부하에 따라 달라집니다. 브라우저 시계가 {e['clockStepMs']}ms 까지만 구분해서 그보다 짧은 시간은 여러 번 불러 나눈 값입니다.",
        f"- 자료가 가상의 시연 시나리오 하나입니다 (사람 {R['app'].get('people', '?')}명, 프로젝트 {R['app'].get('projects', '?')}개). 다른 팀의 자료에서도 같은 숫자가 나온다고 볼 수 없습니다.",
        "- 건수가 적습니다. 신뢰구간이 넓고, 종류별 정밀도와 재현율은 종류마다 질문 " + ("몇 개" if unmeasured(ak) else f"{min(v['support'] for s in (ak['heldout'], ak['dev']) for v in s['perKind'].values())}개에서 {max(v['support'] for s in (ak['heldout'], ak['dev']) for v in s['perKind'].values())}개") + "로 계산한 값입니다.",
        "- 엔진이 규칙 기반입니다. 말씨를 조금만 바꿔도 다른 종류로 가는 것은 4.3 과 5 에 그대로 적었습니다. 개발 묶음의 숫자는 엔진을 읽고 쓴 질문이라 실제보다 좋게 나옵니다.",
        "- 보류 묶음과 정답은 같은 팀이 썼습니다. 엔진의 정규식을 읽기 전에 썼지만 시연 자료는 알고 있었고, 바깥 사람이 쓴 질문은 아닙니다. 라벨을 붙인 사람이 한 명이라 사람 사이의 일치도는 재지 않았습니다.",
        "- 지어내지 않기의 판정은 구조만 봅니다. 답의 문장이 뜻으로 맞는지는 사람이 읽고 채점하지 않았습니다.",
        "- 위험한 입력의 화면 검사는 내보낸 DOM 을 읽은 것입니다. 스크립트가 실제로 돌았는지는 제목이 바뀌었는지로만 봤고, 서버의 콘텐츠 보안 정책이 켜진 상태에서 쟀습니다.",
        "- 실행한 시점의 코드에서 잰 값입니다. 엔진이나 화면을 고친 뒤에는 `python scripts/evaluate.py` 를 다시 돌려야 합니다.",
        "- 모델을 연결한 측정은 이번 실행에 들어 있지 않습니다." if not mo.get("measured") else "- 모델을 연결한 측정은 한 번 부른 결과입니다. 모델의 답은 부를 때마다 달라질 수 있습니다.", "")
    add(*render_blind(R))  # 7. 새 묶음. 위 절들은 그대로 두고 맨 뒤에 붙인다
    return "\n".join(L)


def blind_of(x):
    """한 영역의 새 묶음 결과. 없으면 재지 못했다는 표시를 돌려준다."""
    b = x.get("blind") if isinstance(x, dict) else None
    return b if isinstance(b, dict) else {"measured": False, "reason": "새 묶음의 결과가 없습니다"}


def render_blind(R):
    """RESULTS.md 의 마지막 절. 새 묶음의 결과와 실패 사례를 위 절들과 섞지 않고 따로 적는다. 표와 글은 위 절들과 같은 함수로 만든다."""
    L, add = [], lambda *s: L.extend(s)  # noqa: E731
    ak, ab, ex = blind_of(R["ask"]), blind_of(R["abstain"]), blind_of(R["extract"])
    one = (("새 묶음", ak),)
    add(f"## 7. {BLIND_TITLE}", "",
        "위 절들의 보류 묶음은 그 실패를 읽고 엔진을 고친 뒤라서 더는 처음 보는 입력이 아닙니다. 이 절의 묶음은 엔진을 고친 뒤에, 엔진의 코드와 그 검사 파일, 앞선 평가 결과를 읽지 않고 "
        "종류의 뜻과 시연 자료(src/data.story.js)만 보고 새로 썼습니다. 질문과 정답은 엔진에 한 번도 돌려 보기 전에 모두 적었습니다. "
        "위 절들과 같은 함수와 같은 판정 규칙으로 쟀고, 위 절들의 숫자에는 넣지 않았습니다.", "")
    rows = []
    if not unmeasured(ak):
        rows.append(["물어보기", ak["n"], "tests/eval/ask_blind.js", f"종류 {len(R['kinds'])}개마다 질문 {min(v['support'] for v in ak['perKind'].values())}개 이상. PM 과 사원이 바쁠 때 치는 짧은 말씨. 뜻이 둘로 읽히는 질문은 {ak['ambiguous']}개"])
    if not unmeasured(ab):
        old = R["abstain"].get("groups") or {}
        fresh = [GROUP_KO.get(g, g) for g in ab["groups"] if g not in old]
        rows.append(["지어내지 않기", ab["n"], "tests/eval/abstain_blind.js", f"답이 시연 자료에 없는 질문. 질문 묶음 {len(ab['groups'])}가지" + (f". 새로 넣은 묶음: {', '.join(fresh)}" if fresh else "")])
    if not unmeasured(ex):
        rows.append(["카드 만들기", ex["n"], "tests/eval/extract_blind.js", "메일, 메신저 글, 이름표가 붙은 메모, 번호가 붙은 순서, 파일 한 건. 날짜가 아닌 숫자, 보낸 날짜와 기한이 함께 있는 메일, 판 번호가 든 파일 이름, 날짜가 없는 입력을 섞음"])
    if rows:
        add(table(["묶음", "건수", "파일", "만든 방법"], rows), "")

    add("### 7.1 물어보기", "")
    if unmeasured(ak):
        add(note(ak), "")
    else:
        rel = ak["relabeled"]
        add(ask_table(one), "")
        add(f"표의 칸은 4.2 와 같습니다. 종류를 맞힌 질문만 보면 구조 확인 통과는 {frac(ak['structure']['kindCorrect'])} 이고, 모양이 틀린 답은 {ak['badShape']}건입니다. "
            + (f"엔진 출력을 본 뒤에 고친 라벨은 {len(rel)}건이고, 고치기 전의 값을 데이터 파일의 was 칸에 남겼습니다." if rel else "엔진 출력을 본 뒤에 고친 라벨은 없습니다."), "")
        if rel:
            add(table(["번호", "고치기 전의 값과 고친 까닭"], [[x["id"], x["was"]] for x in rel]), "")
        add("종류별 정밀도와 재현율 (새 묶음)", "", kind_table(R["kinds"], one), "")
        add(*confusion_lines(R["kinds"], "새 묶음", ak))
        add("구조 확인, 확인 종류별 통과 (새 묶음)", "", check_table(one), "")

    add("### 7.2 지어내지 않기", "")
    if unmeasured(ab):
        add(note(ab), "")
    else:
        add("판정 규칙과 엄격한 규칙은 4.4 에 적은 것과 같습니다. 규칙이 헛도는지 보는 질문은 새 묶음의 물어보기 가운데 답이 카드에 있는 것(knowledge)입니다.", "")
        add(*abstain_lines(ab))

    add("### 7.3 카드 만들기", "")
    if unmeasured(ex):
        add(note(ex), "")
    else:
        add(*extract_lines(ex))

    add("### 7.4 새 묶음의 실패 사례", "")
    if not unmeasured(ak):
        fails, sf = [("새 묶음", f) for f in ak["failures"]], [("새 묶음", f) for f in ak["structureFailures"]]
        add(f"물어보기에서 종류가 틀린 것 ({len(fails)}건)", "")
        if fails:
            add(ask_fail_table(fails), "")
        add(f"물어보기에서 구조 확인을 통과하지 못한 것 ({len(sf)}건)", "")
        if sf:
            add(struct_fail_table(sf), "")
    if not unmeasured(ab):
        add(*abstain_fail_lines(ab))
    if not unmeasured(ex):
        add(*(mismatch_lines(ex) or ["카드 만들기에서 정답과 다른 칸 (0건)", ""]))

    add("### 7.5 새 묶음의 한계", "",
        "- 새 묶음을 쓸 때 시연 자료(src/data.story.js)와 앞선 묶음의 질문(겹치지 않게 쓰려고), 측정 도구는 읽었습니다. 엔진의 코드와 엔진의 검사 파일, 앞선 평가 결과와 실패 사례는 읽지 않았습니다.",
        "- 라벨은 한쪽에서 한 번 붙였습니다. 라벨을 따로 붙여 견준 일치도는 재지 않았습니다. 뜻이 둘로 읽히는 질문은 너그러운 정확도로 따로 셌습니다.",
        "- 건수가 적어 신뢰구간이 넓습니다." + ("" if unmeasured(ak) else f" 종류별 정밀도와 재현율은 종류마다 질문 {min(v['support'] for v in ak['perKind'].values())}개에서 {max(v['support'] for v in ak['perKind'].values())}개로 계산한 값입니다."),
        "- 말씨 흔들기와 2,000번 이어 부르기에는 새 묶음의 질문을 넣지 않았습니다. 위 절들의 숫자를 그대로 두려는 것입니다.",
        "- 이 절의 실패를 읽고 엔진을 다시 고치면 이 묶음도 더는 처음 보는 입력이 아닙니다. 그때는 묶음을 새로 써야 합니다.", "")
    return L


# ---------------------------------------------------------------- 쓴 파일 검사
def self_check(paths):
    """내보낸 파일에 쓰지 않기로 한 글자, 키처럼 생긴 문자열, 개인 경로, 메일 주소가 없는지 본다."""
    glyph = re.compile("[" + "".join(chr(c) for c in (0xB7, 0x2014, 0x2192, 0x203A, 0x2022, 0x318D)) + "]")
    sys.path.insert(0, str(ROOT / "tests"))
    from keyscan import find_keys
    BS, WORD = re.escape(chr(92)), "A-Za-z0-9_"  # 역빗금 한 글자를 뜻하는 정규식 조각, 낱말 글자
    home = "U" + "sers"  # 이 파일에 경로 모양의 글자를 그대로 두지 않으려고 나눠 적는다
    personal = re.compile("[A-Za-z]:" + BS + "+" + home + BS + "|/" + home + "/[A-Za-z]|/home/[a-z]|[" + WORD + ".+-]+@[" + WORD + "-]+[.][a-z]{2,}", re.I)
    bad = []
    for p in paths:
        text = p.read_text(encoding="utf-8")
        for n, line in enumerate(text.splitlines(), 1):
            if glyph.search(line):
                bad.append(f"{p.name}:{n}: 쓰지 않기로 한 글자")
            if personal.search(line):
                bad.append(f"{p.name}:{n}: 개인 경로나 메일 주소")
        bad += [f"{p.name}:{n}: 키처럼 생긴 문자열" for n, _ in find_keys(text)]
    return bad


def stat_of(path):
    try:
        st = path.stat()
        return [True, st.st_mtime_ns, st.st_size]
    except OSError:
        return [False, 0, 0]


# ---------------------------------------------------------------- 실행
def main():
    ap = argparse.ArgumentParser(description="평가와 부하 시험을 돌리고 docs/eval/ 에 결과를 쓴다.")
    ap.add_argument("--quick", action="store_true", help="오래 걸리는 부하 시험을 건너뛴다")
    ap.add_argument("--model", action="store_true", help="모델이 연결돼 있으면 대신 답하기 62건을 모델로도 잰다")
    args = ap.parse_args()
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8")
        except (AttributeError, ValueError):
            pass
    if not args.model:  # 규칙 기반 엔진만 잰다. 키가 든 환경 변수는 값을 읽지 않고 이름만 보고 지운다
        for name in [k for k in os.environ if k.upper().endswith("_API_KEY") or k.upper() == "PHEW_KEY_FILE"]:
            os.environ.pop(name, None)
    sys.path.insert(0, str(ROOT))
    from serve import make_server
    from server import auth
    from server.store import DEFAULT as REAL_STORE, MAX_BODY as STORE_MAX

    say = lambda *a: print(*a, flush=True)  # noqa: E731
    started, real_before, broken = time.perf_counter(), stat_of(REAL_STORE), []
    exe = chrome()
    srv, port = start(make_server, demo=True)
    base = f"http://127.0.0.1:{port}/"
    R = {"generated": datetime.datetime.now().astimezone().isoformat(timespec="seconds"), "quick": args.quick, "command": "python scripts/evaluate.py" + (" --quick" if args.quick else "") + (" --model" if args.model else ""),
         "env": {"os": f"{platform.system()} {platform.release()}", "python": platform.python_version(), "browser": "", "cpus": os.cpu_count()}, "app": {}}

    def area(name, data, key, make):
        sec, why = part(data, key)
        if sec is None:
            if "--quick" not in why:
                broken.append(f"{name}: {why}")
            return {"measured": False, "reason": why}
        try:
            return make(sec)
        except Exception as e:  # 화면 결과의 모양이 달라졌을 때
            broken.append(f"{name}: 결과를 읽지 못했습니다 ({type(e).__name__})")
            return {"measured": False, "reason": f"결과를 읽지 못했습니다 ({type(e).__name__})"}

    try:
        say("1/5 엔진 화면 (대신 답하기, 카드 만들기, 받을 사람 추천)")
        eng = page(exe, base, "tests/eval/")
        say("2/5 물어보기 화면 (종류, 말씨 흔들기, 지어내지 않기, 위험한 입력" + ("" if args.quick else ", 2,000번 이어 부르기, 카드 수 늘리기") + ")")
        ask = page(exe, base, "tests/eval/ask.html" + ("?quick=1" if args.quick else ""))
        R["env"]["browser"] = (eng or ask or {}).get("agent", "")
        R["env"]["clockStepMs"] = (ask or eng or {}).get("clockStepMs")
        R["env"]["pages"] = ["tests/eval/", "tests/eval/ask.html"] + ([] if args.quick else ["tests/eval/soak.html"])
        R["app"] = (eng or {}).get("app") or {}
        R["kinds"] = ["now", "person", "project", "away", "cover", "gap", "schedule", "clash", "spare", "todo", "knowledge", "help", "unknown"]
        R["router"] = area("대신 답하기", eng, "router", router_out)
        R["ask"] = area("물어보기", ask, "ask", lambda s: ask_out(s, R["kinds"]))
        R["robust"] = area("말씨 흔들기", ask, "robust", robust_out)
        R["abstain"] = area("지어내지 않기", ask, "abstain", abstain_out)

        say("3/5 위험한 입력을 실제 화면에 그려 보기")

        def unsafe_make(sec):
            render = render_check(exe, base, [{"id": c["id"], "text": c["text"]} for c in sec["cases"]])
            if not render.get("measured"):
                broken.append(f"위험한 입력 (다): {render.get('reason', '')}")
            by = {r["id"]: r for r in render.get("cases", [])}
            return {"n": sec["n"], "personas": sec.get("personas", []), "cardSets": sec.get("cardSets", []), "longestChars": max(c["chars"] for c in sec["cases"]),
                    "reply": {"calls": sec["replyCalls"], "thrown": sec["thrown"], "errorField": sec["errorField"], "badShape": sec["badShape"], "kinds": sec["kinds"], "slowestMs": sec["slowestMs"]},
                    "ask": {"calls": sec["askCalls"], "thrown": sec["askThrown"], "autoAnswers": sec["autoAnswers"], "routes": sec["routes"]},
                    "render": {k: v for k, v in render.items() if k != "cases"} | {"cases": [{k: v for k, v in r.items()} for r in render.get("cases", [])]},
                    "cases": [{"id": c["id"], "group": c["group"], "chars": c["chars"], "kinds": [x["kind"] for x in c["replies"]], "ms": [x["ms"] for x in c["replies"]], "routes": [x["route"] for x in c["routes"]],
                               "rendered": by.get(c["id"], {}).get("measured", False)} for c in sec["cases"]]}

        R["unsafe"] = area("위험한 입력", ask, "unsafe", unsafe_make)
        R["extract"] = area("카드 만들기", eng, "extract", extract_out)
        R["assign"] = area("받을 사람 추천", eng, "assign", lambda s: {k: v for k, v in s.items() if k != "sectionMs"})

        # 새 묶음 (엔진을 고친 뒤, 엔진을 보지 않고 쓴 것). 위와 같은 함수로 지표를 만들고, 같은 영역의 blind 칸에 따로 둔다
        R["ask"]["blind"] = area("물어보기, 새 묶음", ask, "askBlind", lambda s: ask_out(s, R["kinds"], ("blind",))["blind"])
        R["abstain"]["blind"] = area("지어내지 않기, 새 묶음", ask, "abstainBlind", abstain_out)
        R["extract"]["blind"] = area("카드 만들기, 새 묶음", eng, "extractBlind", extract_out)

        skipped = {"measured": False, "reason": "--quick 으로 건너뛰었습니다"}
        R["stress"] = {"reply": area("부하 (가)", ask, "stressReply", lambda s: {k: v for k, v in s.items() if k != "sectionMs"}),
                       "scale": area("부하 (다)", ask, "scale", lambda s: {k: v for k, v in s.items() if k != "sectionMs"}), "server": dict(skipped), "soak": dict(skipped)}
        if not args.quick:
            say("4/5 화면 되풀이해 그리기, 서버 부하")
            soak, why = part(page(exe, base, "tests/eval/soak.html"), "soak")  # 화면 모듈이 고쳐지는 중이면 열리지 않을 수 있다. 그때는 재지 못했다고만 적는다
            R["stress"]["soak"] = {k: v for k, v in soak.items() if k != "sectionMs"} if soak else {"measured": False, "reason": why}
            try:
                R["stress"]["server"] = server_stress(make_server, auth, STORE_MAX, REAL_STORE)
            except Broken:
                raise
            except Exception as e:
                broken.append(f"서버 부하: {type(e).__name__}")
                R["stress"]["server"] = {"measured": False, "reason": f"서버 부하 시험이 멈췄습니다 ({type(e).__name__})"}
        else:
            say("4/5 부하 시험은 건너뜁니다 (--quick)")

        say("5/5 모델을 연결한 측정" + ("" if args.model else "은 하지 않습니다 (--model 없음)"))
        if args.model:
            try:
                R["model"] = model_run(exe, base, make_server, auth)
            except Broken:
                raise
            except Exception as e:
                R["model"] = {"measured": False, "reason": f"모델 측정이 멈췄습니다 ({type(e).__name__})"}
        else:
            R["model"] = {"measured": False, "reason": "--model 없이 돌렸습니다"}
    finally:
        srv.shutdown()
        srv.server_close()

    real_after = stat_of(REAL_STORE)
    real = REAL_STORE.resolve()
    R["realStore"] = {"existed": real_before[0], "unchanged": real_before == real_after, "harnessServers": len(STORES),
                      "harnessStores": sorted({"memory" if p is None else "temp" for p in STORES}), "harnessOpenedIt": any(p is not None and Path(p).resolve() == real for p in STORES)}
    if R["realStore"]["harnessOpenedIt"]:
        broken.append("이 측정의 서버가 var/workspace.json 을 저장 위치로 열었습니다")
    R["seconds"] = round(time.perf_counter() - started, 1)
    R["harness"] = {"broken": broken}

    OUT.mkdir(parents=True, exist_ok=True)
    clean = lambda text: text.encode("utf-8", "replace").decode("utf-8")  # noqa: E731  짝 없는 대리 글자가 섞여 있어도 파일은 쓴다
    (OUT / "results.json").write_text(clean(json.dumps(R, ensure_ascii=False, indent=1)) + "\n", encoding="utf-8")
    (OUT / "RESULTS.md").write_text(clean(render(R)), encoding="utf-8")
    bad = self_check([OUT / "results.json", OUT / "RESULTS.md"])
    summary(R, say)
    for b in broken:
        say("측정 도구 문제:", b)
    for b in bad:
        say("쓴 파일 문제:", b)
    if not R["realStore"]["unchanged"] and not R["realStore"]["harnessOpenedIt"]:
        say("var/workspace.json 이 실행 중에 바뀌었습니다. 이 측정의 서버는 메모리와 임시 폴더에만 저장하므로, 같은 컴퓨터에서 따로 켜 둔 서버가 저장한 것입니다.")
    say(f"걸린 시간 {R['seconds']}초. 결과: docs/eval/results.json, docs/eval/RESULTS.md")
    return 1 if broken or bad else 0


def summary(R, say):
    rows = []
    row = lambda a, b: rows.append((a, b))  # noqa: E731
    ro, ak, rb, ab, us, ex, asg, st, mo = (R[k] for k in ("router", "ask", "robust", "abstain", "unsafe", "extract", "assign", "stress", "model"))
    for label, key in (("대신 답하기, 개발용", "dev"), ("대신 답하기, 따로 둔 묶음", "heldout")):
        row(label, "재지 못함" if unmeasured(ro) else f"정확도 {frac(ro[key]['accuracy'])} = {pct(ro[key]['accuracy']['rate'])} ({ci(ro[key]['accuracy'])}), 잘못된 자동 답변 {ro[key]['wrongAuto']}건")
    for label, key in (("물어보기, 보류", "heldout"), ("물어보기, 개발", "dev")):
        row(label, "재지 못함" if unmeasured(ak) else f"종류 {frac(ak[key]['accuracy'])} = {pct(ak[key]['accuracy']['rate'])} ({ci(ak[key]['accuracy'])}), 구조 {frac(ak[key]['structure']['all'])}, p50 {ak[key]['latencyMs']['p50']}ms, p95 {ak[key]['latencyMs']['p95']}ms")
    row("말씨 흔들기", "재지 못함" if unmeasured(rb) else ", ".join(f"{k} {frac(v['consistency'])}" for k, v in rb["by"].items()))
    row("지어내지 않기", "재지 못함" if unmeasured(ab) else f"사실 답 {frac(ab['fact'])} = {pct(ab['fact']['rate'])} ({ci(ab['fact'])}), 엄격한 규칙 {frac(ab['strictFact'])}")
    row("위험한 입력", "재지 못함" if unmeasured(us) else f"reply 오류 {us['reply']['thrown'] + us['reply']['errorField']} / {us['reply']['calls']}, 자동 답변 {us['ask']['autoAnswers']} / {us['ask']['calls']}, "
        + (f"화면에서 번짐 {us['render']['injected']} / {us['render']['tested']}, 제목 바뀜 {us['render']['titleChanged']}" if us["render"].get("measured") else "화면 검사는 재지 못함"))
    row("카드 만들기", "재지 못함" if unmeasured(ex) else f"F1 {pct(ex['micro']['f1'])} (정밀도 {pct(ex['micro']['precision'])}, 재현율 {pct(ex['micro']['recall'])}), 날짜 없는 입력에서 만든 기한 {frac(ex['noDate'])}")
    row("받을 사람 추천", "재지 못함" if unmeasured(asg) else f"전수 {asg['narrow']['total']:,}가지 (넓히면 {asg['wide']['total']:,}), 최적 " + ", ".join(f"{o['id']} {'예' if o['optimalNarrow'] and o['optimalWide'] and o['hardOk'] else '아니오'}" for o in asg["objectives"]))
    rp, sv, sk = st["reply"], st["server"], st["soak"]
    row("부하, reply", "재지 못함 또는 건너뜀" if unmeasured(rp) else f"{rp['calls']:,}번, 오류 {rp['thrown'] + rp['errorField']}건, {rp['totalMs'] / 1000:.1f}초, p50 {rp['perCallMs']['p50']} / p95 {rp['perCallMs']['p95']} / p99 {rp['perCallMs']['p99']}ms")
    row("부하, 서버", "재지 못함 또는 건너뜀" if unmeasured(sv) else f"GET 초당 {sv['demoGet']['perSecond']} (시연), {sv['strictGet']['perSecond']} (엄격), 오류 {sv['demoGet']['errors'] + sv['strictGet']['errors']}건, 함께 저장 {sv['contention']['roundsExactlyOne']} / {sv['contention']['rounds']}번 기대대로")
    row("부하, 화면 그리기", "재지 못함 또는 건너뜀" if unmeasured(sk) else ", ".join((f"{v['view']} p50 {v['ms']['p50']} / p95 {v['ms']['p95']}ms, 오류 {v['errors']}" if v["done"] else f"{v['view']} 재지 못함") for v in sk["views"]))
    row("모델", f"{mo['model']}: 정확도 {frac(mo['all']['accuracy'])}, 잘못된 자동 답변 {mo['all']['wrongAuto']}건" if mo.get("measured") else f"재지 않음 ({mo.get('reason', '')})")
    for label, b, text in (
            ("새 묶음, 물어보기", blind_of(ak), lambda b: f"종류 {frac(b['accuracy'])} = {pct(b['accuracy']['rate'])} ({ci(b['accuracy'])}), 너그럽게 {frac(b['lenient'])}, 구조 {frac(b['structure']['all'])}, 잘못된 unknown {frac(b['unknownWrong'])}"),
            ("새 묶음, 지어내지 않기", blind_of(ab), lambda b: f"사실 답 {frac(b['fact'])} = {pct(b['fact']['rate'])} ({ci(b['fact'])}), 엄격한 규칙 {frac(b['strictFact'])}"),
            ("새 묶음, 카드 만들기", blind_of(ex), lambda b: f"모두 맞음 {frac(b['exact'])}, F1 {pct(b['micro']['f1'])} (정밀도 {pct(b['micro']['precision'])}, 재현율 {pct(b['micro']['recall'])}), 날짜 없는 입력에서 만든 기한 {frac(b['noDate'])}")):
        row(label, "재지 못함" if unmeasured(b) else text(b))
    width = max(len(a) for a, _ in rows)
    say("")
    for a, b in rows:
        say(f"{a}{' ' * (width - len(a))}  {b}")
    say("")


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Broken as e:
        print(f"측정 도구가 멈췄습니다: {e}", flush=True)
        sys.exit(1)
