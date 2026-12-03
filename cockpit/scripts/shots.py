"""화면을 원본 해상도로 캡처해 docs/shots/ 에 둔다 (자가 검사용).

    python scripts/shots.py            # 전부
    python scripts/shots.py routing    # 이름에 routing 이 들어간 것만

주소의 step, view, tab, theme, screen, input 같은 값으로 화면 상태를 재현한다 (src/main.js 의 fromURL).
다섯째 값은 화면을 멈출 때(ms)다. 카드를 찍는 장면처럼 움직이는 화면에 쓴다.
"""
import shutil, subprocess, sys, tempfile, threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "scripts"))
from serve import make_server  # noqa: E402
from make_hero import browser  # noqa: E402

SHOTS = [
    ("login", "screen=login", 1440, 900),
    ("welcome", "screen=welcome", 1440, 900),
    ("welcome-member", "persona=doyun&screen=welcome", 1440, 900),
    # PM: 콕핏, 업무 카드, 부재, 보고서
    ("cockpit-first", "view=home", 1440, 1300),
    ("cockpit", "step=reviewed&view=home", 1440, 1300),
    ("cockpit-day", "step=reviewed&view=home&day=2026-12-03", 1440, 1300),
    ("cockpit-project", "step=reviewed&view=home&focus=pay", 1440, 1100),
    ("cockpit-risk", "view=home&see=risk", 1440, 1300),
    ("cockpit-dark", "step=confirmed&view=home&theme=dark", 1440, 1300),
    ("cockpit-answer", "step=reviewed&view=home&ask=지금 누가 뭐 해요?", 1440, 1300, 6000),
    ("cockpit-answer-gap", "step=reviewed&view=home&ask=이어받을 사람이 없는 일은?", 1440, 1300, 6000),
    ("cockpit-graph", "step=reviewed&view=home&pane=graph", 1440, 1100, 6000),
    ("cockpit-graph-answer", "step=reviewed&view=home&pane=graph&ask=박도윤 님이 비면 뭐가 멈춰요?", 1440, 1100, 6000),
    ("cockpit-graph-project", "step=reviewed&view=home&pane=graph&focus=partner", 1440, 1100, 6000),
    ("cockpit-graph-dark", "step=confirmed&view=home&pane=graph&theme=dark", 1440, 1100, 6000),
    ("chat-empty", "step=reviewed&view=home&askp=1", 1440, 1000, 6000),
    ("chat", "step=reviewed&view=home&dock=1&ask=지금 누가 뭐 해요?", 1440, 1000, 6000),
    ("chat-wide", "step=reviewed&view=home&dock=1&ask=겹치는 일정이 있어요?", 1920, 1080, 6000),
    ("chat-cards", "step=reviewed&view=cards&dock=1&ask=빈자리가 어디예요?", 1440, 1000, 6000),
    ("chat-cover", "step=reviewed&view=home&dock=1&ask=박도윤 님이 비면 뭐가 멈춰요?", 1440, 1000, 6000),
    ("person", "step=reviewed&view=home&person=harin", 1440, 1000),
    ("person-away", "step=reviewed&view=home&person=doyun", 1440, 1000),
    ("cards", "step=reviewed&view=cards", 1440, 1500),
    ("cards-person", "step=reviewed&view=cards&group=person", 1440, 1500),
    ("cards-kind", "step=reviewed&view=cards&group=kind", 1440, 1500),
    ("card-detail", "step=reviewed&view=cards&wcard=k1", 1440, 1400),
    ("card-light", "step=reviewed&view=cards&wcard=w10", 1440, 1200),
    ("card-mine", "step=reviewed&view=cards&wcard=w1", 1440, 1200),
    ("card-asked", "view=cards&askfill=k1,k4&wcard=k1", 1440, 1200),
    ("mine-asked", "persona=doyun&step=collected&view=home&askfill=k1,k4", 1440, 1400),
    ("mine-asked-card", "persona=doyun&step=collected&view=home&askfill=k1,k4&wcard=k1", 1440, 1400),
    ("report", "step=reviewed&view=report", 1440, 1200),
    ("report-doc", "step=answered&view=report&doc=handover", 1440, 1300),
    ("status", "step=confirmed&view=status", 1440, 700),
    ("pm-route", "step=answered&view=prep&tab=route", 1440, 1000),
    ("pm-cards", "step=collected&view=prep&tab=cards", 1440, 1200),
    ("pm-serin", "absence=ab-serin&view=prep&tab=route", 1440, 900),
    ("rules", "step=answered&view=leave", 1440, 900),
    ("rules-card", "step=answered&view=leave&scope=card", 1440, 1000),
    ("rules-person", "step=answered&view=leave&scope=person", 1440, 900),
    ("during", "step=confirmed&view=leave&show=feed", 1440, 1100),
    ("files", "step=confirmed&view=leave&show=files", 1440, 800),
    ("after", "step=confirmed&view=after", 1440, 1300),
    # 사원: 내 업무, 카드 만들기, 넘기기
    ("mine-first", "persona=doyun&view=home", 1440, 1400),
    ("mine", "persona=doyun&step=reviewed&view=home", 1440, 1400),
    ("mine-chat", "persona=doyun&step=reviewed&view=home&ask=환불 예외는 누가 승인해요?", 1440, 1000, 6000),
    ("collect", "persona=doyun&view=prep&tab=collect&open=chat&input=0", 1440, 1100),
    ("compose", "persona=doyun&view=prep&tab=collect&draft=2", 1440, 1000),
    ("press-start", "persona=doyun&view=prep&tab=collect&input=0&gen=1", 1440, 900, 1500),
    ("press", "persona=doyun&view=prep&tab=collect&input=0&gen=1", 1440, 900),
    ("press-end", "persona=doyun&view=prep&tab=collect&input=0&gen=1", 1440, 900, 6400),
    ("make-cards", "persona=doyun&input=0&step=collected&view=prep&tab=cards", 1440, 1200),
    ("interview", "persona=doyun&step=reviewed&view=prep&tab=interview", 1440, 1000),
    ("route", "persona=doyun&step=answered&view=prep&tab=route", 1440, 1000),
    ("route-even", "persona=doyun&step=answered&objective=even&view=prep&tab=route", 1440, 1000),
    ("route-dark", "persona=doyun&step=answered&view=prep&tab=route&theme=dark", 1440, 1000),
    ("route-cond", "persona=doyun&step=answered&view=prep&tab=route&on=ev1", 1440, 1000),
    ("route-card", "persona=doyun&step=answered&view=prep&tab=route&card=k1", 1440, 1300),
    ("confirmed", "persona=doyun&step=confirmed&view=prep&tab=route", 1440, 1000),
    # 좁은 화면: 1280, 1024. 이 도구의 창은 500px 아래로 줄지 않아 390px 은 찍지 못한다 (그 폭은 브라우저에서 직접 잰다)
    ("narrow-1280-cockpit", "step=reviewed&view=home&ask=지금 누가 뭐 해요?", 1280, 900, 6000),
    ("narrow-1280-graph", "step=reviewed&view=home&pane=graph", 1280, 900, 6000),
    ("narrow-1024-cockpit", "step=reviewed&view=home", 1024, 900),
    ("narrow-1024-card", "step=reviewed&view=cards&wcard=w10", 1024, 900),
    # 설정
    ("settings", "view=settings", 1440, 1000),
    ("evidence", "view=ai", 1440, 5400),
]


def main():
    only = sys.argv[1] if len(sys.argv) > 1 else ""
    out = ROOT / "docs" / "shots"
    out.mkdir(parents=True, exist_ok=True)
    srv = make_server(0, demo=True)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_address[1]}/"
    exe = browser()
    for name, query, w, h, *rest in SHOTS:
        budget = rest[0] if rest else 4000  # 움직이는 장면은 멈출 때를 따로 준다
        if only not in name:
            continue
        tmp = Path(tempfile.mkdtemp())
        png = out / f"{name}.png"
        png.unlink(missing_ok=True)
        subprocess.run([exe, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
                        f"--window-size={w},{h}", f"--user-data-dir={tmp}", f"--virtual-time-budget={budget}",
                        f"--screenshot={png}", base + ("?" + query if query else "")],
                       check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120)
        shutil.rmtree(tmp, ignore_errors=True)
        print(("ok   " if png.exists() else "실패 ") + name)
    srv.shutdown()


if __name__ == "__main__":
    main()
