"""엔진 검사를 헤드리스 브라우저로 돌리고, 이어서 로그인 검사를 서버에 대고 돌린다.

    python tests/run.py          # 전부
    python tests/run.py 1.       # id 가 1. 으로 시작하는 검사만 (6. 은 로그인과 저장, 7. 은 업무 카드와 보고서, 8. 은 챗박스)

Chrome 또는 Edge 가 필요하다. 통과하지 못한 검사가 있으면 종료 코드 1.
"""
import html, json, re, shutil, subprocess, sys, tempfile, threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "scripts"))
from serve import make_server  # noqa: E402
from make_hero import browser  # noqa: E402


def main():
    only = sys.argv[1] if len(sys.argv) > 1 else ""
    srv = make_server(0, demo=True)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    found = []
    for page in ("tests/", "tests/copilot.html", "tests/team.html?pack=team", "tests/plans.html?pack=team", "tests/fill.html?pack=team", "tests/skill.html?pack=team"):  # 엔진과 화면 모듈, 챗박스 엔진 (8.x), 보강 (9.x), 퇴사 시나리오의 대안 (10.x), 시연 자료의 앞뒤 맞춤 (11.x), 빈자리 채우기 (12.x)
        tmp = Path(tempfile.mkdtemp())
        out = subprocess.run([browser(), "--headless=new", "--disable-gpu", "--no-first-run", f"--user-data-dir={tmp}",
                              "--virtual-time-budget=8000", "--dump-dom", f"http://127.0.0.1:{srv.server_address[1]}/{page}"],
                             capture_output=True, text=True, encoding="utf-8", timeout=120).stdout
        shutil.rmtree(tmp, ignore_errors=True)
        m = re.search(r'<pre id="out">(.*?)</pre>', out or "", re.S)
        if not m or m.group(1).strip() == "running":
            srv.shutdown()
            print(f"검사를 실행하지 못했습니다: {page} (모듈을 불러오다 오류가 났을 수 있습니다).")
            return 1
        found += json.loads(html.unescape(m.group(1)))
    srv.shutdown()
    import auth_test  # 로그인, 세션, 저장 검사 (6.x). 브라우저 없이 서버에 대고 돈다
    rows = [r for r in found + auth_test.rows() if r["id"].startswith(only)]
    for r in rows:
        print(("통과 " if r["ok"] else "실패 ") + r["id"], r["name"], "|", r["info"])
    bad = [r for r in rows if not r["ok"]]
    print(f"{len(rows) - len(bad)}/{len(rows)} 통과")
    return 1 if bad or not rows else 0


if __name__ == "__main__":
    sys.exit(main())
