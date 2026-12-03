"""함께 쓰는 작업 공간(업무 카드와 인수인계 상태)을 서버에 저장한다. 표준 라이브러리만 쓴다.

화면은 작업 공간을 통째로 올리고 통째로 받는다. 올릴 때는 자기가 받은 판 번호(rev)를 같이 보낸다.
그 사이에 다른 사람이 먼저 올렸으면 저장하지 않고 지금 내용을 돌려주고, 화면이 그 위에서 다시 맞춘다.
파일은 var/workspace.json 한 개다. var/ 는 화면으로 내보내지 않고(serve.py 의 OPEN 에 없다) git 에도 올리지 않는다.
경로 없이 만들면 파일 없이 메모리에만 둔다 (시연용 서버가 실제 저장 파일을 건드리지 않게).
"""
import datetime
import json
import os
import threading
import time
from pathlib import Path

from . import policy

DEFAULT = Path(__file__).resolve().parent.parent / "var" / "workspace.json"
MAX_BODY = 2 * 1024 * 1024  # 작업 공간은 한 번에 2MB 까지 받는다


def _pack(obj):
    """파일과 응답에 그대로 쓸 수 있는 바이트. 다른 화면이 읽지 못하는 값(NaN, 깨진 글자)이 있으면 ValueError."""
    return json.dumps(obj, ensure_ascii=False, allow_nan=False).encode("utf-8")


class Store:
    def __init__(self, path=None, roles=None):
        self.path = Path(path) if path else None
        self.roles = roles or policy.load_roles()  # 누가 무엇을 바꿔도 되는지 (server/policy.py)
        self._lock = threading.Lock()
        self._sig = None  # 마지막으로 읽거나 쓴 파일의 (바뀐 때, 크기)
        self._rev, self._data, self._by, self._at = 0, None, None, None

    def _sync(self):
        """파일이 밖에서 바뀌었으면 다시 읽는다 (서버를 다시 켰을 때, 다른 서버 프로세스가 썼을 때). 잠금을 쥐고 부른다."""
        if self.path is None:
            return
        try:
            st = os.stat(self.path)
        except OSError:
            return  # 파일이 없으면 메모리에 있는 것을 그대로 쓴다. 다음 저장이 새로 만든다
        sig = (st.st_mtime_ns, st.st_size)
        if sig == self._sig:
            return
        self._sig = sig
        try:
            saved = json.loads(self.path.read_bytes().decode("utf-8"))
            rev, data = saved["rev"], saved["data"]
            _pack(data)
        except (OSError, ValueError, KeyError, TypeError, RecursionError):
            return  # 읽지 못하는 파일은 무시한다. 다음 저장이 고쳐 쓴다
        if isinstance(rev, int) and not isinstance(rev, bool) and rev >= 0 and (data is None or isinstance(data, dict)):
            by, at = saved.get("by"), saved.get("at")
            self._rev, self._data = rev, data
            self._by, self._at = by if isinstance(by, str) else None, at if isinstance(at, str) else None

    def _write(self, raw):
        """임시 파일에 다 쓴 뒤에 바꿔 놓는다. 쓰다가 꺼져도 앞의 파일이 남는다."""
        self.path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.path.with_name(self.path.name + ".tmp")
        try:
            tmp.write_bytes(raw)
            for left in (4, 3, 2, 1, 0):
                try:
                    os.replace(tmp, self.path)
                    break
                except PermissionError:  # 윈도우에서 다른 프로그램이 파일을 잠깐 쥐고 있을 때
                    if not left:
                        raise
                    time.sleep(0.05)
        except OSError:
            try:
                tmp.unlink()
            except OSError:
                pass
            raise
        st = os.stat(self.path)
        self._sig = (st.st_mtime_ns, st.st_size)

    def get(self, rev=None):
        """(상태 코드, JSON). rev 가 지금 판과 같으면 내용 없이 같다고만 답한다."""
        with self._lock:
            self._sync()
            if rev is not None and rev == self._rev:
                return 200, {"rev": self._rev, "same": True}
            return 200, {"rev": self._rev, "data": self._data, "by": self._by, "at": self._at}

    def is_pm(self, user):
        """PM 계정인가. 설정처럼 PM 만 바꾸는 것을 받기 전에 서버가 묻는다 (역할은 이 저장소가 읽어 둔 것을 쓴다)."""
        return isinstance(user, str) and user in self.roles["pm"]

    @staticmethod
    def _shape(data):
        """화면이 속성, 주소, 계산에 그대로 쓰는 값이 정한 모양인지 본다 (server/policy.py)."""
        return policy.shape(data)

    def put(self, body, user=None):
        """(상태 코드, JSON). 보낸 판 번호가 지금과 같을 때만 저장하고 번호를 하나 올린다."""
        rev, data = body.get("rev"), body.get("data")
        if not isinstance(rev, int) or isinstance(rev, bool) or not isinstance(data, dict) or not isinstance(data.get("abs"), dict):
            return 400, {"error": "bad_request"}
        if not self._shape(data):
            return 400, {"error": "bad_shape"}
        try:
            _pack(data)  # 다른 화면이 읽지 못하는 값은 권한을 따지기 전에 거른다
        except (ValueError, RecursionError):
            return 400, {"error": "bad_request"}
        with self._lock:
            self._sync()
            if rev != self._rev:
                return 409, {"error": "stale", "rev": self._rev, "data": self._data, "by": self._by, "at": self._at}
            signed = policy.stamp(self._data, data, user, self.roles)  # 정한 기록의 이름은 서버가 적는다
            why = policy.check(self._data, data, user, self.roles)  # 바꿔도 되는 사람이 바꿨는지
            if why:
                return 403, {"error": why}
            new, at = self._rev + 1, datetime.datetime.now().astimezone().isoformat(timespec="seconds")
            try:
                raw = _pack({"rev": new, "data": data, "by": user, "at": at})
            except (ValueError, RecursionError):
                return 400, {"error": "bad_request"}
            if self.path is not None:
                try:
                    self._write(raw)
                except OSError:
                    return 500, {"error": "store_failed"}
            self._rev, self._data, self._by, self._at = new, data, user, at
            # 서버가 이름을 고쳐 적었으면 저장한 것을 함께 돌려준다. 올린 화면이 자기가 보낸 이름을 그대로 들고 있지 않게
            return 200, {"rev": new, "at": at, **({"data": data} if signed else {})}
