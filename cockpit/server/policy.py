"""누가 무엇을 바꿔도 되는지, 올라온 작업 공간이 화면이 쓸 수 있는 모양인지 서버가 본다. 표준 라이브러리만 쓴다.

화면은 작업 공간을 통째로 올린다. 그래서 서버에 있던 것과 견줘 바뀐 곳만 따진다.

역할은 server/roles.json 에 있다 (scripts/make_accounts.py 가 자료에서 만든다). src/data.js 의 부재와 같아야 하고, tests/auth_test.py 가 둘을 견준다.
    pm         PM 계정. 모든 부재를 살피고 승인한다
    owners     부재 번호 -> 자리를 비우는 사람의 계정
    pmDecides  PM 이 정하는 부재의 번호 (인력 대안이 적힌 장기 변동). 여기서는 주인도 자기가 적는 칸만 바꾼다
    names      계정 -> 화면에 적히는 이름. 정한 기록에 누가 정했는지 서버가 이 이름으로 적는다

규칙
    PM 은 모두 바꿀 수 있다. 사원은 자기 부재만 바꾼다.
    빈 서버에 처음 올리는 것, 부재를 새로 올리거나 통째로 지우는 것은 PM 만 한다.
    PM 이 정하는 부재에서는 주인도 자기가 적는 칸(OWNER_KEYS)만 바꾼다. 조건, 먼저 볼 것, 카드의 처리, 확정, 정한 기록, 자동화 규칙은 PM 의 것이다.
    그 부재의 인수인계에서 주인은 받는 사람을 바꾸거나 줄을 넣고 빼지 못하고, 자기에게 온 카드의 수락과 거절만 한다.
    정한 기록(decisions)에 새로 생긴 줄의 이름은 서버가 로그인한 사람의 이름으로 적는다 (stamp). 남이 적은 줄을 지우는 것은 PM 만 한다.
    넘겨받는 사람은 남의 부재에서 자기에게 온 카드의 수락과 거절만 바꾼다.
    승인과 반려는 PM 만 한다. 수락과 거절은 받는 사람만 한다 (시연에서는 PM 이 대신 누른다).
    잠근 자동화 규칙은 누구도 켜거나 풀지 못한다.
    팀 카드의 칸은 자기 이름으로만 채우고, 남이 채운 칸은 고치거나 지우지 못한다.
    채워 달라는 요청은 자기 이름으로만 넣고, 자기가 넣은 것만 거둔다.
    빈자리에 받을 사람을 정하거나 되돌리는 것은 PM 만 한다.
로그인 없이 여는 시연 서버(--demo)에는 규칙을 적용하지 않는다.
"""
import json
import re
from pathlib import Path

IDENT = re.compile(r"^[A-Za-z0-9_:.-]{1,64}$")
DAY = re.compile(r"^\d{4}-\d{2}-\d{2}$")
KINDS = ("deadline", "inbox", "coord", "skill")
HANDOFF = ("requested", "accepted", "declined", "approved", "rejected", "auto", "mine", "ended", "kept")  # ended, kept: 돌아오지 않는 변동에서 끝내거나 보관하기로 한 카드
MAX_CARDS, MAX_LIST, MAX_ABSENCES = 400, 200, 20
MODES = ("auto", "hand", "end", "keep")  # 카드 한 장의 처리 (src/staffing.js 의 MODES)
AIMS = ("steady", "quality", "light")  # 장기 변동에서 먼저 볼 것 (src/staffing.js 의 AIMS)
# 자리를 비우는 사람이 적는 칸. PM 이 정하는 부재에서는 주인이 이 칸만 바꾼다 (fresh 는 방금 채운 칸을 밝히는 표시다)
OWNER_KEYS = frozenset(("collected", "sourcesOn", "excluded", "seen", "inputs", "cards", "removed", "reviewed", "lastActive", "log", "skills", "wishes", "handoff", "teach", "fresh"))


def load_roles(path=None):
    """역할 파일을 읽는다. 없거나 틀리면 PM 도 주인도 없는 것으로 본다 (사원은 서버에 있는 부재를 바꾸지 못한다)."""
    try:
        saved = json.loads((Path(path) if path else Path(__file__).resolve().parent / "roles.json").read_text(encoding="utf-8"))
        pm, owners, strict, names = saved["pm"], saved["owners"], saved.get("pmDecides", []), saved.get("names", {})
        if (isinstance(pm, list) and isinstance(owners, dict) and isinstance(strict, list) and isinstance(names, dict)
                and all(isinstance(x, str) for x in [*pm, *owners, *owners.values(), *strict, *names, *names.values()])):
            return {"pm": set(pm), "owners": dict(owners), "pmDecides": set(strict), "names": dict(names)}
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        pass
    return {"pm": set(), "owners": {}, "pmDecides": set(), "names": {}}


# ---------------------------------------------------------------- 모양
def _id(v):
    return isinstance(v, str) and bool(IDENT.match(v))


def _num(v, lo, hi):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and lo <= v <= hi


def _keys(v):
    """번호를 열쇠로 쓰는 묶음. 없어도 된다."""
    return v is None or (isinstance(v, dict) and len(v) <= 2000 and all(_id(k) for k in v))


def _strs(v, limit=MAX_LIST):
    return v is None or (isinstance(v, list) and len(v) <= limit and all(isinstance(x, str) for x in v))


def _card(c):
    if not isinstance(c, dict) or not _id(c.get("id")):
        return False
    project, hours = c.get("project"), c.get("hours")
    if project is not None and (not isinstance(project, str) or (project and not IDENT.match(project))):
        return False
    if (c.get("kind") or "inbox") not in KINDS:
        return False
    if hours is not None and not _num(hours, 0, 400):
        return False
    no = c.get("no")  # 카드에 붙는 번호. 화면이 그대로 적는다
    if no is not None and not (isinstance(no, int) and not isinstance(no, bool) and 1 <= no <= 999):
        return False
    # 화면이 줄마다 돌며 그리는 것은 목록이어야 한다
    if not _strs(c.get("steps")) or not _strs(c.get("cautions")):
        return False
    return all(c.get(k) is None or (isinstance(c[k], list) and len(c[k]) <= MAX_LIST and all(isinstance(x, dict) for x in c[k])) for k in ("faq", "files", "contacts", "conflicts"))


def _cards(v):
    return v is None or (isinstance(v, list) and len(v) <= MAX_CARDS and all(_card(c) for c in v))


def _condition(c):
    if not isinstance(c, dict) or not _id(c.get("id")):
        return False
    text, ch = c.get("text"), c.get("change")
    # 글이 없는 조건은 화면에 보이지 않은 채로 계산만 바꾼다. 바꾸는 것이 없는 조건은 화면의 계산이 읽지 못한다
    if not isinstance(text, str) or not text.strip() or not isinstance(ch, dict):
        return False
    kind = ch.get("type")
    if kind == "due":  # 카드 한 장의 기한
        return _id(ch.get("card")) and isinstance(ch.get("to"), str) and bool(DAY.match(ch["to"]))
    if kind == "capacity":  # 한 사람의 가용 시간. 숫자여야 하고 (글이 오면 화면이 그대로 이어 붙인다) 두 주 치를 넘지 않는다
        return _id(ch.get("person")) and all(ch.get(k) is None or _num(ch[k], -80, 80) for k in ("cap", "base"))
    if kind == "prefer":  # 먼저 볼 것을 정해 둔 조건
        return ch.get("aim") in AIMS
    if kind == "lock":  # 일정을 바꿀 수 없는 프로젝트
        return _id(ch.get("project"))
    return False  # 화면이 모르는 종류


def _routes(v):
    return v is None or (isinstance(v, dict) and len(v) <= MAX_CARDS and all(_id(k) and _id(x) for k, x in v.items()))


def _absence(a):
    if not isinstance(a, dict):
        return False
    if not _cards(a.get("cards")) or not _cards(a.get("removed")):
        return False
    conds = a.get("conditions")
    if conds is not None and not (isinstance(conds, list) and len(conds) <= MAX_LIST and all(_condition(c) for c in conds)):
        return False
    if not all(_keys(a.get(k)) for k in ("reviewed", "excluded", "sourcesOn", "seen")):
        return False
    last = a.get("lastActive")
    if last is not None and not (isinstance(last, str) and DAY.match(last)):  # 날짜가 아니면 화면의 날짜 계산이 끝나지 않는다
        return False
    hand = a.get("handoff")
    if "handoff" in a and not (isinstance(hand, dict) and len(hand) <= MAX_CARDS and all(
            _id(k) and isinstance(h, dict) and _id(h.get("to")) and h.get("state") in HANDOFF for k, h in hand.items())):
        return False
    conf = a.get("confirmed")
    if conf is not None and not (isinstance(conf, dict) and _routes(conf.get("routes"))):
        return False
    if not _routes(a.get("custom")):
        return False
    # PM 이 정한 것: 카드마다의 처리, 먼저 볼 것과 고른 대안, 표에 넣은 만든 대안. 화면이 번호로 찾고 속성에 그대로 쓴다
    tri = a.get("triage")
    if tri is not None and not (isinstance(tri, dict) and len(tri) <= MAX_CARDS and all(_id(k) and v in MODES for k, v in tri.items())):
        return False
    if any(a.get(k) is not None and not _id(a[k]) for k in ("priority", "objective")):
        return False
    added = a.get("added")
    if added is not None and not (isinstance(added, list) and len(added) <= 8 and all(_id(x) for x in added)):
        return False
    log = a.get("decisions")  # 정한 기록은 줄마다 묶음이어야 서버가 이름을 적을 수 있다
    if log is not None and not (isinstance(log, list) and len(log) <= MAX_LIST and all(isinstance(x, dict) for x in log)):
        return False
    rules = a.get("rules")
    if rules is not None:
        if not isinstance(rules, dict) or not _strs(rules.get("keywords")):
            return False
        auto = rules.get("auto")
        if auto is not None and not (isinstance(auto, list) and len(auto) <= MAX_LIST and all(isinstance(x, dict) and _id(x.get("id")) for x in auto)):
            return False
        if not _keys(rules.get("byCard")) or not _keys(rules.get("byPerson")):
            return False
    for key in ("inputs", "skills"):
        rows = a.get(key)
        if rows is not None and not (isinstance(rows, list) and len(rows) <= MAX_LIST and all(isinstance(x, dict) for x in rows)):
            return False
    if any(not _id(x.get("id")) for x in a.get("inputs") or []):
        return False
    return all(_strs(x.get("steps")) for x in a.get("skills") or [])


def shape(data):
    """화면이 속성, 주소, 계산에 그대로 쓰는 값이 정한 모양인지 본다. 없는 칸은 따지지 않는다."""
    absences = data.get("abs")
    if not isinstance(absences, dict) or len(absences) > MAX_ABSENCES or not all(isinstance(k, str) and len(k) <= 64 for k in absences):
        return False
    if not all(_absence(a) for a in absences.values()):
        return False
    team = data.get("team")
    if team is None:
        return True
    if not isinstance(team, dict):
        return False
    fills, asks, covers = team.get("fills"), team.get("asks"), team.get("covers")
    # 빈자리에 정한 받을 사람: 카드 번호 -> {to, by, ...}. 화면이 번호로 사람을 찾는다
    if covers is not None and not (isinstance(covers, dict) and len(covers) <= MAX_CARDS and all(
            _id(k) and isinstance(c, dict) and _id(c.get("to")) and _id(c.get("by")) for k, c in covers.items())):
        return False
    if fills is not None and not (isinstance(fills, dict) and len(fills) <= MAX_CARDS and all(
            _id(k) and isinstance(f, dict) and all(isinstance(x, dict) for x in f.values()) for k, f in fills.items())):
        return False
    return asks is None or (isinstance(asks, list) and len(asks) <= MAX_LIST and all(
        isinstance(a, dict) and _id(a.get("card")) and _id(a.get("from")) and _id(a.get("to")) for a in asks))


# ---------------------------------------------------------------- 권한
def _locked(old, new):
    """잠근 자동화 규칙이 그대로인지 본다."""
    for key, before in ((old or {}).get("abs") or {}).items():
        after = new["abs"].get(key)
        if not isinstance(before, dict) or not isinstance(after, dict):
            continue
        now = {x.get("id"): x for x in (after.get("rules") or {}).get("auto") or []}
        for rule in (before.get("rules") or {}).get("auto") or []:
            if isinstance(rule, dict) and rule.get("locked") is True:
                kept = now.get(rule.get("id"))
                if kept is None or kept.get("locked") is not True or kept.get("on") != rule.get("on"):
                    return "locked"
    return None


def _handoff(before, after, user):
    was, now = before.get("handoff") or {}, after.get("handoff") or {}
    for card, h in now.items():
        prev = was.get(card) or {}
        if h.get("state") == prev.get("state") and h.get("to") == prev.get("to"):
            continue
        if h.get("state") in ("approved", "rejected"):
            return "pm_only"
        if h.get("state") in ("accepted", "declined") and h.get("to") != user:
            return "receiver_only"
    return None


def _answers(was, now, user):
    """인수인계 묶음에서 바뀐 것이 자기에게 온 카드의 수락과 거절뿐이면 None. 줄을 넣고 빼거나 받는 사람을 바꾼 것은 아니다."""
    if set(was) != set(now):
        return "not_yours"
    for card, h in now.items():
        prev = was.get(card) or {}
        if h == prev:
            continue
        if h.get("state") in ("approved", "rejected"):
            return "pm_only"
        if h.get("to") != user or prev.get("to") != user or h.get("state") not in ("accepted", "declined") or prev.get("state") not in ("requested", "accepted", "declined"):
            return "not_yours"
    return None


def _reply(before, after, user):
    """부재의 주인이 아닌 사람이 바꿨을 때: 자기에게 온 카드를 수락하거나 거절한 것뿐이면 None."""
    if not isinstance(before, dict) or not isinstance(after, dict):
        return "not_yours"
    rest = lambda a: {k: v for k, v in a.items() if k != "handoff"}  # noqa: E731
    if rest(before) != rest(after):
        return "not_yours"
    return _answers(before.get("handoff") or {}, after.get("handoff") or {}, user)


def _decided(before, after):
    """정한 기록에서 (새로 생긴 줄, 사라진 줄). 있던 줄과 글자 하나까지 같아야 있던 줄이다. 같은 줄을 두 번 보내면 하나만 있던 줄로 친다."""
    rows = lambda a: a.get("decisions") if isinstance(a, dict) and isinstance(a.get("decisions"), list) else []  # noqa: E731
    left, fresh = list(rows(before)), []
    for row in rows(after):
        if row in left:
            left.remove(row)
        else:
            fresh.append(row)
    return fresh, left


def _own_log(before, after, name):
    """주인이 정한 기록을 바꿨을 때: 자기 이름으로 넣은 줄과 자기가 넣었던 줄을 거둔 것뿐이면 None (되돌리기). 남이 정한 줄은 PM 만 지운다."""
    fresh, gone = _decided(before, after)
    return "pm_only" if any(not isinstance(row, dict) or row.get("by") != name for row in fresh + gone) else None


def _strict(before, after, user):
    """PM 이 정하는 부재에서 주인이 바꿨을 때: 자기가 적는 칸만 바꿨고, 인수인계에서는 자기에게 온 카드의 수락과 거절만 했으면 None."""
    if not isinstance(before, dict) or not isinstance(after, dict):
        return "pm_only"
    if any(before.get(k) != after.get(k) for k in (set(before) | set(after)) - OWNER_KEYS):
        return "pm_only"
    err = _handoff(before, after, user)
    if err:
        return err
    # 받는 사람을 바꾸거나 줄을 넣고 빼는 것, 요청을 다른 상태로 돌리는 것은 PM 이 정한 것을 바꾸는 일이다
    return "pm_only" if _answers(before.get("handoff") or {}, after.get("handoff") or {}, user) else None


def stamp(old, new, user, roles):
    """정한 기록에 새로 생긴 줄의 by 를 로그인한 사람의 이름으로 고쳐 적는다 (화면이 보낸 이름은 믿지 않는다). 고친 줄이 있으면 True.
    check 보다 먼저 부른다. 그래야 자기 이름으로 고쳐진 줄을 놓고 넣어도 되는 사람인지 따진다."""
    if user is None:
        return False
    name, was, changed = (roles.get("names") or {}).get(user) or user, (old or {}).get("abs") or {}, False
    for key, after in new["abs"].items():
        for row in _decided(was.get(key), after)[0]:
            if isinstance(row, dict) and row.get("by") != name:
                row["by"], changed = name, True
    return changed


def _team(old, new, user):
    was, now = (old.get("team") or {}), (new.get("team") or {})
    a, b = was.get("fills") or {}, now.get("fills") or {}
    for card in set(a) | set(b):
        x, y = a.get(card) or {}, b.get(card) or {}
        for key in set(x) | set(y):
            p, q = x.get(key), y.get(key)
            if p != q and any(v is not None and v.get("by") != user for v in (p, q)):
                return "not_yours"
    asked = lambda t: {(r.get("card"), r.get("from"), r.get("to")) for r in t.get("asks") or []}  # noqa: E731
    if any(sender != user for _, sender, _ in asked(was) ^ asked(now)):
        return "not_yours"
    if (was.get("covers") or {}) != (now.get("covers") or {}):  # 받을 사람은 PM 만 정한다 (PM 은 여기까지 오지 않는다)
        return "pm_only"
    return None


def _order(old, new, user):
    """인수인계의 순서. 수락과 거절은 받는 사람이 요청받은 것에만, 승인과 반려는 수락된 것에만 한다.
    PM 이라도 받는 사람 대신 수락하지 못하고, 수락되지 않은 것을 승인하지 못한다. 처음 올리는 것에도 그런 결과가 들어 있으면 안 된다."""
    was = (old or {}).get("abs") or {}
    for key, after in new["abs"].items():
        before = was.get(key)
        if not isinstance(after, dict):
            continue
        prevs, nows = (before.get("handoff") if isinstance(before, dict) else None) or {}, after.get("handoff") or {}
        for card, h in nows.items():
            prev = prevs.get(card) or {}
            if h.get("state") == prev.get("state") and h.get("to") == prev.get("to"):
                continue
            if h.get("state") in ("approved", "rejected") and (h.get("to") != prev.get("to") or prev.get("state") != "accepted"):
                return "invalid_transition"
            if h.get("state") in ("accepted", "declined"):
                if h.get("to") != user or prev.get("to") != user:
                    return "receiver_only"
                if prev.get("state") != "requested":
                    return "invalid_transition"
    return None


def check(old, new, user, roles):
    """바꿔도 되는 것만 바꿨으면 None, 아니면 까닭. user 가 None 이면 로그인 없이 여는 시연 서버다."""
    if user is None:
        return None
    err = _locked(old, new)
    if err:
        return err
    if user in roles["pm"]:
        return _order(old, new, user)  # PM 도 인수인계의 순서는 지킨다
    if old is None:  # 빈 서버에 처음 올리는 것은 PM 만 한다. 아무나 올리면 그 사람이 꾸민 것이 모두의 시작이 된다
        return "pm_only"
    was, now = old.get("abs") or {}, new["abs"]
    if set(was) != set(now):  # 부재를 새로 올리거나 통째로 지우는 것도 PM 만 한다 (자기 부재도)
        return "pm_only"
    name = (roles.get("names") or {}).get(user) or user
    for key, before in was.items():
        after = now[key]
        if before == after:
            continue
        if roles["owners"].get(key) != user:
            err = _reply(before, after, user)  # 넘겨받는 사람은 자기에게 온 카드의 수락과 거절만
        elif key in (roles.get("pmDecides") or ()):
            err = _strict(before, after, user)  # PM 이 정하는 부재: 주인도 자기가 적는 칸만
        elif isinstance(before, dict) and isinstance(after, dict):
            err = _handoff(before, after, user) or _own_log(before, after, name)
        else:
            err = None
        if err:
            return err
    return _team(old, new, user)
