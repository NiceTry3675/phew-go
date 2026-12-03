"""에이전트가 실제로 실행한 기록을 받아 둔다. 표준 라이브러리만 쓴다.

데스크톱 에이전트가 스킬을 한 번 실행할 때마다 결과를 보내고, 콕핏의 "자동 처리"가 그것을 읽는다.
파일 한 개에 최근 것만 둔다. 경로 없이 만들면 메모리에만 둔다.

기록 한 건
    id        받은 순서 (1부터)
    at        받은 때 (서버의 시각)
    skill     스킬의 이름 (desktop/skills/<이름>)
    title     화면에 보일 이름
    grade     권한 등급
    input     이번 실행에 넣은 요청
    report    에이전트의 보고
    kind      done 처리함, handoff PM 에게 넘김, failed 실패, timeout 시간 초과, cancelled 사람이 멈춤
    steps     화면을 조작한 횟수
    elapsedMs 걸린 시간
    engine    실행 엔진
    owner     누구의 에이전트인가 (계정). 모르면 빈 글
"""
import datetime
import json
import math
import os
import re
import threading
import time
from pathlib import Path

MAX_RUNS = 300
IDENT = re.compile(r"^[A-Za-z0-9_:.-]{1,64}$")
# 스킬의 보고에서 넘김을 알아보는 말. 스킬은 판정을 "PM 판단 필요" 또는 "넘김"으로 적는다 (desktop/skills/*/SKILL.md 의 Report)
HANDOFF = re.compile(r"PM\s*판단\s*필요|넘김|넘깁니다|넘겼습니다")


def clean(body):
    """받은 글을 기록 한 건으로 다듬는다. 스킬 이름이 없거나 모양이 틀리면 None."""
    if not isinstance(body, dict) or not isinstance(body.get("skill"), str) or not IDENT.match(body["skill"]):
        return None
    text = lambda key, limit: (body[key].strip()[:limit] if isinstance(body.get(key), str) else "")  # noqa: E731

    def number(key, hi):
        v = body.get(key)
        if not isinstance(v, (int, float)) or isinstance(v, bool) or (isinstance(v, float) and not math.isfinite(v)):
            return 0
        return int(max(0, min(hi, v)))

    report = text("report", 8000)
    if body.get("cancelled") is True:
        kind = "cancelled"
    elif body.get("timedOut") is True:
        kind = "timeout"
    elif body.get("ok") is not True:
        kind = "failed"
    else:
        kind = "handoff" if HANDOFF.search(report) else "done"
    owner = text("owner", 64)
    return {
        "run_id": text("run_id", 64) if IDENT.fullmatch(text("run_id", 64)) else "",
        "skill": body["skill"], "title": text("title", 120) or body["skill"], "grade": text("grade", 40), "input": text("input", 4000),
        "report": report, "kind": kind, "steps": number("steps", 10000), "elapsedMs": number("elapsedMs", 3600000),
        "engine": text("engine", 40), "owner": owner if IDENT.match(owner) else "",
    }


class Runs:
    def __init__(self, path=None):
        self.path = Path(path) if path else None
        self._lock = threading.Lock()
        self._rows, self._last = [], 0
        if self.path is not None:
            try:
                saved = json.loads(self.path.read_bytes().decode("utf-8"))
                rows = [r for r in saved["runs"] if isinstance(r, dict) and isinstance(r.get("id"), int)]
                self._rows, self._last = rows[-MAX_RUNS:], max([int(saved["last"]), *(r["id"] for r in rows)])
            except (OSError, ValueError, KeyError, TypeError):
                pass  # 파일이 없거나 읽지 못하면 빈 것에서 시작한다. 다음에 받을 때 새로 쓴다

    def _write(self):
        raw = json.dumps({"last": self._last, "runs": self._rows}, ensure_ascii=False).encode("utf-8")
        self.path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.path.with_name(self.path.name + ".tmp")
        tmp.write_bytes(raw)
        for left in (4, 3, 2, 1, 0):
            try:
                os.replace(tmp, self.path)
                return
            except PermissionError:  # 윈도우에서 다른 프로그램이 파일을 잠깐 쥐고 있을 때
                if not left:
                    raise
                time.sleep(0.05)

    def add(self, body):
        """(상태 코드, JSON). 받은 기록에 번호와 시각을 붙여 둔다."""
        row = clean(body)
        if row is None:
            return 400, {"error": "bad_request"}
        with self._lock:
            if row["run_id"]:
                found = next((x for x in self._rows if x.get("run_id") == row["run_id"]), None)
                if found:
                    if any(found.get(k) != value for k, value in row.items()):
                        return 409, {"error": "idempotency_conflict"}
                    return 201, {"id": found["id"], "kind": found["kind"]}
            previous = self._rows, self._last
            self._last += 1
            row = {"id": self._last, "at": datetime.datetime.now().astimezone().isoformat(timespec="seconds"), **row}
            self._rows = [*self._rows, row][-MAX_RUNS:]
            if self.path is not None:
                try:
                    self._write()
                except OSError:
                    self._rows, self._last = previous
                    return 500, {"error": "store_failed"}
            return 201, {"id": row["id"], "kind": row["kind"]}

    def review(self, run_id, body, user):
        """PM 판단만 저장한다. 외부 작업을 실행하거나 실행 성공으로 바꾸지 않는다."""
        decision, version = body.get("decision"), body.get("version")
        if decision not in ("manual", "hold") or not isinstance(version, int) or isinstance(version, bool):
            return 400, {"error": "bad_request"}
        with self._lock:
            row = next((x for x in self._rows if x["id"] == run_id), None)
            if row is None:
                return 404, {"error": "not_found"}
            if row["kind"] != "handoff":
                return 409, {"error": "not_handoff"}
            previous = row.get("review")
            if (previous or {}).get("version", 0) != version:
                return 409, {"error": "stale", "review": previous}
            row["review"] = {"decision": decision, "by": user, "version": version + 1,
                             "at": datetime.datetime.now().astimezone().isoformat(timespec="seconds")}
            try:
                if self.path is not None:
                    self._write()
            except OSError:
                if previous is None:
                    row.pop("review", None)
                else:
                    row["review"] = previous
                return 500, {"error": "store_failed"}
            return 200, {"id": run_id, "review": row["review"]}

    def list(self, after=None):
        """(상태 코드, JSON). after 가 있으면 그 번호 뒤의 것만 준다."""
        with self._lock:
            rows = [r for r in self._rows if after is None or r["id"] > after]
            return 200, {"runs": rows, "last": self._last}
