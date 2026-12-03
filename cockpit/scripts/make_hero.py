"""docs/ 의 그림을 코드로 그린다.

    python scripts/make_hero.py            # hero(구조도) + banner
    python scripts/make_hero.py hero       # 하나만

hero   업무 한 건이 카드가 되어 PM 화면과 인수인계, 자동 처리, 처리 결과를 지나가는 순서를 따라가는 구조도. 흐름이 바뀌면 아래 내용 상수를 고치고 다시 실행한다.
banner README 맨 위 띠. 숫자와 문구는 docs/hero-facts.json 에서 읽는다.

그림은 SVG 로 직접 그리고, PNG 는 헤드리스 브라우저로 굽는다.
PNG 는 Chrome 또는 Edge 가 있어야 한다(CHROME 환경 변수로 경로 지정 가능). 파이썬 의존성 없음.
"""
import html, json, os, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs"
FONT = "'Pretendard Variable', Pretendard, 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif"
INK, BODY, MUTED = "#1b2430", "#56606e", "#858e9b"
LINE, ARROW, PANEL, STRIP = "#c6ccd6", "#a9b1bd", "#dfe4ea", "#eef1f5"
BLUE, BLUE_BG, RED = "#2f5fc9", "#e9effb", "#c2372c"

# ---------------------------------------------------------------- 구조도 내용
TITLE = "사원은 업무를 카드로 만들고, PM은 콕핏에서 보고 묻고, 자리가 비면 카드가 넘어간다."
SUB = "Phew, Go! 프로젝트는 줄기, 사람은 가지, 업무 카드는 열매입니다. 작은 숫자는 업무 한 건이 지나가는 순서입니다."
SOURCES = [
    ("보드, 문서, 깃, 이슈, 회의록", "담당자라서 따로 묻지 않고 읽음"),
    ("팀 캘린더", "일정과 같은 날 겹침"),
    ("슬랙과 메일", "확인받고 읽음, 민감한 것은 제외"),
    ("허락한 PC 폴더", "그 밖의 폴더는 열지 않음"),
    ("직접 넣은 글과 화면 공유", "붙여 넣기, 보여 주면 스킬로 배움"),
]
MAKE = ("정리 에이전트: 업무 카드 만들기", ["민감한 내용 가리기, 업무로 묶기, 카드에 옮기기, 원문 대조 순서",
                                "사람이 자료를 한 건씩, 카드를 한 장씩 확인한다. 근거가 없는 칸은 비워 둔다"])
CARD = [
    ("무엇을", ["끝나는 모습", "완료 조건"]),
    ("왜", ["늦어지면 생기는 일", "중요도의 이유"]),
    ("언제", ["기한", "자료 사이의 날짜 모순"]),
    ("누가", ["받는 쪽과 승인", "얽힌 사람"]),
    ("어디서", ["파일 위치와 시스템", "PC에만 있으면 옮기기"]),
    ("어떻게", ["다음 행동과 순서", "판단 기준"]),
    ("노하우", ["하는 순서와 조심할 것", "이렇게 물으면 이렇게 답한다"]),
    ("상황, 배경, 평가, 제안", ["겉에서 먼저 보이는 핵심 낱말", "받는 쪽과 다음 행동"]),
]
TECH = [
    ("업무 그래프", ["사람, 프로젝트, 카드, 대화의 관계", "무작위 걷기로 관련도 계산"]),
    ("근거 검색과 확인", ["카드 먼저, 칸 다음, 낱말이 충분한지", "모델이 연결되면 근거를 모델이 고름"]),
    ("원문 대조", ["모델이 읽은 값도 인용이 원문에 있어야", "없으면 확인 전으로 두고 묻는다"]),
    ("대안 생성과 비교", ["받을 사람, 카드의 처리, 인력 대안", "조건이 바뀌면 다시 견줌"]),
]
ALWAYS = "항상: 근거가 없으면 묻는다. 결정은 사람이 한다. 회사 밖으로 나가는 답은 사람이 확인한 뒤에 보낸다."
PM = [
    ("프로젝트 줄기", ["프로젝트는 굵은 줄기, 가로는 날짜", "가지는 사람, 열매는 업무 카드"], True),
    ("그래프 보기", ["프로젝트별 묶음으로 보는 같은 카드", "사람을 끌면 그 사람의 카드가 함께"], False),
    ("물어보기", ["지금 누가 뭐 해요?", "답이 가리키는 카드를 밝힘"], False),
    ("업무 카드", ["프로젝트별, 사원별, 업무별", "상황, 배경, 평가, 제안"], False),
]
PM_NOTE = "받을 사람이 없는 업무 카드와 같은 날 두 곳에 필요한 사람을 가장 먼저 보여 준다"
PREP = [
    ("자료 확인", ["AI가 찾은 자료를", "한 건씩 허락"], False),
    ("카드 검토", ["찍혀 나온 카드를", "한 장씩 확인"], False),
    ("빈칸 질문", ["육하원칙의 빈칸과", "자료 사이 모순"], False),
    ("대안 비교", ["처리와 받을 사람을", "같은 조건에서 견줌"], True),
    ("수락과 승인", ["받은 사람이 수락하고", "PM이 승인"], False),
]
AFTER = [
    ("연락 도착", ["동료와 고객"], False),
    ("규칙 확인", ["키워드, 사람별,", "카드별, 전체"], False),
    ("대신 답하기", ["근거가 충분할 때만", "파일 열람은 기록"], False),
    ("넘기기", ["판단이 필요하면", "받은 사람에게"], False),
    ("담당자를 부름", ["정한 키워드와", "정한 사람만"], False),
    ("처리 결과", ["돌아와서 카드별로 봄", "누가 어떻게 정했나"], True),
]
AFTER_NOTE = "같은 카드와 규칙을 인수인계, 자동 처리, 처리 결과가 이어받는다. 휴가, 출장, 병가, 교육, 이동, 퇴사를 가리지 않는다"
AUTO = [
    ("AI에게 넘기기", ["카드를 스킬 문서와 데이터로", "받은 사람의 AI가 이어서 함"], True),
    ("주간 보고서", ["인력 현황, 진척, 일정, 정할 일", "문장마다 출처 표시"], False),
    ("인수인계 문서", ["카드 한 장이 표의 한 줄", "빈칸은 빈칸이라고 적음"], False),
    ("서버 저장", ["사원이 만든 카드가", "PM의 창에 바로 나타남"], False),
]


class Canvas:
    def __init__(self, w, h):
        self.w, self.h, self.p = w, h, []

    def text(self, x, y, s, size=15, weight=400, color=INK, anchor="middle", spacing=None):
        ls = f' letter-spacing="{spacing}"' if spacing else ""
        self.p.append(f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}" fill="{color}" '
                      f'text-anchor="{anchor}"{ls}>{html.escape(s)}</text>')

    def rect(self, x, y, w, h, stroke=LINE, fill="#fff", width=1.4, r=8):
        self.p.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" '
                      f'stroke="{stroke}" stroke-width="{width}"/>')

    def line(self, x1, y1, x2, y2, color=PANEL, width=1):
        self.p.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{color}" stroke-width="{width}"/>')

    def box(self, x, y, w, h, title, sub=(), n=None, accent=False):
        self.rect(x, y, w, h, BLUE if accent else LINE, BLUE_BG if accent else "#fff", 2 if accent else 1.4)
        sub = list(sub or ())
        top = y + h / 2 - 11 * len(sub) + 6
        self.text(x + w / 2, top, title, 16, 600)
        for i, s in enumerate(sub):
            self.text(x + w / 2, top + 23 + 20 * i, s, 14, color=BODY)
        if n is not None:
            self.text(x + w - 14, y + 24, str(n), 13, color=BODY, anchor="end")

    def panel(self, x, y, w, h, label, n=None):
        self.rect(x, y, w, h, PANEL, "#fff", 1.4, 12)
        self.text(x + 24, y + 36, label, 17, 600, anchor="start")
        if n is not None:
            self.text(x + w - 24, y + 36, str(n), 13, color=BODY, anchor="end")

    def arrow(self, points, head=True):
        d = " ".join(f"{'M' if i == 0 else 'L'}{x},{y}" for i, (x, y) in enumerate(points))
        end = ' marker-end="url(#head)"' if head else ""
        self.p.append(f'<path d="{d}" fill="none" stroke="{ARROW}" stroke-width="1.6"{end}/>')

    def chip(self, x, y, s, accent=False):
        w = 26 + sum(15.5 if ord(c) > 0x2E80 else 8.6 for c in s)
        self.rect(x, y - 21, w, 32, BLUE if accent else LINE, BLUE_BG if accent else "#fff", 1.4, 16)
        self.text(x + w / 2, y, s, 15, 500)
        return x + w + 10

    def comma(self, x, y, s, color):
        """심볼: 쉼표. 이름 속 쉼표이자 '쉼'."""
        self.p.append(f'<path transform="translate({x},{y}) scale({s})" fill="{color}" '
                      f'd="M12 3a7 7 0 0 1 7 7c0 5.2-3.4 9.4-8.6 11.3a1 1 0 0 1-.9-1.8c2-1.3 3.2-2.8 3.7-4.6A7 7 0 1 1 12 3z"/>')

    def svg(self):
        return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{self.w}" height="{self.h}" '
                f'viewBox="0 0 {self.w} {self.h}" font-family="{FONT}"><defs><marker id="head" viewBox="0 0 10 10" '
                f'refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,1 L9,5 L0,9 z" '
                f'fill="{ARROW}"/></marker></defs><rect width="{self.w}" height="{self.h}" fill="#fff"/>'
                + "".join(self.p) + "</svg>")


def row(c, x, y, w, h, items, gap=16, arrows=True, n_first=None):
    bw = (w - gap * (len(items) - 1)) / len(items)
    for i, (title, sub, accent) in enumerate(items):
        bx = x + i * (bw + gap)
        c.box(bx, y, bw, h, title, sub, n_first if i == 0 else None, accent)
        if arrows and i < len(items) - 1:
            c.arrow([(bx + bw + 2, y + h / 2), (bx + bw + gap - 3, y + h / 2)])
    return bw


def hero():
    W = 1280
    c = Canvas(W, 1810)
    c.text(48, 62, TITLE, 28, 700, anchor="start", spacing="-0.6")
    c.text(48, 96, SUB, 16, color=BODY, anchor="start")

    # 1. 평소: 흩어진 업무를 카드로 모은다
    px, pw = 48, W - 96
    c.panel(px, 124, pw, 734, "사원의 카드 만들기: 흩어진 업무 정보와 노하우를 업무 카드로 모은다")
    ix, iw = px + 28, pw - 56
    gap = 16
    bw = (iw - gap * 4) / 5
    cx = W / 2
    for i, (t, s) in enumerate(SOURCES):
        bx = ix + i * (bw + gap)
        c.box(bx, 180, bw, 68, t, [s], 1 if i == 0 else None)
        c.arrow([(bx + bw / 2, 248), (bx + bw / 2, 270)], head=False)
    c.arrow([(ix + bw / 2, 270), (ix + iw - bw / 2, 270)], head=False)
    c.arrow([(cx, 270), (cx, 292)])
    c.box(cx - 300, 294, 600, 88, MAKE[0], MAKE[1], 2, True)
    c.arrow([(cx, 382), (cx, 406)])

    c.rect(ix, 408, iw, 258, PANEL, "#fff", 1.4, 12)
    c.text(ix + 24, 442, "업무 카드 한 장: 겉은 상황, 배경, 평가, 제안. 열면 담당, 직무, 주기와 육하원칙, 그리고 노하우", 16, 600, anchor="start")
    c.text(ix + iw - 24, 442, "3", 13, color=BODY, anchor="end")
    gx, gw = ix + 24, iw - 48
    cw = (gw - gap * 3) / 4
    for i, (t, s) in enumerate(CARD):
        c.box(gx + (i % 4) * (cw + gap), 460 + (i // 4) * 96, cw, 82, t, s)

    c.rect(ix, 690, iw, 144, PANEL, STRIP, 1.4, 12)
    c.text(ix + 24, 724, "카드 아래의 지식과 추론", 16, 600, anchor="start")
    c.text(ix + iw - 24, 724, "4", 13, color=BODY, anchor="end")
    for i, (t, s) in enumerate(TECH):
        c.box(gx + i * (cw + gap), 738, cw, 82, t, s)

    # 2. PM 화면
    c.panel(px, 882, pw, 214, "PM의 콕핏: 프로젝트마다 누가 무엇을 하고, 어떻게 넘어가는지", 5)
    row(c, ix, 936, iw, 88, PM, gap=36, arrows=False)
    c.text(cx, 1066, PM_NOTE, 14, color=RED)

    # 3. 인수인계
    c.panel(px, 1120, pw, 214, "인수인계: 자리를 비우는 사람의 카드를 넘긴다", 6)
    row(c, ix, 1174, iw, 88, PREP, gap=28)
    c.text(cx, 1304, ALWAYS, 14, color=BODY)

    # 4. 자동 처리와 처리 결과
    c.panel(px, 1358, pw, 214, "자동 처리와 처리 결과: 자리를 비운 동안과 돌아온 뒤", 7)
    row(c, ix, 1412, iw, 88, AFTER, gap=28)
    c.text(cx, 1542, AFTER_NOTE, 14, color=BODY)

    # 5. 자동화
    c.panel(px, 1596, pw, 166, "카드에서 나오는 것: 손으로 쓰던 것을 업무 카드에서 만든다", 8)
    row(c, ix, 1650, iw, 88, AUTO, gap=36, arrows=False)
    return c


def banner():
    f = json.loads((OUT / "hero-facts.json").read_text(encoding="utf-8"))
    W, H = 1280, 640
    c = Canvas(W, H)
    c.comma(44, 50, 3.4, BLUE)
    c.text(132, 106, "Phew, Go!", 62, 700, anchor="start", spacing="-1.5")
    c.text(134, 142, "흩어진 업무를 카드로 모으고, 자리가 비면 그 카드를 넘기는 PM 콕핏", 19, color=BODY, anchor="start")
    c.text(1232, 100, "휴~우.. 가!", 22, 700, BLUE, "end")
    c.text(1232, 130, "Pre-SKALA 해커톤 팀 12", 16, color=MUTED, anchor="end")
    for i, s in enumerate(f["stats"]):
        x = 48 + i * 300
        c.rect(x, 176, 284, 100, PANEL, STRIP, 1.2, 12)
        c.text(x + 24, 232, s["n"], 44, 700, BLUE if s.get("accent") else INK, "start")
        c.text(x + 24, 260, s["label"], 15, color=BODY, anchor="start")
    row(c, 48, 304, W - 96, 108, [(b["t"], b["s"], b.get("accent", False)) for b in f["flow"]], gap=28)
    y = 462
    for r in f["rows"]:
        c.text(48, y, r["k"], 15, 600, MUTED, "start")
        x = 148
        for j, v in enumerate(r["v"]):
            x = c.chip(x, y, v, r.get("accent") == j)
        y += 46
    c.line(48, 580, W - 48, 580)
    c.text(48, 610, "python serve.py 실행 후 http://127.0.0.1:8770", 17, 500, anchor="start")
    c.text(W - 48, 610, "근거가 없으면 묻는다. 결정은 사람이 한다. 민감한 자료는 읽지 않는다.", 15, color=BODY, anchor="end")
    return c


def browser():
    env = os.environ.get("CHROME")
    if env and Path(env).exists():
        return env
    for name in ("chrome", "google-chrome", "chromium", "msedge"):
        if shutil.which(name):
            return shutil.which(name)
    for p in (r"C:\Program Files\Google\Chrome\Application\chrome.exe",
              r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
              r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
              "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"):
        if Path(p).exists():
            return p
    return None


def write(name, c):
    svg = c.svg()
    (OUT / f"{name}.svg").write_text(svg, encoding="utf-8")
    exe = browser()
    if not exe:
        print(f"docs/{name}.svg (PNG 는 Chrome 또는 Edge 가 필요합니다)")
        return
    font = (ROOT / "assets" / "PretendardVariable.woff2").as_uri()
    page = (f"<!doctype html><meta charset='utf-8'><style>@font-face{{font-family:'Pretendard Variable';"
            f"src:url('{font}') format('woff2-variations');font-weight:100 900}}html,body{{margin:0}}"
            f"svg{{display:block}}</style>{svg}")
    tmp = Path(tempfile.mkdtemp())
    src = tmp / f"{name}.html"
    src.write_text(page, encoding="utf-8")
    png = OUT / f"{name}.png"
    png.unlink(missing_ok=True)
    subprocess.run([exe, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
                    "--force-device-scale-factor=2", f"--window-size={c.w},{c.h}", f"--user-data-dir={tmp / 'profile'}",
                    "--virtual-time-budget=3000", f"--screenshot={png}", src.as_uri()],
                   check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=90)
    shutil.rmtree(tmp, ignore_errors=True)
    print(f"docs/{name}.svg, docs/{name}.png", "ok" if png.exists() else "(PNG 실패)")


FIGURES = {"hero": hero, "banner": banner}

if __name__ == "__main__":
    for name in (sys.argv[1:] or list(FIGURES)):
        write(name, FIGURES[name]())
