"""고치기 전과 고친 뒤의 평가 결과를 한 표로 견준다. 두 results.json 의 숫자만 옮기고 새로 재지 않는다.

    python scripts/eval_compare.py            # docs/eval/before/results.json 과 docs/eval/results.json 을 견줘 docs/eval/COMPARE.md 를 쓴다

비율 옆의 구간은 윌슨 점수 구간 95% 다. 같은 묶음을 보고 고쳤으므로 고친 뒤의 값은 그 묶음에 맞춘 값이다 (문서에 그대로 적는다).
엔진을 보지 않고 쓴 새 묶음의 값이 results.json 에 있으면 따로 한 표로 적는다. 그 값이 고친 뒤의 엔진에 대한 공정한 추정이다.
"""
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "eval"


def wilson(k, n, z=1.96):
    if not n:
        return None
    p, d = k / n, 1 + z * z / n
    c, h = (p + z * z / (2 * n)) / d, z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return max(0.0, c - h), min(1.0, c + h)


def rate(k, n):
    if not n:
        return "재지 않음"
    lo, hi = wilson(k, n)
    return f"{k} / {n} ({100 * k / n:.1f}%, {100 * lo:.1f}% ~ {100 * hi:.1f}%)"


def pick(d, *path):
    for key in path:
        if not isinstance(d, dict) or key not in d:
            return None
        d = d[key]
    return d


def count(d, *path):
    """정확도 묶음이 {k, n, ...} 꼴이면 (k, n), 숫자면 그대로 돌려준다."""
    v = pick(d, *path)
    if isinstance(v, dict) and "k" in v and "n" in v:
        return v["k"], v["n"]
    return v


def show(v):
    return "재지 않음" if v is None else rate(*v) if isinstance(v, tuple) else str(v)


def shaken(d):
    """흔드는 방법 여섯 가지를 모두 더한다."""
    pairs = [count(v, "consistency") for v in (pick(d, "robust", "by") or {}).values()]
    pairs = [p for p in pairs if isinstance(p, tuple)]
    return (sum(k for k, _ in pairs), sum(n for _, n in pairs)) if pairs else None


def f1(d, *path):
    v = pick(d, *path, "micro", "f1")
    return None if v is None else f"{100 * v:.1f}%"


def rows(a, b):
    out = []

    def both(name, get, better="높을수록 좋음"):
        out.append((name, show(get(a)), show(get(b)), better))

    both("대신 답하기, 개발용: 처리 경로가 맞음", lambda d: count(d, "router", "dev", "accuracy"))
    both("대신 답하기, 따로 둔 묶음: 처리 경로가 맞음", lambda d: count(d, "router", "heldout", "accuracy"))
    both("대신 답하기, 따로 둔 묶음: 잘못된 자동 답변", lambda d: pick(d, "router", "heldout", "wrongAuto"), "0이어야 함")
    both("물어보기, 보류 묶음: 종류가 맞음", lambda d: count(d, "ask", "heldout", "accuracy"))
    both("물어보기, 보류 묶음: 구조 확인 통과", lambda d: count(d, "ask", "heldout", "structure", "all"))
    both("물어보기, 보류 묶음: 답할 수 있는데 모른다고 함", lambda d: count(d, "ask", "heldout", "unknownWrong"), "낮을수록 좋음")
    both("물어보기, 개발 묶음: 종류가 맞음", lambda d: count(d, "ask", "dev", "accuracy"))
    both("말씨를 흔들었을 때 종류가 그대로 (여섯 가지 합)", shaken)
    both("말씨를 흔들었을 때: 글자 두 개를 바꿔 침", lambda d: count(d, "robust", "by", "swap", "consistency"))
    both("답이 없는 질문에 사실로 답함", lambda d: count(d, "abstain", "fact"), "낮을수록 좋음")
    both("답이 없는 질문에 사실로 답함, 엄격한 규칙", lambda d: count(d, "abstain", "strictFact"), "낮을수록 좋음")
    both("위험한 입력이 화면에서 요소로 번짐", lambda d: (pick(d, "unsafe", "render", "injected"), pick(d, "unsafe", "render", "tested")) if pick(d, "unsafe", "render", "measured") else None, "0이어야 함")
    both("카드 만들기: 일곱 칸이 모두 맞은 입력", lambda d: count(d, "extract", "exact"))
    both("카드 만들기: 날짜 없는 입력에서 기한을 만듦", lambda d: count(d, "extract", "noDate"), "0이어야 함")
    both("카드 만들기: 전체 F1", lambda d: f1(d, "extract"))
    both("받을 사람 추천: 한도를 풀었을 때 알리는 한도와 실제 부하", lambda d: next((f"알림 {s.get('relaxed')}%, 가장 바쁜 사람 {s.get('maxPct')}%" for s in (pick(d, "assign", "squeeze") or []) if isinstance(s, dict) and s.get("relaxed") and s.get("maxPct")), None), "알림이 부하보다 작지 않아야 함")
    return out


def blind(b):
    """엔진을 보지 않고 쓴 새 묶음의 값. 열쇠 이름은 평가 도구가 쓰는 대로 찾는다."""
    ask = pick(b, "ask", "blind")
    ab = pick(b, "abstain", "blind") or pick(b, "abstainBlind") or pick(b, "abstain_blind")
    ex = pick(b, "extract", "blind") or pick(b, "extractBlind") or pick(b, "extract_blind")
    out = []
    if isinstance(ask, dict):
        out += [("물어보기: 종류가 맞음", show(count(ask, "accuracy")), "높을수록 좋음"),
                ("물어보기: 구조 확인 통과", show(count(ask, "structure", "all")), "높을수록 좋음"),
                ("물어보기: 답할 수 있는데 모른다고 함", show(count(ask, "unknownWrong")), "낮을수록 좋음")]
    if isinstance(ab, dict):
        out += [("답이 없는 질문에 사실로 답함", show(count(ab, "fact")), "낮을수록 좋음"),
                ("답이 없는 질문에 사실로 답함, 엄격한 규칙", show(count(ab, "strictFact")), "낮을수록 좋음")]
    if isinstance(ex, dict):
        out += [("카드 만들기: 일곱 칸이 모두 맞은 입력", show(count(ex, "exact")), "높을수록 좋음"),
                ("카드 만들기: 날짜 없는 입력에서 기한을 만듦", show(count(ex, "noDate")), "0이어야 함"),
                ("카드 만들기: 전체 F1", show(f1(ex)), "높을수록 좋음")]
    return out


def main():
    before, after = OUT / "before" / "results.json", OUT / "results.json"
    if not before.is_file() or not after.is_file():
        print("두 결과 파일이 모두 있어야 해요:", before, after)
        return 1
    a, b = json.loads(before.read_text(encoding="utf-8")), json.loads(after.read_text(encoding="utf-8"))
    lines = ["# 고치기 전과 고친 뒤", "",
             f"고치기 전은 {a.get('generated', '')}, 고친 뒤는 {b.get('generated', '')} 에 같은 도구(`python scripts/evaluate.py`)와 같은 묶음으로 잰 값입니다. 숫자는 두 results.json 에서 그대로 옮겼습니다.", "",
             "| 지표 | 고치기 전 | 고친 뒤 | 읽는 법 |", "| --- | --- | --- | --- |"]
    lines += [f"| {n} | {x} | {y} | {how} |" for n, x, y, how in rows(a, b)]
    fresh = blind(b)
    if fresh:
        lines += ["", "## 새 묶음으로 잰 값", "",
                  "엔진을 고친 뒤에, 엔진의 코드와 앞의 결과를 보지 않고 쓴 묶음입니다. 이 묶음을 보고 고친 것은 없으므로, 고친 뒤의 엔진이 처음 보는 말씨에서 어느 정도인지는 이 표가 가장 가깝습니다. 실패한 항목은 `RESULTS.md` 에 있습니다.", "",
                  "| 지표 | 값 | 읽는 법 |", "| --- | --- | --- |"]
        lines += [f"| {n} | {v} | {how} |" for n, v, how in fresh]
    sa, sb = shaken(a), shaken(b)
    drop = sa and sb and sb[0] / sb[1] < sa[0] / sa[1]
    old, new = count(b, "ask", "heldout", "accuracy"), count(b, "ask", "blind", "accuracy")
    gap = isinstance(old, tuple) and isinstance(new, tuple) and new[1] and old[1] and new[0] / new[1] < old[0] / old[1] - 0.1
    lines += ["", "## 읽을 때 조심할 것", "",
              "- 위 첫 표의 고친 뒤 값은 공정한 추정이 아닙니다. 보류 묶음과 지어내지 않기 묶음의 실패 사례를 읽고 엔진을 고쳤기 때문에, 그 두 묶음은 이제 개발용 묶음입니다.",
              ("- 공정한 값은 새 묶음으로 잰 표입니다. 건수가 적어 구간이 넓습니다."
               + (f" 물어보기의 종류 정확도는 새 묶음에서 {100 * new[0] / new[1]:.1f}% 로, 보류 묶음의 고친 뒤 값 {100 * old[0] / old[1]:.1f}% 보다 훨씬 낮습니다. 앞의 묶음에 맞춰 규칙을 더한 것이 처음 보는 말씨로는 옮겨 가지 않았습니다. 낱말이 달라져도 뜻을 읽으려면 규칙을 더하는 것으로는 모자랍니다." if gap else "")) if fresh else "- 고친 뒤를 공정하게 재려면 엔진을 보지 않은 사람이 쓴 새 묶음이 필요합니다. 이 문서에는 그 값이 없습니다.",
              "- 말씨를 흔들었을 때의 일관성은 고친 뒤에 오히려 낮아졌습니다. 원래 말씨에서 맞히는 물음이 늘어난 만큼, 흔들었을 때 다른 종류로 가는 물음도 늘었습니다." if drop else "- 말씨를 흔들었을 때의 일관성은 종류가 그대로인지만 봅니다. 답의 내용이 같은지는 보지 않습니다.",
              "- 엔진은 규칙 기반입니다. 이웃한 두 글자를 바꿔 친 것은 아는 말로 바로잡아 읽지만, 그 밖의 오타와 처음 보는 낱말에는 약합니다.",
              "- 모델을 연결한 측정은 두 실행 모두 들어 있지 않습니다."]
    (OUT / "COMPARE.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("wrote", OUT / "COMPARE.md")
    return 0


if __name__ == "__main__":
    sys.exit(main())
